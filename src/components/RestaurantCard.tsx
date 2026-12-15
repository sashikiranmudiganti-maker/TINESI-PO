import { useState } from 'react';
import { Bookmark, Navigation, Scale, Star, Utensils } from 'lucide-react';
import type { Language, LatLng, RestaurantSummary } from '../types';
import { buildDirectionsUrl, formatDistance, formatPriceDisplay } from '../utils/restaurantUtils';
import { t } from '../utils/translations';

interface RestaurantCardProps {
  restaurant: RestaurantSummary;
  userLocation: LatLng | null;
  lang: Language;
  isSaved: boolean;
  isCompared: boolean;
  onViewDetails: (restaurant: RestaurantSummary) => void;
  onToggleSave: (restaurant: RestaurantSummary) => void;
  onToggleCompare: (restaurant: RestaurantSummary) => void;
}

export function RestaurantCard({
  restaurant,
  userLocation,
  lang,
  isSaved,
  isCompared,
  onViewDetails,
  onToggleSave,
  onToggleCompare,
}: RestaurantCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const priceLabel = formatPriceDisplay(restaurant.priceRange, restaurant.priceLevel);
  const directionsUrl = buildDirectionsUrl({
    destinationPlaceId: restaurant.id,
    destinationName: restaurant.displayName,
    destinationLocation: restaurant.location,
    originLocation: userLocation,
  });

  return (
    <article className="group bg-white rounded-2xl border border-stone-200/80 overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* Image area with Zero-Broken-Image fallback */}
      <button
        type="button"
        onClick={() => onViewDetails(restaurant)}
        className="relative aspect-[16/10] w-full bg-stone-100 overflow-hidden text-left cursor-pointer"
        aria-label={`${t('viewDetails', lang)} - ${restaurant.displayName}`}
      >
        {restaurant.photoUrl && !imgFailed ? (
          <img
            src={restaurant.photoUrl}
            alt={restaurant.displayName}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-amber-50 via-orange-50 to-stone-100 flex flex-col items-center justify-center gap-2 p-4 text-center">
            <Utensils className="w-7 h-7 text-orange-500/70" />
            <span className="text-xs font-medium text-stone-500 line-clamp-1">
              {restaurant.displayName}
            </span>
          </div>
        )}
      </button>

      {/* Body with clean unboxed metadata */}
      <div className="p-4 flex flex-col flex-1 gap-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-stone-900 leading-snug line-clamp-1">
              {restaurant.displayName}
            </h3>
            <p className="text-xs text-stone-500 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
              {typeof restaurant.rating === 'number' ? (
                <span className="inline-flex items-center gap-1 font-semibold text-stone-800">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  {restaurant.rating.toFixed(1)}
                  {typeof restaurant.userRatingCount === 'number' && (
                    <span className="font-normal text-stone-500">
                      ({restaurant.userRatingCount.toLocaleString()})
                    </span>
                  )}
                </span>
              ) : (
                <span>No rating</span>
              )}
              {priceLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-stone-700">{priceLabel}</span>
                </>
              )}
              {typeof restaurant.distanceKm === 'number' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatDistance(restaurant.distanceKm)}</span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onToggleSave(restaurant)}
              aria-label={isSaved ? `Remove ${restaurant.displayName} from saved` : `Save ${restaurant.displayName}`}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                isSaved
                  ? 'bg-amber-100 text-orange-700'
                  : 'text-stone-400 hover:bg-stone-100 hover:text-stone-700'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => onToggleCompare(restaurant)}
              aria-label={isCompared ? `Remove ${restaurant.displayName} from compare` : `Compare ${restaurant.displayName}`}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                isCompared
                  ? 'bg-orange-600 text-white'
                  : 'text-stone-400 hover:bg-stone-100 hover:text-stone-700'
              }`}
            >
              <Scale className="w-4 h-4" />
            </button>
          </div>
        </div>

        <p className="text-xs text-stone-500 flex items-center gap-1.5">
          {restaurant.isOpenNow === true ? (
            <span className="font-semibold text-emerald-700">{t('openNow', lang)}</span>
          ) : restaurant.isOpenNow === false ? (
            <span className="font-semibold text-red-700">{t('closedNow', lang)}</span>
          ) : (
            <span>{t('hoursUnavailable', lang)}</span>
          )}
          {restaurant.primaryTypeDisplayName && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{restaurant.primaryTypeDisplayName}</span>
            </>
          )}
        </p>

        {restaurant.formattedAddress && (
          <p className="text-xs text-stone-500 line-clamp-2 leading-relaxed">
            {restaurant.formattedAddress}
          </p>
        )}

        <div className="mt-auto pt-3 border-t border-stone-100 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onViewDetails(restaurant)}
            className="flex-1 px-3 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 transition-colors whitespace-nowrap cursor-pointer"
          >
            {t('viewDetails', lang)}
          </button>
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-stone-200 text-stone-700 text-xs font-semibold hover:bg-stone-50 transition-colors whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5" />
            {t('getDirections', lang)}
          </a>
        </div>
      </div>
    </article>
  );
}
