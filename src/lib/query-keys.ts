export const QUERY_KEYS = {
  routes: (params: {
    originLat: number;
    originLng: number;
    destLat: number;
    destLng: number;
    travelMode: string;
    alleyPreference: string;
    peakHourMode: string;
    avoidTolls: boolean;
  }) => ["routes", params] as const,
  placeAutocomplete: (query: string, sessionToken: string) =>
    ["places", "autocomplete", query, sessionToken] as const,
  placeDetails: (placeId: string) => ["places", "details", placeId] as const,
  reverseGeocode: (lat: number, lng: number) =>
    ["geocode", Number(lat.toFixed(4)), Number(lng.toFixed(4))] as const,
} as const;
