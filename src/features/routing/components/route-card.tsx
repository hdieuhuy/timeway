"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import type { RouteOption } from "@/types/geo";

interface RouteCardProps {
  route: RouteOption;
  index: number;
  isSelected: boolean;
  onSelect: () => void;
}

const CONGESTION_DOT = {
  SMOOTH: "bg-sky-500",
  MODERATE: "bg-amber-500",
  HEAVY: "bg-rose-500",
};

const ALLEY_LABELS = {
  MAIN_ROAD: "Đường lớn",
  MEDIUM_ALLEY: "Hẻm vừa",
  NARROW_ALLEY: "Nhiều hẻm",
};

export function RouteCard({
  route,
  index,
  isSelected,
  onSelect,
}: RouteCardProps): React.ReactElement {
  const durationMinutes = Math.max(1, Math.round(route.durationSeconds / 60));
  const delayMinutes = Math.round(route.delaySeconds / 60);
  const km = (route.distanceMeters / 1000).toFixed(1);
  const isFastest = route.tags.includes("FASTEST");

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "w-full rounded-xl border p-3 text-left transition-all cursor-pointer",
        isSelected
          ? "border-sky-500 bg-sky-50/75 shadow-sm ring-1 ring-sky-500/25 dark:border-sky-400 dark:bg-sky-950/40"
          : "border-slate-200/90 bg-white/90 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700",
      )}
    >
      {/* Row 1: Duration + Distance on left, Status badges on right (strictly single-line) */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-1.5 whitespace-nowrap">
          <span
            className={cn(
              "mb-0.5 inline-block h-2.5 w-2.5 shrink-0 rounded-full",
              CONGESTION_DOT[route.congestionLevel],
            )}
          />
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
            {durationMinutes} phút
          </span>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
            · {km} km
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {isFastest && <Badge variant="default">Nhanh nhất</Badge>}
          {delayMinutes > 0 ? (
            <Badge variant={route.congestionLevel === "HEAVY" ? "danger" : "warning"}>
              +{delayMinutes}p kẹt
            </Badge>
          ) : (
            <Badge variant="success">Thoáng</Badge>
          )}
        </div>
      </div>

      {/* Row 2: Route street summary + Alley density tag */}
      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
        <p className="min-w-0 flex-1 truncate">
          Tuyến {index + 1}: {route.summary}
        </p>
        <span className="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {ALLEY_LABELS[route.alleyProfile]}
        </span>
      </div>
    </button>
  );
}
