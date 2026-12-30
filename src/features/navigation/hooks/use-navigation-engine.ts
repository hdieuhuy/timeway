"use client";

import * as React from "react";
import { decodePolyline } from "@/features/map-3d/utils/polyline-decoder";
import {
  clearLiveTelemetryFrame,
  liveTelemetryBus,
  pushLiveTelemetryFrame,
  pushPrewarmLocation,
} from "@/features/navigation/utils/live-telemetry-bus";
import {
  calculateBearingDegrees,
  calculateDistanceMeters,
  interpolateAlongRoute,
  interpolateBearing,
  snapPointToRoute,
} from "@/features/navigation/utils/snap-to-route";
import { useNavigationStore } from "@/stores/navigation-store";
import type { RouteOption } from "@/types/geo";

interface UseNavigationEngineOptions {
  activeRoute: RouteOption | null;
  onOffRoute?: (position: { lat: number; lng: number }) => void;
}

const OFF_ROUTE_THRESHOLD_METERS = 50;
const REROUTE_COOLDOWN_MS = 25_000;
const MAX_ACCEPTED_GPS_ACCURACY_METERS = 250;
const HUD_UPDATE_INTERVAL_MS = 250;

export function useNavigationEngine({
  activeRoute,
  onOffRoute,
}: UseNavigationEngineOptions): void {
  const isNavigating = useNavigationStore((s) => s.isNavigating);
  const source = useNavigationStore((s) => s.source);
  const isSimPaused = useNavigationStore((s) => s.isSimPaused);
  const simSpeedMultiplier = useNavigationStore((s) => s.simSpeedMultiplier);
  const offRouteTriggerCount = useNavigationStore((s) => s.offRouteTriggerCount);
  const updateTelemetry = useNavigationStore((s) => s.updateTelemetry);
  const stopNavigation = useNavigationStore((s) => s.stopNavigation);
  const setGpsError = useNavigationStore((s) => s.setGpsError);

  const polyline = React.useMemo(
    () => (activeRoute ? decodePolyline(activeRoute.encodedPolyline) : []),
    [activeRoute],
  );

  // Keep latest route/callbacks in refs so GPS watchPosition never tears down & restarts on reroute
  const activeRouteRef = React.useRef<RouteOption | null>(activeRoute);
  const polylineRef = React.useRef(polyline);
  const onOffRouteRef = React.useRef(onOffRoute);

  React.useEffect(() => {
    activeRouteRef.current = activeRoute;
    polylineRef.current = polyline;
  }, [activeRoute, polyline]);

  React.useEffect(() => {
    onOffRouteRef.current = onOffRoute;
  }, [onOffRoute]);

  const progressRef = React.useRef(0);
  const headingRef = React.useRef(0);
  const lastGpsPosRef = React.useRef<{ lat: number; lng: number } | null>(null);
  const hasInitialFixRef = React.useRef(false);
  const lastRerouteAtRef = React.useRef(0);
  const lastHudUpdateAtRef = React.useRef(0);
  const lastHandledOffRouteTriggerRef = React.useRef(offRouteTriggerCount);
  const simSpeedRef = React.useRef(simSpeedMultiplier);
  const isPausedRef = React.useRef(isSimPaused);

  React.useEffect(() => {
    simSpeedRef.current = simSpeedMultiplier;
  }, [simSpeedMultiplier]);

  React.useEffect(() => {
    isPausedRef.current = isSimPaused;
  }, [isSimPaused]);

  React.useEffect(() => {
    if (!isNavigating) {
      clearLiveTelemetryFrame();
    }
  }, [isNavigating]);

  // 0) GPS Pre-warm: keep iOS/Android GPS warm in background when app is open so Start Moving locks in 0ms
  React.useEffect(() => {
    if (isNavigating) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) return;

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const accuracy = Math.round(pos.coords.accuracy);
        if (accuracy > 350) return;
        const heading =
          typeof pos.coords.heading === "number" &&
          !Number.isNaN(pos.coords.heading) &&
          pos.coords.heading >= 0
            ? pos.coords.heading
            : liveTelemetryBus.lastKnownHeading;
        pushPrewarmLocation(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          heading,
          accuracy,
        );
      },
      () => undefined,
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15_000 },
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [isNavigating]);

  // Manual off-route test trigger for Simulator
  React.useEffect(() => {
    if (offRouteTriggerCount === lastHandledOffRouteTriggerRef.current) return;
    lastHandledOffRouteTriggerRef.current = offRouteTriggerCount;

    const currentPos = useNavigationStore.getState().currentPosition;
    if (!isNavigating || !currentPos || !onOffRouteRef.current) return;

    const shifted = {
      lat: currentPos.lat + 0.0008,
      lng: currentPos.lng + 0.0008,
    };
    const state = useNavigationStore.getState();
    const nextHeading = (state.heading + 65) % 360;
    pushLiveTelemetryFrame(shifted, nextHeading);
    updateTelemetry({
      currentPosition: shifted,
      heading: nextHeading,
      speedKmh: 22,
      progressRatio: state.progressRatio,
      remainingDistanceMeters: state.remainingDistanceMeters,
      remainingDurationSeconds: state.remainingDurationSeconds,
      activeStepIndex: state.activeStepIndex,
      isOffRoute: true,
    });
    onOffRouteRef.current(shifted);
  }, [offRouteTriggerCount, isNavigating, updateTelemetry]);

  const resolveActiveStepIndex = React.useCallback(
    (traveledMeters: number, steps: RouteOption["steps"]): number => {
      if (steps.length === 0) return 0;
      let acc = 0;
      for (let i = 0; i < steps.length; i++) {
        acc += Math.max(20, steps[i].distanceMeters);
        if (traveledMeters <= acc) {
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

  // 1) GPS Simulator loop (smooth 60fps bus + throttled React HUD updates)
  React.useEffect(() => {
    if (!isNavigating || source !== "SIMULATOR" || !activeRoute || polyline.length < 2) {
      return;
    }

    progressRef.current = 0;
    const startFrame = interpolateAlongRoute(polyline, 0);
    headingRef.current = startFrame.heading;
    pushLiveTelemetryFrame(startFrame.position, startFrame.heading);

    let rafId = 0;
    let lastTs = performance.now();
    lastHudUpdateAtRef.current = 0;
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
      headingRef.current = interpolateBearing(headingRef.current, heading, 0.16);
      pushLiveTelemetryFrame(position, headingRef.current);

      // Throttle React store updates to ~4Hz to keep mobile/desktop UI silky smooth
      if (now - lastHudUpdateAtRef.current >= HUD_UPDATE_INTERVAL_MS || progressRef.current >= 1) {
        lastHudUpdateAtRef.current = now;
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
      .catch(() => undefined);
    return () => {
      void wakeLock?.release();
    };
  }, [isNavigating, source]);

  // 2) Real GPS Geolocation watcher (stable single session; never restarts on reroute)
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
    lastRerouteAtRef.current = 0;
    let lastGpsTimestampMs = 0;

    // Instant 0ms warm-start if pre-warmed GPS location is fresh (< 20s)
    if (
      liveTelemetryBus.lastKnownPosition &&
      performance.now() - liveTelemetryBus.lastKnownAt < 20_000
    ) {
      const warmPos = liveTelemetryBus.lastKnownPosition;
      const route = activeRouteRef.current;
      const line = polylineRef.current;
      const snapped = route && line.length >= 2 ? snapPointToRoute(warmPos, line) : null;
      const isOffRoute = snapped
        ? snapped.distanceToRouteMeters > OFF_ROUTE_THRESHOLD_METERS
        : false;
      const startPos = snapped && !isOffRoute ? snapped.snappedPoint : warmPos;
      const startHeading =
        snapped && !isOffRoute ? snapped.heading : liveTelemetryBus.lastKnownHeading;

      headingRef.current = startHeading;
      hasInitialFixRef.current = true;
      lastGpsPosRef.current = warmPos;
      lastGpsTimestampMs = performance.now();

      pushLiveTelemetryFrame(startPos, startHeading, 0);
      updateTelemetry({
        currentPosition: startPos,
        heading: startHeading,
        speedKmh: 0,
        progressRatio: snapped ? snapped.progressRatio : 0,
        remainingDistanceMeters: route?.distanceMeters ?? 0,
        remainingDurationSeconds: route?.durationSeconds ?? 0,
        activeStepIndex: 0,
        isOffRoute,
        gpsAccuracyMeters: liveTelemetryBus.lastKnownAccuracy,
      });

      if (isOffRoute && onOffRouteRef.current) {
        lastRerouteAtRef.current = Date.now();
        onOffRouteRef.current(warmPos);
      }
    }

    const handleGpsSample = (pos: GeolocationPosition): void => {
      const accuracy = Math.round(pos.coords.accuracy);
      if (hasInitialFixRef.current && accuracy > MAX_ACCEPTED_GPS_ACCURACY_METERS) {
        return;
      }

      const nowPerf = performance.now();
      const rawPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      const prevPos = lastGpsPosRef.current;
      const movedMeters = prevPos ? calculateDistanceMeters(prevPos, rawPos) : 999;
      const dtSec = lastGpsTimestampMs > 0 ? Math.max(0.2, (nowPerf - lastGpsTimestampMs) / 1000) : 1;

      // Derive velocity (m/s) from native GPS speed or distance/dt fallback for Dead Reckoning
      const rawSpeedMps =
        typeof pos.coords.speed === "number" &&
        !Number.isNaN(pos.coords.speed) &&
        pos.coords.speed >= 0
          ? pos.coords.speed
          : prevPos && movedMeters < 120
            ? movedMeters / dtSec
            : 0;

      // Ignore tiny stationary GPS jitter (< 1.8m) after initial lock so vehicle doesn't shake at red lights
      if (hasInitialFixRef.current && movedMeters < 1.8 && rawSpeedMps < 0.8) {
        pushLiveTelemetryFrame(
          liveTelemetryBus.position ?? rawPos,
          headingRef.current,
          0,
        );
        return;
      }

      let computedHeading = headingRef.current;
      if (
        typeof pos.coords.heading === "number" &&
        !Number.isNaN(pos.coords.heading) &&
        pos.coords.heading >= 0 &&
        rawSpeedMps > 1
      ) {
        computedHeading = pos.coords.heading;
      } else if (prevPos && movedMeters >= 2.5) {
        computedHeading = calculateBearingDegrees(prevPos, rawPos);
      }

      const route = activeRouteRef.current;
      const line = polylineRef.current;
      const hasRoute = Boolean(route && line.length >= 2);
      const snapped = hasRoute ? snapPointToRoute(rawPos, line) : null;
      const isOffRoute = snapped
        ? snapped.distanceToRouteMeters > OFF_ROUTE_THRESHOLD_METERS
        : false;
      const targetPos = snapped && !isOffRoute ? snapped.snappedPoint : rawPos;

      if (!hasInitialFixRef.current && snapped && !isOffRoute) {
        computedHeading = snapped.heading;
      }

      headingRef.current = hasInitialFixRef.current
        ? interpolateBearing(headingRef.current, computedHeading, 0.42)
        : computedHeading;
      hasInitialFixRef.current = true;
      lastGpsPosRef.current = rawPos;
      lastGpsTimestampMs = nowPerf;

      // Also keep prewarm cache updated
      pushPrewarmLocation(rawPos, headingRef.current, accuracy);

      // Push immediately to 60fps Dead-Reckoning interpolation bus
      pushLiveTelemetryFrame(targetPos, headingRef.current, Math.min(rawSpeedMps, 35));

      const progress = snapped ? snapped.progressRatio : 0;
      const remainingRatio = Math.max(0, 1 - progress);
      const totalDist = route?.distanceMeters ?? 0;
      const totalDur = route?.durationSeconds ?? 0;
      const traveledMeters = totalDist * progress;
      const activeStepIndex = route
        ? resolveActiveStepIndex(traveledMeters, route.steps)
        : 0;

      updateTelemetry({
        currentPosition: targetPos,
        heading: headingRef.current,
        speedKmh: Math.max(0, Math.round(rawSpeedMps * 3.6)),
        progressRatio: progress,
        remainingDistanceMeters: Math.round(totalDist * remainingRatio),
        remainingDurationSeconds: Math.round(totalDur * remainingRatio),
        activeStepIndex,
        isOffRoute,
        gpsAccuracyMeters: accuracy,
      });

      const now = Date.now();
      const shouldReroute =
        isOffRoute &&
        Boolean(onOffRouteRef.current) &&
        (lastRerouteAtRef.current === 0 || now - lastRerouteAtRef.current > REROUTE_COOLDOWN_MS);

      if (shouldReroute && onOffRouteRef.current) {
        lastRerouteAtRef.current = now;
        onOffRouteRef.current(rawPos);
      }
    };

    const handleGpsError = (err: GeolocationPositionError): void => {
      if (err.code === err.PERMISSION_DENIED) {
        setGpsError(
          "Bạn đã từ chối quyền vị trí GPS. Hãy bật quyền Vị trí cho Chrome/Safari trong Cài đặt iPhone.",
        );
        stopNavigation();
        return;
      }
      setGpsError("Tín hiệu GPS đang yếu... Đang tiếp tục dò vị trí của bạn.");
    };

    const watchId = navigator.geolocation.watchPosition(handleGpsSample, handleGpsError, {
      enableHighAccuracy: true,
      maximumAge: 2000,
      timeout: 15_000,
    });

    return () => navigator.geolocation.clearWatch(watchId);
  }, [
    isNavigating,
    source,
    updateTelemetry,
    setGpsError,
    stopNavigation,
    resolveActiveStepIndex,
  ]);
}
