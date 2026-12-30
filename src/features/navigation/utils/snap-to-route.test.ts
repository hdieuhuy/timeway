import { describe, expect, it } from "vitest";
import {
  calculateDistanceMeters,
  interpolateAlongRoute,
  interpolateBearing,
  projectLatLngByVelocity,
  snapPointToRoute,
} from "@/features/navigation/utils/snap-to-route";
import type { LatLng } from "@/types/geo";

describe("snap-to-route utilities", () => {
  const straightRoute: LatLng[] = [
    { lat: 10.77, lng: 106.7 },
    { lat: 10.78, lng: 106.7 },
  ];

  it("snaps a slightly offset GPS coordinate onto the route polyline", () => {
    const result = snapPointToRoute({ lat: 10.775, lng: 106.7001 }, straightRoute);
    expect(result.snappedPoint.lat).toBeCloseTo(10.775, 4);
    expect(result.snappedPoint.lng).toBeCloseTo(106.7, 4);
    expect(result.progressRatio).toBeCloseTo(0.5, 2);
    expect(result.distanceToRouteMeters).toBeLessThan(15);
  });

  it("interpolates shortest-angle bearing across 360/0 wrap-around", () => {
    const mid = interpolateBearing(350, 10, 0.5);
    expect(mid).toBeCloseTo(0, 5);
  });

  it("interpolates smoothly along the route at 50% progress", () => {
    const mid = interpolateAlongRoute(straightRoute, 0.5);
    expect(mid.position.lat).toBeCloseTo(10.775, 4);
    expect(mid.position.lng).toBeCloseTo(106.7, 4);
  });

  it("projects position forward accurately by velocity and heading for dead reckoning", () => {
    const start = { lat: 10.77, lng: 106.7 };
    // Heading North (0 deg) at 10 m/s for 1 second -> ~10m north
    const projected = projectLatLngByVelocity(start, 0, 10, 1);
    const moved = calculateDistanceMeters(start, projected);
    expect(moved).toBeGreaterThan(9);
    expect(moved).toBeLessThan(11);
    expect(projected.lat).toBeGreaterThan(start.lat);
  });
});
