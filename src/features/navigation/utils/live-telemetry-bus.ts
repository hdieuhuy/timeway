import type { LatLng } from "@/types/geo";

interface LiveTelemetryFrame {
  active: boolean;
  position: LatLng | null;
  heading: number;
  updatedAt: number;
}

/**
 * Lightweight mutable telemetry bus read directly by the 60fps map animation loop.
 * Avoids triggering 60fps React re-renders on mobile devices while keeping camera & marker silky smooth.
 */
export const liveTelemetryBus: LiveTelemetryFrame = {
  active: false,
  position: null,
  heading: 0,
  updatedAt: 0,
};

export function pushLiveTelemetryFrame(position: LatLng, heading: number): void {
  liveTelemetryBus.active = true;
  liveTelemetryBus.position = position;
  liveTelemetryBus.heading = heading;
  liveTelemetryBus.updatedAt = performance.now();
}

export function clearLiveTelemetryFrame(): void {
  liveTelemetryBus.active = false;
  liveTelemetryBus.position = null;
  liveTelemetryBus.heading = 0;
  liveTelemetryBus.updatedAt = 0;
}
