import { describe, expect, it } from "vitest";
import {
  decodePolyline,
  encodePolyline,
} from "@/features/map-3d/utils/polyline-decoder";

describe("polyline-decoder", () => {
  it("round-trips coordinates accurately", () => {
    const original = [
      { lat: 10.7725, lng: 106.698 },
      { lat: 10.795, lng: 106.7218 },
      { lat: 10.8185, lng: 106.6588 },
    ];
    const encoded = encodePolyline(original);
    const decoded = decodePolyline(encoded);

    expect(decoded).toHaveLength(original.length);
    decoded.forEach((pt, idx) => {
      expect(pt.lat).toBeCloseTo(original[idx].lat, 4);
      expect(pt.lng).toBeCloseTo(original[idx].lng, 4);
    });
  });
});
