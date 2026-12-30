"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUpDown,
  Bike,
  Bookmark,
  Car,
  ChevronLeft,
  ChevronRight,
  Navigation,
  Play,
  Route as RouteIcon,
} from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { slideInLeftVariants } from "@/animations/slide";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DEMO_VN_PLACES } from "@/constants/vietnam-map";
import { Map3DViewport } from "@/features/map-3d/components/map-3d-viewport";
import { NavigationHud } from "@/features/navigation/components/navigation-hud";
import { useNavigationEngine } from "@/features/navigation/hooks/use-navigation-engine";
import { useVoiceGuidance } from "@/features/navigation/hooks/use-voice-guidance";
import { RouteCard } from "@/features/routing/components/route-card";
import { useComputeRoutes } from "@/features/routing/hooks/use-compute-routes";
import { SavedPlacesPanel } from "@/features/saved-places/components/saved-places-panel";
import type {
  RecentRoute,
  SavedPlaceCategory,
} from "@/features/saved-places/schemas/saved-places.schema";
import { PlaceAutocompleteInput } from "@/features/search/components/place-autocomplete-input";
import {
  searchRouteFormSchema,
  type SearchRouteFormValues,
} from "@/features/search/schemas/search-route.schema";
import { getFriendlyErrorMessage } from "@/lib/app-error";
import { cn } from "@/lib/cn";
import { useMapStore } from "@/stores/map-store";
import { useNavigationStore } from "@/stores/navigation-store";
import { useSavedPlacesStore } from "@/stores/saved-places-store";
import type { AlleyPreference, LatLng, PlaceSummary } from "@/types/geo";

type SidebarTab = "ROUTES" | "SAVED";

const ALLEY_OPTIONS: Array<{ value: AlleyPreference; label: string; motorbikeOnly?: boolean }> = [
  { value: "MAIN_ROADS", label: "Đường lớn" },
  { value: "BALANCED", label: "Cân bằng" },
  { value: "ALLEY_BYPASS", label: "Luồn hẻm", motorbikeOnly: true },
];

