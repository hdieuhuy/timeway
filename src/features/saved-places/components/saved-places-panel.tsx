"use client";

import * as React from "react";
import { Briefcase, Clock, Home, Star, Trash2, X } from "lucide-react";
import {
  type RecentRoute,
  type SavedPlace,
} from "@/features/saved-places/schemas/saved-places.schema";
import { useSavedPlacesStore } from "@/stores/saved-places-store";
import type { PlaceSummary } from "@/types/geo";

interface SavedPlacesPanelProps {
  onPickDestination: (place: PlaceSummary) => void;
  onApplyRecentRoute: (recent: RecentRoute) => void;
}

function getCategoryIcon(category: SavedPlace["category"]): React.ReactElement {
  if (category === "HOME") return <Home className="h-3.5 w-3.5 text-emerald-500" />;
  if (category === "WORK") return <Briefcase className="h-3.5 w-3.5 text-sky-500" />;
  return <Star className="h-3.5 w-3.5 text-amber-500" />;
}

export function SavedPlacesPanel({
  onPickDestination,
  onApplyRecentRoute,
}: SavedPlacesPanelProps): React.ReactElement {
  const favorites = useSavedPlacesStore((s) => s.favorites);
  const recentRoutes = useSavedPlacesStore((s) => s.recentRoutes);
  const hydrateFromStorage = useSavedPlacesStore((s) => s.hydrateFromStorage);
  const removeFavorite = useSavedPlacesStore((s) => s.removeFavorite);
  const removeRecentRoute = useSavedPlacesStore((s) => s.removeRecentRoute);
  const clearRecentRoutes = useSavedPlacesStore((s) => s.clearRecentRoutes);

  React.useEffect(() => {
    hydrateFromStorage();
  }, [hydrateFromStorage]);

  return (
    <div className="space-y-4">
      {/* Địa điểm yêu thích */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            Địa điểm yêu thích
          </h3>
          <span className="text-[11px] text-slate-400">{favorites.length} đã lưu</span>
        </div>

        {favorites.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-200 p-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            Chưa có địa điểm yêu thích. Bấm nút <strong>Lưu</strong> ở ô nhập địa chỉ để lưu nhanh Nhà, Công ty hoặc điểm hay đi.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {favorites.map((fav) => (
              <div
                key={fav.id}
                className="group flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs transition-colors hover:border-sky-400 dark:border-slate-800 dark:bg-slate-900"
              >
                <button
                  type="button"
                  onClick={() =>
                    onPickDestination({
                      placeId: fav.placeId,
                      name: fav.name,
                      address: fav.address,
                      location: fav.location,
                    })
                  }
                  className="flex items-center gap-1.5 font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {getCategoryIcon(fav.category)}
                  <span className="max-w-[120px] truncate">{fav.label}</span>
                </button>
                <button
                  type="button"
                  onClick={() => removeFavorite(fav.id)}
                  aria-label={`Xóa ${fav.label}`}
                  className="ml-0.5 text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lịch sử tìm đường gần đây */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
            Lịch sử tìm đường
          </h3>
          {recentRoutes.length > 0 && (
            <button
              type="button"
              onClick={clearRecentRoutes}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-500 hover:text-rose-400 cursor-pointer"
            >
              <Trash2 className="h-3 w-3" />
              Xóa hết
            </button>
          )}
        </div>

        {recentRoutes.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Các tuyến đường bạn vừa tìm sẽ tự động lưu tại đây (localStorage).
          </p>
        ) : (
          <ul className="space-y-1.5">
            {recentRoutes.slice(0, 5).map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white/80 px-2.5 py-2 text-xs dark:border-slate-800 dark:bg-slate-900/60"
              >
                <button
                  type="button"
                  onClick={() => onApplyRecentRoute(item)}
                  className="flex min-w-0 flex-1 items-start gap-2 text-left cursor-pointer"
                >
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {item.origin.name} → {item.destination.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {item.travelMode === "TWO_WHEELER" ? "Xe máy" : "Ô tô"}
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => removeRecentRoute(item.id)}
                  aria-label="Xóa mục lịch sử"
                  className="text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
