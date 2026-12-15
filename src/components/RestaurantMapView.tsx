import { useState } from 'react';
import { Map as GoogleMap, AdvancedMarker, InfoWindow, Pin } from '@vis.gl/react-google-maps';
import { Star } from 'lucide-react';
import type { Language, LatLng, RestaurantSummary } from '../types';
import { buildDirectionsUrl, formatDistance } from '../utils/restaurantUtils';
import { t } from '../utils/translations';

interface RestaurantMapViewProps {
  restaurants: RestaurantSummary[];
  userLocation: LatLng;
  lang: Language;
  onViewDetails: (restaurant: RestaurantSummary) => void;
}

export function RestaurantMapView({
  restaurants,
  userLocation,
  lang,
  onViewDetails,
}: RestaurantMapViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = restaurants.find((r) => r.id === selectedId) || null;

  return (
    <div className="w-full h-[520px] rounded-2xl overflow-hidden border border-stone-200 bg-stone-100">
      <GoogleMap
        defaultCenter={userLocation}
        center={userLocation}
        defaultZoom={13}
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        gestureHandling="greedy"
        disableDefaultUI={false}
        style={{ width: '100%', height: '100%' }}
      >
        {/* User location marker */}
        <AdvancedMarker position={userLocation} title="Your location">
          <Pin background="#1c1917" glyphColor="#ffffff" borderColor="#ffffff" />
        </AdvancedMarker>

        {/* Restaurant markers */}
        {restaurants.map((restaurant) => {
          if (!restaurant.location) return null;
          return (
            <AdvancedMarker
              key={restaurant.id}
              position={restaurant.location}
              title={restaurant.displayName}
              onClick={() => setSelectedId(restaurant.id)}
            >
              <Pin
                background={selectedId === restaurant.id ? '#dc2626' : '#ea580c'}
                glyphColor="#ffffff"
                borderColor="#ffffff"
              />
            </AdvancedMarker>
          );
        })}

        {selected && selected.location && (
          <InfoWindow
            position={selected.location}
            onCloseClick={() => setSelectedId(null)}
          >
            <div className="p-1 max-w-[240px] space-y-1.5 text-stone-900">
              <p className="font-display text-sm font-bold leading-snug">
                {selected.displayName}
              </p>
              <p className="text-xs text-stone-600 flex items-center gap-1.5 tabular-nums">
                {typeof selected.rating === 'number' && (
                  <span className="inline-flex items-center gap-0.5 font-semibold">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-500" />
                    {selected.rating.toFixed(1)}
                  </span>
                )}
                {typeof selected.distanceKm === 'number' && (
                  <>
                    <span>·</span>
                    <span>{formatDistance(selected.distanceKm)}</span>
                  </>
                )}
              </p>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onViewDetails(selected)}
                  className="px-2.5 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 cursor-pointer"
                >
                  {t('viewDetails', lang)}
                </button>
                <a
                  href={buildDirectionsUrl({
                    destinationPlaceId: selected.id,
                    destinationLocation: selected.location,
                    originLocation: userLocation,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1.5 rounded-lg border border-stone-200 text-stone-700 text-xs font-semibold hover:bg-stone-50"
                >
                  {t('getDirections', lang)}
                </a>
              </div>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
}
