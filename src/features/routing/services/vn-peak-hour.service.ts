import { VN_PEAK_HOUR_WINDOWS } from "@/constants/vietnam-map";
import type {
  AlleyProfile,
  CongestionLevel,
  ElevationHint,
  LatLng,
  NavigationStep,
  PeakHourMode,
  RouteElevationMarker,
  RouteOption,
  RouteTag,
  TrafficSegment,
  TunnelSegment,
} from "@/types/geo";

export interface PeakHourStatus {
  isPeakHourVN: boolean;
  windowLabel: string | null;
  recommendedTrafficModel: "BEST_GUESS" | "PESSIMISTIC";
  warningMessage: string | null;
}

export function evaluateVietnamPeakHour(
  date: Date = new Date(),
  preferredMode: PeakHourMode = "AUTO",
): PeakHourStatus {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const weekdayRaw = parts.find((p) => p.type === "weekday")?.value ?? "";
  const hourNum = Number(parts.find((p) => p.type === "hour")?.value ?? "12");
  const minuteNum = Number(parts.find((p) => p.type === "minute")?.value ?? "0");
  const totalMinutes = hourNum * 60 + minuteNum;

  const isWeekday = ["Mon", "Tue", "Wed", "Thu", "Fri"].includes(weekdayRaw ?? "");
  const isSaturday = weekdayRaw === "Sat";

  let isPeak = false;
  let windowLabel: string | null = null;

  if (isWeekday) {
    if (
      totalMinutes >= VN_PEAK_HOUR_WINDOWS.weekdayMorning.startMinutes &&
      totalMinutes <= VN_PEAK_HOUR_WINDOWS.weekdayMorning.endMinutes
    ) {
      isPeak = true;
      windowLabel = "Cao điểm sáng (06:45 - 09:00)";
    } else if (
      totalMinutes >= VN_PEAK_HOUR_WINDOWS.weekdayEvening.startMinutes &&
      totalMinutes <= VN_PEAK_HOUR_WINDOWS.weekdayEvening.endMinutes
    ) {
      isPeak = true;
      windowLabel = "Cao điểm chiều (16:30 - 19:30)";
    }
  } else if (isSaturday) {
    if (
      totalMinutes >= VN_PEAK_HOUR_WINDOWS.saturdayMorning.startMinutes &&
      totalMinutes <= VN_PEAK_HOUR_WINDOWS.saturdayMorning.endMinutes
    ) {
      isPeak = true;
      windowLabel = "Cao điểm sáng Thứ 7 (07:30 - 09:30)";
    } else if (
      totalMinutes >= VN_PEAK_HOUR_WINDOWS.saturdayEvening.startMinutes &&
      totalMinutes <= VN_PEAK_HOUR_WINDOWS.saturdayEvening.endMinutes
    ) {
      isPeak = true;
      windowLabel = "Cao điểm chiều Thứ 7 (17:00 - 19:30)";
    }
  }

  const recommendedTrafficModel =
    preferredMode === "AUTO"
      ? isPeak
        ? "PESSIMISTIC"
        : "BEST_GUESS"
      : preferredMode;

  const warningMessage = isPeak
    ? `Đang trong khung giờ ${windowLabel}. TimeWay tự động ưu tiên tuyến tránh kẹt xe.`
    : null;

  return {
    isPeakHourVN: isPeak,
    windowLabel,
    recommendedTrafficModel,
    warningMessage,
  };
}

export function classifyCongestion(
  durationSeconds: number,
  staticDurationSeconds: number,
  jamPercentage: number,
): CongestionLevel {
  const safeStatic = Math.max(staticDurationSeconds, 1);
  const ratio = durationSeconds / safeStatic;

  if (ratio >= 1.4 || jamPercentage >= 28) {
    return "HEAVY";
  }
  if (ratio >= 1.15 || jamPercentage >= 12) {
    return "MODERATE";
  }
  return "SMOOTH";
}

