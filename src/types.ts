export type Language = 'en' | 'te';

export interface LatLng {
  lat: number;
  lng: number;
}

export interface PhotoAttribution {
  displayName?: string;
  uri?: string;
}

export interface RestaurantPhoto {
  url: string;
  widthPx?: number;
  heightPx?: number;
  attributions: PhotoAttribution[];
}

export interface RestaurantReview {
  authorName?: string;
  authorUri?: string;
  rating?: number;
  relativePublishTimeDescription?: string;
  publishTime?: string;
  text?: string;
  googleMapsUri?: string;
}

export interface RestaurantAmenities {
  dineIn?: boolean;
  takeout?: boolean;
  delivery?: boolean;
  outdoorSeating?: boolean;
  servesVegetarianFood?: boolean;
  servesBreakfast?: boolean;
  servesLunch?: boolean;
  servesDinner?: boolean;
  servesDessert?: boolean;
  servesCoffee?: boolean;
  goodForGroups?: boolean;
  goodForChildren?: boolean;
  reservable?: boolean;
  restroom?: boolean;
  acceptsCreditCards?: boolean;
  acceptsDebitCards?: boolean;
  acceptsCashOnly?: boolean;
  acceptsNfc?: boolean;
  freeParkingLot?: boolean;
  paidParkingLot?: boolean;
  valetParking?: boolean;
  streetParking?: boolean;
  wheelchairAccessibleEntrance?: boolean;
  wheelchairAccessibleSeating?: boolean;
  wheelchairAccessibleRestroom?: boolean;
  wheelchairAccessibleParking?: boolean;
}

export interface PriceRangeInfo {
  startPrice: number;
  endPrice?: number | null;
  currencyCode: string;
  label: string;
}

export interface RestaurantSummary {
  id: string;
  displayName: string;
  formattedAddress?: string;
  shortFormattedAddress?: string;
  location?: LatLng;
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string | null;
  priceRange?: PriceRangeInfo | null;
  primaryType?: string;
  primaryTypeDisplayName?: string;
  types?: string[];
  businessStatus?: string;
  isOpenNow?: boolean | null;
  photoUrl?: string | null;
  photoAttributions?: PhotoAttribution[];
  googleMapsURI?: string;
  distanceKm?: number | null;
  servesVegetarianFood?: boolean;
  dineIn?: boolean;
  takeout?: boolean;
  delivery?: boolean;
}

export interface RestaurantDetails extends RestaurantSummary {
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteURI?: string;
  editorialSummary?: string;
  weekdayDescriptions?: string[];
  reviews?: RestaurantReview[];
  photos: RestaurantPhoto[];
  amenities: RestaurantAmenities;
  addressComponents?: {
    locality?: string;
    sublocality?: string;
    administrativeArea?: string;
    postalCode?: string;
    country?: string;
  };
  googleMapsLinks?: {
    placeUri?: string;
    directionsUri?: string;
    reviewsUri?: string;
    writeAReviewUri?: string;
    photosUri?: string;
  };
}

export type CategoryId =
  | 'nearby'
  | 'best_rated'
  | 'budget'
  | 'biryani'
  | 'south_indian'
  | 'north_indian'
  | 'chinese'
  | 'fast_food'
  | 'cafes'
  | 'vegetarian'
  | 'non_vegetarian'
  | 'desserts';

export type BudgetFilter = 'any' | 'under_100' | '100_200' | '200_300' | '300_500' | 'above_500';

export type DietaryFilter =
  | 'all'
  | 'pure_veg'
  | 'veg_options'
  | 'non_veg'
  | 'vegan'
  | 'breakfast'
  | 'lunch'
  | 'dinner'
  | 'snacks'
  | 'desserts';

export interface UserPreferences {
  preferredLanguage: Language;
  defaultRadiusKm: number;
  defaultDietary: string;
}

export interface SavedRestaurantRecord {
  placeId: string;
  note: string;
  savedAt: string;
}

export interface ChatMessageRecord {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  placeId?: string;
  restaurants?: RestaurantSummary[];
  createdAt: string;
}

export interface MenuResponse {
  available: boolean;
  message: string;
  source?: string;
  items?: {
    name: string;
    category?: string;
    price?: string;
    dietary?: 'veg' | 'non-veg' | 'vegan' | 'unknown';
  }[];
}
