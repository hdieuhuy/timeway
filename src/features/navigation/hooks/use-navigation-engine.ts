"use client";

import * as React from "react";
import { decodePolyline } from "@/features/map-3d/utils/polyline-decoder";
import {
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

const OFF_ROUTE_THRESHOLD_METERS = 35;
const REROUTE_COOLDOWN_MS = 45_000;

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

  // 2) Real GPS Geolocation watcher
  React.useEffect(() => {
    if (!isNavigating || source !== "GPS_REAL" || !activeRoute || polyline.length < 2) {
      return;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsError("Trình duyệt không hỗ trợ định vị GPS. Hãy dùng chế độ Mô phỏng 3D.");
      stopNavigation();
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (pos.coords.accuracy > 60) {
          return;
        }
        const rawPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const snapped = snapPointToRoute(rawPos, polyline);
        const isOffRoute = snapped.distanceToRouteMeters > OFF_ROUTE_THRESHOLD_METERS;
        const targetPos = isOffRoute ? rawPos : snapped.snappedPoint;
        const rawHeading =
          typeof pos.coords.heading === "number" && !Number.isNaN(pos.coords.heading)
            ? pos.coords.heading
            : snapped.heading;

        headingRef.current = interpolateBearing(headingRef.current, rawHeading, 0.35);

        const remainingRatio = Math.max(0, 1 - snapped.progressRatio);
        const stepCount = Math.max(1, activeRoute.steps.length);
        const activeStepIndex = Math.min(
          stepCount - 1,
          Math.floor(snapped.progressRatio * stepCount),
        );

        updateTelemetry({
          currentPosition: targetPos,
          heading: headingRef.current,
          speedKmh: Math.max(0, Math.round((pos.coords.speed ?? 0) * 3.6)),
          progressRatio: snapped.progressRatio,
          remainingDistanceMeters: Math.round(activeRoute.distanceMeters * remainingRatio),
          remainingDurationSeconds: Math.round(activeRoute.durationSeconds * remainingRatio),
          activeStepIndex,
          isOffRoute,
        });

        if (followRef.current) {
          setCamera({
            center: targetPos,
            heading: headingRef.current,
            tilt: 60,
            zoom: 18.5,
          });
        }

        if (isOffRoute && onOffRoute && Date.now() - lastRerouteAtRef.current > REROUTE_COOLDOWN_MS) {
          lastRerouteAtRef.current = Date.now();
          onOffRoute(rawPos);
        }
      },
      (err) => {
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? "Bạn đã từ chối quyền GPS. Chuyển sang chế độ Mô phỏng 3D để trải nghiệm ngay."
            : "Không thể lấy tín hiệu GPS hiện tại. Hãy kiểm tra kết nối định vị.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10_000 },
    );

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
  ]);
}