export function TimeWayWorkspace(): React.ReactElement {
  const [sidebarOpen, setSidebarOpen] = React.useState(true);
  const [activeTab, setActiveTab] = React.useState<SidebarTab>("ROUTES");
  const [saveToast, setSaveToast] = React.useState<string | null>(null);
  // Separate live reroute origin from form input so iPhone never triggers "Shake to Undo" typing popup
  const [liveRerouteOrigin, setLiveRerouteOrigin] = React.useState<LatLng | null>(null);
  const selectedRouteId = useMapStore((s) => s.selectedRouteId);
  const setSelectedRouteId = useMapStore((s) => s.setSelectedRouteId);
  const isNavigating = useNavigationStore((s) => s.isNavigating);
  const startNavigation = useNavigationStore((s) => s.startNavigation);
  const gpsError = useNavigationStore((s) => s.gpsError);
  const favorites = useSavedPlacesStore((s) => s.favorites);
  const recentRoutes = useSavedPlacesStore((s) => s.recentRoutes);
  const hydrated = useSavedPlacesStore((s) => s.hydrated);
  const hydrateFromStorage = useSavedPlacesStore((s) => s.hydrateFromStorage);
  const addRecentRoute = useSavedPlacesStore((s) => s.addRecentRoute);
  const saveFavorite = useSavedPlacesStore((s) => s.saveFavorite);

  // Hydrate localStorage immediately on workspace mount so saved places are never overwritten
  React.useEffect(() => {
    hydrateFromStorage();
  }, [hydrateFromStorage]);

  const form = useForm<SearchRouteFormValues>({
    resolver: zodResolver(searchRouteFormSchema),
    defaultValues: {
      origin: DEMO_VN_PLACES[0],
      destination: DEMO_VN_PLACES[1],
      travelMode: "TWO_WHEELER",
      alleyPreference: "BALANCED",
      peakHourMode: "AUTO",
      avoidTolls: false,
    },
  });

  const origin = form.watch("origin");
  const destination = form.watch("destination");
  const travelMode = form.watch("travelMode");
  const alleyPreference = form.watch("alleyPreference");
  const peakHourMode = form.watch("peakHourMode");
  const avoidTolls = form.watch("avoidTolls");

  const routesQuery = useComputeRoutes({
    origin: liveRerouteOrigin ?? origin?.location ?? null,
    destination: destination?.location ?? null,
    travelMode,
    alleyPreference,
    peakHourMode,
    avoidTolls,
  });

  const routes = React.useMemo(
    () => routesQuery.data?.routes ?? [],
    [routesQuery.data],
  );
  const activeRoute = React.useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? routes[0] ?? null,
    [routes, selectedRouteId],
  );

  React.useEffect(() => {
    if (routes.length > 0 && (!selectedRouteId || !routes.some((r) => r.id === selectedRouteId))) {
      setSelectedRouteId(routes[0].id);
    }
  }, [routes, selectedRouteId, setSelectedRouteId]);

  React.useEffect(() => {
    if (hydrated && origin && destination && routesQuery.isSuccess) {
      addRecentRoute(origin, destination, travelMode);
    }
  }, [hydrated, origin, destination, travelMode, routesQuery.isSuccess, addRecentRoute]);

  useVoiceGuidance(activeRoute);

  const handleStartNavigation = (mode: "SIMULATOR" | "GPS_REAL"): void => {
    // Blur any active input immediately to prevent iOS Chrome/Safari "Shake to Undo Typing" popup on bumpy roads
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setLiveRerouteOrigin(null);
    setSidebarOpen(false);
    startNavigation(mode);
  };

  React.useEffect(() => {
    if (!isNavigating) {
      setLiveRerouteOrigin(null);
    }
  }, [isNavigating]);

  useNavigationEngine({
    activeRoute,
    onOffRoute: (pos) => {
      setLiveRerouteOrigin(pos);
    },
  });

  const handleSwapPlaces = (): void => {
    const currentOrigin = form.getValues("origin");
    const currentDest = form.getValues("destination");
    form.setValue("origin", currentDest);
    form.setValue("destination", currentOrigin);
  };

  const handleSaveFavoritePlace = (
    place: PlaceSummary,
    category: SavedPlaceCategory,
  ): void => {
    saveFavorite(place, category);
    const label =
      category === "HOME" ? "Nhà" : category === "WORK" ? "Công ty" : "Yêu thích";
    setSaveToast(`Đã lưu "${place.name}" vào ${label}`);
    window.setTimeout(() => setSaveToast(null), 2600);
  };

  const isOriginSaved = Boolean(
    origin && favorites.some((item) => item.placeId === origin.placeId),
  );
  const isDestinationSaved = Boolean(
    destination && favorites.some((item) => item.placeId === destination.placeId),
  );

  const handleApplyRecentRoute = (recent: RecentRoute): void => {
    form.setValue("origin", recent.origin);
    form.setValue("destination", recent.destination);
    form.setValue("travelMode", recent.travelMode);
    setActiveTab("ROUTES");
  };

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-slate-950">
      <Map3DViewport
        routes={routes}
        selectedRouteId={activeRoute?.id ?? null}
        travelMode={travelMode}
        apiMode={routesQuery.data?.mode ?? "DEMO_MOCK"}
      />

      {!sidebarOpen && (
        <Button
          variant="outline"
          size="icon"
          onClick={() => setSidebarOpen(true)}
          aria-label="Mở bảng tìm đường"
          className="absolute top-4 left-4 z-30 shadow-md"
        >
          <ChevronRight className="h-5 w-5" />
        </Button>
      )}

      {sidebarOpen && (
        <motion.aside
          variants={slideInLeftVariants}
          initial="hidden"
          animate="visible"
          className="absolute top-4 bottom-4 left-4 z-30 flex w-[calc(100vw-2rem)] max-w-[356px] flex-col"
        >
          <Card className="flex h-full flex-col overflow-hidden shadow-xl">
            {/* Compact Header + Vehicle Switcher */}
            <div className="flex items-center justify-between border-b border-slate-200/80 px-3.5 py-2.5 dark:border-slate-800">
              <div className="flex items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/icons/icon-192.png"
                  alt="TimeWay"
                  className="h-8 w-8 rounded-xl shadow-xs"
                />
                <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                  TimeWay
                </span>
              </div>

              <div className="flex items-center gap-1">
                <div className="flex rounded-xl bg-slate-100 p-0.5 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => form.setValue("travelMode", "TWO_WHEELER")}
                    className={cn(
                      "flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      travelMode === "TWO_WHEELER"
                        ? "bg-white text-sky-600 shadow-xs dark:bg-slate-800 dark:text-sky-400"
                        : "text-slate-500 hover:text-slate-700 dark:text-slate-400",
                    )}
                  >
                    <Bike className="h-3.5 w-3.5" />
                    Xe máy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      form.setValue("travelMode", "DRIVE");
                      if (form.getValues("alleyPreference") === "ALLEY_BYPASS") {
                        form.setValue("alleyPreference", "MAIN_ROADS");
                      }
                    }}
                    className={cn(
                      "flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer",
                      travelMode === "DRIVE"
                        ? "bg-white text-sky-600 shadow-xs dark:bg-slate-800 dark:text-sky-400"
                        : "text-slate-500 hover:text-slate-700 dark:text-slate-400",
                    )}
                  >
                    <Car className="h-3.5 w-3.5" />
                    Ô tô
                  </button>
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Thu gọn bảng"
                  className="h-8 w-8"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
              </div>
            </div>

            {/* Compact Search Inputs */}
            <div className="border-b border-slate-200/80 px-3.5 py-3 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="flex-1 space-y-2">
                  <Controller
                    control={form.control}
                    name="origin"
                    render={({ field }) => (
                      <PlaceAutocompleteInput
                        label="Điểm đi"
                        placeholder="Chọn điểm xuất phát..."
                        value={field.value}
                        onChange={field.onChange}
                        isSaved={isOriginSaved}
                        onSaveFavorite={handleSaveFavoritePlace}
                        showGpsButton
                        dotColorClass="bg-emerald-500"
                      />
                    )}
                  />
                  <Controller
                    control={form.control}
                    name="destination"
                    render={({ field }) => (
                      <PlaceAutocompleteInput
                        label="Điểm đến"
                        placeholder="Bạn muốn đi đâu?"
                        value={field.value}
                        onChange={field.onChange}
                        isSaved={isDestinationSaved}
                        onSaveFavorite={handleSaveFavoritePlace}
                        dotColorClass="bg-rose-500"
                      />
                    )}
                  />
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleSwapPlaces}
                  aria-label="Đảo chiều điểm đi và điểm đến"
                  title="Đảo chiều"
                  className="mt-4 h-8 w-8 shrink-0"
                >
                  <ArrowUpDown className="h-4 w-4 text-slate-500" />
                </Button>
              </div>

              {/* Compact 3-level Alley Preference Selector */}
              <div className="mt-2.5 grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                {ALLEY_OPTIONS.map((opt) => {
                  const disabled = Boolean(opt.motorbikeOnly && travelMode === "DRIVE");
                  const active = alleyPreference === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={disabled}
                      title={disabled ? "Chỉ áp dụng cho Xe máy" : opt.label}
                      onClick={() => form.setValue("alleyPreference", opt.value)}
                      className={cn(
                        "rounded-lg py-1 text-[11px] font-medium transition-colors",
                        disabled
                          ? "cursor-not-allowed text-slate-400 opacity-50 dark:text-slate-600"
                          : "cursor-pointer",
                        active
                          ? "bg-white text-sky-600 shadow-xs dark:bg-slate-800 dark:text-sky-400"
                          : !disabled && "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200",
                      )}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {saveToast && (
                <div className="mt-2 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  {saveToast}
                </div>
              )}

              {routesQuery.data?.isPeakHourVN && (
                <div className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                  <span>Giờ cao điểm VN • Đang ưu tiên tránh kẹt</span>
                </div>
              )}
            </div>

            {/* Clean 2-Tab Navigation */}
            <div className="grid grid-cols-2 border-b border-slate-200/80 px-3.5 pt-1 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setActiveTab("ROUTES")}
                className={cn(
                  "flex items-center justify-center gap-1.5 border-b-2 py-2 text-xs font-semibold transition-colors cursor-pointer",
                  activeTab === "ROUTES"
                    ? "border-sky-500 text-sky-600 dark:text-sky-400"
                    : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400",
                )}
              >
                <RouteIcon className="h-3.5 w-3.5" />
                Tuyến đường ({routes.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("SAVED")}
                className={cn(
                  "flex items-center justify-center gap-1.5 border-b-2 py-2 text-xs font-semibold transition-colors cursor-pointer",
                  activeTab === "SAVED"
                    ? "border-sky-500 text-sky-600 dark:text-sky-400"
                    : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400",
                )}
              >
                <Bookmark className="h-3.5 w-3.5" />
                Đã lưu ({favorites.length + recentRoutes.length})
              </button>
            </div>

            {/* Scrollable Tab Content */}
            <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
              {gpsError && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-2.5 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                  {gpsError}
                </div>
              )}

              {activeTab === "ROUTES" ? (
                <>
                  {routesQuery.isError && (
                    <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
                      {getFriendlyErrorMessage(routesQuery.error)}
                    </div>
                  )}

                  {routesQuery.isFetching && routes.length === 0 ? (
                    <div className="space-y-2">
                      <div className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
                      <div className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800/70" />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {routes.map((route, idx) => (
                        <RouteCard
                          key={route.id}
                          route={route}
                          index={idx}
                          isSelected={route.id === activeRoute?.id}
                          onSelect={() => setSelectedRouteId(route.id)}
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <SavedPlacesPanel
                  onPickDestination={(place) => {
                    form.setValue("destination", place);
                    setActiveTab("ROUTES");
                  }}
                  onApplyRecentRoute={handleApplyRecentRoute}
                />
              )}
            </div>

            {/* Sticky Bottom Navigation CTA */}
            {activeRoute && activeTab === "ROUTES" && !isNavigating && (
              <div className="flex items-center gap-2 border-t border-slate-200/80 bg-white/95 p-3 dark:border-slate-800 dark:bg-slate-950/95">
                <Button
                  className="flex-1"
                  onClick={() => handleStartNavigation("GPS_REAL")}
                >
                  <Navigation className="h-4 w-4" />
                  Bắt đầu di chuyển
                </Button>
                <Button
                  variant="outline"
                  size="default"
                  onClick={() => handleStartNavigation("SIMULATOR")}
                  title="Chạy thử mô phỏng 3D trên máy"
                >
                  <Play className="h-4 w-4 text-sky-500" />
                  Mô phỏng
                </Button>
              </div>
            )}
          </Card>
        </motion.aside>
      )}

      <NavigationHud activeRoute={activeRoute} />
    </main>
  );
}
