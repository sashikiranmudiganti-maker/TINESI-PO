import type {
  BudgetFilter,
  CategoryId,
  DietaryFilter,
  LatLng,
  PriceRangeInfo,
  RestaurantDetails,
  RestaurantSummary,
} from '../types';

export function calculateDistanceKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinDLng * sinDLng;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)) * 100) / 100;
}

export function formatDistance(km: number | null | undefined): string {
  if (typeof km !== 'number' || Number.isNaN(km)) return 'Distance unavailable';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export function formatPriceLevel(priceLevel?: string | null): string | null {
  if (!priceLevel) return null;
  switch (priceLevel) {
    case 'FREE':
    case 'PRICE_LEVEL_FREE':
      return 'Free';
    case 'INEXPENSIVE':
    case 'PRICE_LEVEL_INEXPENSIVE':
      return '₹';
    case 'MODERATE':
    case 'PRICE_LEVEL_MODERATE':
      return '₹₹';
    case 'EXPENSIVE':
    case 'PRICE_LEVEL_EXPENSIVE':
      return '₹₹₹';
    case 'VERY_EXPENSIVE':
    case 'PRICE_LEVEL_VERY_EXPENSIVE':
      return '₹₹₹₹';
    default:
      return null;
  }
}

export function priceLevelRank(priceLevel?: string | null): number | null {
  if (!priceLevel) return null;
  switch (priceLevel) {
    case 'FREE':
    case 'PRICE_LEVEL_FREE':
      return 0;
    case 'INEXPENSIVE':
    case 'PRICE_LEVEL_INEXPENSIVE':
      return 1;
    case 'MODERATE':
    case 'PRICE_LEVEL_MODERATE':
      return 2;
    case 'EXPENSIVE':
    case 'PRICE_LEVEL_EXPENSIVE':
      return 3;
    case 'VERY_EXPENSIVE':
    case 'PRICE_LEVEL_VERY_EXPENSIVE':
      return 4;
    default:
      return null;
  }
}

export function formatPriceDisplay(
  priceRange?: PriceRangeInfo | null,
  priceLevel?: string | null
): string | null {
  if (priceRange?.label) return priceRange.label;
  return formatPriceLevel(priceLevel);
}

export function matchesBudgetFilter(
  priceLevel: string | null | undefined,
  budget: BudgetFilter,
  priceRange?: PriceRangeInfo | null
): boolean {
  if (budget === 'any') return true;

  // Prefer actual Google Places priceRange (when INR) before falling back to priceLevel
  if (priceRange && priceRange.currencyCode === 'INR') {
    const start = priceRange.startPrice;
    const end = priceRange.endPrice ?? start;
    switch (budget) {
      case 'under_100':
        return start <= 100;
      case '100_200':
        return start <= 200 && end >= 100;
      case '200_300':
        return start <= 300 && end >= 200;
      case '300_500':
        return start <= 500 && end >= 300;
      case 'above_500':
        return end >= 500;
      default:
        return true;
    }
  }

  const rank = priceLevelRank(priceLevel);
  // Do NOT guess missing price levels; exclude only if explicitly outside selected tier
  if (rank === null) return false;
  switch (budget) {
    case 'under_100':
    case '100_200':
      return rank <= 1;
    case '200_300':
      return rank <= 2;
    case '300_500':
      return rank >= 2 && rank <= 3;
    case 'above_500':
      return rank >= 3;
    default:
      return true;
  }
}

export function buildCategorySearchQuery(category: CategoryId): {
  mode: 'nearby' | 'text';
  textQuery?: string;
  includedPrimaryTypes?: string[];
  sortByRating?: boolean;
} {
  switch (category) {
    case 'nearby':
      return { mode: 'nearby', includedPrimaryTypes: ['restaurant'] };
    case 'best_rated':
      return { mode: 'nearby', includedPrimaryTypes: ['restaurant'], sortByRating: true };
    case 'budget':
      return { mode: 'text', textQuery: 'budget friendly affordable restaurants' };
    case 'biryani':
      return { mode: 'text', textQuery: 'biryani restaurant' };
    case 'south_indian':
      return { mode: 'text', textQuery: 'south indian restaurant dosa idli' };
    case 'north_indian':
      return { mode: 'text', textQuery: 'north indian restaurant' };
    case 'chinese':
      return { mode: 'text', textQuery: 'chinese restaurant' };
    case 'fast_food':
      return { mode: 'text', textQuery: 'fast food restaurant' };
    case 'cafes':
      return { mode: 'text', textQuery: 'cafe coffee' };
    case 'vegetarian':
      return { mode: 'text', textQuery: 'vegetarian restaurant' };
    case 'non_vegetarian':
      return { mode: 'text', textQuery: 'non vegetarian grill chicken mutton restaurant' };
    case 'desserts':
      return { mode: 'text', textQuery: 'desserts bakery ice cream' };
    default:
      return { mode: 'nearby', includedPrimaryTypes: ['restaurant'] };
  }
}

export function applyDietaryKeyword(baseQuery: string, dietary: DietaryFilter): string {
  switch (dietary) {
    case 'pure_veg':
      return `pure vegetarian ${baseQuery}`.trim();
    case 'veg_options':
      return `vegetarian options ${baseQuery}`.trim();
    case 'non_veg':
      return `non vegetarian ${baseQuery}`.trim();
    case 'vegan':
      return `vegan ${baseQuery}`.trim();
    case 'breakfast':
      return `breakfast ${baseQuery}`.trim();
    case 'lunch':
      return `lunch ${baseQuery}`.trim();
    case 'dinner':
      return `dinner ${baseQuery}`.trim();
    case 'snacks':
      return `snacks ${baseQuery}`.trim();
    case 'desserts':
      return `desserts ${baseQuery}`.trim();
    default:
      return baseQuery;
  }
}

export function buildDirectionsUrl(params: {
  destinationPlaceId?: string;
  destinationName?: string;
  destinationLocation?: LatLng;
  originLocation?: LatLng | null;
}): string {
  const sp = new URLSearchParams({ api: '1' });
  if (params.destinationLocation) {
    sp.set('destination', `${params.destinationLocation.lat},${params.destinationLocation.lng}`);
  } else if (params.destinationName) {
    sp.set('destination', params.destinationName);
  }
  if (params.destinationPlaceId) {
    sp.set('destination_place_id', params.destinationPlaceId);
  }
  if (params.originLocation) {
    sp.set('origin', `${params.originLocation.lat},${params.originLocation.lng}`);
  }
  return `https://www.google.com/maps/dir/?${sp.toString()}`;
}

export function formatBooleanOrMissing(value: boolean | undefined | null): string {
  if (value === true) return 'Yes';
  if (value === false) return 'No';
  return 'Not listed';
}

export interface ComparisonRow {
  label: string;
  values: string[];
}

export function buildComparisonRows(
  restaurants: (RestaurantSummary | RestaurantDetails)[]
): ComparisonRow[] {
  const getDetail = (r: RestaurantSummary | RestaurantDetails) =>
    r as Partial<RestaurantDetails>;

  return [
    {
      label: 'Google Rating',
      values: restaurants.map((r) => (typeof r.rating === 'number' ? `${r.rating.toFixed(1)} / 5` : 'Not listed')),
    },
    {
      label: 'Total Reviews',
      values: restaurants.map((r) =>
        typeof r.userRatingCount === 'number' ? r.userRatingCount.toLocaleString() : 'Not listed'
      ),
    },
    {
      label: 'Distance',
      values: restaurants.map((r) =>
        typeof r.distanceKm === 'number' ? formatDistance(r.distanceKm) : 'Not listed'
      ),
    },
    {
      label: 'Price Range (per person)',
      values: restaurants.map((r) => r.priceRange?.label ?? 'Not listed'),
    },
    {
      label: 'Price Level',
      values: restaurants.map((r) => formatPriceLevel(r.priceLevel) ?? 'Not listed'),
    },
    {
      label: 'Open Now',
      values: restaurants.map((r) =>
        r.isOpenNow === true ? 'Open' : r.isOpenNow === false ? 'Closed' : 'Not listed'
      ),
    },
    {
      label: 'Dine-in',
      values: restaurants.map((r) => formatBooleanOrMissing(getDetail(r).amenities?.dineIn ?? r.dineIn)),
    },
    {
      label: 'Delivery',
      values: restaurants.map((r) => formatBooleanOrMissing(getDetail(r).amenities?.delivery ?? r.delivery)),
    },
    {
      label: 'Vegetarian Food',
      values: restaurants.map((r) =>
        formatBooleanOrMissing(getDetail(r).amenities?.servesVegetarianFood ?? r.servesVegetarianFood)
      ),
    },
    {
      label: 'Outdoor Seating',
      values: restaurants.map((r) => formatBooleanOrMissing(getDetail(r).amenities?.outdoorSeating)),
    },
    {
      label: 'Verified Menu Prices',
      values: restaurants.map(() => 'Unavailable'),
    },
  ];
}
