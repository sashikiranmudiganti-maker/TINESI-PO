import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider, useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  Award,
  Coffee,
  Compass,
  Flame,
  IceCreamCone,
  IndianRupee,
  Leaf,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  MessageSquare,
  RefreshCw,
  Search,
  Soup,
  Utensils,
  UtensilsCrossed,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type ActiveTab } from './components/Header';
import { RestaurantCard } from './components/RestaurantCard';
import { RestaurantMapView } from './components/RestaurantMapView';
import { RestaurantDetailPage } from './components/RestaurantDetailPage';
import { CompareDrawer } from './components/CompareDrawer';
import { AiChatDrawer } from './components/AiChatDrawer';
import {
  auth,
  loadChatMessages,
  loadSavedRestaurants,
  loadUserPreferences,
  onAuthStateChanged,
  removeSavedRestaurantId,
  saveChatMessage,
  saveRestaurantId,
  saveUserPreferences,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
  type User,
} from './lib/firebase';
import {
  fetchRestaurantFullDetails,
  lookupManualLocation,
  searchNearbyPlaces,
  searchPlacesByText,
} from './services/placesService';
import type {
  BudgetFilter,
  CategoryId,
  ChatMessageRecord,
  DietaryFilter,
  Language,
  LatLng,
  RestaurantDetails,
  RestaurantSummary,
  SavedRestaurantRecord,
} from './types';
import {
  applyDietaryKeyword,
  buildCategorySearchQuery,
  matchesBudgetFilter,
} from './utils/restaurantUtils';
import { CATEGORY_LABELS, SUGGESTED_QUESTIONS, t } from './utils/translations';

const HERO_IMAGE = '/src/assets/images/hero_culinary_table_1797326638199.jpg';

const CATEGORIES: { id: CategoryId; icon: typeof Utensils }[] = [
  { id: 'nearby', icon: Compass },
  { id: 'best_rated', icon: Award },
  { id: 'budget', icon: IndianRupee },
  { id: 'biryani', icon: Flame },
  { id: 'south_indian', icon: Soup },
  { id: 'north_indian', icon: UtensilsCrossed },
  { id: 'chinese', icon: Utensils },
  { id: 'fast_food', icon: Flame },
  { id: 'cafes', icon: Coffee },
  { id: 'vegetarian', icon: Leaf },
  { id: 'non_vegetarian', icon: UtensilsCrossed },
  { id: 'desserts', icon: IceCreamCone },
];

const RADIUS_OPTIONS = [1, 3, 5, 10, 15];

interface MainAppProps {
  lang: Language;
  onChangeLang: (lang: Language) => void;
  quotaExceeded: boolean;
}

