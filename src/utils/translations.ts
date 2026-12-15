import type { CategoryId, Language } from '../types';

export const CATEGORY_LABELS: Record<CategoryId, { en: string; te: string }> = {
  nearby: { en: 'Nearby Restaurants', te: 'సమీప రెస్టారెంట్లు' },
  best_rated: { en: 'Best Rated', te: 'అత్యధిక రేటింగ్' },
  budget: { en: 'Budget Friendly', te: 'బడ్జెట్ ఫ్రెండ్లీ' },
  biryani: { en: 'Biryani', te: 'బిర్యానీ' },
  south_indian: { en: 'South Indian', te: 'సౌత్ ఇండియన్' },
  north_indian: { en: 'North Indian', te: 'నార్త్ ఇండియన్' },
  chinese: { en: 'Chinese', te: 'చైనీస్' },
  fast_food: { en: 'Fast Food', te: 'ఫాస్ట్ ఫుడ్' },
  cafes: { en: 'Cafes', te: 'కేఫ్స్' },
  vegetarian: { en: 'Vegetarian', te: 'శాకాహారం' },
  non_vegetarian: { en: 'Non-Vegetarian', te: 'మాంసాహారం' },
  desserts: { en: 'Desserts', te: 'డెజర్ట్స్' },
};

const DICTIONARY: Record<string, { en: string; te: string }> = {
  tagline: { en: 'Cravings ki AI Solution!', te: 'క్రేవింగ్స్‌కి AI సొల్యూషన్!' },
  navDiscover: { en: 'Discover', te: 'కనుగొనండి' },
  navSaved: { en: 'Saved', te: 'సేవ్ చేసినవి' },
  navCompare: { en: 'Compare', te: 'పోల్చండి' },
  navAi: { en: 'PO! AI', te: 'PO! AI' },
  signIn: { en: 'Sign in', te: 'సైన్ ఇన్' },
  signOut: { en: 'Sign out', te: 'సైన్ అవుట్' },
  heroTitle: { en: 'What are you craving today?', te: 'ఈరోజు ఏం తినాలనిపిస్తోంది?' },
  heroSubtitle: { en: 'Discover the best restaurants around you.', te: 'మీ చుట్టుపక్కల ఉన్న ఉత్తమ రెస్టారెంట్లను కనుగొనండి.' },
  aiSearchPlaceholder: { en: 'Ask PO! AI anything about food...', te: 'ఆహారం గురించి PO! AI ని ఏదైనా అడగండి...' },
  askAi: { en: 'Ask PO! AI', te: 'PO! AI ని అడగండి' },
  searchRestaurantsPlaceholder: { en: 'Search restaurant, cuisine, or dish...', te: 'రెస్టారెంట్, వంటకం లేదా ఆహారం వెతకండి...' },
  search: { en: 'Search', te: 'వెతకండి' },
  useGps: { en: 'Use GPS', te: 'GPS వాడండి' },
  refreshLocation: { en: 'Refresh location', te: 'లొకేషన్ రిఫ్రెష్ చేయండి' },
  manualLocationPlaceholder: { en: 'Enter area or city (e.g. Banjara Hills, Hyderabad)', te: 'ప్రాంతం లేదా నగరం నమోదు చేయండి' },
  setLocation: { en: 'Set area', te: 'ప్రాంతం ఎంచుకోండి' },
  locationDeniedMsg: {
    en: 'Location permission denied. Enter an area or city manually to find restaurants.',
    te: 'లొకేషన్ అనుమతి నిరాకరించబడింది. రెస్టారెంట్లను కనుగొనడానికి ప్రాంతాన్ని మాన్యువల్‌గా నమోదు చేయండి.',
  },
  listView: { en: 'List', te: 'లిస్ట్' },
  mapView: { en: 'Map', te: 'మ్యాప్' },
  openNow: { en: 'Open now', te: 'ఇప్పుడు తెరిచి ఉంది' },
  closedNow: { en: 'Closed', te: 'మూసి ఉంది' },
  hoursUnavailable: { en: 'Hours unavailable', te: 'సమయాలు అందుబాటులో లేవు' },
  viewDetails: { en: 'View Details', te: 'వివరాలు చూడండి' },
  getDirections: { en: 'Get Directions', te: 'దిశలు పొందండి' },
  call: { en: 'Call', te: 'కాల్ చేయండి' },
  website: { en: 'Website', te: 'వెబ్‌సైట్' },
  save: { en: 'Save', te: 'సేవ్' },
  saved: { en: 'Saved', te: 'సేవ్ అయింది' },
  compare: { en: 'Compare', te: 'పోల్చండి' },
  backToResults: { en: 'Back to restaurants', te: 'రెస్టారెంట్లకు తిరిగి వెళ్ళండి' },
  aboutSection: { en: 'About this restaurant', te: 'ఈ రెస్టారెంట్ గురించి' },
  menuSection: { en: 'Available menu', te: 'అందుబాటులో ఉన్న మెనూ' },
  menuUnavailable: {
    en: 'Menu information is currently unavailable.',
    te: 'మెనూ సమాచారం ప్రస్తుతం అందుబాటులో లేదు.',
  },
  reviewsSection: { en: 'Customer reviews', te: 'కస్టమర్ రివ్యూలు' },
  readReviewsOnMaps: { en: 'View reviews on Google Maps', te: 'Google Maps లో రివ్యూలు చూడండి' },
  hoursSection: { en: 'Opening hours', te: 'తెరిచే సమయాలు' },
  locationSection: { en: 'Location & directions', te: 'లొకేషన్ మరియు దిశలు' },
  amenitiesSection: { en: 'Amenities & business info', te: 'సౌకర్యాలు మరియు వ్యాపార సమాచారం' },
  askAboutRestaurant: { en: 'Ask PO! AI about this restaurant', te: 'ఈ రెస్టారెంట్ గురించి PO! AI ని అడగండి' },
  noRestaurantsFound: {
    en: 'No restaurants found matching your filters. Try expanding the radius or clearing filters.',
    te: 'మీ ఫిల్టర్‌లకు సరిపోయే రెస్టారెంట్లు కనుగొనబడలేదు. వ్యాసార్థాన్ని పెంచడానికి ప్రయత్నించండి.',
  },
  noSavedYet: {
    en: 'No saved restaurants yet. Save your favorites to revisit live ratings, hours, and directions.',
    te: 'ఇంకా ఏ రెస్టారెంట్లూ సేవ్ చేయలేదు.',
  },
  signInToSave: {
    en: 'Sign in with Google to save restaurants, preferences, and chat history.',
    te: 'రెస్టారెంట్లు, ప్రాధాన్యతలు మరియు చాట్ చరిత్రను సేవ్ చేయడానికి Google తో సైన్ ఇన్ చేయండి.',
  },
  budgetNote: {
    en: 'Note: Budget filters map to Google price level indicators and do not guarantee exact dish prices.',
    te: 'గమనిక: బడ్జెట్ ఫిల్టర్‌లు Google ధర స్థాయిలపై ఆధారపడి ఉంటాయి, ఖచ్చితమైన వంటకాల ధరలను నిర్ధారించవు.',
  },
  radiusLabel: { en: 'Radius', te: 'వ్యాసార్థం' },
  allBudgets: { en: 'All budgets', te: 'అన్ని బడ్జెట్లు' },
  allDietary: { en: 'All dietary', te: 'అన్ని ఆహార రకాలు' },
  chooseLocationTitle: {
    en: 'Choose your location to discover live restaurants',
    te: 'రెస్టారెంట్లను కనుగొనడానికి మీ లొకేషన్‌ను ఎంచుకోండి',
  },
  chooseLocationSubtitle: {
    en: 'Use GPS or enter your locality above to load real restaurants, Google ratings, photos, reviews, and directions.',
    te: 'నిజమైన రెస్టారెంట్లు, Google రేటింగ్‌లు, ఫోటోలు, రివ్యూలు మరియు దిశలను చూడటానికి GPS వాడండి లేదా మీ ప్రాంతాన్ని నమోదు చేయండి.',
  },
};

export function t(key: string, lang: Language): string {
  return DICTIONARY[key]?.[lang] ?? DICTIONARY[key]?.en ?? key;
}

export const SUGGESTED_QUESTIONS: { en: string; te: string }[] = [
  { en: 'Find the best biryani near me.', te: 'నా దగ్గర ఉన్న ఉత్తమ బిర్యానీ కనుగొనండి.' },
  { en: 'Show vegetarian restaurants.', te: 'శాకాహార రెస్టారెంట్లను చూపించు.' },
  { en: 'Find restaurants under ₹200.', te: '₹200 లోపు రెస్టారెంట్లను కనుగొనండి.' },
  { en: 'Which restaurants are open now?', te: 'ఇప్పుడు తెరిచి ఉన్న రెస్టారెంట్లు ఏవి?' },
  { en: 'Find the highest-rated restaurant nearby.', te: 'సమీపంలో అత్యధిక రేటింగ్ ఉన్న రెస్టారెంట్ కనుగొనండి.' },
];
