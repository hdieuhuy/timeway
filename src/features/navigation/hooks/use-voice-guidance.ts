"use client";

import * as React from "react";
import { useNavigationStore } from "@/stores/navigation-store";
import type { RouteOption } from "@/types/geo";

function speakVietnamese(text: string): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "vi-VN";
    utterance.rate = 1.05;
    const voices = window.speechSynthesis.getVoices();
    const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith("vi"));
    if (viVoice) {
      utterance.voice = viVoice;
    }
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore browser speech restrictions
  }
}

export function useVoiceGuidance(activeRoute: RouteOption | null): void {
  const isNavigating = useNavigationStore((s) => s.isNavigating);
  const voiceEnabled = useNavigationStore((s) => s.voiceEnabled);
  const activeStepIndex = useNavigationStore((s) => s.activeStepIndex);
  const isOffRoute = useNavigationStore((s) => s.isOffRoute);

  const lastSpokenKeyRef = React.useRef<string>("");

  React.useEffect(() => {
    if (!isNavigating || !voiceEnabled) {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      lastSpokenKeyRef.current = "";
      return;
    }

    if (isOffRoute) {
      const offKey = `offroute-${activeRoute?.id ?? "none"}`;
      if (lastSpokenKeyRef.current !== offKey) {
        lastSpokenKeyRef.current = offKey;
        speakVietnamese("Bạn đã đi lệch tuyến. Đang tìm lại đường mới.");
      }
      return;
    }

    const step = activeRoute?.steps[activeStepIndex];
    if (!step) return;
    const key = `${activeRoute?.id}-${activeStepIndex}`;
    if (lastSpokenKeyRef.current === key) return;

    lastSpokenKeyRef.current = key;
    const prefix =
      step.elevationHint === "BRIDGE_UP"
        ? "Chú ý lên cầu. "
        : step.elevationHint === "BRIDGE_DOWN"
          ? "Chú ý xuống cầu. "
          : step.elevationHint === "TUNNEL"
            ? "Chú ý vào hầm chui. "
            : "";
    speakVietnamese(`${prefix}${step.instruction}`);
  }, [isNavigating, voiceEnabled, activeRoute, activeStepIndex, isOffRoute]);
}
