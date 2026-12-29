import { describe, expect, it } from "vitest";
import {
  analyzeAlleyProfile,
  calculateJamPercentage,
  classifyCongestion,
  detectStepElevationHint,
  evaluateVietnamPeakHour,
  rankAndTagRoutes,
} from "@/features/routing/services/vn-peak-hour.service";
import type { RouteOption } from "@/types/geo";

describe("vn-peak-hour.service", () => {
  it("detects weekday morning peak hour in Vietnam timezone", () => {
    // 2026-12-28 is Monday. 08:00 ICT = 01:00 UTC
    const mondayMorning = new Date("2026-12-28T01:00:00Z");
    const status = evaluateVietnamPeakHour(mondayMorning, "AUTO");
    expect(status.isPeakHourVN).toBe(true);
    expect(status.recommendedTrafficModel).toBe("PESSIMISTIC");
    expect(status.warningMessage).toContain("Cao điểm sáng");
  });

  it("detects non-peak midday hour in Vietnam timezone", () => {
    // 13:30 ICT = 06:30 UTC
    const mondayMidday = new Date("2026-12-28T06:30:00Z");
    const status = evaluateVietnamPeakHour(mondayMidday, "AUTO");
    expect(status.isPeakHourVN).toBe(false);
    expect(status.recommendedTrafficModel).toBe("BEST_GUESS");
  });

  it("classifies congestion levels and calculates jam percentage", () => {
    const jamPct = calculateJamPercentage(
      [
        { startPolylinePointIndex: 0, endPolylinePointIndex: 5, speed: "TRAFFIC_JAM" },
        { startPolylinePointIndex: 5, endPolylinePointIndex: 10, speed: "NORMAL" },
      ],
      11,
    );
    expect(jamPct).toBe(50);
    expect(classifyCongestion(1500, 1000, jamPct)).toBe("HEAVY");
    expect(classifyCongestion(1050, 1000, 5)).toBe("SMOOTH");
  });

  it("ranks routes by duration and assigns FASTEST / LEAST_CONGESTED / SHORTEST tags", () => {
    const base: Omit<RouteOption, "id" | "durationSeconds" | "distanceMeters" | "jamPercentage"> = {
      summary: "Test",
      staticDurationSeconds: 600,
      delaySeconds: 100,
      congestionLevel: "MODERATE",
      alleyProfile: "MAIN_ROAD",
      turnsCount: 2,
      tags: [],
      encodedPolyline: "",
      trafficSegments: [],
      tunnelSegments: [],
      elevationMarkers: [],
      steps: [],
    };
    const ranked = rankAndTagRoutes([
      { ...base, id: "slow-short", durationSeconds: 900, distanceMeters: 4000, jamPercentage: 45 },
      { ...base, id: "fast-clear", durationSeconds: 650, distanceMeters: 5200, jamPercentage: 5 },
    ]);

    expect(ranked[0].id).toBe("fast-clear");
    expect(ranked[0].tags).toContain("FASTEST");
    expect(ranked[0].tags).toContain("LEAST_CONGESTED");
    expect(ranked[1].tags).toContain("SHORTEST");
  });

  it("classifies narrow alley routes when there are many short turns", () => {
    const loc = { lat: 10.77, lng: 106.7 };
    const result = analyzeAlleyProfile(
      [
        { instruction: "Rẽ trái vào hẻm 12", distanceMeters: 120, durationSeconds: 25, maneuver: "TURN_LEFT", startLocation: loc, endLocation: loc },
        { instruction: "Rẽ phải", distanceMeters: 90, durationSeconds: 20, maneuver: "TURN_RIGHT", startLocation: loc, endLocation: loc },
        { instruction: "Rẽ trái", distanceMeters: 150, durationSeconds: 30, maneuver: "TURN_LEFT", startLocation: loc, endLocation: loc },
        { instruction: "Rẽ phải", distanceMeters: 110, durationSeconds: 20, maneuver: "TURN_RIGHT", startLocation: loc, endLocation: loc },
      ],
      1000,
    );
    expect(result.alleyProfile).toBe("NARROW_ALLEY");
    expect(result.turnsCount).toBe(4);
  });

  it("detects bridge up/down, tunnel, and keep left/right hints separately", () => {
    expect(detectStepElevationHint("Đi thẳng lên Cầu vượt Lăng Cha Cả", "STRAIGHT")).toBe(
      "BRIDGE_UP",
    );
    expect(detectStepElevationHint("Rẽ phải xuống cầu vào đường gom", "TURN_RIGHT")).toBe(
      "BRIDGE_DOWN",
    );
    expect(detectStepElevationHint("Tiếp tục đi qua Hầm Thủ Thiêm", "STRAIGHT")).toBe(
      "TUNNEL",
    );
    expect(detectStepElevationHint("Đi làn trái tại Đường Nguyễn Tri Phương", "KEEP_LEFT")).toBe(
      "KEEP_LEFT",
    );
    expect(detectStepElevationHint("Đi làn phải tại Đường Nguyễn Tri Phương", "KEEP_RIGHT")).toBe(
      "KEEP_RIGHT",
    );
  });
});
