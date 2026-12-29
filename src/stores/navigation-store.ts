"use client";

import { create } from "zustand";
import type { LatLng } from "@/types/geo";

export type NavigationSource = "GPS_REAL" | "SIMULATOR";

interface NavigationState {
  isNavigating: boolean;
  source: NavigationSource;
  followCamera: boolean;
  voiceEnabled: boolean;
  isSimPaused: boolean;
  simSpeedMultiplier: 1 | 2 | 5;
  offRouteTriggerCount: number;
  currentPosition: LatLng | null;
  heading: number;
  speedKmh: number;
  progressRatio: number;
  remainingDistanceMeters: number;
  remainingDurationSeconds: number;
  activeStepIndex: number;
  isOffRoute: boolean;
  gpsError: string | null;
  startNavigation: (source: NavigationSource) => void;
  stopNavigation: () => void;
  setFollowCamera: (follow: boolean) => void;
  toggleVoice: () => void;
  toggleSimPause: () => void;
  setSimSpeedMultiplier: (speed: 1 | 2 | 5) => void;
  triggerSimOffRoute: () => void;
  updateTelemetry: (payload: {
    currentPosition: LatLng;
    heading: number;
    speedKmh: number;
    progressRatio: number;
    remainingDistanceMeters: number;
    remainingDurationSeconds: number;
    activeStepIndex: number;
    isOffRoute?: boolean;
  }) => void;
  setGpsError: (error: string | null) => void;
}

export const useNavigationStore = create<NavigationState>((set) => ({
  isNavigating: false,
  source: "SIMULATOR",
  followCamera: true,
  voiceEnabled: true,
  isSimPaused: false,
  simSpeedMultiplier: 2,
  offRouteTriggerCount: 0,
  currentPosition: null,
  heading: 0,
  speedKmh: 0,
  progressRatio: 0,
  remainingDistanceMeters: 0,
  remainingDurationSeconds: 0,
  activeStepIndex: 0,
  isOffRoute: false,
  gpsError: null,
  startNavigation: (source) =>
    set({
      isNavigating: true,
      source,
      followCamera: true,
      isSimPaused: false,
      progressRatio: 0,
      activeStepIndex: 0,
      isOffRoute: false,
      gpsError: null,
    }),
  stopNavigation: () =>
    set({
      isNavigating: false,
      isSimPaused: false,
      speedKmh: 0,
      progressRatio: 0,
      activeStepIndex: 0,
      isOffRoute: false,
    }),
  setFollowCamera: (followCamera) => set({ followCamera }),
  toggleVoice: () => set((state) => ({ voiceEnabled: !state.voiceEnabled })),
  toggleSimPause: () => set((state) => ({ isSimPaused: !state.isSimPaused })),
  setSimSpeedMultiplier: (simSpeedMultiplier) => set({ simSpeedMultiplier }),
  triggerSimOffRoute: () =>
    set((state) => ({ offRouteTriggerCount: state.offRouteTriggerCount + 1 })),
  updateTelemetry: (payload) =>
    set((state) => ({
      ...state,
      ...payload,
      isOffRoute: payload.isOffRoute ?? state.isOffRoute,
    })),
  setGpsError: (gpsError) => set({ gpsError }),
}));
