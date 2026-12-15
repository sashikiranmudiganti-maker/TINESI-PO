import { useEffect, useRef, useState } from 'react';
import {
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  Bookmark,
  Clock,
  ExternalLink,
  Globe,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Scale,
  Star,
  Utensils,
  X,
} from 'lucide-react';
import type {
  Language,
  LatLng,
  MenuResponse,
  RestaurantDetails,
  RestaurantSummary,
} from '../types';
import {
  buildDirectionsUrl,
  formatDistance,
  formatPriceDisplay,
} from '../utils/restaurantUtils';
import { t } from '../utils/translations';

interface RouteOverlayProps {
  origin: LatLng;
  destination: LatLng;
  onRouteInfo: (info: { distanceText?: string; durationText?: string } | null) => void;
}

function RoutePolylineLayer({ origin, destination, onRouteInfo }: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastKeyRef = useRef<string>('');
  const onRouteInfoRef = useRef(onRouteInfo);
  onRouteInfoRef.current = onRouteInfo;

  const originKey = `${origin.lat.toFixed(4)},${origin.lng.toFixed(4)}`;
  const destKey = `${destination.lat.toFixed(4)},${destination.lng.toFixed(4)}`;
  const requestKey = `${originKey}->${destKey}`;

  useEffect(() => {
    if (!map || !routesLib) return;
    if (lastKeyRef.current === requestKey) return;
    let cancelled = false;

    (async () => {
      try {
        const result = await routesLib.Route.computeRoutes({
          origin,
          destination,
          travelMode: 'DRIVING' as google.maps.TravelMode,
          fields: ['path', 'distanceMeters', 'durationMillis'],
        });
        if (cancelled) return;
        lastKeyRef.current = requestKey;

        // Clear previous polylines
        polylinesRef.current.forEach((p) => p.setMap(null));
        polylinesRef.current = [];

        const route = result.routes?.[0];
        if (!route) {
          onRouteInfoRef.current(null);
          return;
        }
        const created = route.createPolylines({
          polylineOptions: {
            strokeColor: '#ea580c',
            strokeOpacity: 0.9,
            strokeWeight: 5,
          },
        });
        created.forEach((p) => p.setMap(map));
        polylinesRef.current = created;

        const distKm =
          typeof route.distanceMeters === 'number'
            ? `${(route.distanceMeters / 1000).toFixed(1)} km`
            : undefined;
        const mins =
          typeof route.durationMillis === 'number'
            ? `${Math.max(1, Math.round(route.durationMillis / 60000))} min`
            : undefined;
        onRouteInfoRef.current({ distanceText: distKm, durationText: mins });
      } catch {
        if (!cancelled) {
          lastKeyRef.current = requestKey;
          onRouteInfoRef.current(null);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [map, routesLib, requestKey, origin, destination]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

interface RestaurantDetailPageProps {
  restaurant: RestaurantDetails | null;
  loading: boolean;
  error: string | null;
  userLocation: LatLng | null;
  lang: Language;
  isSaved: boolean;
  isCompared: boolean;
  onBack: () => void;
  onToggleSave: (restaurant: RestaurantSummary) => void;
  onToggleCompare: (restaurant: RestaurantSummary) => void;
  onAskAiAboutRestaurant: (restaurant: RestaurantDetails) => void;
}

function buildAmenityItems(a: RestaurantDetails['amenities']): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  const pushBool = (label: string, v: boolean | undefined) => {
    if (v === true) out.push({ label, value: 'Available' });
    else if (v === false) out.push({ label, value: 'Not available' });
  };
  pushBool('Dine-in', a.dineIn);
  pushBool('Takeout', a.takeout);
  pushBool('Delivery', a.delivery);
  pushBool('Outdoor seating', a.outdoorSeating);
  pushBool('Vegetarian food', a.servesVegetarianFood);
  pushBool('Breakfast', a.servesBreakfast);
  pushBool('Lunch', a.servesLunch);
  pushBool('Dinner', a.servesDinner);
  pushBool('Desserts', a.servesDessert);
  pushBool('Coffee', a.servesCoffee);
  pushBool('Good for groups', a.goodForGroups);
  pushBool('Good for children', a.goodForChildren);
  pushBool('Reservations', a.reservable);
  pushBool('Restroom', a.restroom);
  pushBool('Credit cards', a.acceptsCreditCards);
  pushBool('Debit cards', a.acceptsDebitCards);
  pushBool('Cash only', a.acceptsCashOnly);
  pushBool('Contactless / NFC', a.acceptsNfc);
  pushBool('Free parking lot', a.freeParkingLot);
  pushBool('Paid parking lot', a.paidParkingLot);
  pushBool('Valet parking', a.valetParking);
  pushBool('Street parking', a.streetParking);
  pushBool('Wheelchair entrance', a.wheelchairAccessibleEntrance);
  pushBool('Wheelchair seating', a.wheelchairAccessibleSeating);
  pushBool('Wheelchair restroom', a.wheelchairAccessibleRestroom);
  pushBool('Wheelchair parking', a.wheelchairAccessibleParking);
  return out;
}

export function RestaurantDetailPage({
  restaurant,
  loading,
  error,
  userLocation,
  lang,
  isSaved,
  isCompared,
  onBack,
  onToggleSave,
  onToggleCompare,
  onAskAiAboutRestaurant,
}: RestaurantDetailPageProps) {
  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ distanceText?: string; durationText?: string } | null>(null);

  useEffect(() => {
    if (!restaurant?.id) {
      setMenu(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/menu/${encodeURIComponent(restaurant.id)}`)
      .then((res) => res.json())
      .then((data: MenuResponse) => {
        if (!cancelled) setMenu(data);
      })
      .catch(() => {
        if (!cancelled) {
          setMenu({ available: false, message: t('menuUnavailable', lang) });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [restaurant?.id, lang]);

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-pulse">
        <div className="h-8 w-44 bg-stone-200 rounded-lg" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="md:col-span-2 h-80 bg-stone-200 rounded-2xl" />
          <div className="grid grid-rows-2 gap-3">
            <div className="bg-stone-200 rounded-2xl" />
            <div className="bg-stone-200 rounded-2xl" />
          </div>
        </div>
        <div className="h-10 w-80 bg-stone-200 rounded-lg" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="h-36 bg-stone-200 rounded-2xl" />
            <div className="h-48 bg-stone-200 rounded-2xl" />
          </div>
          <div className="h-72 bg-stone-200 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (error || !restaurant) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-base text-stone-700 font-medium">
          {error || 'Restaurant details could not be loaded.'}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t('backToResults', lang)}
        </button>
      </div>
    );
  }

  const priceLabel = formatPriceDisplay(restaurant.priceRange, restaurant.priceLevel);
  const directionsUrl =
    restaurant.googleMapsLinks?.directionsUri ||
    buildDirectionsUrl({
      destinationPlaceId: restaurant.id,
      destinationName: restaurant.displayName,
      destinationLocation: restaurant.location,
      originLocation: userLocation,
    });
  const amenityItems = buildAmenityItems(restaurant.amenities);
  const photos = restaurant.photos || [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 space-y-8">
      {/* Back navigation */}
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-stone-600 hover:text-stone-900 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        {t('backToResults', lang)}
      </button>

      {/* 1. Large photo gallery */}
      {photos.length > 0 ? (
        <section aria-label="Restaurant photos" className="space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => setLightboxIdx(0)}
              className="md:col-span-2 md:row-span-2 h-72 md:h-96 bg-stone-100 overflow-hidden cursor-pointer"
            >
              <img
                src={photos[0].url}
                alt={`${restaurant.displayName} photo 1`}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
              />
            </button>
            {photos.slice(1, 5).map((ph, idx) => (
              <button
                key={ph.url}
                type="button"
                onClick={() => setLightboxIdx(idx + 1)}
                className="hidden md:block h-[186px] bg-stone-100 overflow-hidden cursor-pointer"
              >
                <img
                  src={ph.url}
                  alt={`${restaurant.displayName} photo ${idx + 2}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover hover:scale-[1.02] transition-transform duration-300"
                />
              </button>
            ))}
          </div>
          {photos[0].attributions?.length > 0 && (
            <p className="text-[11px] text-stone-500">
              Photos via Google Places ·{' '}
              {photos[0].attributions.map((a, i) => (
                <span key={i}>
                  {a.uri ? (
                    <a
                      href={a.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline hover:text-stone-700"
                    >
                      {a.displayName || 'Contributor'}
                    </a>
                  ) : (
                    a.displayName || 'Contributor'
                  )}
                  {i < photos[0].attributions.length - 1 ? ', ' : ''}
                </span>
              ))}
            </p>
          )}
        </section>
      ) : (
        <div className="h-56 rounded-2xl bg-gradient-to-br from-amber-50 via-orange-50 to-stone-100 border border-stone-200 flex flex-col items-center justify-center gap-2">
          <Utensils className="w-8 h-8 text-orange-500/70" />
          <span className="text-sm text-stone-500">No photos available from Google Places</span>
        </div>
      )}

      {/* 2–7. Primary Header & Action Buttons */}
      <section className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 border-b border-stone-200 pb-6">
        <div className="space-y-2.5 max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-stone-900 text-balance">
            {restaurant.displayName}
          </h1>
          <p className="text-sm text-stone-600 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
            {typeof restaurant.rating === 'number' && (
              <span className="inline-flex items-center gap-1 font-bold text-stone-900">
                <Star className="w-4 h-4 fill-amber-400 text-amber-500" />
                {restaurant.rating.toFixed(1)}
                {typeof restaurant.userRatingCount === 'number' && (
                  <span className="font-normal text-stone-500">
                    ({restaurant.userRatingCount.toLocaleString()} Google ratings)
                  </span>
                )}
              </span>
            )}
            {restaurant.primaryTypeDisplayName && (
              <>
                <span aria-hidden="true">·</span>
                <span>{restaurant.primaryTypeDisplayName}</span>
              </>
            )}
            {priceLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-stone-800">{priceLabel}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            {restaurant.isOpenNow === true ? (
              <span className="font-semibold text-emerald-700">{t('openNow', lang)}</span>
            ) : restaurant.isOpenNow === false ? (
              <span className="font-semibold text-red-700">{t('closedNow', lang)}</span>
            ) : (
              <span>{t('hoursUnavailable', lang)}</span>
            )}
          </p>
          {restaurant.formattedAddress && (
            <p className="text-sm text-stone-600 flex items-start gap-2">
              <MapPin className="w-4 h-4 text-orange-600 mt-0.5 shrink-0" />
              <span>{restaurant.formattedAddress}</span>
            </p>
          )}
          <p className="text-xs text-stone-400 tabular-nums">
            Place ID: {restaurant.id}
            {typeof restaurant.distanceKm === 'number' ? ` · ${formatDistance(restaurant.distanceKm)}` : ''}
            {restaurant.businessStatus ? ` · ${restaurant.businessStatus}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors"
          >
            <Navigation className="w-4 h-4" />
            {t('getDirections', lang)}
          </a>
          {restaurant.nationalPhoneNumber && (
            <a
              href={`tel:${restaurant.internationalPhoneNumber || restaurant.nationalPhoneNumber}`}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-stone-800 text-sm font-semibold hover:bg-stone-50 transition-colors"
            >
              <Phone className="w-4 h-4" />
              {t('call', lang)}
            </a>
          )}
          {restaurant.websiteURI && (
            <a
              href={restaurant.websiteURI}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-stone-200 bg-white text-stone-800 text-sm font-semibold hover:bg-stone-50 transition-colors"
            >
              <Globe className="w-4 h-4" />
              {t('website', lang)}
            </a>
          )}
          <button
            type="button"
            onClick={() => onToggleSave(restaurant)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              isSaved
                ? 'border-amber-300 bg-amber-100 text-orange-800'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            {isSaved ? t('saved', lang) : t('save', lang)}
          </button>
          <button
            type="button"
            onClick={() => onToggleCompare(restaurant)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              isCompared
                ? 'border-orange-600 bg-orange-600 text-white'
                : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            <Scale className="w-4 h-4" />
            {t('compare', lang)}
          </button>
        </div>
      </section>

      {/* Main 2-column detail content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 space-y-8">
          {/* 8. About this restaurant */}
          {restaurant.editorialSummary && (
            <section className="space-y-2">
              <h2 className="font-display text-xl font-bold text-stone-900">
                {t('aboutSection', lang)}
              </h2>
              <p className="text-sm leading-relaxed text-stone-700">
                {restaurant.editorialSummary}
              </p>
            </section>
          )}

          {/* 9. Available Menu */}
          <section className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-xl font-bold text-stone-900">
              {t('menuSection', lang)}
            </h2>
            {menu?.available && menu.items && menu.items.length > 0 ? (
              <div className="divide-y divide-stone-100">
                {menu.items.map((item, idx) => (
                  <div key={idx} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                    <span className="font-medium text-stone-900">{item.name}</span>
                    <span className="text-stone-600 tabular-nums">{item.price || '—'}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-sm text-stone-600 space-y-2">
                {restaurant.priceRange?.label && (
                  <p className="font-semibold text-stone-900 tabular-nums">
                    Typical price per person (via Google Places): {restaurant.priceRange.label}
                  </p>
                )}
                <p>{t('menuUnavailable', lang)}</p>
                {restaurant.websiteURI && (
                  <a
                    href={restaurant.websiteURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-orange-600 font-semibold hover:underline"
                  >
                    Visit official website for menu
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
            )}
          </section>

          {/* 10. Customer Reviews */}
          {restaurant.reviews && restaurant.reviews.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <h2 className="font-display text-xl font-bold text-stone-900">
                  {t('reviewsSection', lang)}
                </h2>
                {(restaurant.googleMapsLinks?.reviewsUri || restaurant.googleMapsURI) && (
                  <a
                    href={restaurant.googleMapsLinks?.reviewsUri || restaurant.googleMapsURI}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:underline"
                  >
                    {t('readReviewsOnMaps', lang)}
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>
              <p className="text-xs text-stone-500">
                Showing a selection of reviews provided by Google Places.
              </p>
              <div className="space-y-3">
                {restaurant.reviews.map((rev, idx) => (
                  <article
                    key={idx}
                    className="bg-white border border-stone-200 rounded-2xl p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-stone-900">
                        {rev.authorUri ? (
                          <a
                            href={rev.authorUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:underline"
                          >
                            {rev.authorName || 'Google reviewer'}
                          </a>
                        ) : (
                          rev.authorName || 'Google reviewer'
                        )}
                      </span>
                      <span className="text-stone-500 tabular-nums flex items-center gap-1.5">
                        {typeof rev.rating === 'number' && (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-stone-800">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                            {rev.rating.toFixed(1)}
                          </span>
                        )}
                        {rev.relativePublishTimeDescription && (
                          <>
                            <span>·</span>
                            <span>{rev.relativePublishTimeDescription}</span>
                          </>
                        )}
                      </span>
                    </div>
                    {rev.text && (
                      <p className="text-sm text-stone-700 leading-relaxed">{rev.text}</p>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* 13. Amenities */}
          {amenityItems.length > 0 && (
            <section className="space-y-3">
              <h2 className="font-display text-xl font-bold text-stone-900">
                {t('amenitiesSection', lang)}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2 bg-white border border-stone-200 rounded-2xl p-5">
                {amenityItems.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between py-1.5 border-b border-stone-100 last:border-b-0 text-sm"
                  >
                    <span className="text-stone-700">{item.label}</span>
                    <span
                      className={`text-xs font-semibold ${
                        item.value === 'Available' ? 'text-emerald-700' : 'text-stone-400'
                      }`}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right sticky column: Opening Hours, Location Map, Ask PO! AI */}
        <aside className="space-y-6 lg:sticky lg:top-24">
          {/* 14. Ask PO! AI about this restaurant */}
          <div className="bg-amber-50 border border-amber-200/80 rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-stone-900">
              PO! AI Assistant
            </h3>
            <p className="text-xs text-stone-700 leading-relaxed">
              Ask about hours, contact details, reviews, veg availability, or compare{' '}
              <span className="font-semibold">{restaurant.displayName}</span> in English or Telugu.
            </p>
            <button
              type="button"
              onClick={() => onAskAiAboutRestaurant(restaurant)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" />
              {t('askAboutRestaurant', lang)}
            </button>
          </div>

          {/* 11. Opening hours */}
          {restaurant.weekdayDescriptions && restaurant.weekdayDescriptions.length > 0 && (
            <section className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-base font-bold text-stone-900 flex items-center gap-2">
                <Clock className="w-4 h-4 text-orange-600" />
                {t('hoursSection', lang)}
              </h2>
              <ul className="space-y-1.5 text-xs text-stone-700 tabular-nums">
                {restaurant.weekdayDescriptions.map((line, i) => (
                  <li key={i} className="leading-relaxed">
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* 12. Location Map & Contact */}
          <section className="bg-white border border-stone-200 rounded-2xl overflow-hidden">
            {restaurant.location && (
              <div className="h-60 w-full bg-stone-100">
                <GoogleMap
                  defaultCenter={restaurant.location}
                  defaultZoom={15}
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  gestureHandling="cooperative"
                  disableDefaultUI={true}
                  style={{ width: '100%', height: '100%' }}
                >
                  <AdvancedMarker position={restaurant.location} title={restaurant.displayName}>
                    <Pin background="#dc2626" glyphColor="#ffffff" borderColor="#ffffff" />
                  </AdvancedMarker>
                  {userLocation && (
                    <>
                      <AdvancedMarker position={userLocation} title="Your location">
                        <Pin background="#1c1917" glyphColor="#ffffff" borderColor="#ffffff" />
                      </AdvancedMarker>
                      <RoutePolylineLayer
                        origin={userLocation}
                        destination={restaurant.location}
                        onRouteInfo={setRouteInfo}
                      />
                    </>
                  )}
                </GoogleMap>
              </div>
            )}
            <div className="p-5 space-y-3 text-xs text-stone-700">
              <h2 className="font-display text-base font-bold text-stone-900">
                {t('locationSection', lang)}
              </h2>
              {routeInfo && (routeInfo.distanceText || routeInfo.durationText) && (
                <p className="font-semibold text-orange-700 tabular-nums">
                  Drive route: {routeInfo.distanceText}
                  {routeInfo.durationText ? ` · ${routeInfo.durationText}` : ''}
                </p>
              )}
              {restaurant.formattedAddress && <p>{restaurant.formattedAddress}</p>}
              {restaurant.location && (
                <p className="text-stone-400 tabular-nums">
                  {restaurant.location.lat.toFixed(5)}, {restaurant.location.lng.toFixed(5)}
                </p>
              )}
              {restaurant.nationalPhoneNumber && (
                <p>
                  <a
                    href={`tel:${restaurant.internationalPhoneNumber || restaurant.nationalPhoneNumber}`}
                    className="font-semibold text-stone-900 hover:underline tabular-nums"
                  >
                    {restaurant.nationalPhoneNumber}
                  </a>
                </p>
              )}
              {restaurant.googleMapsURI && (
                <a
                  href={restaurant.googleMapsURI}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-orange-600 font-semibold hover:underline"
                >
                  Open in Google Maps
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          </section>
        </aside>
      </div>

      {/* Lightbox modal */}
      {lightboxIdx !== null && photos[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Photo gallery viewer"
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            aria-label="Close photo viewer"
            onClick={() => setLightboxIdx(null)}
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/10 text-white flex items-center justify-center hover:bg-white/20 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={photos[lightboxIdx].url}
            alt={`${restaurant.displayName} photo ${lightboxIdx + 1}`}
            referrerPolicy="no-referrer"
            className="max-h-[85vh] max-w-[90vw] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
