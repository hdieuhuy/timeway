import { decodePolyline, encodePolyline } from "@/features/map-3d/utils/polyline-decoder";
import { fetchRoutesFromTomTom } from "@/features/routing/repositories/tomtom-routes.repository";
import type { ComputeRoutesRequest } from "@/features/routing/schemas/routes-api.schema";
import {
  analyzeAlleyProfile,
  calculateJamPercentage,
  classifyCongestion,
  detectStepElevationHint,
  extractElevationMarkers,
} from "@/features/routing/services/vn-peak-hour.service";
import { AppError } from "@/lib/app-error";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import type {
  LatLng,
  NavigationStep,
  RouteOption,
  RoutingProviderMode,
  TrafficSegment,
  TrafficSpeed,
} from "@/types/geo";

interface GoogleRoutesApiStep {
  distanceMeters?: number;
  staticDuration?: string;
  navigationInstruction?: {
    instructions?: string;
    maneuver?: string;
  };
  startLocation?: { latLng?: { latitude: number; longitude: number } };
  endLocation?: { latLng?: { latitude: number; longitude: number } };
}

interface GoogleRoutesApiRoute {
  description?: string;
  distanceMeters?: number;
  duration?: string;
  staticDuration?: string;
  polyline?: { encodedPolyline?: string };
  travelAdvisory?: {
    speedReadingIntervals?: Array<{
      startPolylinePointIndex?: number;
      endPolylinePointIndex?: number;
      speed?: string;
    }>;
  };
  legs?: Array<{
    steps?: GoogleRoutesApiStep[];
  }>;
}

interface GoogleRoutesApiResponse {
  routes?: GoogleRoutesApiRoute[];
  error?: { message?: string };
}

function parseGoogleDurationSeconds(duration?: string): number {
  if (!duration) return 0;
  const matched = duration.match(/^(\d+(?:\.\d+)?)s$/);
  return matched ? Math.round(Number(matched[1])) : 0;
}

function mapTrafficSpeed(speed?: string): TrafficSpeed {
  if (speed === "TRAFFIC_JAM") return "TRAFFIC_JAM";
  if (speed === "SLOW") return "SLOW";
  return "NORMAL";
}

function haversineMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function buildCurvedMockPath(
  origin: LatLng,
  destination: LatLng,
  lateralOffset: number,
  segmentsCount = 36,
): LatLng[] {
  const points: LatLng[] = [];
  const dLat = destination.lat - origin.lat;
  const dLng = destination.lng - origin.lng;
  const len = Math.hypot(dLat, dLng) || 0.001;
  const perpLat = -dLng / len;
  const perpLng = dLat / len;

  for (let i = 0; i <= segmentsCount; i++) {
    const t = i / segmentsCount;
    const curve = Math.sin(Math.PI * t) * lateralOffset;
    const microGrid = Math.sin(Math.PI * 3 * t) * lateralOffset * 0.14;
    points.push({
      lat: origin.lat + dLat * t + perpLat * (curve + microGrid),
      lng: origin.lng + dLng * t + perpLng * (curve + microGrid),
    });
  }
  return points;
}

function buildMockSteps(points: LatLng[], totalDistance: number, totalDuration: number, viaLabel: string): NavigationStep[] {
  if (points.length < 4) return [];
  const q1 = Math.floor(points.length * 0.25);
  const q2 = Math.floor(points.length * 0.6);
  const q3 = Math.floor(points.length * 0.85);
  const last = points.length - 1;

  return [
    {
      instruction: `Xuất phát theo hướng đường nhánh vào ${viaLabel}`,
      distanceMeters: Math.round(totalDistance * 0.25),
      durationSeconds: Math.round(totalDuration * 0.22),
      maneuver: "DEPART",
      startLocation: points[0],
      endLocation: points[q1],
    },
    {
      instruction: `Rẽ phải vào trục tránh kẹt ${viaLabel}`,
      distanceMeters: Math.round(totalDistance * 0.35),
      durationSeconds: Math.round(totalDuration * 0.36),
      maneuver: "TURN_RIGHT",
      startLocation: points[q1],
      endLocation: points[q2],
    },
    {
      instruction: "Tiếp tục đi thẳng qua giao lộ chính, giữ làn bên phải",
      distanceMeters: Math.round(totalDistance * 0.25),
      durationSeconds: Math.round(totalDuration * 0.27),
      maneuver: "STRAIGHT",
      startLocation: points[q2],
      endLocation: points[q3],
    },
    {
      instruction: "Rẽ trái và đi thêm một đoạn ngắn tới điểm đến",
      distanceMeters: Math.round(totalDistance * 0.15),
      durationSeconds: Math.round(totalDuration * 0.15),
      maneuver: "ARRIVE",
      startLocation: points[q3],
      endLocation: points[last],
    },
  ];
}

