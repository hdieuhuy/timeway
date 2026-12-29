"use client";

import { create } from "zustand";
import {
  type RecentRoute,
  type SavedPlace,
  type SavedPlaceCategory,
  savedPlacesStorageSchema,
} from "@/features/saved-places/schemas/saved-places.schema";
import { logger } from "@/lib/logger";
import type { PlaceSummary, TravelMode } from "@/types/geo";

const STORAGE_KEY = "timeway-saved-places-v1";
const MAX_RECENT_ROUTES = 20;

interface SavedPlacesState {
  favorites: SavedPlace[];
  recentRoutes: RecentRoute[];
  hydrated: boolean;
  hydrateFromStorage: () => void;
  saveFavorite: (place: PlaceSummary, category: SavedPlaceCategory, label?: string) => void;
  removeFavorite: (id: string) => void;
  addRecentRoute: (origin: PlaceSummary, destination: PlaceSummary, travelMode: TravelMode) => void;
  removeRecentRoute: (id: string) => void;
  clearRecentRoutes: () => void;
}

function readFromLocalStorage(): { favorites: SavedPlace[]; recentRoutes: RecentRoute[] } {
  if (typeof window === "undefined") {
    return { favorites: [], recentRoutes: [] };
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { favorites: [], recentRoutes: [] };
    }
    const parsedJson: unknown = JSON.parse(raw);
    const validated = savedPlacesStorageSchema.safeParse(parsedJson);
    if (validated.success) {
      return validated.data;
    }
    logger.warn("SavedPlacesStore", "Corrupted localStorage data ignored");
    return { favorites: [], recentRoutes: [] };
  } catch {
    return { favorites: [], recentRoutes: [] };
  }
}

function persistToLocalStorage(favorites: SavedPlace[], recentRoutes: RecentRoute[]): void {
  if (typeof window === "undefined") {
    return;
  }
  const validated = savedPlacesStorageSchema.safeParse({ favorites, recentRoutes });
  if (!validated.success) {
    logger.warn("SavedPlacesStore", "Skipped persisting invalid storage payload");
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(validated.data));
  } catch (error) {
    logger.warn("SavedPlacesStore", "Failed writing to localStorage", {
      error: error instanceof Error ? error.message : "unknown",
    });
  }
}

export const useSavedPlacesStore = create<SavedPlacesState>((set, get) => ({
  favorites: [],
  recentRoutes: [],
  hydrated: false,

  hydrateFromStorage: () => {
    if (typeof window === "undefined" || get().hydrated) {
      return;
    }
    const stored = readFromLocalStorage();
    set({
      favorites: stored.favorites,
      recentRoutes: stored.recentRoutes,
      hydrated: true,
    });
  },

  saveFavorite: (place, category, customLabel) => {
    // Always ensure storage is hydrated before mutating so we never overwrite existing data
    if (!get().hydrated) {
      get().hydrateFromStorage();
    }

    const label =
      customLabel?.trim() ||
      (category === "HOME" ? "Nhà" : category === "WORK" ? "Công ty" : place.name);

    const existing = get().favorites;
    const filtered =
      category === "HOME" || category === "WORK"
        ? existing.filter((item) => item.category !== category && item.placeId !== place.placeId)
        : existing.filter((item) => item.placeId !== place.placeId);

    const nextItem: SavedPlace = {
      id: `${category.toLowerCase()}-${place.placeId}-${Date.now()}`,
      placeId: place.placeId,
      label,
      name: place.name,
      address: place.address,
      category,
      location: place.location,
      createdAt: new Date().toISOString(),
    };

    const nextFavorites = [nextItem, ...filtered].slice(0, 30);
    set({ favorites: nextFavorites, hydrated: true });
    persistToLocalStorage(nextFavorites, get().recentRoutes);
  },

  removeFavorite: (id) => {
    if (!get().hydrated) {
      get().hydrateFromStorage();
    }
    const nextFavorites = get().favorites.filter((item) => item.id !== id);
    set({ favorites: nextFavorites });
    persistToLocalStorage(nextFavorites, get().recentRoutes);
  },

  addRecentRoute: (origin, destination, travelMode) => {
    if (!get().hydrated) {
      get().hydrateFromStorage();
    }
    const dedupeKey = `${origin.placeId}__${destination.placeId}__${travelMode}`;
    const existing = get().recentRoutes.filter(
      (item) =>
        `${item.origin.placeId}__${item.destination.placeId}__${item.travelMode}` !== dedupeKey,
    );

    const nextEntry: RecentRoute = {
      id: `route-${Date.now()}`,
      origin,
      destination,
      travelMode,
      searchedAt: new Date().toISOString(),
    };

    const nextRecent = [nextEntry, ...existing].slice(0, MAX_RECENT_ROUTES);
    set({ recentRoutes: nextRecent, hydrated: true });
    persistToLocalStorage(get().favorites, nextRecent);
  },

  removeRecentRoute: (id) => {
    if (!get().hydrated) {
      get().hydrateFromStorage();
    }
    const nextRecent = get().recentRoutes.filter((item) => item.id !== id);
    set({ recentRoutes: nextRecent });
    persistToLocalStorage(get().favorites, nextRecent);
  },

  clearRecentRoutes: () => {
    if (!get().hydrated) {
      get().hydrateFromStorage();
    }
    set({ recentRoutes: [] });
    persistToLocalStorage(get().favorites, []);
  },
}));
