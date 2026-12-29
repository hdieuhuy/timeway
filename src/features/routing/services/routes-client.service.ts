import { apiClient } from "@/lib/api-client";
import type {
  AlleyPreference,
  ComputeRoutesResponse,
  LatLng,
  PeakHourMode,
  TravelMode,
} from "@/types/geo";

export interface FetchRoutesParams {
  origin: LatLng;
  destination: LatLng;
  travelMode: TravelMode;
  alleyPreference: AlleyPreference;
  peakHourMode: PeakHourMode;
  avoidTolls: boolean;
}

export async function fetchOptimizedRoutes(
  params: FetchRoutesParams,
): Promise<ComputeRoutesResponse> {
  const { data } = await apiClient.post<ComputeRoutesResponse>("/routes", params);
  return data;
}
