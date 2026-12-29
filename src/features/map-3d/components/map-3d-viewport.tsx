"use client";

import * as React from "react";
import { Compass, Layers, Moon, Navigation2, Sun, TrafficCone } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DemoThreeMap } from "@/features/map-3d/components/demo-three-map";
import { GoogleVectorMap3D } from "@/features/map-3d/components/google-vector-map-3d";
import { MapLibreVectorMap3D } from "@/features/map-3d/components/maplibre-vector-map-3d";
import { getClientEnv } from "@/lib/env";
import { useMapStore } from "@/stores/map-store";
import { useNavigationStore } from "@/stores/navigation-store";
import { useThemeStore } from "@/stores/theme-store";
import type { RouteOption, RoutingProviderMode, TravelMode } from "@/types/geo";

interface Map3DViewportProps {
  routes: RouteOption[];
  selectedRouteId: string | null;
  travelMode: TravelMode;
  apiMode: RoutingProviderMode;
}

export function Map3DViewport({
  routes,
  selectedRouteId,
  travelMode,
  apiMode,
}: Map3DViewportProps): React.ReactElement {
  const env = React.useMemo(() => getClientEnv(), []);
  const viewMode = useMapStore((s) => s.viewMode);
  const cameraAltitude = useMapStore((s) => s.cameraAltitude);
  const showTrafficLayer = useMapStore((s) => s.showTrafficLayer);
  const toggleViewMode = useMapStore((s) => s.toggleViewMode);
  const cycleCameraAltitude = useMapStore((s) => s.cycleCameraAltitude);
  const toggleTrafficLayer = useMapStore((s) => s.toggleTrafficLayer);
  const isNavigating = useNavigationStore((s) => s.isNavigating);
  const followCamera = useNavigationStore((s) => s.followCamera);
  const setFollowCamera = useNavigationStore((s) => s.setFollowCamera);
  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);

  const statusMeta = React.useMemo(() => {
    if (env.isGoogleMapsEnabled && apiMode === "LIVE_GOOGLE") {
      return {
        badge: "Google Maps 3D Live",
        variant: "success" as const,
        subtitle: "Dữ liệu giao thông Google thời gian thực",
      };
    }
    if (env.isTomTomEnabled || apiMode === "LIVE_TOMTOM") {
      return {
        badge: "TomTom Live Traffic 3D",
        variant: "success" as const,
        subtitle: "Bản đồ 3D Việt Nam + Kẹt xe thời gian thực",
      };
    }
    return {
      badge: "Chế độ Demo 3D",
      variant: "default" as const,
      subtitle: "Dán API Key vào .env.local để bật dữ liệu thật",
    };
  }, [env.isGoogleMapsEnabled, env.isTomTomEnabled, apiMode]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      {env.isGoogleMapsEnabled ? (
        <GoogleVectorMap3D
          apiKey={env.googleMapsJsKey}
          mapId={env.googleMapsMapId}
          routes={routes}
          selectedRouteId={selectedRouteId}
        />
      ) : env.isTomTomEnabled ? (
        <MapLibreVectorMap3D
          tomtomApiKey={env.tomtomApiKey}
          routes={routes}
          selectedRouteId={selectedRouteId}
        />
      ) : (
        <DemoThreeMap
          routes={routes}
          selectedRouteId={selectedRouteId}
          travelMode={travelMode}
        />
      )}

      {/* Top-right status & map controls */}
      <div className="pointer-events-none absolute top-4 right-4 z-20 flex flex-col items-end gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white/90 px-2.5 py-1.5 shadow-sm backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
          <Badge variant={statusMeta.variant}>{statusMeta.badge}</Badge>
        </div>

        <div className="pointer-events-auto flex flex-col gap-2">
          <Button
            variant="outline"
            size="icon"
            onClick={toggleViewMode}
            aria-label={viewMode === "3D" ? "Chuyển góc nhìn 2D" : "Chuyển góc nhìn 3D"}
            title={viewMode === "3D" ? "Đang ở chế độ 3D (Bấm để chuyển 2D)" : "Chuyển sang 3D"}
          >
            <Layers className="h-4 w-4" />
          </Button>
          {isNavigating && (
            <Button
              variant="outline"
              size="sm"
              onClick={cycleCameraAltitude}
              aria-label="Đổi độ cao góc nhìn camera"
              title="Đổi độ cao camera (Cao / Vừa / Gần)"
              className="h-9 px-2.5 text-[11px] font-bold shadow-sm"
            >
              {cameraAltitude === "HIGH"
                ? "Cao"
                : cameraAltitude === "MEDIUM"
                  ? "Vừa"
                  : "Gần"}
            </Button>
          )}
          <Button
            variant={showTrafficLayer ? "default" : "outline"}
            size="icon"
            onClick={toggleTrafficLayer}
            aria-label="Bật tắt lớp giao thông"
            title="Lớp giao thông kẹt xe thời gian thực"
          >
            <TrafficCone className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-label="Chuyển giao diện Sáng/Tối"
            title="Sáng / Tối"
          >
            {theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
          {isNavigating && !followCamera && (
            <Button
              variant="default"
              size="sm"
              onClick={() => setFollowCamera(true)}
              className="shadow-md"
            >
              <Navigation2 className="h-4 w-4" />
              Về vị trí
            </Button>
          )}
        </div>
      </div>

      {/* Bottom-right traffic legend */}
      <div className="pointer-events-none absolute right-4 bottom-4 z-20 hidden items-center gap-3 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-2 text-xs text-slate-700 shadow-sm backdrop-blur-md sm:flex dark:border-slate-800 dark:bg-slate-950/85 dark:text-slate-300">
        <Compass className="h-3.5 w-3.5 text-sky-500" aria-hidden="true" />
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-600" />
          Thông thoáng
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
          Đông xe
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          Kẹt nặng
        </span>
      </div>
    </div>
  );
}
