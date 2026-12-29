"use client";

import { create } from "zustand";
import { DEFAULT_MAP_CAMERA, DEFAULT_VN_CENTER } from "@/constants/vietnam-map";
import type { LatLng } from "@/types/geo";

export type MapViewMode = "3D" | "2D";
export type CameraAltitudePreset = "HIGH" | "MEDIUM" | "LOW";

interface MapState {
  center: LatLng;
  zoom: number;
  tilt: number;
  heading: number;
  viewMode: MapViewMode;
  cameraAltitude: CameraAltitudePreset;
  showTrafficLayer: boolean;
  selectedRouteId: string | null;
  setCenter: (center: LatLng) => void;
  setCamera: (camera: Partial<Pick<MapState, "center" | "zoom" | "tilt" | "heading">>) => void;
  toggleViewMode: () => void;
  cycleCameraAltitude: () => void;
  toggleTrafficLayer: () => void;
  setSelectedRouteId: (routeId: string | null) => void;
}

export const useMapStore = create<MapState>((set) => ({
  center: DEFAULT_VN_CENTER,
  zoom: DEFAULT_MAP_CAMERA.zoom,
  tilt: DEFAULT_MAP_CAMERA.tilt3D,
  heading: DEFAULT_MAP_CAMERA.heading,
  viewMode: "3D",
  cameraAltitude: "HIGH",
  showTrafficLayer: true,
  selectedRouteId: null,
  setCenter: (center) => set({ center }),
  setCamera: (camera) => set((state) => ({ ...state, ...camera })),
  toggleViewMode: () =>
    set((state) => {
      const nextMode: MapViewMode = state.viewMode === "3D" ? "2D" : "3D";
      return {
        viewMode: nextMode,
        tilt: nextMode === "3D" ? DEFAULT_MAP_CAMERA.tilt3D : DEFAULT_MAP_CAMERA.tilt2D,
      };
    }),
  cycleCameraAltitude: () =>
    set((state) => ({
      cameraAltitude:
        state.cameraAltitude === "HIGH"
          ? "MEDIUM"
          : state.cameraAltitude === "MEDIUM"
            ? "LOW"
            : "HIGH",
    })),
  toggleTrafficLayer: () =>
    set((state) => ({ showTrafficLayer: !state.showTrafficLayer })),
  setSelectedRouteId: (selectedRouteId) => set({ selectedRouteId }),
}));
