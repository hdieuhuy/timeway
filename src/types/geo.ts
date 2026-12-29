export interface LatLng {
  lat: number;
  lng: number;
}

export type TravelMode = "TWO_WHEELER" | "DRIVE";

export type AlleyPreference = "MAIN_ROADS" | "BALANCED" | "ALLEY_BYPASS";

export type AlleyProfile = "MAIN_ROAD" | "MEDIUM_ALLEY" | "NARROW_ALLEY";

export type PeakHourMode = "AUTO" | "BEST_GUESS" | "PESSIMISTIC";

export type TrafficSpeed = "NORMAL" | "SLOW" | "TRAFFIC_JAM";

export type CongestionLevel = "SMOOTH" | "MODERATE" | "HEAVY";

export type RouteTag = "FASTEST" | "LEAST_CONGESTED" | "SHORTEST";

export type ElevationHint =
  | "BRIDGE_UP"
  | "BRIDGE_DOWN"
  | "TUNNEL"
  | "KEEP_LEFT"
  | "KEEP_RIGHT";

export interface RouteElevationMarker {
  id: string;
  type: ElevationHint;
  label: string;
  location: LatLng;
}

export interface TunnelSegment {
  startPolylinePointIndex: number;
  endPolylinePointIndex: number;
}

export interface PlaceSummary {
  placeId: string;
  name: string;
  address: string;
  location: LatLng;
}

export interface TrafficSegment {
  startPolylinePointIndex: number;
  endPolylinePointIndex: number;
  speed: TrafficSpeed;
}

export interface NavigationStep {
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuver: string;
  streetName?: string;
  elevationHint?: ElevationHint;
  startLocation: LatLng;
  endLocation: LatLng;
}

export interface RouteOption {
  id: string;
  summary: string;
  distanceMeters: number;
  durationSeconds: number;
  staticDurationSeconds: number;
  delaySeconds: number;
  congestionLevel: CongestionLevel;
  jamPercentage: number;
  alleyProfile: AlleyProfile;
  turnsCount: number;
  tags: RouteTag[];
  encodedPolyline: string;
  trafficSegments: TrafficSegment[];
  tunnelSegments: TunnelSegment[];
  elevationMarkers: RouteElevationMarker[];
  steps: NavigationStep[];
}

export type RoutingProviderMode = "LIVE_GOOGLE" | "LIVE_TOMTOM" | "DEMO_MOCK";

export interface ComputeRoutesResponse {
  mode: RoutingProviderMode;
  isPeakHourVN: boolean;
  peakHourWarning: string | null;
  computedAt: string;
  routes: RouteOption[];
}
