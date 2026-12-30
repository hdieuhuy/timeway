import type { LatLng } from "@/types/geo";

const EARTH_RADIUS_METERS = 6371000;

export function calculateDistanceMeters(a: LatLng, b: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_METERS * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function calculateBearingDegrees(from: LatLng, to: LatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);

  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function interpolateBearing(fromDeg: number, toDeg: number, t: number): number {
  const delta = ((toDeg - fromDeg + 540) % 360) - 180;
  return (fromDeg + delta * t + 360) % 360;
}

export function lerpLatLng(a: LatLng, b: LatLng, t: number): LatLng {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    lat: a.lat + (b.lat - a.lat) * clamped,
    lng: a.lng + (b.lng - a.lng) * clamped,
  };
}

/**
 * Dead-reckoning helper: projects a GPS coordinate forward along headingDeg at speedMps
 * for dtSeconds so 1Hz browser GPS glides smoothly at 60fps between updates.
 */
export function projectLatLngByVelocity(
  origin: LatLng,
  headingDeg: number,
  speedMps: number,
  dtSeconds: number,
): LatLng {
  if (speedMps <= 0.4 || dtSeconds <= 0) {
    return origin;
  }
  const distanceMeters = speedMps * Math.min(dtSeconds, 2.2);
  const radHeading = (headingDeg * Math.PI) / 180;
  const dLat = (distanceMeters * Math.cos(radHeading)) / 111320;
  const cosLat = Math.max(0.1, Math.cos((origin.lat * Math.PI) / 180));
  const dLng = (distanceMeters * Math.sin(radHeading)) / (111320 * cosLat);

  return {
    lat: origin.lat + dLat,
    lng: origin.lng + dLng,
  };
}

export interface SnapToRouteResult {
  snappedPoint: LatLng;
  segmentIndex: number;
  distanceToRouteMeters: number;
  progressRatio: number;
  heading: number;
}

export function snapPointToRoute(point: LatLng, polyline: LatLng[]): SnapToRouteResult {
  if (polyline.length === 0) {
    return {
      snappedPoint: point,
      segmentIndex: 0,
      distanceToRouteMeters: 0,
      progressRatio: 0,
      heading: 0,
    };
  }
  if (polyline.length === 1) {
    return {
      snappedPoint: polyline[0],
      segmentIndex: 0,
      distanceToRouteMeters: calculateDistanceMeters(point, polyline[0]),
      progressRatio: 1,
      heading: 0,
    };
  }

  let bestDistance = Number.POSITIVE_INFINITY;
  let bestPoint = polyline[0];
  let bestSegIdx = 0;
  let bestSegT = 0;
  let totalLength = 0;
  const cumulative: number[] = [0];

  for (let i = 0; i < polyline.length - 1; i++) {
    const a = polyline[i];
    const b = polyline[i + 1];
    const segLen = calculateDistanceMeters(a, b);
    totalLength += segLen;
    cumulative.push(totalLength);

    const dx = b.lng - a.lng;
    const dy = b.lat - a.lat;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq === 0
        ? 0
        : Math.max(0, Math.min(1, ((point.lng - a.lng) * dx + (point.lat - a.lat) * dy) / lenSq));

    const projected: LatLng = {
      lat: a.lat + dy * t,
      lng: a.lng + dx * t,
    };
    const dist = calculateDistanceMeters(point, projected);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestPoint = projected;
      bestSegIdx = i;
      bestSegT = t;
    }
  }

  const segStartDist = cumulative[bestSegIdx] ?? 0;
  const segEndDist = cumulative[bestSegIdx + 1] ?? segStartDist;
  const traveled = segStartDist + (segEndDist - segStartDist) * bestSegT;
  const progressRatio = totalLength > 0 ? Math.min(1, traveled / totalLength) : 0;
  const heading = calculateBearingDegrees(polyline[bestSegIdx], polyline[bestSegIdx + 1]);

  return {
    snappedPoint: bestPoint,
    segmentIndex: bestSegIdx,
    distanceToRouteMeters: bestDistance,
    progressRatio,
    heading,
  };
}

export function interpolateAlongRoute(
  polyline: LatLng[],
  progressRatio: number,
): { position: LatLng; heading: number; segmentIndex: number } {
  if (polyline.length === 0) {
    return { position: { lat: 10.7769, lng: 106.7009 }, heading: 0, segmentIndex: 0 };
  }
  if (polyline.length === 1) {
    return { position: polyline[0], heading: 0, segmentIndex: 0 };
  }

  const clamped = Math.max(0, Math.min(1, progressRatio));
  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < polyline.length - 1; i++) {
    const len = calculateDistanceMeters(polyline[i], polyline[i + 1]);
    segLengths.push(len);
    total += len;
  }

  if (total <= 0) {
    return { position: polyline[0], heading: 0, segmentIndex: 0 };
  }

  const targetDist = total * clamped;
  let acc = 0;
  for (let i = 0; i < segLengths.length; i++) {
    const len = segLengths[i];
    if (acc + len >= targetDist || i === segLengths.length - 1) {
      const localT = len > 0 ? (targetDist - acc) / len : 0;
      return {
        position: lerpLatLng(polyline[i], polyline[i + 1], localT),
        heading: calculateBearingDegrees(polyline[i], polyline[i + 1]),
        segmentIndex: i,
      };
    }
    acc += len;
  }

  const lastIdx = polyline.length - 1;
  return {
    position: polyline[lastIdx],
    heading: calculateBearingDegrees(polyline[lastIdx - 1], polyline[lastIdx]),
    segmentIndex: lastIdx - 1,
  };
}
