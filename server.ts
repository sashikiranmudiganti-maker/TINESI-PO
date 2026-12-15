import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, type FunctionDeclaration, type Content } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Shared Gemini client initialized server-side only
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// In-memory rate limiter per IP for /api/ai/chat (30 req/min)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  if (bucket.count >= 30) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }
  bucket.count += 1;
  next();
}

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 100) / 100;
}

const poAiFunctionDeclarations: FunctionDeclaration[] = [
  {
    name: 'getUserLocation',
    description: 'Returns the user current detected GPS coordinates and area label if available.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'searchNearbyRestaurants',
    description: 'Searches real Google Places restaurants near the user current GPS location.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        radiusKm: { type: Type.NUMBER, description: 'Search radius in kilometers (1 to 15).' },
        openNow: { type: Type.BOOLEAN, description: 'Whether to filter for restaurants currently open.' },
      },
    },
  },
  {
    name: 'searchRestaurantsByCuisine',
    description: 'Searches real Google Places restaurants matching a cuisine (e.g., South Indian, North Indian, Chinese, Biryani, Cafe).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        cuisine: { type: Type.STRING, description: 'Cuisine name to search for.' },
        openNow: { type: Type.BOOLEAN, description: 'Filter for currently open places.' },
      },
      required: ['cuisine'],
    },
  },
  {
    name: 'searchRestaurantsByFood',
    description: 'Searches real Google Places restaurants by food item or craving (e.g., biryani, dosa, vegetarian, dessert, under 200 budget).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: 'Food item or natural-language food search query.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'getRestaurantDetails',
    description: 'Fetches full available Google Places details for a specific restaurant by Place ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        placeId: { type: Type.STRING, description: 'Google Place ID of the restaurant.' },
      },
      required: ['placeId'],
    },
  },
  {
    name: 'getRestaurantPhotos',
    description: 'Retrieves available Google Places photo count and attribution info for a restaurant.',
    parameters: {
      type: Type.OBJECT,
      properties: { placeId: { type: Type.STRING, description: 'Google Place ID.' } },
      required: ['placeId'],
    },
  },
  {
    name: 'getRestaurantReviews',
    description: 'Retrieves available Google Places rating, review count, and review excerpts for a restaurant.',
    parameters: {
      type: Type.OBJECT,
      properties: { placeId: { type: Type.STRING, description: 'Google Place ID.' } },
      required: ['placeId'],
    },
  },
  {
    name: 'getRestaurantOpeningHours',
    description: 'Retrieves current open/closed status and regular weekly opening hours for a restaurant.',
    parameters: {
      type: Type.OBJECT,
      properties: { placeId: { type: Type.STRING, description: 'Google Place ID.' } },
      required: ['placeId'],
    },
  },
  {
    name: 'getRestaurantWebsite',
    description: 'Retrieves the official website URL for a restaurant if Google Places supplies it.',
    parameters: {
      type: Type.OBJECT,
      properties: { placeId: { type: Type.STRING, description: 'Google Place ID.' } },
      required: ['placeId'],
    },
  },
  {
    name: 'getRestaurantContactDetails',
    description: 'Retrieves phone number, international phone number, website, and formatted address for a restaurant.',
    parameters: {
      type: Type.OBJECT,
      properties: { placeId: { type: Type.STRING, description: 'Google Place ID.' } },
      required: ['placeId'],
    },
  },
  {
    name: 'getRestaurantMenu',
    description: 'Checks whether verified restaurant menu data is available for a Place ID. Never invents dishes or prices.',
    parameters: {
      type: Type.OBJECT,
      properties: { placeId: { type: Type.STRING, description: 'Google Place ID.' } },
      required: ['placeId'],
    },
  },
  {
    name: 'getRestaurantAmenities',
    description: 'Retrieves verified amenities (dine-in, delivery, parking, accessibility, payment options, vegetarian service).',
    parameters: {
      type: Type.OBJECT,
      properties: { placeId: { type: Type.STRING, description: 'Google Place ID.' } },
      required: ['placeId'],
    },
  },
  {
    name: 'calculateRestaurantDistance',
    description: 'Calculates straight-line distance in kilometers between the user location and a restaurant.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        placeId: { type: Type.STRING, description: 'Google Place ID.' },
        lat: { type: Type.NUMBER, description: 'Restaurant latitude.' },
        lng: { type: Type.NUMBER, description: 'Restaurant longitude.' },
      },
    },
  },
  {
    name: 'getRestaurantDirections',
    description: 'Returns a direct Google Maps directions URL from user location to the restaurant.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        placeId: { type: Type.STRING, description: 'Google Place ID.' },
        destinationName: { type: Type.STRING, description: 'Restaurant name or address.' },
        lat: { type: Type.NUMBER, description: 'Destination latitude.' },
        lng: { type: Type.NUMBER, description: 'Destination longitude.' },
      },
      required: ['placeId'],
    },
  },
  {
    name: 'compareRestaurants',
    description: 'Compares two or more restaurants currently in context by rating, review count, distance, price level, and amenities.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        placeIds: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'List of Google Place IDs to compare.',
        },
      },
      required: ['placeIds'],
    },
  },
];