function TinesiPoWorkspace({ lang, onChangeLang, quotaExceeded }: MainAppProps) {
  const placesLib = useMapsLibrary('places');

  // Navigation & views
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover');
  const [viewMode, setViewMode] = useState<'list' | 'map'>('list');
  const [detailPlaceId, setDetailPlaceId] = useState<string | null>(null);
  const [detailData, setDetailData] = useState<RestaurantDetails | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  // Location state
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);
  const [locationLabel, setLocationLabel] = useState<string>('');
  const [locationStatus, setLocationStatus] = useState<'idle' | 'locating' | 'granted' | 'denied'>('idle');
  const [manualInput, setManualInput] = useState('');
  const [manualBusy, setManualBusy] = useState(false);

  // Search & filters
  const [aiHeroInput, setAiHeroInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<CategoryId>('nearby');
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [budgetFilter, setBudgetFilter] = useState<BudgetFilter>('any');
  const [dietaryFilter, setDietaryFilter] = useState<DietaryFilter>('all');

  // Restaurants
  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  // Compare
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareCache, setCompareCache] = useState<Record<string, RestaurantSummary | RestaurantDetails>>({});

  // PO! AI drawer
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessageRecord[]>([]);

  // Firebase Auth & Saved
  const [user, setUser] = useState<User | null>(null);
  const [prefsDocExists, setPrefsDocExists] = useState(false);
  const [savedRecords, setSavedRecords] = useState<SavedRestaurantRecord[]>([]);
  const [savedDetails, setSavedDetails] = useState<RestaurantSummary[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Initial Firestore connectivity test & auth subscription
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setSavedRecords([]);
        setSavedDetails([]);
        setPrefsDocExists(false);
        return;
      }
      try {
        const [prefs, saved, history] = await Promise.all([
          loadUserPreferences(nextUser.uid),
          loadSavedRestaurants(nextUser.uid),
          loadChatMessages(nextUser.uid),
        ]);
        if (prefs) {
          setPrefsDocExists(true);
          onChangeLang(prefs.preferredLanguage);
          setRadiusKm(prefs.defaultRadiusKm);
          if (prefs.defaultDietary) setDietaryFilter(prefs.defaultDietary as DietaryFilter);
        }
        setSavedRecords(saved);
        if (history.length > 0) setChatMessages(history);
      } catch {
        // Error already logged by handleFirestoreError
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Request GPS geolocation
  const detectLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationStatus('denied');
      return;
    }
    setLocationStatus('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserLocation(loc);
        setLocationLabel(`${loc.lat.toFixed(3)}, ${loc.lng.toFixed(3)}`);
        setLocationStatus('granted');
      },
      () => {
        setLocationStatus('denied');
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  }, []);

  // Search runner
  const runSearch = useCallback(
    async (opts: {
      center?: LatLng | null;
      category?: CategoryId;
      query?: string;
      radius?: number;
      dietary?: DietaryFilter;
    }) => {
      const targetCenter = opts.center ?? userLocation;
      if (!placesLib) {
        setSearchError('Google Places is still loading. Please try again in a moment.');
        return;
      }
      if (!targetCenter) {
        setSearchError('Enable GPS or set an area manually to discover restaurants near you.');
        return;
      }
      setSearchLoading(true);
      setSearchError(null);
      setHasSearched(true);

      const cat = opts.category ?? activeCategory;
      const rad = opts.radius ?? radiusKm;
      const diet = opts.dietary ?? dietaryFilter;
      const q = (opts.query ?? searchQuery).trim();

      try {
        let results: RestaurantSummary[] = [];
        if (q) {
          results = await searchPlacesByText(
            placesLib,
            applyDietaryKeyword(q, diet),
            targetCenter,
            rad
          );
        } else {
          const strategy = buildCategorySearchQuery(cat);
          if (strategy.mode === 'nearby' && diet === 'all') {
            results = await searchNearbyPlaces(placesLib, targetCenter, rad, {
              includedPrimaryTypes: strategy.includedPrimaryTypes,
              sortByRating: strategy.sortByRating,
            });
          } else {
            const baseText = strategy.textQuery || 'restaurants';
            results = await searchPlacesByText(
              placesLib,
              applyDietaryKeyword(baseText, diet),
              targetCenter,
              rad
            );
          }
        }
        setRestaurants(results);
        setCompareCache((prev) => {
          const next = { ...prev };
          results.forEach((r) => {
            if (!next[r.id]) next[r.id] = r;
          });
          return next;
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to fetch restaurants from Google Places.';
        setSearchError(msg);
      } finally {
        setSearchLoading(false);
      }
    },
    [placesLib, userLocation, activeCategory, radiusKm, dietaryFilter, searchQuery]
  );

  // Auto-trigger nearby search once user location and Places library are both ready
  useEffect(() => {
    if (placesLib && userLocation && !hasSearched && !searchLoading) {
      void runSearch({ center: userLocation, category: activeCategory });
    }
  }, [placesLib, userLocation, hasSearched, searchLoading, activeCategory, runSearch]);

  // Fetch live Google Places details for saved Place IDs when viewing Saved tab
  useEffect(() => {
    if (activeTab !== 'saved' || !placesLib || savedRecords.length === 0) {
      if (activeTab === 'saved' && savedRecords.length === 0) setSavedDetails([]);
      return;
    }
    let cancelled = false;
    setSavedLoading(true);
    Promise.all(
      savedRecords.slice(0, 12).map(async (rec) => {
        try {
          return await fetchRestaurantFullDetails(placesLib, rec.placeId, userLocation);
        } catch {
          return null;
        }
      })
    )
      .then((items) => {
        if (!cancelled) {
          setSavedDetails(items.filter((i): i is RestaurantDetails => Boolean(i)));
        }
      })
      .finally(() => {
        if (!cancelled) setSavedLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, placesLib, savedRecords, userLocation]);

  async function handleManualLocationSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!manualInput.trim() || !placesLib) return;
    setManualBusy(true);
    setSearchError(null);
    try {
      const resolved = await lookupManualLocation(placesLib, manualInput.trim());
      if (!resolved) {
        setSearchError('Could not find that area. Try a more specific locality or city name.');
        return;
      }
      setUserLocation(resolved.location);
      setLocationLabel(resolved.label);
      setLocationStatus('granted');
      setManualInput('');
      await runSearch({ center: resolved.location, category: activeCategory });
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : 'Unable to resolve location.');
    } finally {
      setManualBusy(false);
    }
  }

  async function openRestaurantDetails(restaurant: RestaurantSummary) {
    setDetailPlaceId(restaurant.id);
    setDetailLoading(true);
    setDetailError(null);
    setDetailData(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (!placesLib) {
      setDetailError('Google Places is still loading. Please try again.');
      setDetailLoading(false);
      return;
    }
    try {
      const full = await fetchRestaurantFullDetails(placesLib, restaurant.id, userLocation);
      setDetailData(full);
      setCompareCache((prev) => ({ ...prev, [full.id]: full }));
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : 'Could not load restaurant details.');
    } finally {
      setDetailLoading(false);
    }
  }

  function handleCategoryClick(cat: CategoryId) {
    setActiveCategory(cat);
    setSearchQuery('');
    setActiveTab('discover');
    setDetailPlaceId(null);
    void runSearch({ category: cat, query: '' });
  }

  async function handleToggleSave(restaurant: RestaurantSummary) {
    if (!user) {
      setAuthNotice(t('signInToSave', lang));
      setTimeout(() => setAuthNotice(null), 4000);
      return;
    }
    const exists = savedRecords.some((r) => r.placeId === restaurant.id);
    if (exists) {
      setSavedRecords((prev) => prev.filter((r) => r.placeId !== restaurant.id));
      await removeSavedRestaurantId(user.uid, restaurant.id);
    } else {
      const next: SavedRestaurantRecord = {
        placeId: restaurant.id,
        note: '',
        savedAt: new Date().toISOString(),
      };
      setSavedRecords((prev) => [next, ...prev]);
      await saveRestaurantId(user.uid, restaurant.id);
    }
  }

  function handleToggleCompare(restaurant: RestaurantSummary | RestaurantDetails) {
    setCompareCache((prev) => ({ ...prev, [restaurant.id]: restaurant }));
    setCompareIds((prev) =>
      prev.includes(restaurant.id)
        ? prev.filter((id) => id !== restaurant.id)
        : prev.length >= 4
          ? prev
          : [...prev, restaurant.id]
    );
  }

  async function handleAddChatMessage(msg: ChatMessageRecord) {
    setChatMessages((prev) => [...prev, msg]);
    if (user) {
      try {
        await saveChatMessage(user.uid, msg.role, msg.text, msg.placeId);
      } catch {
        // Logged by handleFirestoreError
      }
    }
  }

  async function handleSignIn() {
    try {
      await signInWithGoogle();
      setAuthNotice(null);
    } catch {
      setAuthNotice('Sign-in was cancelled or failed. Please try again.');
    }
  }

  async function handleLanguageSwitch(nextLang: Language) {
    onChangeLang(nextLang);
    if (user) {
      try {
        await saveUserPreferences(
          user.uid,
          {
            preferredLanguage: nextLang,
            defaultRadiusKm: radiusKm,
            defaultDietary: dietaryFilter,
          },
          prefsDocExists
        );
        setPrefsDocExists(true);
      } catch {
        // Logged
      }
    }
  }

  const filteredRestaurants = useMemo(() => {
    return restaurants.filter((r) => matchesBudgetFilter(r.priceLevel, budgetFilter, r.priceRange));
  }, [restaurants, budgetFilter]);

  const savedIdsSet = useMemo(() => new Set(savedRecords.map((r) => r.placeId)), [savedRecords]);
  const comparedRestaurants = useMemo(
    () => compareIds.map((id) => compareCache[id]).filter(Boolean),
    [compareIds, compareCache]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAF7] text-stone-900">
      {/* Demo Key quota warning banner (Case A) */}
      {quotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        lang={lang}
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          setDetailPlaceId(null);
        }}
        onOpenCompare={() => setCompareOpen(true)}
        compareCount={compareIds.length}
        onOpenAi={() => setAiOpen(true)}
        user={user}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void signOutUser()}
        onLogoClick={() => {
          setActiveTab('discover');
          setDetailPlaceId(null);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {authNotice && (
        <div className="bg-amber-100 border-b border-amber-200 text-amber-950 px-4 py-2 text-xs text-center font-medium">
          {authNotice}
        </div>
      )}

      <main className="flex-1 pb-24 md:pb-12">
        {detailPlaceId ? (
          <RestaurantDetailPage
            restaurant={detailData}
            loading={detailLoading}
            error={detailError}
            userLocation={userLocation}
            lang={lang}
            isSaved={savedIdsSet.has(detailPlaceId)}
            isCompared={compareIds.includes(detailPlaceId)}
            onBack={() => setDetailPlaceId(null)}
            onToggleSave={(r) => void handleToggleSave(r)}
            onToggleCompare={handleToggleCompare}
            onAskAiAboutRestaurant={(r) => {
              setDetailData(r);
              setAiOpen(true);
            }}
          />
        ) : activeTab === 'saved' ? (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
            <div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-stone-900">
                {t('navSaved', lang)}
              </h1>
              <p className="text-sm text-stone-600 mt-1">
                Live details are fetched directly from Google Places when you open this list.
              </p>
            </div>
            {!user ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-4">
                <p className="text-sm text-stone-700">{t('signInToSave', lang)}</p>
                <button
                  type="button"
                  onClick={() => void handleSignIn()}
                  className="px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 cursor-pointer"
                >
                  {t('signIn', lang)}
                </button>
              </div>
            ) : savedLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-80 rounded-2xl bg-stone-200" />
                ))}
              </div>
            ) : savedDetails.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
                <p className="text-sm text-stone-600">{t('noSavedYet', lang)}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {savedDetails.map((r) => (
                  <RestaurantCard
                    key={r.id}
                    restaurant={r}
                    userLocation={userLocation}
                    lang={lang}
                    isSaved={true}
                    isCompared={compareIds.includes(r.id)}
                    onViewDetails={(p) => void openRestaurantDetails(p)}
                    onToggleSave={(p) => void handleToggleSave(p)}
                    onToggleCompare={handleToggleCompare}
                  />
                ))}
              </div>
            )}
          </section>
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
            {/* Hero Section */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-7 flex flex-col justify-center space-y-5">
                <div className="flex items-center justify-between gap-4 flex-wrap">
                  <p className="text-xs font-semibold tracking-wide text-orange-700">
                    {t('tagline', lang)}
                  </p>
                  {/* Language switcher */}
                  <div
                    role="group"
                    aria-label="Language"
                    className="inline-flex items-center p-1 bg-stone-200/70 rounded-lg"
                  >
                    <button
                      type="button"
                      onClick={() => void handleLanguageSwitch('en')}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        lang === 'en'
                          ? 'bg-white text-stone-900 shadow-sm'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      EN
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleLanguageSwitch('te')}
                      className={`px-3 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        lang === 'te'
                          ? 'bg-white text-stone-900 shadow-sm'
                          : 'text-stone-600 hover:text-stone-900'
                      }`}
                    >
                      తెలుగు
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <h1 className="font-display text-[clamp(2.25rem,4vw,3.5rem)] font-extrabold tracking-tight leading-[1.08] text-stone-900 text-balance">
                    {t('heroTitle', lang)}
                  </h1>
                  <p className="text-base text-stone-600 max-w-xl">
                    {t('heroSubtitle', lang)}
                  </p>
                </div>

                {/* Main PO! AI Search Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!aiHeroInput.trim()) return;
                    setAiInitialPrompt(aiHeroInput.trim());
                    setAiHeroInput('');
                    setAiOpen(true);
                  }}
                  className="flex flex-col sm:flex-row gap-2.5 bg-white p-2 rounded-2xl border border-stone-200 shadow-sm"
                >
                  <div className="flex items-center gap-2.5 flex-1 px-2">
                    <MessageSquare className="w-5 h-5 text-orange-600 shrink-0" />
                    <input
                      type="text"
                      value={aiHeroInput}
                      onChange={(e) => setAiHeroInput(e.target.value)}
                      placeholder={t('aiSearchPlaceholder', lang)}
                      className="w-full py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none bg-transparent"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t('askAi', lang)}
                  </button>
                </form>

                {/* Suggested Questions */}
                <div className="flex flex-wrap gap-2">
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q.en}
                      type="button"
                      onClick={() => {
                        setAiInitialPrompt(q[lang]);
                        setAiOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-stone-200 text-xs font-medium text-stone-700 hover:border-orange-300 hover:bg-amber-50/70 transition-colors cursor-pointer"
                    >
                      {q[lang]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Generated Hero Visual */}
              <div className="lg:col-span-5 rounded-3xl overflow-hidden border border-stone-200 bg-stone-100 min-h-[260px] lg:min-h-[360px]">
                <img
                  src={HERO_IMAGE}
                  alt="Hyderabadi biryani and crisp masala dosa served in warm sunlight"
                  className="w-full h-full object-cover"
                />
              </div>
            </section>

            {/* Location Control Strip */}
            <section
              aria-label="Location controls"
              className="bg-white border border-stone-200 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center gap-4"
            >
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={detectLocation}
                  disabled={locationStatus === 'locating'}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
                >
                  {locationStatus === 'locating' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : locationStatus === 'granted' ? (
                    <RefreshCw className="w-3.5 h-3.5" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5" />
                  )}
                  {locationStatus === 'granted' ? t('refreshLocation', lang) : t('useGps', lang)}
                </button>
                {locationLabel && (
                  <span className="text-xs text-stone-600 font-medium truncate max-w-[180px] tabular-nums">
                    {locationLabel}
                  </span>
                )}
              </div>

              <form
                onSubmit={(e) => void handleManualLocationSubmit(e)}
                className="flex-1 flex items-center gap-2"
              >
                <input
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder={t('manualLocationPlaceholder', lang)}
                  className="flex-1 min-w-0 px-3.5 py-2 rounded-xl bg-stone-100 text-xs text-stone-900 placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="submit"
                  disabled={manualBusy || !manualInput.trim()}
                  className="px-3.5 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-800 hover:bg-stone-50 whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {manualBusy ? 'Finding...' : t('setLocation', lang)}
                </button>
              </form>

              <div className="flex items-center gap-2 shrink-0">
                <label htmlFor="radius-select" className="text-xs font-medium text-stone-500 whitespace-nowrap">
                  {t('radiusLabel', lang)}
                </label>
                <select
                  id="radius-select"
                  value={radiusKm}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    setRadiusKm(next);
                    if (userLocation) void runSearch({ radius: next });
                  }}
                  className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-800 tabular-nums"
                >
                  {RADIUS_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r} km
                    </option>
                  ))}
                </select>
              </div>
            </section>

            {locationStatus === 'denied' && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                {t('locationDeniedMsg', lang)}
              </p>
            )}

            {/* Category Menu */}
            <section aria-label="Restaurant categories" className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                {CATEGORIES.map(({ id, icon: Icon }) => {
                  const active = activeCategory === id && !searchQuery;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleCategoryClick(id)}
                      className={`flex items-center gap-2.5 px-3.5 py-3 rounded-xl border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-orange-600 text-white border-orange-600'
                          : 'bg-white text-stone-800 border-stone-200 hover:border-orange-300 hover:bg-amber-50/50'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-orange-600'}`} />
                      <span className="text-xs font-semibold leading-tight line-clamp-1">
                        {CATEGORY_LABELS[id][lang]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Search, Filter & List/Map Toggle Toolbar */}
            <section className="space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void runSearch({ query: searchQuery });
                  }}
                  className="flex items-center gap-2 flex-1 max-w-xl"
                >
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={t('searchRestaurantsPlaceholder', lang)}
                      className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-200 bg-white text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2.5 rounded-xl bg-stone-900 text-white text-sm font-semibold hover:bg-stone-800 whitespace-nowrap cursor-pointer"
                  >
                    {t('search', lang)}
                  </button>
                </form>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Budget filter"
                    value={budgetFilter}
                    onChange={(e) => setBudgetFilter(e.target.value as BudgetFilter)}
                    className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700"
                  >
                    <option value="any">{t('allBudgets', lang)}</option>
                    <option value="under_100">Under ₹100</option>
                    <option value="100_200">₹100–₹200</option>
                    <option value="200_300">₹200–₹300</option>
                    <option value="300_500">₹300–₹500</option>
                    <option value="above_500">Above ₹500</option>
                  </select>

                  <select
                    aria-label="Dietary filter"
                    value={dietaryFilter}
                    onChange={(e) => {
                      const next = e.target.value as DietaryFilter;
                      setDietaryFilter(next);
                      if (userLocation) void runSearch({ dietary: next });
                    }}
                    className="px-3 py-2 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-stone-700"
                  >
                    <option value="all">{t('allDietary', lang)}</option>
                    <option value="pure_veg">Pure vegetarian</option>
                    <option value="veg_options">Vegetarian options</option>
                    <option value="non_veg">Non-vegetarian</option>
                    <option value="vegan">Vegan options</option>
                    <option value="breakfast">Breakfast</option>
                    <option value="lunch">Lunch</option>
                    <option value="dinner">Dinner</option>
                    <option value="snacks">Snacks</option>
                    <option value="desserts">Desserts</option>
                  </select>

                  <div className="inline-flex items-center p-1 bg-stone-200/70 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        viewMode === 'list' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                      }`}
                    >
                      <List className="w-3.5 h-3.5" />
                      {t('listView', lang)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('map')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        viewMode === 'map' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                      }`}
                    >
                      <MapIcon className="w-3.5 h-3.5" />
                      {t('mapView', lang)}
                    </button>
                  </div>
                </div>
              </div>

              {budgetFilter !== 'any' && (
                <p className="text-[11px] text-stone-500">{t('budgetNote', lang)}</p>
              )}

              {searchError && (
                <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-800">
                  {searchError}
                </div>
              )}

              {searchLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-pulse">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="h-80 rounded-2xl bg-stone-200" />
                  ))}
                </div>
              ) : !userLocation ? (
                <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-3">
                  <MapPin className="w-7 h-7 text-orange-600 mx-auto" />
                  <h2 className="font-display text-lg font-bold text-stone-900">
                    {t('chooseLocationTitle', lang)}
                  </h2>
                  <p className="text-sm text-stone-600 max-w-md mx-auto">
                    {t('chooseLocationSubtitle', lang)}
                  </p>
                  <button
                    type="button"
                    onClick={detectLocation}
                    className="px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 cursor-pointer"
                  >
                    {t('useGps', lang)}
                  </button>
                </div>
              ) : filteredRestaurants.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center">
                  <p className="text-sm text-stone-600">{t('noRestaurantsFound', lang)}</p>
                </div>
              ) : viewMode === 'map' ? (
                <RestaurantMapView
                  restaurants={filteredRestaurants}
                  userLocation={userLocation}
                  lang={lang}
                  onViewDetails={(r) => void openRestaurantDetails(r)}
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {filteredRestaurants.map((r) => (
                    <RestaurantCard
                      key={r.id}
                      restaurant={r}
                      userLocation={userLocation}
                      lang={lang}
                      isSaved={savedIdsSet.has(r.id)}
                      isCompared={compareIds.includes(r.id)}
                      onViewDetails={(p) => void openRestaurantDetails(p)}
                      onToggleSave={(p) => void handleToggleSave(p)}
                      onToggleCompare={handleToggleCompare}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Floating PO! AI button on desktop & tablet */}
      {!aiOpen && (
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          aria-label="Open PO! AI Assistant"
          className="hidden md:inline-flex items-center gap-2 fixed bottom-6 right-6 z-30 px-5 py-3 rounded-full bg-orange-600 text-white text-sm font-semibold shadow-lg hover:bg-orange-700 transition-transform hover:-translate-y-0.5 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>PO! AI</span>
        </button>
      )}

      <footer className="border-t border-stone-200 bg-white/70 py-6 px-4 text-center text-xs text-stone-500">
        <p>
          TINESI PO! · Powered by Google Maps Platform &amp; Gemini ·{' '}
          <a
            href="https://cloud.google.com/maps-platform/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="underline hover:text-stone-700"
          >
            Google Maps Terms
          </a>
        </p>
      </footer>

      <CompareDrawer
        open={compareOpen}
        onClose={() => setCompareOpen(false)}
        restaurants={comparedRestaurants}
        lang={lang}
        onRemove={(id) => setCompareIds((prev) => prev.filter((x) => x !== id))}
        onClear={() => setCompareIds([])}
      />

      <AiChatDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        lang={lang}
        placesLib={placesLib}
        userLocation={userLocation}
        userLocationLabel={locationLabel}
        selectedRestaurant={detailData}
        knownRestaurants={restaurants}
        messages={chatMessages}
        onAddMessage={(msg) => void handleAddChatMessage(msg)}
        onRestaurantsFound={(found) => {
          setRestaurants(found);
          setHasSearched(true);
          setCompareCache((prev) => {
            const next = { ...prev };
            found.forEach((p) => {
              if (!next[p.id]) next[p.id] = p;
            });
            return next;
          });
        }}
        onSelectRestaurant={(r) => void openRestaurantDetails(r)}
        initialPrompt={aiInitialPrompt}
        onConsumeInitialPrompt={() => setAiInitialPrompt(null)}
      />
    </div>
  );
}

export default function App() {
  const [lang, setLang] = useState<Language>('en');
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const handler = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handler);
    return () => window.removeEventListener('gmp-quota-exceeded', handler);
  }, []);

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';

  return (
    <ErrorBoundary>
      <APIProvider apiKey={mapsApiKey} language="en" region="IN">
        <TinesiPoWorkspace lang={lang} onChangeLang={setLang} quotaExceeded={quotaExceeded} />
      </APIProvider>
    </ErrorBoundary>
  );
}
