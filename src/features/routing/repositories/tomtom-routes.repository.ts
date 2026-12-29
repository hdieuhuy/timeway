import { encodePolyline } from "@/features/map-3d/utils/polyline-decoder";
import type { ComputeRoutesRequest } from "@/features/routing/schemas/routes-api.schema";
import {
  analyzeAlleyProfile,
  calculateJamPercentage,
  classifyCongestion,
  detectStepElevationHint,
  extractElevationMarkers,
  formatVietnameseInstruction,
} from "@/features/routing/services/vn-peak-hour.service";
import { AppError } from "@/lib/app-error";
import { logger } from "@/lib/logger";
import type {
  LatLng,
  NavigationStep,
  RouteOption,
  TrafficSegment,
  TrafficSpeed,
  TunnelSegment,
} from "@/types/geo";

interface TomTomInstruction {
  message?: string;
  routeOffsetInMeters?: number;
  travelTimeInSeconds?: number;
  maneuver?: string;
  street?: string;
  point?: { latitude: number; longitude: number };
}

interface TomTomSection {
  startPointIndex: number;
  endPointIndex: number;
  sectionType: string;
  magnitudeOfDelay?: number;
}

interface TomTomRoute {
  summary: {
    lengthInMeters: number;
    travelTimeInSeconds: number;
    trafficDelayInSeconds?: number;
    noTrafficTravelTimeInSeconds?: number;
  };
  legs: Array<{
    points: Array<{ latitude: number; longitude: number }>;
  }>;
  sections?: TomTomSection[];
  guidance?: {
    instructions?: TomTomInstruction[];
  };
}

interface TomTomRoutingResponse {
  routes?: TomTomRoute[];
  detailedError?: { message?: string };
  errorText?: string;
}

function mapTomTomDelayToSpeed(magnitude?: number): TrafficSpeed {
  if (magnitude === undefined || magnitude <= 0) return "NORMAL";
  if (magnitude >= 3) return "TRAFFIC_JAM";
  return "SLOW";
}

function buildTrafficSegmentsFromTomTom(
  sections: TomTomSection[] | undefined,
  totalPoints: number,
): TrafficSegment[] {
  if (totalPoints < 2) return [];
  const lastIndex = totalPoints - 1;
  const trafficSections = (sections ?? [])
    .filter((s) => s.sectionType === "TRAFFIC" && (s.magnitudeOfDelay ?? 0) > 0)
    .sort((a, b) => a.startPointIndex - b.startPointIndex);

  if (trafficSections.length === 0) {
    return [{ startPolylinePointIndex: 0, endPolylinePointIndex: lastIndex, speed: "NORMAL" }];
  }

  const segments: TrafficSegment[] = [];
  let cursor = 0;

  for (const sec of trafficSections) {
    const start = Math.max(cursor, Math.min(lastIndex, sec.startPointIndex));
    const end = Math.max(start, Math.min(lastIndex, sec.endPointIndex));
    if (start > cursor) {
      segments.push({
        startPolylinePointIndex: cursor,
        endPolylinePointIndex: start,
        speed: "NORMAL",
      });
    }
    if (end > start) {
      segments.push({
        startPolylinePointIndex: start,
        endPolylinePointIndex: end,
        speed: mapTomTomDelayToSpeed(sec.magnitudeOfDelay),
      });
      cursor = end;
    }
  }

  if (cursor < lastIndex) {
    segments.push({
      startPolylinePointIndex: cursor,
      endPolylinePointIndex: lastIndex,
      speed: "NORMAL",
    });
  }

  return segments;
}

function buildRouteSummaryName(instructions: TomTomInstruction[] | undefined, idx: number): string {
  const streets = Array.from(
    new Set(
      (instructions ?? [])
        .map((i) => i.street?.trim())
        .filter((s): s is string => Boolean(s && s.length > 1)),
    ),
  ).slice(0, 2);

  if (streets.length > 0) {
    return `Qua ${streets.join(" → ")}`;
  }
  return `Tuyến TomTom #${idx + 1}`;
}