function generateDemoRoutes(
  request: ComputeRoutesRequest,
  isPeakHourVN: boolean,
): RouteOption[] {
  const directDistance = Math.max(1200, Math.round(haversineMeters(request.origin, request.destination)));
  const scale = Math.min(0.012, Math.max(0.0025, (directDistance / 111000) * 0.22));
  const speedBaseMps = request.travelMode === "TWO_WHEELER" ? 7.8 : 6.4;
  const peakBoost = isPeakHourVN || request.peakHourMode === "PESSIMISTIC" ? 1.38 : 1.12;

  const variants: Array<{
    id: string;
    summary: string;
    offset: number;
    distanceFactor: number;
    delayFactor: number;
    segments: TrafficSegment[];
  }> = [
    {
      id: "demo-route-bypass",
      summary:
        request.travelMode === "TWO_WHEELER"
          ? "Tuyến tránh kẹt (Đường nhánh & Hẻm thông thoáng)"
          : "Tuyến tránh kẹt (Đường vòng tránh nút giao cao điểm)",
      offset: scale,
      distanceFactor: 1.14,
      delayFactor: 1.09,
      segments: [
        { startPolylinePointIndex: 0, endPolylinePointIndex: 14, speed: "NORMAL" },
        { startPolylinePointIndex: 14, endPolylinePointIndex: 20, speed: "SLOW" },
        { startPolylinePointIndex: 20, endPolylinePointIndex: 36, speed: "NORMAL" },
      ],
    },
    {
      id: "demo-route-main",
      summary: "Tuyến trục chính (Ngắn nhất nhưng đông giờ cao điểm)",
      offset: -scale * 0.15,
      distanceFactor: 1.03,
      delayFactor: peakBoost * 1.24,
      segments: [
        { startPolylinePointIndex: 0, endPolylinePointIndex: 8, speed: "NORMAL" },
        { startPolylinePointIndex: 8, endPolylinePointIndex: 22, speed: "TRAFFIC_JAM" },
        { startPolylinePointIndex: 22, endPolylinePointIndex: 30, speed: "SLOW" },
        { startPolylinePointIndex: 30, endPolylinePointIndex: 36, speed: "NORMAL" },
      ],
    },
    {
      id: "demo-route-outer",
      summary: "Tuyến đại lộ ven sông (Ít đèn đỏ, xa hơn)",
      offset: -scale * 1.15,
      distanceFactor: 1.26,
      delayFactor: 1.05,
      segments: [
        { startPolylinePointIndex: 0, endPolylinePointIndex: 26, speed: "NORMAL" },
        { startPolylinePointIndex: 26, endPolylinePointIndex: 31, speed: "SLOW" },
        { startPolylinePointIndex: 31, endPolylinePointIndex: 36, speed: "NORMAL" },
      ],
    },
  ];

  return variants.map((variant) => {
    const points = buildCurvedMockPath(request.origin, request.destination, variant.offset, 36);
    const distanceMeters = Math.round(directDistance * variant.distanceFactor);
    const staticDurationSeconds = Math.max(180, Math.round(distanceMeters / speedBaseMps));
    const durationSeconds = Math.round(staticDurationSeconds * variant.delayFactor);
    const delaySeconds = Math.max(0, durationSeconds - staticDurationSeconds);
    const jamPercentage = calculateJamPercentage(variant.segments, points.length);
    const congestionLevel = classifyCongestion(durationSeconds, staticDurationSeconds, jamPercentage);

    const steps = buildMockSteps(points, distanceMeters, durationSeconds, variant.summary);
    const { alleyProfile, turnsCount } = analyzeAlleyProfile(steps, distanceMeters);

    return {
      id: variant.id,
      summary: variant.summary,
      distanceMeters,
      durationSeconds,
      staticDurationSeconds,
      delaySeconds,
      congestionLevel,
      jamPercentage,
      alleyProfile,
      turnsCount,
      tags: [],
      encodedPolyline: encodePolyline(points),
      trafficSegments: variant.segments,
      tunnelSegments: [],
      elevationMarkers: extractElevationMarkers(steps, [], points),
      steps,
    };
  });
}

