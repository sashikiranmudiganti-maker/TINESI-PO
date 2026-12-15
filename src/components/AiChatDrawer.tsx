import { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, MicOff, Send, Volume2, VolumeX, X } from 'lucide-react';
import type {
  ChatMessageRecord,
  Language,
  LatLng,
  RestaurantDetails,
  RestaurantSummary,
} from '../types';
import {
  fetchRestaurantFullDetails,
  searchNearbyPlaces,
  searchPlacesByText,
} from '../services/placesService';
import { formatDistance, formatPriceDisplay } from '../utils/restaurantUtils';
import { SUGGESTED_QUESTIONS, t } from '../utils/translations';

function renderChatText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

interface AiChatDrawerProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  placesLib: google.maps.PlacesLibrary | null;
  userLocation: LatLng | null;
  userLocationLabel: string;
  selectedRestaurant: RestaurantDetails | null;
  knownRestaurants: RestaurantSummary[];
  messages: ChatMessageRecord[];
  onAddMessage: (msg: ChatMessageRecord) => void;
  onRestaurantsFound: (places: RestaurantSummary[]) => void;
  onSelectRestaurant: (place: RestaurantSummary) => void;
  initialPrompt?: string | null;
  onConsumeInitialPrompt?: () => void;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function AiChatDrawer({
  open,
  onClose,
  lang,
  placesLib,
  userLocation,
  userLocationLabel,
  selectedRestaurant,
  knownRestaurants,
  messages,
  onAddMessage,
  onRestaurantsFound,
  onSelectRestaurant,
  initialPrompt,
  onConsumeInitialPrompt,
}: AiChatDrawerProps) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, busy, open]);

  useEffect(() => {
    if (open && initialPrompt) {
      void sendMessage(initialPrompt);
      onConsumeInitialPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialPrompt]);

  function speakText(text: string) {
    if (!speakEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = lang === 'te' ? 'te-IN' : 'en-IN';
      window.speechSynthesis.speak(utter);
    } catch {
      // SpeechSynthesis unavailable
    }
  }

  function toggleVoiceInput() {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      setErrorMsg('Voice input is not supported in this browser. Please type your message.');
      return;
    }
    setErrorMsg(null);
    const rec = new Rec();
    rec.lang = lang === 'te' ? 'te-IN' : 'en-IN';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (ev) => {
      const transcript = ev.results?.[0]?.[0]?.transcript || '';
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setListening(false);
      setErrorMsg('Could not capture voice input. Please try again or type.');
    };
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function executeClientTool(call: {
    id?: string;
    name: string;
    args: Record<string, unknown>;
  }): Promise<{ response: Record<string, unknown>; foundPlaces?: RestaurantSummary[] }> {
    if (!placesLib) {
      return { response: { available: false, message: 'Google Places SDK is still loading.' } };
    }
    const center = userLocation;
    try {
      if (call.name === 'searchNearbyRestaurants') {
        if (!center) {
          return { response: { available: false, message: 'User location is not set yet. Ask the user to click Use GPS or enter their area manually.' } };
        }
        const radiusKm = typeof call.args.radiusKm === 'number' ? call.args.radiusKm : 5;
        const found = await searchNearbyPlaces(placesLib, center, radiusKm, { maxResultCount: 8 });
        return {
          response: {
            available: found.length > 0,
            count: found.length,
            restaurants: found.map((p) => ({
              placeId: p.id,
              name: p.displayName,
              rating: p.rating ?? null,
              userRatingCount: p.userRatingCount ?? null,
              address: p.formattedAddress ?? null,
              distanceKm: p.distanceKm ?? null,
              openNow: p.isOpenNow ?? null,
              priceRange: p.priceRange?.label ?? null,
              priceLevel: p.priceLevel ?? null,
            })),
          },
          foundPlaces: found,
        };
      }

      if (call.name === 'searchRestaurantsByCuisine' || call.name === 'searchRestaurantsByFood') {
        if (!center) {
          return { response: { available: false, message: 'User location is not set yet. Ask the user to click Use GPS or enter their area manually.' } };
        }
        const q = String(call.args.cuisine || call.args.query || 'restaurants');
        const openNow = Boolean(call.args.openNow);
        const found = await searchPlacesByText(placesLib, q, center, 8, { openNow, maxResultCount: 8 });
        return {
          response: {
            available: found.length > 0,
            count: found.length,
            restaurants: found.map((p) => ({
              placeId: p.id,
              name: p.displayName,
              rating: p.rating ?? null,
              userRatingCount: p.userRatingCount ?? null,
              address: p.formattedAddress ?? null,
              distanceKm: p.distanceKm ?? null,
              openNow: p.isOpenNow ?? null,
              priceRange: p.priceRange?.label ?? null,
              priceLevel: p.priceLevel ?? null,
            })),
          },
          foundPlaces: found,
        };
      }

      if (
        call.name === 'getRestaurantDetails' ||
        call.name === 'getRestaurantReviews' ||
        call.name === 'getRestaurantOpeningHours' ||
        call.name === 'getRestaurantWebsite' ||
        call.name === 'getRestaurantContactDetails' ||
        call.name === 'getRestaurantPhotos' ||
        call.name === 'getRestaurantAmenities'
      ) {
        const placeId = String(call.args.placeId || selectedRestaurant?.id || '');
        if (!placeId) {
          return { response: { available: false, message: 'No Place ID was provided.' } };
        }
        const details = await fetchRestaurantFullDetails(placesLib, placeId, center);
        return {
          response: {
            available: true,
            placeId: details.id,
            name: details.displayName,
            formattedAddress: details.formattedAddress ?? null,
            rating: details.rating ?? null,
            userRatingCount: details.userRatingCount ?? null,
            priceRange: details.priceRange?.label ?? null,
            priceLevel: details.priceLevel ?? null,
            nationalPhoneNumber: details.nationalPhoneNumber ?? null,
            internationalPhoneNumber: details.internationalPhoneNumber ?? null,
            websiteURI: details.websiteURI ?? null,
            isOpenNow: details.isOpenNow ?? null,
            weekdayDescriptions: details.weekdayDescriptions ?? null,
            reviews: (details.reviews || []).slice(0, 5),
            photoCount: details.photos.length,
            amenities: details.amenities,
            googleMapsURI: details.googleMapsURI ?? null,
          },
        };
      }
    } catch (err) {
      return {
        response: {
          available: false,
          error: err instanceof Error ? err.message : 'Google Places request failed.',
        },
      };
    }

    return { response: { available: false, message: `Unsupported client tool: ${call.name}` } };
  }

  async function sendMessage(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || busy) return;

    setInput('');
    setErrorMsg(null);
    const userMsg: ChatMessageRecord = {
      id: `local_u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      placeId: selectedRestaurant?.id,
      createdAt: new Date().toISOString(),
    };
    onAddMessage(userMsg);
    setBusy(true);

    try {
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          language: lang,
          userLocation: userLocation ? { ...userLocation, label: userLocationLabel } : null,
          selectedRestaurant,
          knownRestaurants: knownRestaurants.slice(0, 12),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'PO! AI could not respond.');
      }

      if (data.type === 'tool_calls' && Array.isArray(data.clientToolCalls)) {
        const gatheredPlaces: RestaurantSummary[] = [];
        const executedResponses = [...(data.serverResponses || [])];

        for (const call of data.clientToolCalls) {
          const out = await executeClientTool(call);
          executedResponses.push({
            id: call.id,
            name: call.name,
            response: out.response,
          });
          if (out.foundPlaces && out.foundPlaces.length > 0) {
            gatheredPlaces.push(...out.foundPlaces);
          }
        }

        if (gatheredPlaces.length > 0) {
          onRestaurantsFound(gatheredPlaces);
        }

        const followRes = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            language: lang,
            userLocation: userLocation ? { ...userLocation, label: userLocationLabel } : null,
            selectedRestaurant,
            knownRestaurants: gatheredPlaces.length > 0 ? gatheredPlaces : knownRestaurants.slice(0, 12),
            toolRound: {
              model: data.model,
              contents: data.contents,
              responses: executedResponses,
            },
          }),
        });
        const followData = await followRes.json();
        if (!followRes.ok) {
          throw new Error(followData?.error || 'PO! AI failed to process tool results.');
        }

        const assistantText = String(followData.text || '');
        onAddMessage({
          id: `local_a_${Date.now()}`,
          role: 'assistant',
          text: assistantText,
          placeId: selectedRestaurant?.id,
          restaurants: gatheredPlaces.slice(0, 4),
          createdAt: new Date().toISOString(),
        });
        speakText(assistantText);
      } else {
        const assistantText = String(data.text || '');
        onAddMessage({
          id: `local_a_${Date.now()}`,
          role: 'assistant',
          text: assistantText,
          placeId: selectedRestaurant?.id,
          createdAt: new Date().toISOString(),
        });
        speakText(assistantText);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach PO! AI.';
      setErrorMsg(msg);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-[1px] flex justify-end" onClick={onClose}>
      <aside
        aria-label="PO! AI Assistant"
        className="w-full max-w-md h-full bg-white border-l border-stone-200 flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-extrabold text-stone-900">
              PO! <span className="text-orange-600">AI</span>
            </h2>
            <p className="text-xs text-stone-500">
              {selectedRestaurant
                ? `Context: ${selectedRestaurant.displayName}`
                : 'English · తెలుగు · Tenglish'}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSpeakEnabled((v) => !v)}
              aria-label={speakEnabled ? 'Mute spoken replies' : 'Enable spoken replies'}
              className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                speakEnabled ? 'bg-amber-100 text-orange-700' : 'text-stone-500 hover:bg-stone-100'
              }`}
            >
              {speakEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PO! AI chat"
              className="w-9 h-9 rounded-full hover:bg-stone-100 flex items-center justify-center text-stone-600 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div className="space-y-3 py-4">
              <p className="text-sm text-stone-600">
                {lang === 'te'
                  ? 'మీ చుట్టుపక్కల ఉన్న రెస్టారెంట్లు, రేటింగ్‌లు, సమయాలు లేదా బిర్యానీ గురించి అడగండి.'
                  : 'Ask me to find restaurants, check ratings, hours, reviews, or directions — in English, Telugu, or Tenglish.'}
              </p>
              <div className="flex flex-col gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q.en}
                    type="button"
                    onClick={() => void sendMessage(q[lang])}
                    className="text-left px-3.5 py-2.5 rounded-xl border border-stone-200 hover:border-orange-300 hover:bg-amber-50/60 text-xs font-medium text-stone-700 transition-colors cursor-pointer"
                  >
                    {q[lang]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-orange-600 text-white'
                    : 'bg-stone-100 text-stone-900'
                }`}
              >
                {renderChatText(m.text)}
              </div>
              {m.restaurants && m.restaurants.length > 0 && (
                <div className="mt-2 w-full space-y-2">
                  {m.restaurants.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        onSelectRestaurant(r);
                        onClose();
                      }}
                      className="w-full text-left bg-white border border-stone-200 hover:border-orange-300 rounded-xl p-3 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold text-stone-900 truncate">
                          {r.displayName}
                        </p>
                        <p className="text-xs text-stone-500 tabular-nums">
                          {typeof r.rating === 'number' ? `★ ${r.rating.toFixed(1)}` : 'No rating'}
                          {formatPriceDisplay(r.priceRange, r.priceLevel)
                            ? ` · ${formatPriceDisplay(r.priceRange, r.priceLevel)}`
                            : ''}
                          {typeof r.distanceKm === 'number' ? ` · ${formatDistance(r.distanceKm)}` : ''}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-orange-600 shrink-0">
                        {t('viewDetails', lang)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="flex items-center gap-2 text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin text-orange-600" />
              <span>PO! AI is checking live details...</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-800">
              {errorMsg}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="p-3 border-t border-stone-200 flex items-center gap-2 bg-white"
        >
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={listening ? 'Stop voice input' : 'Start voice input'}
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              listening
                ? 'bg-red-600 text-white'
                : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
            }`}
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('aiSearchPlaceholder', lang)}
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-stone-100 text-sm text-stone-900 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            aria-label="Send message"
            className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0 hover:bg-orange-700 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