interface SimplePlace {
  id: string;
  displayName?: string;
  formattedAddress?: string;
  location?: { lat: number; lng: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string | null;
  priceRange?: { label?: string; startPrice?: number; endPrice?: number | null; currencyCode?: string } | null;
  isOpenNow?: boolean | null;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteURI?: string;
  weekdayDescriptions?: string[];
  reviews?: unknown[];
  photos?: unknown[];
  amenities?: Record<string, unknown>;
  googleMapsURI?: string;
  servesVegetarianFood?: boolean;
  distanceKm?: number | null;
}

function buildSystemInstruction(
  language: string,
  userLocation: { lat: number; lng: number; label?: string } | null,
  selectedRestaurant: SimplePlace | null,
  knownRestaurants: SimplePlace[]
): string {
  const langRule =
    language === 'te'
      ? 'Respond primarily in natural Telugu (తెలుగు) script. Keep restaurant names and proper nouns accurate.'
      : 'Respond in clear, friendly English. If the user writes in Telugu or Tenglish (e.g., "Ee restaurant lo veg food undha?"), reply naturally in Telugu or friendly Tenglish matching their style.';

  const listSummary = knownRestaurants
    .slice(0, 12)
    .map(
      (r, idx) =>
        `${idx + 1}. ${r.displayName || 'Unknown'} [placeId=${r.id}] | rating=${r.rating ?? 'N/A'} (${r.userRatingCount ?? 0}) | openNow=${r.isOpenNow ?? 'unknown'} | distanceKm=${r.distanceKm ?? 'unknown'} | priceRange=${r.priceRange?.label ?? 'unavailable'} | priceLevel=${r.priceLevel ?? 'unavailable'}`
    )
    .join('\n');

  return [
    'You are PO! AI, the intelligent restaurant discovery assistant for TINESI PO! ("Cravings ki AI Solution!").',
    langRule,
    'Strict truthfulness rules:',
    '- NEVER invent restaurants, ratings, reviews, phone numbers, websites, opening hours, addresses, menu items, or prices.',
    '- Google Places does NOT guarantee complete restaurant menus. If asked about a menu or exact dish prices when verified menu data is absent, state clearly that menu information is currently unavailable.',
    '- Do NOT infer exact dish prices in rupees from Google priceLevel indicators.',
    '- If asked about "the first restaurant", "this restaurant", or "it", use the currently selected restaurant or the #1 restaurant in the list below and call the appropriate tool with its placeId.',
    '- Keep responses concise, helpful, and structured with readable plain text.',
    userLocation
      ? `Current user location: ${userLocation.label || `${userLocation.lat.toFixed(4)}, ${userLocation.lng.toFixed(4)}`} (${userLocation.lat}, ${userLocation.lng}).`
      : 'Current user location: not yet available. Ask the user to enable GPS or choose a location manually when needed.',
    selectedRestaurant
      ? `Currently selected restaurant context: ${selectedRestaurant.displayName} [placeId=${selectedRestaurant.id}] | address=${selectedRestaurant.formattedAddress ?? 'unavailable'} | rating=${selectedRestaurant.rating ?? 'unavailable'} (${selectedRestaurant.userRatingCount ?? 0} reviews) | website=${selectedRestaurant.websiteURI ?? 'unavailable'} | phone=${selectedRestaurant.nationalPhoneNumber ?? 'unavailable'} | openNow=${selectedRestaurant.isOpenNow ?? 'unavailable'}`
      : 'No single restaurant is currently selected.',
    knownRestaurants.length > 0
      ? `Current search results in view:\n${listSummary}`
      : 'No search results are loaded in view yet.',
  ].join('\n');
}

function executeServerTool(
  name: string,
  args: Record<string, unknown>,
  ctx: {
    userLocation: { lat: number; lng: number; label?: string } | null;
    selectedRestaurant: SimplePlace | null;
    knownRestaurants: SimplePlace[];
  }
): { handled: boolean; result?: Record<string, unknown> } {
  const findPlace = (placeId?: string) => {
    if (placeId && ctx.selectedRestaurant?.id === placeId) return ctx.selectedRestaurant;
    if (placeId) return ctx.knownRestaurants.find((r) => r.id === placeId) || null;
    return ctx.selectedRestaurant;
  };

  if (name === 'getUserLocation') {
    return {
      handled: true,
      result: ctx.userLocation
        ? { available: true, ...ctx.userLocation }
        : { available: false, message: 'User location is not set yet. Enable GPS or select an area manually.' },
    };
  }

  if (name === 'getRestaurantMenu') {
    return {
      handled: true,
      result: {
        available: false,
        placeId: String(args.placeId || ctx.selectedRestaurant?.id || ''),
        message: 'Menu information is currently unavailable.',
      },
    };
  }

  if (name === 'calculateRestaurantDistance') {
    const place = findPlace(args.placeId as string | undefined);
    const lat = typeof args.lat === 'number' ? args.lat : place?.location?.lat;
    const lng = typeof args.lng === 'number' ? args.lng : place?.location?.lng;
    if (!ctx.userLocation || typeof lat !== 'number' || typeof lng !== 'number') {
      return { handled: true, result: { available: false, message: 'Location coordinates are unavailable.' } };
    }
    const distanceKm = haversineKm(ctx.userLocation.lat, ctx.userLocation.lng, lat, lng);
    return { handled: true, result: { available: true, distanceKm, unit: 'km' } };
  }

  if (name === 'getRestaurantDirections') {
    const place = findPlace(args.placeId as string | undefined);
    const placeId = String(args.placeId || place?.id || '');
    const destName = String(args.destinationName || place?.displayName || '');
    const lat = typeof args.lat === 'number' ? args.lat : place?.location?.lat;
    const lng = typeof args.lng === 'number' ? args.lng : place?.location?.lng;
    const params = new URLSearchParams({ api: '1' });
    if (typeof lat === 'number' && typeof lng === 'number') {
      params.set('destination', `${lat},${lng}`);
    } else if (destName) {
      params.set('destination', destName);
    }
    if (placeId) params.set('destination_place_id', placeId);
    if (ctx.userLocation) params.set('origin', `${ctx.userLocation.lat},${ctx.userLocation.lng}`);
    return {
      handled: true,
      result: {
        available: true,
        directionsUrl: `https://www.google.com/maps/dir/?${params.toString()}`,
        destinationName: destName || placeId,
      },
    };
  }

  if (name === 'compareRestaurants') {
    const ids = Array.isArray(args.placeIds) ? args.placeIds.map(String) : [];
    const items = ids.map((id) => findPlace(id)).filter((p): p is SimplePlace => Boolean(p));
    if (items.length < 2) {
      return {
        handled: true,
        result: {
          available: false,
          message: 'Select at least two restaurants from the results to compare.',
        },
      };
    }
    return {
      handled: true,
      result: {
        available: true,
        restaurants: items.map((p) => ({
          id: p.id,
          name: p.displayName ?? 'Unknown',
          rating: p.rating ?? null,
          userRatingCount: p.userRatingCount ?? null,
          distanceKm: p.distanceKm ?? null,
          priceLevel: p.priceLevel ?? null,
          isOpenNow: p.isOpenNow ?? null,
          servesVegetarianFood: p.servesVegetarianFood ?? null,
          amenities: p.amenities ?? null,
        })),
      },
    };
  }

  // Use cached detail context if already present for single-place fields
  if (
    name === 'getRestaurantWebsite' ||
    name === 'getRestaurantContactDetails' ||
    name === 'getRestaurantOpeningHours' ||
    name === 'getRestaurantReviews' ||
    name === 'getRestaurantPhotos' ||
    name === 'getRestaurantAmenities'
  ) {
    const target = findPlace(args.placeId as string | undefined);
    const hasRichDetails = target && (target.weekdayDescriptions || target.reviews || target.nationalPhoneNumber || target.websiteURI || target.amenities);
    if (target && hasRichDetails) {
      return {
        handled: true,
        result: {
          placeId: target.id,
          displayName: target.displayName,
          formattedAddress: target.formattedAddress ?? null,
          nationalPhoneNumber: target.nationalPhoneNumber ?? null,
          internationalPhoneNumber: target.internationalPhoneNumber ?? null,
          websiteURI: target.websiteURI ?? null,
          isOpenNow: target.isOpenNow ?? null,
          weekdayDescriptions: target.weekdayDescriptions ?? null,
          rating: target.rating ?? null,
          userRatingCount: target.userRatingCount ?? null,
          reviews: Array.isArray(target.reviews) ? target.reviews.slice(0, 5) : null,
          photoCount: Array.isArray(target.photos) ? target.photos.length : 0,
          amenities: target.amenities ?? null,
          googleMapsURI: target.googleMapsURI ?? null,
        },
      };
    }
  }

  return { handled: false };
}

const MODEL_CANDIDATES = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;

function isTransientHighDemand(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
}

function formatReadableAiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'Unexpected AI service error.');
  try {
    const parsed = JSON.parse(raw);
    const inner = parsed?.error || parsed;
    const code = Number(inner?.code) || 500;
    const msg = typeof inner?.message === 'string' ? inner.message : raw;
    return { status: code >= 400 && code < 600 ? code : 500, message: msg };
  } catch {
    const status =
      raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED')
        ? 429
        : raw.includes('503') || raw.includes('UNAVAILABLE')
          ? 503
          : 500;
    return { status, message: raw };
  }
}