export async function fetchRoutesFromProvider(
  request: ComputeRoutesRequest,
  trafficModel: "BEST_GUESS" | "PESSIMISTIC",
  isPeakHourVN: boolean,
): Promise<{ mode: RoutingProviderMode; routes: RouteOption[] }> {
  const env = getServerEnv();
  if (!env.isLiveGoogleApiEnabled && env.isLiveTomTomApiEnabled) {
    const routes = await fetchRoutesFromTomTom(request, env.tomtomApiKey);
    return { mode: "LIVE_TOMTOM", routes };
  }
  if (!env.isLiveGoogleApiEnabled) {
    return {
      mode: "DEMO_MOCK",
      routes: generateDemoRoutes(request, isPeakHourVN),
    };
  }

  const departureTime =
    request.departureTime ?? new Date(Date.now() + 60_000).toISOString();

  const body = {
    origin: {
      location: {
        latLng: { latitude: request.origin.lat, longitude: request.origin.lng },
      },
    },
    destination: {
      location: {
        latLng: { latitude: request.destination.lat, longitude: request.destination.lng },
      },
    },
    travelMode: request.travelMode,
    routingPreference: "TRAFFIC_AWARE_OPTIMAL",
    trafficModel,
    departureTime,
    computeAlternativeRoutes: true,
    routeModifiers: {
      avoidTolls: request.avoidTolls,
      avoidHighways: request.avoidHighways,
    },
    extraComputations: ["TRAFFIC_ON_POLYLINE"],
    languageCode: "vi",
    units: "METRIC",
  };

  const fieldMask = [
    "routes.description",
    "routes.distanceMeters",
    "routes.duration",
    "routes.staticDuration",
    "routes.polyline.encodedPolyline",
    "routes.travelAdvisory.speedReadingIntervals",
    "routes.legs.steps.distanceMeters",
    "routes.legs.steps.staticDuration",
    "routes.legs.steps.navigationInstruction",
    "routes.legs.steps.startLocation",
    "routes.legs.steps.endLocation",
  ].join(",");

  const response = await fetch(
    "https://routes.googleapis.com/directions/v2:computeRoutes",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": env.googleMapsServerApiKey,
        "X-Goog-FieldMask": fieldMask,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    },
  );

  const json = (await response.json()) as GoogleRoutesApiResponse;

  if (!response.ok || !json.routes || json.routes.length === 0) {
    logger.error("GoogleRoutesRepository", "Routes API failed", {
      status: response.status,
      error: json.error?.message ?? "No routes returned",
    });
    throw new AppError({
      code: "GOOGLE_API_ERROR",
      message: json.error?.message ?? "Google Routes API error",
      userMessage:
        "Không tìm thấy tuyến đường từ Google Maps. Kiểm tra lại API Key hoặc điểm đến.",
      statusCode: 502,
    });
  }

  const mapped: RouteOption[] = json.routes.map((route, idx) => {
    const encodedPolyline = route.polyline?.encodedPolyline ?? "";
    const decodedCount = encodedPolyline ? decodePolyline(encodedPolyline).length : 0;
    const durationSeconds = parseGoogleDurationSeconds(route.duration);
    const staticDurationSeconds =
      parseGoogleDurationSeconds(route.staticDuration) || durationSeconds;
    const delaySeconds = Math.max(0, durationSeconds - staticDurationSeconds);

    const trafficSegments: TrafficSegment[] = (
      route.travelAdvisory?.speedReadingIntervals ?? []
    ).map((seg) => ({
      startPolylinePointIndex: seg.startPolylinePointIndex ?? 0,
      endPolylinePointIndex: seg.endPolylinePointIndex ?? 0,
      speed: mapTrafficSpeed(seg.speed),
    }));

    const jamPercentage = calculateJamPercentage(trafficSegments, decodedCount);
    const congestionLevel = classifyCongestion(
      durationSeconds,
      staticDurationSeconds,
      jamPercentage,
    );

    const steps: NavigationStep[] = (route.legs?.[0]?.steps ?? []).map((step) => {
      const instruction = step.navigationInstruction?.instructions ?? "Tiếp tục di chuyển";
      const maneuver = step.navigationInstruction?.maneuver ?? "STRAIGHT";
      return {
        instruction,
        distanceMeters: step.distanceMeters ?? 0,
        durationSeconds: parseGoogleDurationSeconds(step.staticDuration),
        maneuver,
        elevationHint: detectStepElevationHint(instruction, maneuver),
        startLocation: {
          lat: step.startLocation?.latLng?.latitude ?? request.origin.lat,
          lng: step.startLocation?.latLng?.longitude ?? request.origin.lng,
        },
        endLocation: {
          lat: step.endLocation?.latLng?.latitude ?? request.destination.lat,
          lng: step.endLocation?.latLng?.longitude ?? request.destination.lng,
        },
      };
    });

    const distanceMeters = route.distanceMeters ?? 0;
    const { alleyProfile, turnsCount } = analyzeAlleyProfile(steps, distanceMeters);
    const decodedPoints = encodedPolyline ? decodePolyline(encodedPolyline) : [];

    return {
      id: `google-route-${idx}`,
      summary: route.description || `Tuyến đường #${idx + 1}`,
      distanceMeters,
      durationSeconds,
      staticDurationSeconds,
      delaySeconds,
      congestionLevel,
      jamPercentage,
      alleyProfile,
      turnsCount,
      tags: [],
      encodedPolyline,
      trafficSegments,
      tunnelSegments: [],
      elevationMarkers: extractElevationMarkers(steps, [], decodedPoints),
      steps,
    };
  });

  return { mode: "LIVE_GOOGLE", routes: mapped };
}