export async function fetchRoutesFromTomTom(
  request: ComputeRoutesRequest,
  apiKey: string,
): Promise<RouteOption[]> {
  const locations = `${request.origin.lat},${request.origin.lng}:${request.destination.lat},${request.destination.lng}`;
  const isAlleyBypass =
    request.alleyPreference === "ALLEY_BYPASS" && request.travelMode === "TWO_WHEELER";
  const isMainRoadsOnly = request.alleyPreference === "MAIN_ROADS";

  // MAIN_ROADS uses car profile even on motorbike to avoid tight alleys & unpaved shortcuts
  const travelMode = isMainRoadsOnly
    ? "car"
    : request.travelMode === "TWO_WHEELER"
      ? "motorcycle"
      : "car";
  const routeType = isAlleyBypass ? "shortest" : "fastest";

  const params = new URLSearchParams({
    key: apiKey,
    traffic: "true",
    travelMode,
    maxAlternatives: "2",
    routeType,
    computeTravelTimeFor: "all",
    instructionsType: "text",
    language: "vi-VN",
    sectionType: "traffic",
    departAt: "now",
  });
  params.append("sectionType", "tunnel");

  if (request.avoidTolls) {
    params.append("avoid", "tollRoads");
  }
  if (request.avoidHighways || isAlleyBypass) {
    params.append("avoid", "motorways");
  }
  if (isMainRoadsOnly) {
    params.append("avoid", "unpavedRoads");
  }

  const url = `https://api.tomtom.com/routing/1/calculateRoute/${locations}/json?${params.toString()}`;
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  const json = (await response.json()) as TomTomRoutingResponse;

  if (!response.ok || !json.routes || json.routes.length === 0) {
    logger.error("TomTomRoutesRepository", "TomTom Routing API failed", {
      status: response.status,
      error: json.detailedError?.message ?? json.errorText ?? "No routes returned",
    });
    throw new AppError({
      code: "GOOGLE_API_ERROR",
      message: json.detailedError?.message ?? "TomTom Routing API error",
      userMessage: "TomTom không tìm thấy tuyến đường giữa 2 điểm này. Vui lòng thử địa điểm khác.",
      statusCode: 502,
    });
  }

  return json.routes.map((route, idx) => {
    const rawPoints: LatLng[] = (route.legs[0]?.points ?? []).map((p) => ({
      lat: p.latitude,
      lng: p.longitude,
    }));

    const durationSeconds = Math.round(route.summary.travelTimeInSeconds);
    const delaySeconds = Math.max(0, Math.round(route.summary.trafficDelayInSeconds ?? 0));
    const staticDurationSeconds = Math.max(
      1,
      Math.round(route.summary.noTrafficTravelTimeInSeconds ?? durationSeconds - delaySeconds),
    );

    const trafficSegments = buildTrafficSegmentsFromTomTom(route.sections, rawPoints.length);
    const tunnelSegments: TunnelSegment[] = (route.sections ?? [])
      .filter((s) => s.sectionType === "TUNNEL")
      .map((s) => ({
        startPolylinePointIndex: Math.max(0, s.startPointIndex),
        endPolylinePointIndex: Math.min(Math.max(0, rawPoints.length - 1), s.endPointIndex),
      }));

    const jamPercentage = calculateJamPercentage(trafficSegments, rawPoints.length);
    const congestionLevel = classifyCongestion(
      durationSeconds,
      staticDurationSeconds,
      jamPercentage,
    );

    const rawInstructions = route.guidance?.instructions ?? [];
    const steps: NavigationStep[] = rawInstructions.map((inst, stepIdx) => {
      const nextInst = rawInstructions[stepIdx + 1];
      const currentOffset = inst.routeOffsetInMeters ?? 0;
      const nextOffset = nextInst?.routeOffsetInMeters ?? route.summary.lengthInMeters;
      const currentTime = inst.travelTimeInSeconds ?? 0;
      const nextTime = nextInst?.travelTimeInSeconds ?? durationSeconds;

      const startLoc: LatLng = inst.point
        ? { lat: inst.point.latitude, lng: inst.point.longitude }
        : rawPoints[0] ?? request.origin;
      const endLoc: LatLng = nextInst?.point
        ? { lat: nextInst.point.latitude, lng: nextInst.point.longitude }
        : rawPoints[rawPoints.length - 1] ?? request.destination;

      const maneuver = inst.maneuver ?? "STRAIGHT";
      const rawMessage = inst.message || "Tiếp tục di chuyển";
      const instructionText = formatVietnameseInstruction(maneuver, inst.street, rawMessage);
      const elevationHint = detectStepElevationHint(instructionText, maneuver, inst.street);

      return {
        instruction: instructionText,
        distanceMeters: Math.max(0, Math.round(nextOffset - currentOffset)),
        durationSeconds: Math.max(0, Math.round(nextTime - currentTime)),
        maneuver,
        streetName: inst.street,
        elevationHint,
        startLocation: startLoc,
        endLocation: endLoc,
      };
    });

    const distanceMeters = Math.round(route.summary.lengthInMeters);
    const { alleyProfile, turnsCount } = analyzeAlleyProfile(steps, distanceMeters);
    const elevationMarkers = extractElevationMarkers(steps, tunnelSegments, rawPoints);

    return {
      id: `tomtom-route-${idx}`,
      summary: buildRouteSummaryName(rawInstructions, idx),
      distanceMeters,
      durationSeconds,
      staticDurationSeconds,
      delaySeconds,
      congestionLevel,
      jamPercentage,
      alleyProfile,
      turnsCount,
      tags: [],
      encodedPolyline: encodePolyline(rawPoints),
      trafficSegments,
      tunnelSegments,
      elevationMarkers,
      steps,
    };
  });
}