async function generateWithFallback(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>,
  pinnedModel?: string
) {
  const candidates = pinnedModel && MODEL_CANDIDATES.includes(pinnedModel as (typeof MODEL_CANDIDATES)[number])
    ? [pinnedModel, ...MODEL_CANDIDATES.filter((m) => m !== pinnedModel)]
    : [...MODEL_CANDIDATES];
  let lastError: unknown;
  for (const model of candidates) {
    try {
      const response = await ai.models.generateContent({ ...params, model });
      return { response, model };
    } catch (err) {
      lastError = err;
      if (!isTransientHighDemand(err)) {
        throw err;
      }
      console.warn(`PO! AI model ${model} returned transient 503; trying fallback model.`);
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'TINESI PO!' });
  });

  // Honest menu endpoint — never invents dishes or prices
  app.get('/api/menu/:placeId', (req, res) => {
    const placeId = String(req.params.placeId || '').trim();
    if (!placeId || placeId.length > 200) {
      res.status(400).json({ error: 'Invalid placeId' });
      return;
    }
    res.json({
      available: false,
      message: 'Menu information is currently unavailable.',
    });
  });

  // PO! AI conversational endpoint with Gemini function calling
  app.post('/api/ai/chat', rateLimit, async (req, res) => {
    try {
      const {
        message,
        history = [],
        language = 'en',
        userLocation = null,
        selectedRestaurant = null,
        knownRestaurants = [],
        toolRound = null,
      } = req.body ?? {};

      if (!toolRound && (!message || typeof message !== 'string' || !message.trim())) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      const ai = getGeminiClient();
      const systemInstruction = buildSystemInstruction(
        language,
        userLocation,
        selectedRestaurant,
        Array.isArray(knownRestaurants) ? knownRestaurants : []
      );

      let contents: Content[] = [];

      if (toolRound && Array.isArray(toolRound.contents) && Array.isArray(toolRound.responses)) {
        contents = [
          ...toolRound.contents,
          {
            role: 'user',
            parts: toolRound.responses.map((r: { id?: string; name: string; response: Record<string, unknown> }) => ({
              functionResponse: {
                id: r.id,
                name: r.name,
                response: r.response,
              },
            })),
          },
        ];
      } else {
        const trimmedHistory = Array.isArray(history) ? history.slice(-8) : [];
        for (const h of trimmedHistory) {
          if (h && (h.role === 'user' || h.role === 'assistant') && typeof h.text === 'string' && h.text.trim()) {
            const role: 'user' | 'model' = h.role === 'assistant' ? 'model' : 'user';
            // Skip leading model turn and merge consecutive same-role turns
            if (contents.length === 0 && role === 'model') continue;
            const prev = contents[contents.length - 1];
            if (prev && prev.role === role) {
              prev.parts = [...(prev.parts || []), { text: h.text.trim().slice(0, 1500) }];
            } else {
              contents.push({
                role,
                parts: [{ text: h.text.trim().slice(0, 1500) }],
              });
            }
          }
        }
        const userText = String(message).trim().slice(0, 1500);
        const last = contents[contents.length - 1];
        if (last && last.role === 'user') {
          last.parts = [...(last.parts || []), { text: userText }];
        } else {
          contents.push({
            role: 'user',
            parts: [{ text: userText }],
          });
        }
      }

      const { response, model: usedModel } = await generateWithFallback(
        ai,
        {
          contents,
          config: {
            systemInstruction,
            // When completing a client toolRound, omit tools so the model reliably writes its final grounded answer
            ...(toolRound ? {} : { tools: [{ functionDeclarations: poAiFunctionDeclarations }] }),
          },
        },
        toolRound?.model
      );

      const functionCalls = response.functionCalls || [];
      if (functionCalls.length > 0 && !toolRound) {
        const serverResponses: { id?: string; name: string; response: Record<string, unknown> }[] = [];
        const clientToolCalls: { id?: string; name: string; args: Record<string, unknown> }[] = [];

        for (const fc of functionCalls) {
          const fcName = fc.name || '';
          const fcArgs = (fc.args || {}) as Record<string, unknown>;
          const executed = executeServerTool(fcName, fcArgs, {
            userLocation,
            selectedRestaurant,
            knownRestaurants: Array.isArray(knownRestaurants) ? knownRestaurants : [],
          });
          if (executed.handled && executed.result) {
            serverResponses.push({
              id: fc.id,
              name: fcName,
              response: executed.result,
            });
          } else {
            clientToolCalls.push({
              id: fc.id,
              name: fcName,
              args: fcArgs,
            });
          }
        }

        const modelContent = response.candidates?.[0]?.content;
        if (clientToolCalls.length > 0 && modelContent) {
          res.json({
            type: 'tool_calls',
            model: usedModel,
            clientToolCalls,
            serverResponses,
            contents: [...contents, modelContent],
          });
          return;
        }

        // All tool calls were executed server-side; run final generation pass pinned to the same model
        if (modelContent && serverResponses.length > 0) {
          const { response: followUp } = await generateWithFallback(
            ai,
            {
              contents: [
                ...contents,
                modelContent,
                {
                  role: 'user',
                  parts: serverResponses.map((r) => ({
                    functionResponse: {
                      id: r.id,
                      name: r.name,
                      response: r.response,
                    },
                  })),
                },
              ],
              config: {
                systemInstruction,
              },
            },
            usedModel
          );

          res.json({
            type: 'message',
            text: followUp.text || 'I checked the available information, please try rephrasing your question.',
            toolsUsed: serverResponses.map((r) => r.name),
          });
          return;
        }
      }

      res.json({
        type: 'message',
        text: response.text || 'I checked the live restaurant results above. Let me know what else you want to check!',
        toolsUsed: [],
      });
    } catch (err: unknown) {
      const formatted = formatReadableAiError(err);
      console.error('PO! AI error:', formatted.message);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TINESI PO! server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
