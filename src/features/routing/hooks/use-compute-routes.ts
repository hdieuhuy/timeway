"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchOptimizedRoutes } from "@/features/routing/services/routes-client.service";
import { QUERY_KEYS } from "@/lib/query-keys";
import type {
  AlleyPreference,
  ComputeRoutesResponse,
  LatLng,
  PeakHourMode,
  TravelMode,
} from "@/types/geo";

interface UseComputeRoutesParams {
  origin: LatLng | null;
  destination: LatLng | null;
  travelMode: TravelMode;
  alleyPreference: AlleyPreference;
  peakHourMode: PeakHourMode;
  avoidTolls: boolean;
}

export function useComputeRoutes({
  origin,
  destination,
  travelMode,
  alleyPreference,
  peakHourMode,
  avoidTolls,
}: UseComputeRoutesParams) {
  const isReady = Boolean(origin && destination);

  return useQuery<ComputeRoutesResponse>({
    queryKey: QUERY_KEYS.routes({
      originLat: origin?.lat ?? 0,
      originLng: origin?.lng ?? 0,
      destLat: destination?.lat ?? 0,
      destLng: destination?.lng ?? 0,
      travelMode,
      alleyPreference,
      peakHourMode,
      avoidTolls,
    }),
    queryFn: () =>
      fetchOptimizedRoutes({
        origin: origin!,
        destination: destination!,
        travelMode,
        alleyPreference,
        peakHourMode,
        avoidTolls,
      }),
    enabled: isReady,
    staleTime: 45_000,
    gcTime: 10 * 60_000,
  });
}
