import { describe, expect, it } from "vitest";
import {
  interpolateAlongRoute,
  interpolateBearing,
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
});
