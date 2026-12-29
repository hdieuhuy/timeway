import { apiClient } from "@/lib/api-client";
import type { LatLng, PlaceSummary } from "@/types/geo";

export interface PlacePrediction {
  placeId: string;
  mainText: string;
  secondaryText: string;
  location?: LatLng;
}

export async function fetchPlacePredictions(params: {
  input: string;
  sessionToken: string;
  locationBias?: LatLng;
}): Promise<PlacePrediction[]> {
  if (!params.input.trim()) return [];
  const { data } = await apiClient.post<{ predictions: PlacePrediction[] }>(
    "/places/autocomplete",
    params,
  );
  return data.predictions ?? [];
}

export async function fetchPlaceDetails(placeId: string): Promise<PlaceSummary> {
  const { data } = await apiClient.get<{ place: PlaceSummary }>("/places/details", {
    params: { placeId },
  });
  return data.place;
}

export async function fetchReverseGeocode(location: LatLng): Promise<PlaceSummary> {
  const { data } = await apiClient.get<{ place: PlaceSummary }>("/geocode", {
    params: { lat: location.lat, lng: location.lng },
  });
  return data.place;
}
