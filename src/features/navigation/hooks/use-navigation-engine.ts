"use client";

import * as React from "react";
import { decodePolyline } from "@/features/map-3d/utils/polyline-decoder";
import {
  calculateBearingDegrees,
  calculateDistanceMeters,
  interpolateAlongRoute,
  interpolateBearing,
  snapPointToRoute,
} from "@/features/navigation/utils/snap-to-route";
import { useMapStore } from "@/stores/map-store";
import { useNavigationStore } from "@/stores/navigation-store";
import type { RouteOption } from "@/types/geo";

interface UseNavigationEngineOptions {
  activeRoute: RouteOption | null;
  onOffRoute?: (position: { lat: number; lng: number }) => void;
}

const OFF_ROUTE_THRESHOLD_METERS = 45;
const REROUTE_COOLDOWN_MS = 30_000;
const MAX_ACCEPTED_GPS_ACCURACY_METERS = 250;

export function useNavigationEngine({
  activeRoute,
  onOffRoute,
}: UseNavigationEngineOptions): void {
  const isNavigating = useNavigationStore((s) => s.isNavigating);
  const source = useNavigationStore((s) => s.source);
  const isSimPaused = useNavigationStore((s) => s.isSimPaused);
  const simSpeedMultiplier = useNavigationStore((s) => s.simSpeedMultiplier);
  const offRouteTriggerCount = useNavigationStore((s) => s.offRouteTriggerCount);
  const followCamera = useNavigationStore((s) => s.followCamera);
  const updateTelemetry = useNavigationStore((s) => s.updateTelemetry);
  const stopNavigation = useNavigationStore((s) => s.stopNavigation);
  const setGpsError = useNavigationStore((s) => s.setGpsError);
  const setCamera = useMapStore((s) => s.setCamera);

  const polyline = React.useMemo(
    () => (activeRoute ? decodePolyline(activeRoute.encodedPolyline) : []),
    [activeRoute],
  );

  const progressRef = React.useRef(0);
  const headingRef = React.useRef(0);
  const lastGpsPosRef = React.useRef<{ lat: number; lng: number } | null>(null);
  const hasInitialFixRef = React.useRef(false);
  const lastRerouteAtRef = React.useRef(0);
  const lastHandledOffRouteTriggerRef = React.useRef(offRouteTriggerCount);
  const simSpeedRef = React.useRef(simSpeedMultiplier);
  const isPausedRef = React.useRef(isSimPaused);
  const followRef = React.useRef(followCamera);

  // Manual off-route test trigger for Simulator
  React.useEffect(() => {
    if (offRouteTriggerCount === lastHandledOffRouteTriggerRef.current) return;
    lastHandledOffRouteTriggerRef.current = offRouteTriggerCount;

    const currentPos = useNavigationStore.getState().currentPosition;
    if (!isNavigating || !currentPos || !onOffRoute) return;

    // Shift ~90m perpendicular to trigger realistic off-route re-routing
    const shifted = {
      lat: currentPos.lat + 0.0008,
      lng: currentPos.lng + 0.0008,
    };
    const state = useNavigationStore.getState();
    updateTelemetry({
      currentPosition: shifted,
      heading: (state.heading + 65) % 360,
      speedKmh: 22,
      progressRatio: state.progressRatio,
      remainingDistanceMeters: state.remainingDistanceMeters,
      remainingDurationSeconds: state.remainingDurationSeconds,
      activeStepIndex: state.activeStepIndex,
      isOffRoute: true,
    });
    onOffRoute(shifted);
  }, [offRouteTriggerCount, isNavigating, onOffRoute, updateTelemetry]);

  React.useEffect(() => {
    simSpeedRef.current = simSpeedMultiplier;
  }, [simSpeedMultiplier]);

  React.useEffect(() => {
    isPausedRef.current = isSimPaused;
  }, [isSimPaused]);

  React.useEffect(() => {
    followRef.current = followCamera;
  }, [followCamera]);

  // Reset simulator progress & align initial heading directly along route start (A -> B)
  React.useEffect(() => {
    if (isNavigating && polyline.length >= 2) {
      progressRef.current = 0;
      const startFrame = interpolateAlongRoute(polyline, 0);
      headingRef.current = startFrame.heading;
    }
  }, [isNavigating, activeRoute?.id, polyline]);

  // Helper: find active step index accurately by traveled distance
  const resolveActiveStepIndex = React.useCallback(
    (traveledMeters: number, steps: RouteOption["steps"]): number => {
      if (steps.length === 0) return 0;
      let acc = 0;
      for (let i = 0; i < steps.length; i++) {
        acc += Math.max(20, steps[i].distanceMeters);
        if (traveledMeters <= acc) {
          // Look ahead slightly (~60m before maneuver) so bridge/turn banner appears in time
          if (i + 1 < steps.length && acc - traveledMeters <= 60) {
            return i + 1;
          }
          return i;
        }
      }
      return steps.length - 1;
    },
    [],
  );

  // 1) GPS Simulator 60fps loop
  React.useEffect(() => {
    if (!isNavigating || source !== "SIMULATOR" || !activeRoute || polyline.length < 2) {
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();
    // Base simulation completes route in ~45 seconds at 1x speed
    const baseSimDurationSeconds = Math.max(25, Math.min(75, activeRoute.durationSeconds / 12));

    const tick = (now: number) => {
      const dtSeconds = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (!isPausedRef.current) {
        const deltaProgress = (dtSeconds * simSpeedRef.current) / baseSimDurationSeconds;
        progressRef.current = Math.min(1, progressRef.current + deltaProgress);
      }

      const { position, heading, segmentIndex } = interpolateAlongRoute(
        polyline,
        progressRef.current,
      );
      headingRef.current = interpolateBearing(headingRef.current, heading, 0.14);

      const segSpeed = activeRoute.trafficSegments.find(
        (seg) =>
          segmentIndex >= seg.startPolylinePointIndex &&
          segmentIndex <= seg.endPolylinePointIndex,
      )?.speed;

      const simulatedSpeedKmh =
        segSpeed === "TRAFFIC_JAM" ? 8 : segSpeed === "SLOW" ? 19 : 38;

      const remainingRatio = Math.max(0, 1 - progressRef.current);
      const traveledMeters = activeRoute.distanceMeters * progressRef.current;
      const activeStepIndex = resolveActiveStepIndex(traveledMeters, activeRoute.steps);

      updateTelemetry({
        currentPosition: position,
        heading: headingRef.current,
        speedKmh: isPausedRef.current ? 0 : simulatedSpeedKmh,
        progressRatio: progressRef.current,
        remainingDistanceMeters: Math.round(activeRoute.distanceMeters * remainingRatio),
        remainingDurationSeconds: Math.round(activeRoute.durationSeconds * remainingRatio),
        activeStepIndex,
        isOffRoute: false,
      });

      if (followRef.current) {
        setCamera({
          center: position,
          heading: headingRef.current,
          tilt: 60,
          zoom: 18,
        });
      }

      if (progressRef.current >= 1) {
        stopNavigation();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    isNavigating,
    source,
    activeRoute,
    polyline,
    updateTelemetry,
    setCamera,
    stopNavigation,
    resolveActiveStepIndex,
  ]);

  // Keep device screen awake while navigating on road
  React.useEffect(() => {
    if (!isNavigating || source !== "GPS_REAL") return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    const navWithWakeLock = navigator as Navigator & {
      wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
    };
    navWithWakeLock.wakeLock
      ?.request("screen")
      .then((lock) => {
        wakeLock = lock;
      })
      .catch(() => {
        // Ignore if browser blocks wakeLock
      });
    return () => {
      void wakeLock?.release();
    };
  }, [isNavigating, source]);

  // 2) Real GPS Geolocation watcher (instant lock + live movement + auto-reroute)
  React.useEffect(() => {
    if (!isNavigating || source !== "GPS_REAL") {
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Trình duyệt không hỗ trợ định vị GPS. Hãy dùng chế độ Mô phỏng.");
      stopNavigation();
      return;
    }

    hasInitialFixRef.current = false;
    lastGpsPosRef.current = null;

    const handleGpsSample = (pos: GeolocationPosition): void => {
      const accuracy = Math.round(pos.coords.accuracy);
      // Always accept the first fix so the user sees their position immediately;
      // filter out extremely noisy samples (> 250m) afterwards.
      if (hasInitialFixRef.current && accuracy > MAX_ACCEPTED_GPS_ACCURACY_METERS) {
        return;
      }

      const rawPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      const prevPos = lastGpsPosRef.current;

      let computedHeading = headingRef.current;
      if (
        typeof pos.coords.heading === "number" &&
        !Number.isNaN(pos.coords.heading) &&
        pos.coords.heading >= 0
      ) {
        computedHeading = pos.coords.heading;
      } else if (prevPos && calculateDistanceMeters(prevPos, rawPos) >= 3) {
        computedHeading = calculateBearingDegrees(prevPos, rawPos);
      }

      const hasRoute = Boolean(activeRoute && polyline.length >= 2);
      const snapped = hasRoute ? snapPointToRoute(rawPos, polyline) : null;
      const isOffRoute = snapped
        ? snapped.distanceToRouteMeters > OFF_ROUTE_THRESHOLD_METERS
        : false;
      const targetPos = snapped && !isOffRoute ? snapped.snappedPoint : rawPos;

      if (!hasInitialFixRef.current && snapped && !isOffRoute) {
        computedHeading = snapped.heading;
      }

      headingRef.current = hasInitialFixRef.current
        ? interpolateBearing(headingRef.current, computedHeading, 0.45)
        : computedHeading;
      hasInitialFixRef.current = true;
      lastGpsPosRef.current = rawPos;

      const progress = snapped ? snapped.progressRatio : 0;
      const remainingRatio = Math.max(0, 1 - progress);
      const totalDist = activeRoute?.distanceMeters ?? 0;
      const totalDur = activeRoute?.durationSeconds ?? 0;
      const traveledMeters = totalDist * progress;
      const activeStepIndex = activeRoute
        ? resolveActiveStepIndex(traveledMeters, activeRoute.steps)
        : 0;

      updateTelemetry({
        currentPosition: targetPos,
        heading: headingRef.current,
        speedKmh: Math.max(0, Math.round((pos.coords.speed ?? 0) * 3.6)),
        progressRatio: progress,
        remainingDistanceMeters: Math.round(totalDist * remainingRatio),
        remainingDurationSeconds: Math.round(totalDur * remainingRatio),
        activeStepIndex,
        isOffRoute,
        gpsAccuracyMeters: accuracy,
      });

      if (followRef.current) {
        setCamera({
          center: targetPos,
          heading: headingRef.current,
          tilt: 65,
          zoom: 18.2,
        });
      }

      // Immediately re-route if user starts moving away from the planned origin,
      // or after cooldown while driving off-route
      const now = Date.now();
      const shouldReroute =
        isOffRoute &&
        Boolean(onOffRoute) &&
        (lastRerouteAtRef.current === 0 || now - lastRerouteAtRef.current > REROUTE_COOLDOWN_MS);

      if (shouldReroute && onOffRoute) {
        lastRerouteAtRef.current = now;
        onOffRoute(rawPos);
      }
    };

    const handleGpsError = (err: GeolocationPositionError): void => {
      if (err.code === err.PERMISSION_DENIED) {
        setGpsError(
          "Bạn đã từ chối quyền vị trí GPS. Hãy bật quyền Vị trí cho trình duyệt trong Cài đặt để di chuyển theo GPS.",
        );
        stopNavigation();
        return;
      }
      setGpsError("Đang tìm tín hiệu GPS yếu... Hãy đảm bảo đã bật Định vị trên thiết bị.");
    };

    // Request an immediate position lock while starting continuous watchPosition
    navigator.geolocation.getCurrentPosition(handleGpsSample, () => undefined, {
      enableHighAccuracy: true,
      maximumAge: 3000,
      timeout: 8000,
    });

    const watchId = navigator.geolocation.watchPosition(handleGpsSample, handleGpsError, {
      enableHighAccuracy: true,
      maximumAge: 1000,
      timeout: 15_000,
    });

    return () => navigator.geolocation.clearWatch(watchId);
  }, [
    isNavigating,
    source,
    activeRoute,
    polyline,
    updateTelemetry,
    setCamera,
    setGpsError,
    stopNavigation,
    onOffRoute,
    resolveActiveStepIndex,
  ]);
}
