import type { LatLng } from "@/types/geo";

interface LiveTelemetryFrame {
  active: boolean;
  position: LatLng | null;
  heading: number;
  speedMps: number;
  updatedAt: number;
  // Pre-warmed background GPS state (available even before pressing Start Moving)
  lastKnownPosition: LatLng | null;
  lastKnownHeading: number;
  lastKnownAccuracy: number | null;
  lastKnownAt: number;
}

/**
 * Lightweight mutable telemetry bus read directly by the 60fps map animation loop.
 * Avoids triggering 60fps React re-renders on mobile devices while keeping camera & marker silky smooth.
 */
export const liveTelemetryBus: LiveTelemetryFrame = {
  active: false,
  position: null,
  heading: 0,
  speedMps: 0,
  updatedAt: 0,
  lastKnownPosition: null,
  lastKnownHeading: 0,
  lastKnownAccuracy: null,
  lastKnownAt: 0,
};

export function pushLiveTelemetryFrame(
  position: LatLng,
  heading: number,
  speedMps = 0,
): void {
  liveTelemetryBus.active = true;
  liveTelemetryBus.position = position;
  liveTelemetryBus.heading = heading;
  liveTelemetryBus.speedMps = Math.max(0, speedMps);
  liveTelemetryBus.updatedAt = performance.now();
}

export function pushPrewarmLocation(
  position: LatLng,
  heading: number,
  accuracy: number | null,
): void {
  liveTelemetryBus.lastKnownPosition = position;
  liveTelemetryBus.lastKnownHeading = heading;
  liveTelemetryBus.lastKnownAccuracy = accuracy;
  liveTelemetryBus.lastKnownAt = performance.now();
}

export function clearLiveTelemetryFrame(): void {
  liveTelemetryBus.active = false;
  liveTelemetryBus.position = null;
  liveTelemetryBus.heading = 0;
  liveTelemetryBus.speedMps = 0;
  liveTelemetryBus.updatedAt = 0;
}
