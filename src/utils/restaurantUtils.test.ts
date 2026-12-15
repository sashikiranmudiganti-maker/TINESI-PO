import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateDistanceKm,
  formatDistance,
  formatPriceLevel,
  formatPriceDisplay,
  matchesBudgetFilter,
  buildCategorySearchQuery,
  buildDirectionsUrl,
  formatBooleanOrMissing,
  buildComparisonRows,
} from './restaurantUtils';

test('calculateDistanceKm computes accurate Haversine distance', () => {
  const hyderabadCenter = { lat: 17.385, lng: 78.4867 };
  const jubileeHills = { lat: 17.4319, lng: 78.4071 };
  const km = calculateDistanceKm(hyderabadCenter, jubileeHills);
  assert.ok(km > 9 && km < 11, `expected ~9.9km, got ${km}`);
});

test('formatDistance handles meters, km, and missing values', () => {
  assert.equal(formatDistance(0.42), '420 m');
  assert.equal(formatDistance(2.34), '2.3 km');
  assert.equal(formatDistance(null), 'Distance unavailable');
});

test('formatPriceLevel maps Google price enums accurately without inventing prices', () => {
  assert.equal(formatPriceLevel('PRICE_LEVEL_INEXPENSIVE'), '₹');
  assert.equal(formatPriceLevel('MODERATE'), '₹₹');
  assert.equal(formatPriceLevel('EXPENSIVE'), '₹₹₹');
  assert.equal(formatPriceLevel(undefined), null);
});

test('matchesBudgetFilter respects missing vs explicit price levels and real priceRange', () => {
  assert.equal(matchesBudgetFilter('PRICE_LEVEL_INEXPENSIVE', '100_200'), true);
  assert.equal(matchesBudgetFilter('PRICE_LEVEL_EXPENSIVE', '100_200'), false);
  assert.equal(matchesBudgetFilter(null, '100_200'), false);
  assert.equal(matchesBudgetFilter(null, 'any'), true);
  assert.equal(
    formatPriceDisplay({ startPrice: 200, endPrice: 400, currencyCode: 'INR', label: '₹200–₹400' }, 'MODERATE'),
    '₹200–₹400'
  );
  assert.equal(
    matchesBudgetFilter(null, '200_300', { startPrice: 200, endPrice: 400, currencyCode: 'INR', label: '₹200–₹400' }),
    true
  );
  assert.equal(
    matchesBudgetFilter(null, 'under_100', { startPrice: 200, endPrice: 400, currencyCode: 'INR', label: '₹200–₹400' }),
    false
  );
});

test('buildCategorySearchQuery maps categories to real search strategies', () => {
  assert.equal(buildCategorySearchQuery('nearby').mode, 'nearby');
  assert.equal(buildCategorySearchQuery('best_rated').sortByRating, true);
  assert.equal(buildCategorySearchQuery('biryani').mode, 'text');
  assert.match(buildCategorySearchQuery('biryani').textQuery || '', /biryani/i);
});

test('buildDirectionsUrl builds valid Google Maps directions link', () => {
  const url = buildDirectionsUrl({
    destinationPlaceId: 'ChIJ123',
    destinationLocation: { lat: 17.42, lng: 78.45 },
    originLocation: { lat: 17.38, lng: 78.48 },
  });
  assert.ok(url.startsWith('https://www.google.com/maps/dir/?'));
  assert.ok(url.includes('destination_place_id=ChIJ123'));
  assert.ok(url.includes('origin=17.38%2C78.48'));
});

test('formatBooleanOrMissing distinguishes missing from false', () => {
  assert.equal(formatBooleanOrMissing(true), 'Yes');
  assert.equal(formatBooleanOrMissing(false), 'No');
  assert.equal(formatBooleanOrMissing(undefined), 'Not listed');
});

test('buildComparisonRows reports unavailable menu prices honestly', () => {
  const rows = buildComparisonRows([
    { id: 'a', displayName: 'Place A', rating: 4.5, userRatingCount: 1200, distanceKm: 1.2 },
    { id: 'b', displayName: 'Place B', rating: 4.2, distanceKm: 3.1, servesVegetarianFood: true },
  ]);
  const menuRow = rows.find((r) => r.label === 'Verified Menu Prices');
  assert.deepEqual(menuRow?.values, ['Unavailable', 'Unavailable']);
  const countRow = rows.find((r) => r.label === 'Total Reviews');
  assert.deepEqual(countRow?.values, ['1,200', 'Not listed']);
});