export function calculateJamPercentage(
  segments: TrafficSegment[],
  totalPoints: number,
): number {
  if (segments.length === 0 || totalPoints <= 1) {
    return 0;
  }
  const totalSpans = Math.max(totalPoints - 1, 1);
  let jamSpans = 0;

  for (const seg of segments) {
    const span = Math.max(0, seg.endPolylinePointIndex - seg.startPolylinePointIndex);
    if (seg.speed === "TRAFFIC_JAM") {
      jamSpans += span;
    } else if (seg.speed === "SLOW") {
      jamSpans += span * 0.35;
    }
  }

  return Math.min(100, Math.round((jamSpans / totalSpans) * 100));
}

export function rankAndTagRoutes(routes: RouteOption[]): RouteOption[] {
  if (routes.length === 0) {
    return [];
  }

  const sorted = [...routes].sort((a, b) => {
    if (a.durationSeconds !== b.durationSeconds) {
      return a.durationSeconds - b.durationSeconds;
    }
    return a.jamPercentage - b.jamPercentage;
  });

  const fastestId = sorted[0]?.id;
  const leastCongestedId = [...sorted].sort(
    (a, b) => a.jamPercentage - b.jamPercentage || a.delaySeconds - b.delaySeconds,
  )[0]?.id;
  const shortestId = [...sorted].sort((a, b) => a.distanceMeters - b.distanceMeters)[0]?.id;

  return sorted.map((route) => {
    const tags: RouteTag[] = [];
    if (route.id === fastestId) tags.push("FASTEST");
    if (route.id === leastCongestedId) tags.push("LEAST_CONGESTED");
    if (route.id === shortestId) tags.push("SHORTEST");
    return { ...route, tags };
  });
}

export function analyzeAlleyProfile(
  steps: NavigationStep[],
  totalDistanceMeters: number,
): { alleyProfile: AlleyProfile; turnsCount: number } {
  const turnManeuverPattern = /(TURN|SHARP|BEAR|UTURN|ROUNDABOUT)/i;
  const vnAlleyPattern = /(hẻm|ngõ|rẽ trái|rẽ phải|quay đầu)/i;

  let turnsCount = 0;
  let shortTurnsCount = 0;

  for (const step of steps) {
    const isTurn =
      turnManeuverPattern.test(step.maneuver) || vnAlleyPattern.test(step.instruction);
    if (isTurn) {
      turnsCount += 1;
      if (step.distanceMeters > 0 && step.distanceMeters < 260) {
        shortTurnsCount += 1;
      }
    }
  }

  const km = Math.max(totalDistanceMeters / 1000, 0.5);
  const turnsPerKm = turnsCount / km;

  if (turnsPerKm >= 2.2 || shortTurnsCount >= 4) {
    return { alleyProfile: "NARROW_ALLEY", turnsCount };
  }
  if (turnsPerKm >= 1.0 || shortTurnsCount >= 2) {
    return { alleyProfile: "MEDIUM_ALLEY", turnsCount };
  }
  return { alleyProfile: "MAIN_ROAD", turnsCount };
}

