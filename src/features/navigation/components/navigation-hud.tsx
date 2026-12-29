"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Gauge,
  Pause,
  Play,
  Shuffle,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { slideUpVariants } from "@/animations/slide";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useNavigationStore } from "@/stores/navigation-store";
import type { RouteOption } from "@/types/geo";

interface NavigationHudProps {
  activeRoute: RouteOption | null;
}

function formatDistance(meters: number): string {
  if (meters >= 1000) {
    return `${(meters / 1000).toFixed(1)} km`;
  }
  return `${Math.max(0, Math.round(meters))} m`;
}

function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}g ${m}p`;
  }
  return `${mins} phút`;
}

function renderManeuverIcon(maneuver?: string): React.ReactElement {
  const m = (maneuver ?? "").toUpperCase();
  if (m.includes("LEFT")) {
    return <CornerUpLeft className="h-7 w-7 text-white" aria-hidden="true" />;
  }
  if (m.includes("RIGHT")) {
    return <CornerUpRight className="h-7 w-7 text-white" aria-hidden="true" />;
  }
  return <ArrowUp className="h-7 w-7 text-white" aria-hidden="true" />;
}

export function NavigationHud({ activeRoute }: NavigationHudProps): React.ReactElement | null {
  const isNavigating = useNavigationStore((s) => s.isNavigating);
  const source = useNavigationStore((s) => s.source);
  const gpsStatus = useNavigationStore((s) => s.gpsStatus);
  const gpsAccuracyMeters = useNavigationStore((s) => s.gpsAccuracyMeters);
  const voiceEnabled = useNavigationStore((s) => s.voiceEnabled);
  const isSimPaused = useNavigationStore((s) => s.isSimPaused);
  const simSpeedMultiplier = useNavigationStore((s) => s.simSpeedMultiplier);
  const speedKmh = useNavigationStore((s) => s.speedKmh);
  const progressRatio = useNavigationStore((s) => s.progressRatio);
  const remainingDistanceMeters = useNavigationStore((s) => s.remainingDistanceMeters);
  const remainingDurationSeconds = useNavigationStore((s) => s.remainingDurationSeconds);
  const activeStepIndex = useNavigationStore((s) => s.activeStepIndex);
  const isOffRoute = useNavigationStore((s) => s.isOffRoute);
  const toggleVoice = useNavigationStore((s) => s.toggleVoice);
  const toggleSimPause = useNavigationStore((s) => s.toggleSimPause);
  const setSimSpeedMultiplier = useNavigationStore((s) => s.setSimSpeedMultiplier);
  const triggerSimOffRoute = useNavigationStore((s) => s.triggerSimOffRoute);
  const stopNavigation = useNavigationStore((s) => s.stopNavigation);

  if (!isNavigating || !activeRoute) {
    return null;
  }

  const currentStep = activeRoute.steps[activeStepIndex] ?? activeRoute.steps[0];

  return (
    <AnimatePresence>
      {/* Top Turn-by-Turn Driving Banner */}
      <motion.div
        key="nav-top-banner"
        variants={slideUpVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="pointer-events-none absolute top-4 inset-x-4 z-30 flex justify-center"
      >
        <div className="pointer-events-auto flex w-full max-w-lg items-center gap-3.5 rounded-2xl border border-sky-400/40 bg-slate-950/92 px-4 py-3 text-white shadow-2xl backdrop-blur-md">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-600 shadow-inner">
            {renderManeuverIcon(currentStep?.maneuver)}
          </div>

          <div className="min-w-0 flex-1">
            {isOffRoute ? (
              <div className="flex items-center gap-1.5 text-sm font-bold text-rose-400">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Đi lệch tuyến — Đang tính lại đường mới...
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-sky-400">
                    {currentStep?.distanceMeters
                      ? `Sau ${formatDistance(currentStep.distanceMeters)}`
                      : "Tiếp theo"}
                  </span>
                  {currentStep?.elevationHint === "BRIDGE_UP" && (
                    <span className="rounded-md bg-indigo-500/90 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                      ↗ Lên cầu
                    </span>
                  )}
                  {currentStep?.elevationHint === "BRIDGE_DOWN" && (
                    <span className="rounded-md bg-amber-500/90 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-950 uppercase">
                      ↘ Xuống cầu
                    </span>
                  )}
                  {currentStep?.elevationHint === "TUNNEL" && (
                    <span className="rounded-md bg-violet-500/90 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                      ⇣ Hầm chui
                    </span>
                  )}
                  {currentStep?.elevationHint === "KEEP_LEFT" && (
                    <span className="rounded-md bg-sky-500/90 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase">
                      ↖ Đi làn trái
                    </span>
                  )}
                  {currentStep?.elevationHint === "KEEP_RIGHT" && (
                    <span className="rounded-md bg-cyan-500/90 px-1.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-950 uppercase">
                      ↗ Đi làn phải
                    </span>
                  )}
                </div>
                <p className="truncate text-base font-bold leading-snug text-white">
                  {currentStep?.instruction ?? "Tiếp tục đi thẳng theo tuyến đường"}
                </p>
              </>
            )}
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={toggleVoice}
            aria-label={voiceEnabled ? "Tắt giọng nói chỉ đường" : "Bật giọng nói chỉ đường"}
            title={voiceEnabled ? "Đang bật giọng nói tiếng Việt" : "Đã tắt giọng nói"}
            className="shrink-0 text-slate-200 hover:bg-slate-800 hover:text-white"
          >
            {voiceEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-slate-400" />}
          </Button>
        </div>
      </motion.div>

      {/* Bottom Compact Driving Control Dock */}
      <motion.div
        key="nav-bottom-dock"
        variants={slideUpVariants}
        initial="hidden"
        animate="visible"
        exit="exit"
        className="pointer-events-none absolute inset-x-4 bottom-4 z-30 flex justify-center"
      >
        <Card className="pointer-events-auto w-full max-w-lg border-slate-200/80 p-3.5 shadow-2xl dark:border-slate-800">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex flex-col items-center justify-center rounded-xl bg-slate-100 px-3 py-1.5 dark:bg-slate-900">
                <span className="text-lg font-extrabold leading-none text-slate-900 dark:text-white">
                  {speedKmh}
                </span>
                <span className="mt-0.5 flex items-center gap-0.5 text-[10px] font-medium text-slate-500">
                  <Gauge className="h-2.5 w-2.5" />
                  km/h
                </span>
              </div>

              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-bold text-sky-600 dark:text-sky-400">
                    {formatDuration(remainingDurationSeconds)}
                  </span>
                  <Badge
                    variant={
                      source === "GPS_REAL"
                        ? gpsStatus === "LOCKED"
                          ? "success"
                          : "warning"
                        : "default"
                    }
                  >
                    {source === "GPS_REAL"
                      ? gpsStatus === "LOCKED"
                        ? `GPS Live${gpsAccuracyMeters ? ` (±${gpsAccuracyMeters}m)` : ""}`
                        : "Đang bắt GPS..."
                      : "Mô phỏng"}
                  </Badge>
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Còn {formatDistance(remainingDistanceMeters)} • {Math.round(progressRatio * 100)}%
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {source === "SIMULATOR" && (
                <>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={toggleSimPause}
                    aria-label={isSimPaused ? "Tiếp tục" : "Tạm dừng"}
                    className="h-9 w-9"
                  >
                    {isSimPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const next =
                        simSpeedMultiplier === 1 ? 2 : simSpeedMultiplier === 2 ? 5 : 1;
                      setSimSpeedMultiplier(next);
                    }}
                    title="Đổi tốc độ mô phỏng"
                    className="h-9 px-2.5 font-bold"
                  >
                    {simSpeedMultiplier}x
                  </Button>
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={triggerSimOffRoute}
                    aria-label="Giả lập đi lệch đường"
                    title="Giả lập đi lệch đường để test tự tìm lại tuyến"
                    className="h-9 w-9"
                  >
                    <Shuffle className="h-4 w-4 text-amber-500" />
                  </Button>
                </>
              )}
              <Button variant="destructive" size="sm" onClick={stopNavigation} className="h-9 px-3">
                <Square className="h-3.5 w-3.5" />
                Dừng
              </Button>
            </div>
          </div>

          {/* Progress bar */}
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-sky-500 transition-all duration-150"
              style={{ width: `${Math.round(progressRatio * 100)}%` }}
            />
          </div>
        </Card>
      </motion.div>
    </AnimatePresence>
  );
}
