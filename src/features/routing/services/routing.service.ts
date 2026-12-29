import { fetchRoutesFromProvider } from "@/features/routing/repositories/google-routes.repository";
import type { ComputeRoutesRequest } from "@/features/routing/schemas/routes-api.schema";
import {
  evaluateVietnamPeakHour,
  rankAndTagRoutes,
} from "@/features/routing/services/vn-peak-hour.service";
import type { ComputeRoutesResponse } from "@/types/geo";

interface CachedEntry {
  expiresAt: number;
  data: ComputeRoutesResponse;
}

const routeCache = new Map<string, CachedEntry>();
const CACHE_TTL_MS = 45_000;

function buildCacheKey(request: ComputeRoutesRequest): string {
  const round = (val: number) => val.toFixed(4);
  const timeBucket = Math.floor(Date.now() / (5 * 60_000));
  return [
    round(request.origin.lat),
    round(request.origin.lng),
    round(request.destination.lat),
    round(request.destination.lng),
    request.travelMode,
    request.alleyPreference,
    request.peakHourMode,
    request.avoidTolls ? "1" : "0",
    request.avoidHighways ? "1" : "0",
    timeBucket,
  ].join("|");
}

export async function computeOptimizedRoutes(
  request: ComputeRoutesRequest,
): Promise<ComputeRoutesResponse> {
  const key = buildCacheKey(request);
  const cached = routeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const peakStatus = evaluateVietnamPeakHour(new Date(), request.peakHourMode);
  const { mode, routes } = await fetchRoutesFromProvider(
    request,
    peakStatus.recommendedTrafficModel,
    peakStatus.isPeakHourVN,
  );

  const rankedRoutes = rankAndTagRoutes(routes);

  const payload: ComputeRoutesResponse = {
    mode,
    isPeakHourVN: peakStatus.isPeakHourVN,
    peakHourWarning: peakStatus.warningMessage,
    computedAt: new Date().toISOString(),
    routes: rankedRoutes,
  };

  routeCache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    data: payload,
  });

  return payload;
}