export function formatVietnameseInstruction(
  maneuver: string,
  streetName: string | undefined,
  fallbackMessage: string,
): string {
  const m = maneuver.toUpperCase();
  const street = streetName?.trim();
  const onto = street ? ` vào ${street}` : "";
  const at = street ? ` tại ${street}` : "";

  if (m === "DEPART") return street ? `Xuất phát từ ${street}` : "Xuất phát theo tuyến đường";
  if (m === "ARRIVE" || m === "ARRIVE_LEFT" || m === "ARRIVE_RIGHT") {
    const side = m === "ARRIVE_LEFT" ? " bên trái" : m === "ARRIVE_RIGHT" ? " bên phải" : "";
    return street ? `Đến điểm đến${side} (${street})` : `Đã đến điểm đến${side}`;
  }
  if (m === "KEEP_LEFT") {
    return street ? `Đi làn trái tại ${street}` : "Đi làn trái";
  }
  if (m === "KEEP_RIGHT") {
    return street ? `Đi làn phải tại ${street}` : "Đi làn phải";
  }
  if (m.includes("EXIT")) return `Đi theo lối ra${onto}`;
  if (m === "SHARP_LEFT") return `Rẽ ngoặt trái${onto}`;
  if (m === "SHARP_RIGHT") return `Rẽ ngoặt phải${onto}`;
  if (m === "BEAR_LEFT") return `Chếch sang trái${onto}`;
  if (m === "BEAR_RIGHT") return `Chếch sang phải${onto}`;
  if (m === "TURN_LEFT") return `Rẽ trái${onto}`;
  if (m === "TURN_RIGHT") return `Rẽ phải${onto}`;
  if (m.includes("ROUNDABOUT")) return `Đi qua vòng xoay${onto}`;
  if (m.includes("UTURN")) return `Quay đầu${at}`;
  if (m === "STRAIGHT" || m === "FOLLOW") return street ? `Đi thẳng theo ${street}` : "Tiếp tục đi thẳng";

  return fallbackMessage;
}

export function detectStepElevationHint(
  instruction: string,
  maneuver: string,
  streetName?: string,
): ElevationHint | undefined {
  const combined = `${instruction} ${streetName ?? ""}`.toLowerCase();
  const normalizedManeuver = maneuver.toUpperCase();

  if (/(hầm chui|hầm thủ thiêm|\bhầm\b|tunnel)/i.test(combined)) {
    return "TUNNEL";
  }

  if (/(xuống cầu|dưới cầu|gầm cầu|đường gom|đường dưới)/i.test(combined)) {
    return "BRIDGE_DOWN";
  }

  if (/(cầu vượt|lên cầu|\bcầu\s+[^\s,.;]+)/i.test(combined)) {
    return "BRIDGE_UP";
  }

  if (normalizedManeuver === "KEEP_LEFT") {
    return "KEEP_LEFT";
  }

  if (normalizedManeuver === "KEEP_RIGHT" || normalizedManeuver.includes("EXIT")) {
    return "KEEP_RIGHT";
  }

  return undefined;
}

export function extractElevationMarkers(
  steps: NavigationStep[],
  tunnelSegments: TunnelSegment[],
  polyline: LatLng[],
): RouteElevationMarker[] {
  const markers: RouteElevationMarker[] = [];

  tunnelSegments.forEach((seg, idx) => {
    const loc = polyline[seg.startPolylinePointIndex];
    if (!loc) return;
    markers.push({
      id: `tunnel-${idx}`,
      type: "TUNNEL",
      label: "Hầm chui",
      location: loc,
    });
  });

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    const hint = step.elevationHint;
    if (!hint) continue;

    // Avoid cluttering markers too close to each other (~150m)
    const tooClose = markers.some(
      (m) =>
        Math.abs(m.location.lat - step.startLocation.lat) < 0.0014 &&
        Math.abs(m.location.lng - step.startLocation.lng) < 0.0014,
    );
    if (tooClose) continue;

    const shortStreet = step.streetName?.trim();
    let label = "";
    switch (hint) {
      case "TUNNEL":
        label = shortStreet ? `Hầm ${shortStreet.replace(/^hầm\s+/i, "")}` : "Hầm chui";
        break;
      case "BRIDGE_UP":
        label = shortStreet && /cầu/i.test(shortStreet) ? `Lên ${shortStreet}` : "Lên cầu";
        break;
      case "BRIDGE_DOWN":
        label = "Xuống cầu";
        break;
      case "KEEP_LEFT":
        label = "Đi làn trái";
        break;
      case "KEEP_RIGHT":
        label = "Đi làn phải";
        break;
    }

    markers.push({
      id: `elev-step-${i}`,
      type: hint,
      label: label.slice(0, 26),
      location: step.startLocation,
    });
  }

  return markers.slice(0, 6);
}
