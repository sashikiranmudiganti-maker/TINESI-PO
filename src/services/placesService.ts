import type {
  LatLng,
  PhotoAttribution,
  PriceRangeInfo,
  RestaurantAmenities,
  RestaurantDetails,
  RestaurantPhoto,
  RestaurantReview,
  RestaurantSummary,
} from '../types';
import { calculateDistanceKm } from '../utils/restaurantUtils';

function dispatchQuotaIfExceeded(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  if (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('QuotaExceededError') ||
    msg.includes('429')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

function getLatLngPOJO(loc: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined): LatLng | undefined {
  if (!loc) return undefined;
  const lat = typeof (loc as google.maps.LatLng).lat === 'function'
    ? (loc as google.maps.LatLng).lat()
    : (loc as google.maps.LatLngLiteral).lat;
  const lng = typeof (loc as google.maps.LatLng).lng === 'function'
    ? (loc as google.maps.LatLng).lng()
    : (loc as google.maps.LatLngLiteral).lng;
  if (typeof lat !== 'number' || typeof lng !== 'number') return undefined;
  return { lat, lng };
}

function extractPhotoAttributions(photo: google.maps.places.Photo): PhotoAttribution[] {
  const list = photo.authorAttributions || [];
  return list.map((a) => ({
    displayName: a.displayName || undefined,
    uri: a.uri || undefined,
  }));
}

function safePhotoUrl(photo: google.maps.places.Photo, maxWidth: number, maxHeight: number): string | null {
  try {
    return photo.getURI({ maxWidth, maxHeight });
  } catch {
    return null;
  }
}

function currencySymbol(code: string): string {
  switch (code) {
    case 'INR':
      return '₹';
    case 'USD':
      return '$';
    case 'EUR':
      return '€';
    case 'GBP':
      return '£';
    default:
      return `${code} `;
  }
}

function extractPriceRange(
  pr: google.maps.places.PriceRange | null | undefined
): PriceRangeInfo | null {
  if (!pr || !pr.startPrice) return null;
  const currencyCode = pr.startPrice.currencyCode || 'INR';
  const start = Number(pr.startPrice.units);
  if (!Number.isFinite(start)) return null;
  const endRaw = pr.endPrice ? Number(pr.endPrice.units) : null;
  const end = endRaw !== null && Number.isFinite(endRaw) ? endRaw : null;
  const sym = currencySymbol(currencyCode);
  const label = end !== null ? `${sym}${start}–${sym}${end}` : `${sym}${start}+`;
  return {
    startPrice: start,
    endPrice: end,
    currencyCode,
    label,
  };
}

export function mapPlaceToSummary(
  place: google.maps.places.Place,
  userLocation?: LatLng | null
): RestaurantSummary {
  const location = getLatLngPOJO(place.location);
  const firstPhoto = place.photos?.[0];
  const anyPlace = place as unknown as Record<string, unknown>;
  const openNow =
    typeof place.regularOpeningHours === 'object' && place.regularOpeningHours !== null
      ? (anyPlace.isOpen as (() => boolean | undefined) | undefined)?.()
      : undefined;

  return {
    id: place.id,
    displayName: place.displayName || 'Unnamed Restaurant',
    formattedAddress: place.formattedAddress || undefined,
    shortFormattedAddress: (anyPlace.shortFormattedAddress as string | undefined) || undefined,
    location,
    rating: typeof place.rating === 'number' ? place.rating : undefined,
    userRatingCount: typeof place.userRatingCount === 'number' ? place.userRatingCount : undefined,
    priceLevel: place.priceLevel ? String(place.priceLevel) : null,
    priceRange: extractPriceRange(place.priceRange),
    primaryType: place.primaryType || undefined,
    primaryTypeDisplayName: place.primaryTypeDisplayName || undefined,
    types: Array.isArray(place.types) ? place.types : undefined,
    businessStatus: place.businessStatus ? String(place.businessStatus) : undefined,
    isOpenNow: typeof openNow === 'boolean' ? openNow : null,
    photoUrl: firstPhoto ? safePhotoUrl(firstPhoto, 640, 440) : null,
    photoAttributions: firstPhoto ? extractPhotoAttributions(firstPhoto) : [],
    googleMapsURI: place.googleMapsURI || undefined,
    distanceKm: userLocation && location ? calculateDistanceKm(userLocation, location) : null,
    servesVegetarianFood:
      typeof place.servesVegetarianFood === 'boolean' ? place.servesVegetarianFood : undefined,
    dineIn: typeof place.hasDineIn === 'boolean' ? place.hasDineIn : undefined,
    takeout: typeof place.hasTakeout === 'boolean' ? place.hasTakeout : undefined,
    delivery: typeof place.hasDelivery === 'boolean' ? place.hasDelivery : undefined,
  };
}

const SUMMARY_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'rating',
  'userRatingCount',
  'priceLevel',
  'priceRange',
  'primaryType',
  'primaryTypeDisplayName',
  'types',
  'businessStatus',
  'regularOpeningHours',
  'photos',
  'googleMapsURI',
  'servesVegetarianFood',
  'hasDineIn',
  'hasTakeout',
  'hasDelivery',
];

const DETAIL_FIELDS = [
  ...SUMMARY_FIELDS,
  'nationalPhoneNumber',
  'internationalPhoneNumber',
  'websiteURI',
  'editorialSummary',
  'reviews',
  'addressComponents',
  'accessibilityOptions',
  'paymentOptions',
  'parkingOptions',
  'hasOutdoorSeating',
  'servesBreakfast',
  'servesLunch',
  'servesDinner',
  'servesDessert',
  'servesCoffee',
  'isGoodForGroups',
  'isGoodForChildren',
  'isReservable',
  'hasRestroom',
  'googleMapsLinks',
];

export async function searchNearbyPlaces(
  placesLib: google.maps.PlacesLibrary,
  center: LatLng,
  radiusKm: number,
  options?: {
    includedPrimaryTypes?: string[];
    maxResultCount?: number;
    sortByRating?: boolean;
  }
): Promise<RestaurantSummary[]> {
  try {
    const request: google.maps.places.SearchNearbyRequest = {
      fields: SUMMARY_FIELDS,
      locationRestriction: {
        center,
        radius: Math.min(50000, Math.max(500, radiusKm * 1000)),
      },
      includedPrimaryTypes: options?.includedPrimaryTypes || ['restaurant'],
      maxResultCount: Math.min(20, options?.maxResultCount || 15),
    };
    const { places } = await placesLib.Place.searchNearby(request);
    const mapped = (places || []).map((p) => mapPlaceToSummary(p, center));
    if (options?.sortByRating) {
      mapped.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    }
    return mapped;
  } catch (err) {
    dispatchQuotaIfExceeded(err);
    throw err;
  }
}

export async function searchPlacesByText(
  placesLib: google.maps.PlacesLibrary,
  textQuery: string,
  center: LatLng,
  radiusKm: number,
  options?: {
    openNow?: boolean;
    maxResultCount?: number;
  }
): Promise<RestaurantSummary[]> {
  try {
    const request: google.maps.places.SearchByTextRequest = {
      textQuery,
      fields: SUMMARY_FIELDS,
      locationBias: {
        center,
        radius: Math.min(50000, Math.max(1000, radiusKm * 1000)),
      },
      isOpenNow: options?.openNow || undefined,
      maxResultCount: Math.min(20, options?.maxResultCount || 15),
    };
    const { places } = await placesLib.Place.searchByText(request);
    return (places || []).map((p) => mapPlaceToSummary(p, center));
  } catch (err) {
    dispatchQuotaIfExceeded(err);
    throw err;
  }
}

export async function fetchRestaurantFullDetails(
  placesLib: google.maps.PlacesLibrary,
  placeId: string,
  userLocation?: LatLng | null
): Promise<RestaurantDetails> {
  try {
    const place = new placesLib.Place({ id: placeId });
    await place.fetchFields({ fields: DETAIL_FIELDS });

    const summary = mapPlaceToSummary(place, userLocation);
    const photos: RestaurantPhoto[] = [];
    for (const ph of (place.photos || []).slice(0, 10)) {
      const url = safePhotoUrl(ph, 1200, 800);
      if (url) {
        photos.push({
          url,
          widthPx: ph.widthPx,
          heightPx: ph.heightPx,
          attributions: extractPhotoAttributions(ph),
        });
      }
    }

    const reviews: RestaurantReview[] = (place.reviews || []).slice(0, 8).map((r) => ({
      authorName: r.authorAttribution?.displayName || undefined,
      authorUri: r.authorAttribution?.uri || undefined,
      rating: typeof r.rating === 'number' ? r.rating : undefined,
      relativePublishTimeDescription: r.relativePublishTimeDescription || undefined,
      publishTime: r.publishTime ? String(r.publishTime) : undefined,
      text: r.text || undefined,
      googleMapsUri: r.googleMapsURI || undefined,
    }));

    const comps = place.addressComponents || [];
    const pickComp = (type: string) => comps.find((c) => c.types?.includes(type))?.longText || undefined;

    const anyPlace = place as unknown as Record<string, unknown>;
    const access = (anyPlace.accessibilityOptions || {}) as Record<string, boolean | undefined>;
    const payment = (anyPlace.paymentOptions || {}) as Record<string, boolean | undefined>;
    const parking = (anyPlace.parkingOptions || {}) as Record<string, boolean | undefined>;
    const links = (anyPlace.googleMapsLinks || {}) as Record<string, string | undefined>;

    const amenities: RestaurantAmenities = {
      dineIn: place.hasDineIn ?? undefined,
      takeout: place.hasTakeout ?? undefined,
      delivery: place.hasDelivery ?? undefined,
      outdoorSeating: (anyPlace.hasOutdoorSeating as boolean | undefined) ?? undefined,
      servesVegetarianFood: place.servesVegetarianFood ?? undefined,
      servesBreakfast: (anyPlace.servesBreakfast as boolean | undefined) ?? undefined,
      servesLunch: (anyPlace.servesLunch as boolean | undefined) ?? undefined,
      servesDinner: (anyPlace.servesDinner as boolean | undefined) ?? undefined,
      servesDessert: (anyPlace.servesDessert as boolean | undefined) ?? undefined,
      servesCoffee: (anyPlace.servesCoffee as boolean | undefined) ?? undefined,
      goodForGroups: (anyPlace.isGoodForGroups as boolean | undefined) ?? undefined,
      goodForChildren: (anyPlace.isGoodForChildren as boolean | undefined) ?? undefined,
      reservable: (anyPlace.isReservable as boolean | undefined) ?? undefined,
      restroom: (anyPlace.hasRestroom as boolean | undefined) ?? undefined,
      acceptsCreditCards: payment.acceptsCreditCards,
      acceptsDebitCards: payment.acceptsDebitCards,
      acceptsCashOnly: payment.acceptsCashOnly,
      acceptsNfc: payment.acceptsNFC,
      freeParkingLot: parking.hasFreeParkingLot,
      paidParkingLot: parking.hasPaidParkingLot,
      valetParking: parking.hasValetParking,
      streetParking: parking.hasFreeStreetParking || parking.hasPaidStreetParking,
      wheelchairAccessibleEntrance: access.hasWheelchairAccessibleEntrance,
      wheelchairAccessibleSeating: access.hasWheelchairAccessibleSeating,
      wheelchairAccessibleRestroom: access.hasWheelchairAccessibleRestroom,
      wheelchairAccessibleParking: access.hasWheelchairAccessibleParking,
    };

    const weekdayDescriptions = place.regularOpeningHours?.weekdayDescriptions || undefined;

    return {
      ...summary,
      nationalPhoneNumber: place.nationalPhoneNumber || undefined,
      internationalPhoneNumber: place.internationalPhoneNumber || undefined,
      websiteURI: place.websiteURI || undefined,
      editorialSummary: place.editorialSummary || undefined,
      weekdayDescriptions,
      reviews,
      photos,
      amenities,
      addressComponents: {
        locality: pickComp('locality'),
        sublocality: pickComp('sublocality_level_1') || pickComp('sublocality'),
        administrativeArea: pickComp('administrative_area_level_1'),
        postalCode: pickComp('postal_code'),
        country: pickComp('country'),
      },
      googleMapsLinks: {
        placeUri: links.placeURI || place.googleMapsURI || undefined,
        directionsUri: links.directionsURI || undefined,
        reviewsUri: links.reviewsURI || undefined,
        writeAReviewUri: links.writeAReviewURI || undefined,
        photosUri: links.photosURI || undefined,
      },
    };
  } catch (err) {
    dispatchQuotaIfExceeded(err);
    throw err;
  }
}

export async function lookupManualLocation(
  placesLib: google.maps.PlacesLibrary,
  query: string
): Promise<{ location: LatLng; label: string } | null> {
  try {
    const token = new placesLib.AutocompleteSessionToken();
    const { suggestions } = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
      input: query,
      sessionToken: token,
    });
    const firstPlacePred = suggestions.find((s) => s.placePrediction)?.placePrediction;
    if (!firstPlacePred) return null;
    const place = firstPlacePred.toPlace();
    await place.fetchFields({ fields: ['displayName', 'formattedAddress', 'location'] });
    const loc = getLatLngPOJO(place.location);
    if (!loc) return null;
    return {
      location: loc,
      label: place.displayName || place.formattedAddress || query,
    };
  } catch (err) {
    dispatchQuotaIfExceeded(err);
    throw err;
  }
}
