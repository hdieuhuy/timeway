"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { BookmarkCheck, BookmarkPlus, Briefcase, Home, LocateFixed, MapPin, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SavedPlaceCategory } from "@/features/saved-places/schemas/saved-places.schema";
import {
  fetchPlaceDetails,
  fetchPlacePredictions,
  fetchReverseGeocode,
  type PlacePrediction,
} from "@/features/search/services/places.service";
import { QUERY_KEYS } from "@/lib/query-keys";
import type { PlaceSummary } from "@/types/geo";

interface PlaceAutocompleteInputProps {
  label: string;
  placeholder: string;
  value: PlaceSummary | null;
  onChange: (place: PlaceSummary | null) => void;
  isSaved?: boolean;
  onSaveFavorite?: (place: PlaceSummary, category: SavedPlaceCategory) => void;
  showGpsButton?: boolean;
  dotColorClass: string;
}

export function PlaceAutocompleteInput({
  label,
  placeholder,
  value,
  onChange,
  isSaved = false,
  onSaveFavorite,
  showGpsButton = false,
  dotColorClass,
}: PlaceAutocompleteInputProps): React.ReactElement {
  const baseId = React.useId();
  const [sessionSeq, setSessionSeq] = React.useState(0);
  const [draftText, setDraftText] = React.useState<string | null>(null);
  const [debouncedText, setDebouncedText] = React.useState("");
  const [isOpen, setIsOpen] = React.useState(false);
  const [showSaveMenu, setShowSaveMenu] = React.useState(false);
  const [isLocating, setIsLocating] = React.useState(false);

  const sessionToken = `tw-${baseId.replace(/[^a-zA-Z0-9]/g, "")}-${sessionSeq}`;
  const displayText = draftText ?? value?.name ?? "";

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedText(displayText.trim());
    }, 320);
    return () => window.clearTimeout(timer);
  }, [displayText]);

  const { data: predictions = [] } = useQuery({
    queryKey: QUERY_KEYS.placeAutocomplete(debouncedText, sessionToken),
    queryFn: () =>
      fetchPlacePredictions({
        input: debouncedText,
        sessionToken,
      }),
    enabled: isOpen && debouncedText.length >= 2,
    staleTime: 60_000,
  });

  const handleSelectPrediction = async (pred: PlacePrediction): Promise<void> => {
    setIsOpen(false);
    setDraftText(null);
    setShowSaveMenu(false);
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (pred.location) {
      onChange({
        placeId: pred.placeId,
        name: pred.mainText,
        address: pred.secondaryText,
        location: pred.location,
      });
      return;
    }
    const details = await fetchPlaceDetails(pred.placeId);
    onChange(details);
    setSessionSeq((seq) => seq + 1);
  };

  const handleUseCurrentGps = (): void => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const place = await fetchReverseGeocode({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
          onChange(place);
          setDraftText(null);
        } finally {
          setIsLocating(false);
        }
      },
      () => {
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handlePickCategory = (category: SavedPlaceCategory): void => {
    if (!value || !onSaveFavorite) return;
    onSaveFavorite(value, category);
    setShowSaveMenu(false);
  };

  return (
    <div className="relative space-y-1">
      <div className="flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
          <span className={`h-2 w-2 rounded-full ${dotColorClass}`} />
          {label}
        </label>
        {value && onSaveFavorite && (
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSaveMenu((open) => !open)}
              className={`inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                isSaved
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-sky-600 hover:text-sky-500 dark:text-sky-400"
              }`}
              title="Lưu vào địa điểm yêu thích"
            >
              {isSaved ? (
                <>
                  <BookmarkCheck className="h-3.5 w-3.5" />
                  Đã lưu
                </>
              ) : (
                <>
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  Lưu
                </>
              )}
            </button>

            {showSaveMenu && (
              <div className="absolute right-0 z-50 mt-1 flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => handlePickCategory("HOME")}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Home className="h-3 w-3 text-emerald-500" />
                  Nhà
                </button>
                <button
                  type="button"
                  onClick={() => handlePickCategory("WORK")}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Briefcase className="h-3 w-3 text-sky-500" />
                  Công ty
                </button>
                <button
                  type="button"
                  onClick={() => handlePickCategory("FAVORITE")}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Star className="h-3 w-3 text-amber-500" />
                  Yêu thích
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Input
            value={displayText}
            placeholder={placeholder}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            onFocus={() => {
              setIsOpen(true);
              setShowSaveMenu(false);
            }}
            onBlur={() =>
              window.setTimeout(() => {
                setIsOpen(false);
                setDraftText(null);
              }, 180)
            }
            onChange={(e) => {
              setDraftText(e.target.value);
              setIsOpen(true);
            }}
            aria-label={label}
            className="pr-8"
          />
          {displayText && (
            <button
              type="button"
              onClick={() => {
                setDraftText("");
                onChange(null);
              }}
              aria-label={`Xóa ${label}`}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {showGpsButton && (
          <Button
            variant="outline"
            size="icon"
            onClick={handleUseCurrentGps}
            isLoading={isLocating}
            aria-label="Dùng vị trí GPS hiện tại"
            title="Lấy vị trí GPS hiện tại"
          >
            {!isLocating && <LocateFixed className="h-4 w-4 text-sky-500" />}
          </Button>
        )}
      </div>

      {isOpen && predictions.length > 0 && (
        <ul
          role="listbox"
          className="absolute top-full left-0 z-50 mt-1.5 max-h-72 w-[324px] max-w-[calc(100vw-3rem)] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900"
        >
          {predictions.map((pred) => (
            <li key={pred.placeId}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  void handleSelectPrediction(pred);
                }}
                className="flex w-full items-start gap-2.5 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-sky-500" />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="line-clamp-2 text-sm font-semibold leading-snug text-slate-900 dark:text-slate-100">
                    {pred.mainText}
                  </div>
                  {pred.secondaryText && pred.secondaryText !== pred.mainText && (
                    <div className="line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {pred.secondaryText}
                    </div>
                  )}
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
