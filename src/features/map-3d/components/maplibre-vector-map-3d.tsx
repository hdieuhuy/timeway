"use client";

import * as React from "react";
import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { TRAFFIC_COLORS } from "@/constants/vietnam-map";
import { decodePolyline } from "@/features/map-3d/utils/polyline-decoder";
import { liveTelemetryBus } from "@/features/navigation/utils/live-telemetry-bus";
import {
  interpolateBearing,
  lerpLatLng,
  projectLatLngByVelocity,
} from "@/features/navigation/utils/snap-to-route";
import { useMapStore } from "@/stores/map-store";
import { useNavigationStore } from "@/stores/navigation-store";
import type { ElevationHint, LatLng, RouteOption, TrafficSpeed } from "@/types/geo";

interface MapLibreVectorMap3DProps {
  tomtomApiKey: string;
  routes: RouteOption[];
  selectedRouteId: string | null;
}

const LIBERTY_3D_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const ALT_ROUTES_SOURCE = "timeway-alt-routes";
const ACTIVE_ROUTE_SOURCE = "timeway-active-route";
const ACTIVE_ROUTE_FULL_SOURCE = "timeway-active-route-full";
const TUNNEL_ROUTE_SOURCE = "timeway-tunnel-route";
const TRAFFIC_TILES_SOURCE = "tomtom-traffic-flow";
const TRAFFIC_TILES_LAYER = "tomtom-traffic-flow-layer";

function buildRouteFeatureCollection(
  routes: RouteOption[],
  selectedId: string | null,
): {
  altCollection: GeoJSON.FeatureCollection;
  activeCollection: GeoJSON.FeatureCollection;
  activeFullCollection: GeoJSON.FeatureCollection;
  tunnelCollection: GeoJSON.FeatureCollection;
  selectedRoute: RouteOption | null;
  selectedPoints: Array<[number, number]>;
} {
  const altFeatures: GeoJSON.Feature[] = [];
  const activeFeatures: GeoJSON.Feature[] = [];
  const activeFullFeatures: GeoJSON.Feature[] = [];
  const tunnelFeatures: GeoJSON.Feature[] = [];
  let selectedPoints: Array<[number, number]> = [];
  const selected = routes.find((r) => r.id === selectedId) ?? routes[0] ?? null;

  routes.forEach((route) => {
    const pts = decodePolyline(route.encodedPolyline);
    if (pts.length < 2) return;
    const coords: Array<[number, number]> = pts.map((p) => [p.lng, p.lat]);

    if (route.id !== selected?.id) {
      altFeatures.push({
        type: "Feature",
        properties: { id: route.id },
        geometry: { type: "LineString", coordinates: coords },
      });
      return;
    }

    selectedPoints = coords;
    activeFullFeatures.push({
      type: "Feature",
      properties: { id: route.id },
      geometry: { type: "LineString", coordinates: coords },
    });

    (route.tunnelSegments ?? []).forEach((seg, idx) => {
      const slice = coords.slice(
        Math.max(0, seg.startPolylinePointIndex),
        Math.min(coords.length, seg.endPolylinePointIndex + 1),
      );
      if (slice.length < 2) return;
      tunnelFeatures.push({
        type: "Feature",
        properties: { id: `${route.id}-tunnel-${idx}` },
        geometry: { type: "LineString", coordinates: slice },
      });
    });

    const segments =
      route.trafficSegments.length > 0
        ? route.trafficSegments
        : [
            {
              startPolylinePointIndex: 0,
              endPolylinePointIndex: coords.length - 1,
              speed: "NORMAL" as TrafficSpeed,
            },
          ];

    segments.forEach((seg, idx) => {
      const slice = coords.slice(
        Math.max(0, seg.startPolylinePointIndex),
        Math.min(coords.length, seg.endPolylinePointIndex + 1),
      );
      if (slice.length < 2) return;
      activeFeatures.push({
        type: "Feature",
        properties: {
          id: `${route.id}-seg-${idx}`,
          color: TRAFFIC_COLORS[seg.speed],
        },
        geometry: { type: "LineString", coordinates: slice },
      });
    });
  });

  return {
    altCollection: { type: "FeatureCollection", features: altFeatures },
    activeCollection: { type: "FeatureCollection", features: activeFeatures },
    activeFullCollection: { type: "FeatureCollection", features: activeFullFeatures },
    tunnelCollection: { type: "FeatureCollection", features: tunnelFeatures },
    selectedRoute: selected,
    selectedPoints,
  };
}

function createElevationBadgeElement(
  type: ElevationHint,
  label: string,
): HTMLDivElement {
  const el = document.createElement("div");
  const styles: Record<ElevationHint, { bg: string; prefix: string }> = {
    BRIDGE_UP: { bg: "#4f46e5", prefix: "↗" },
    BRIDGE_DOWN: { bg: "#d97706", prefix: "↘" },
    TUNNEL: { bg: "#7c3aed", prefix: "⇣" },
  };
  const { bg, prefix } = styles[type];
  el.style.display = "inline-flex";
  el.style.alignItems = "center";
  el.style.gap = "4px";
  el.style.padding = "3px 8px";
  el.style.borderRadius = "9999px";
  el.style.background = bg;
  el.style.color = "#ffffff";
  el.style.fontSize = "11px";
  el.style.fontWeight = "700";
  el.style.whiteSpace = "nowrap";
  el.style.border = "2px solid #ffffff";
  el.style.boxShadow = "0 3px 10px rgba(0,0,0,0.32)";
  el.textContent = `${prefix} ${label}`;
  return el;
}

function createRouteChevronImage(): {
  width: number;
  height: number;
  data: Uint8Array;
} {
  const size = 32;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(15, 23, 42, 0.35)";
    ctx.shadowBlur = 2;
    // Right-pointing sleek chevron (matches MapLibre line direction 0 deg)
    ctx.beginPath();
    ctx.moveTo(11, 7);
    ctx.lineTo(21, 16);
    ctx.lineTo(11, 25);
    ctx.stroke();
  }
  const imageData = ctx?.getImageData(0, 0, size, size);
  return {
    width: size,
    height: size,
    data: new Uint8Array(imageData ? imageData.data.buffer : new ArrayBuffer(size * size * 4)),
  };
}

function createPinElement(color: string, label: string): HTMLDivElement {
  const el = document.createElement("div");
  el.style.display = "flex";
  el.style.alignItems = "center";
  el.style.justifyContent = "center";
  el.style.width = "30px";
  el.style.height = "30px";
  el.style.borderRadius = "9999px";
  el.style.background = color;
  el.style.border = "3px solid #ffffff";
  el.style.boxShadow = "0 4px 14px rgba(0,0,0,0.42)";
  el.style.color = "#ffffff";
  el.style.fontSize = "12px";
  el.style.fontWeight = "800";
  el.textContent = label;
  return el;
}

function createBlueDotElement(): HTMLDivElement {
  const el = document.createElement("div");
  el.style.width = "18px";
  el.style.height = "18px";
  el.style.borderRadius = "9999px";
  el.style.background = "#0ea5e9";
  el.style.border = "3px solid #ffffff";
  el.style.boxShadow = "0 0 0 6px rgba(14, 165, 233, 0.25), 0 2px 6px rgba(0,0,0,0.3)";
  return el;
}

function createVehicleMarkerElement(): HTMLDivElement {
  const wrapper = document.createElement("div");
  wrapper.style.position = "relative";
  wrapper.style.width = "50px";
  wrapper.style.height = "50px";
  wrapper.style.display = "flex";
  wrapper.style.alignItems = "center";
  wrapper.style.justifyContent = "center";
  wrapper.style.willChange = "transform";

  const pulse = document.createElement("div");
  pulse.style.position = "absolute";
  pulse.style.inset = "0";
  pulse.style.borderRadius = "9999px";
  pulse.style.background = "rgba(14, 165, 233, 0.3)";
  pulse.style.border = "2.5px solid rgba(56, 189, 248, 0.9)";
  wrapper.appendChild(pulse);

  const arrow = document.createElement("div");
  arrow.innerHTML = `<svg width="28" height="28" viewBox="0 0 24 24" fill="none">
    <path d="M12 2L20 20L12 16L4 20L12 2Z" fill="#0284c7" stroke="#ffffff" stroke-width="2.2" stroke-linejoin="round"/>
  </svg>`;
  arrow.style.position = "relative";
  arrow.style.zIndex = "2";
  arrow.style.filter = "drop-shadow(0 3px 8px rgba(0,0,0,0.5))";
  wrapper.appendChild(arrow);

  return wrapper;
}

export function MapLibreVectorMap3D({
  tomtomApiKey,
  routes,
  selectedRouteId,
}: MapLibreVectorMap3DProps): React.ReactElement {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<MapLibreMap | null>(null);
  const startMarkerRef = React.useRef<Marker | null>(null);
  const endMarkerRef = React.useRef<Marker | null>(null);
  const vehicleMarkerRef = React.useRef<Marker | null>(null);
  const blueDotMarkerRef = React.useRef<Marker | null>(null);
  const elevationMarkersRef = React.useRef<Marker[]>([]);
  const navCameraLockedRef = React.useRef(false);
  const [mapReady, setMapReady] = React.useState(false);

  const showTrafficLayer = useMapStore((s) => s.showTrafficLayer);
  const viewMode = useMapStore((s) => s.viewMode);
  const cameraAltitude = useMapStore((s) => s.cameraAltitude);
  const setSelectedRouteId = useMapStore((s) => s.setSelectedRouteId);
  const isNavigating = useNavigationStore((s) => s.isNavigating);
  const followCamera = useNavigationStore((s) => s.followCamera);
  const setFollowCamera = useNavigationStore((s) => s.setFollowCamera);

  const followCameraRef = React.useRef(followCamera);
  const viewModeRef = React.useRef(viewMode);
  const cameraAltitudeRef = React.useRef(cameraAltitude);
  const autoRecenterTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    followCameraRef.current = followCamera;
  }, [followCamera]);

  React.useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  React.useEffect(() => {
    cameraAltitudeRef.current = cameraAltitude;
  }, [cameraAltitude]);

  // Initialize MapLibre GL 3D map
  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialCenter = useMapStore.getState().center;
    setWorkerUrl("/maplibre-gl-worker.mjs");
    const map = new MapLibreMap({
      container,
      style: LIBERTY_3D_STYLE_URL,
      center: [initialCenter.lng, initialCenter.lat],
      zoom: 14.5,
      pitch: 56,
      bearing: -10,
      maxPitch: 68,
      // Cap pixelRatio at 2 so iPhone 3x Retina GPU renders ~55% fewer pixels while staying razor sharp
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      fadeDuration: 150,
    });

    // Only pause camera follow on intentional user touch/mouse drag, and auto-recenter after 7s
    map.on("dragstart", (event) => {
      if (!event.originalEvent) return;
      if (!useNavigationStore.getState().isNavigating) return;
      setFollowCamera(false);
      if (autoRecenterTimerRef.current !== null) {
        window.clearTimeout(autoRecenterTimerRef.current);
      }
      autoRecenterTimerRef.current = window.setTimeout(() => {
        if (useNavigationStore.getState().isNavigating) {
          setFollowCamera(true);
        }
      }, 7000);
    });

    map.on("load", () => {
      // Subtle TomTom Live Traffic overlay (lower opacity so active route pops clearly)
      if (tomtomApiKey) {
        map.addSource(TRAFFIC_TILES_SOURCE, {
          type: "raster",
          tiles: [
            `https://api.tomtom.com/traffic/map/4/tile/flow/relative0/{z}/{x}/{y}.png?key=${encodeURIComponent(tomtomApiKey)}`,
          ],
          tileSize: 256,
        });
        map.addLayer({
          id: TRAFFIC_TILES_LAYER,
          type: "raster",
          source: TRAFFIC_TILES_SOURCE,
          paint: {
            "raster-opacity": 0.4,
          },
        });
      }

      // Alternative routes (clickable)
      map.addSource(ALT_ROUTES_SOURCE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "timeway-alt-routes-casing",
        type: "line",
        source: ALT_ROUTES_SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": 9,
          "line-opacity": 0.7,
        },
      });
      map.addLayer({
        id: "timeway-alt-routes-line",
        type: "line",
        source: ALT_ROUTES_SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#64748b",
          "line-width": 5,
          "line-opacity": 0.78,
        },
      });

      map.on("click", "timeway-alt-routes-line", (e) => {
        const clickedId = e.features?.[0]?.properties?.id;
        if (typeof clickedId === "string") {
          setSelectedRouteId(clickedId);
        }
      });
      map.on("mouseenter", "timeway-alt-routes-line", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "timeway-alt-routes-line", () => {
        map.getCanvas().style.cursor = "";
      });

      // Active route: High-contrast white casing + Vibrant traffic core + Direction arrows
      // (Removed GPU-heavy line-blur glow for smooth 60fps on iPhone WebGL)
      map.addSource(ACTIVE_ROUTE_FULL_SOURCE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource(ACTIVE_ROUTE_SOURCE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addSource(TUNNEL_ROUTE_SOURCE, {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "timeway-active-route-casing",
        type: "line",
        source: ACTIVE_ROUTE_FULL_SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": "#ffffff",
          "line-width": 13,
          "line-opacity": 0.98,
        },
      });
      map.addLayer({
        id: "timeway-active-route-line",
        type: "line",
        source: ACTIVE_ROUTE_SOURCE,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 8,
          "line-opacity": 1,
        },
      });
      map.addLayer({
        id: "timeway-tunnel-line",
        type: "line",
        source: TUNNEL_ROUTE_SOURCE,
        layout: { "line-join": "round", "line-cap": "butt" },
        paint: {
          "line-color": "#7c3aed",
          "line-width": 8,
          "line-dasharray": [1.8, 1.4],
          "line-opacity": 0.95,
        },
      });
      if (!map.hasImage("route-chevron")) {
        map.addImage("route-chevron", createRouteChevronImage(), { pixelRatio: 2 });
      }
      map.addLayer({
        id: "timeway-active-route-arrows",
        type: "symbol",
        source: ACTIVE_ROUTE_FULL_SOURCE,
        layout: {
          "symbol-placement": "line",
          "symbol-spacing": 64,
          "icon-image": "route-chevron",
          "icon-size": 0.72,
          "icon-rotation-alignment": "map",
          "icon-pitch-alignment": "map",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
        paint: {
          "icon-opacity": 0.92,
        },
      });

      mapRef.current = map;
      setMapReady(true);
    });

    return () => {
      if (autoRecenterTimerRef.current !== null) {
        window.clearTimeout(autoRecenterTimerRef.current);
      }
      startMarkerRef.current?.remove();
      endMarkerRef.current?.remove();
      vehicleMarkerRef.current?.remove();
      blueDotMarkerRef.current?.remove();
      elevationMarkersRef.current.forEach((m) => m.remove());
      elevationMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [tomtomApiKey, setFollowCamera, setSelectedRouteId]);

  // Toggle TomTom Traffic Flow tiles visibility
  React.useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map || !map.getLayer(TRAFFIC_TILES_LAYER)) return;
    map.setLayoutProperty(
      TRAFFIC_TILES_LAYER,
      "visibility",
      showTrafficLayer ? "visible" : "none",
    );
  }, [mapReady, showTrafficLayer]);

  // Toggle 3D / 2D camera pitch
  React.useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    map.easeTo({
      pitch: viewMode === "3D" ? 58 : 0,
      duration: 350,
    });
  }, [mapReady, viewMode]);

  // Update route polylines & start/end markers
  React.useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    const {
      altCollection,
      activeCollection,
      activeFullCollection,
      tunnelCollection,
      selectedRoute,
      selectedPoints,
    } = buildRouteFeatureCollection(routes, selectedRouteId);

    (map.getSource(ALT_ROUTES_SOURCE) as GeoJSONSource | undefined)?.setData(altCollection);
    (map.getSource(ACTIVE_ROUTE_SOURCE) as GeoJSONSource | undefined)?.setData(activeCollection);
    (map.getSource(ACTIVE_ROUTE_FULL_SOURCE) as GeoJSONSource | undefined)?.setData(
      activeFullCollection,
    );
    (map.getSource(TUNNEL_ROUTE_SOURCE) as GeoJSONSource | undefined)?.setData(tunnelCollection);

    startMarkerRef.current?.remove();
    endMarkerRef.current?.remove();
    elevationMarkersRef.current.forEach((m) => m.remove());
    elevationMarkersRef.current = [];

    if (selectedRoute?.elevationMarkers?.length) {
      elevationMarkersRef.current = selectedRoute.elevationMarkers.map((item) =>
        new Marker({
          element: createElevationBadgeElement(item.type, item.label),
          anchor: "bottom",
          offset: [0, -10],
        })
          .setLngLat([item.location.lng, item.location.lat])
          .addTo(map),
      );
    }

    if (selectedPoints.length >= 2) {
      const startCoord = selectedPoints[0];
      const endCoord = selectedPoints[selectedPoints.length - 1];

      startMarkerRef.current = new Marker({
        element: createPinElement("#10b981", "A"),
      })
        .setLngLat(startCoord)
        .addTo(map);

      endMarkerRef.current = new Marker({
        element: createPinElement("#ef4444", "B"),
      })
        .setLngLat(endCoord)
        .addTo(map);

      if (!useNavigationStore.getState().isNavigating) {
        const bounds = new LngLatBounds();
        selectedPoints.forEach((pt) => bounds.extend(pt));
        const isDesktop = window.innerWidth >= 768;
        map.fitBounds(bounds, {
          padding: {
            top: 80,
            bottom: 80,
            right: 80,
            left: isDesktop ? 400 : 50,
          },
          pitch: viewMode === "3D" ? 56 : 0,
          duration: 600,
        });
      }
    }
  }, [mapReady, routes, selectedRouteId, viewMode]);

  // Show live pre-warmed blue dot on map before starting navigation
  React.useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    if (isNavigating) {
      blueDotMarkerRef.current?.remove();
      blueDotMarkerRef.current = null;
      return;
    }

    const syncBlueDot = () => {
      const pos = liveTelemetryBus.lastKnownPosition;
      if (!pos) return;
      if (!blueDotMarkerRef.current) {
        blueDotMarkerRef.current = new Marker({ element: createBlueDotElement() })
          .setLngLat([pos.lng, pos.lat])
          .addTo(map);
      } else {
        blueDotMarkerRef.current.setLngLat([pos.lng, pos.lat]);
      }
    };

    syncBlueDot();
    const intervalId = window.setInterval(syncBlueDot, 1500);
    return () => window.clearInterval(intervalId);
  }, [mapReady, isNavigating]);

  // Set cockpit padding once when entering/exiting navigation (avoid recalculating padding 60x/sec)
  React.useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;
    if (isNavigating) {
      const topPad = viewMode === "3D" ? Math.round(window.innerHeight * 0.28) : 0;
      map.setPadding({ top: topPad, bottom: 0, left: 0, right: 0 });
    } else {
      map.setPadding({ top: 0, bottom: 0, left: 0, right: 0 });
    }
  }, [mapReady, isNavigating, viewMode]);

  // Smooth 60fps Dead-Reckoning vehicle & camera loop (glides seamlessly between 1Hz iPhone GPS ticks)
  React.useEffect(() => {
    const map = mapRef.current;
    if (!mapReady || !map) return;

    if (!isNavigating) {
      if (navCameraLockedRef.current) {
        navCameraLockedRef.current = false;
        map.easeTo({
          pitch: viewModeRef.current === "3D" ? 56 : 0,
          duration: 450,
        });
      }
      vehicleMarkerRef.current?.remove();
      vehicleMarkerRef.current = null;
      return;
    }

    let rafId = 0;
    let smoothedPos: LatLng | null = null;
    let smoothedHeading = 0;

    const frame = (now: number) => {
      if (liveTelemetryBus.active && liveTelemetryBus.position) {
        const basePos = liveTelemetryBus.position;
        const targetHeading = liveTelemetryBus.heading;
        const elapsedSec = Math.max(0, (now - liveTelemetryBus.updatedAt) / 1000);

        // Dead reckoning: glide forward smoothly at actual speed between 1Hz GPS updates
        const predictedTarget =
          liveTelemetryBus.speedMps > 0.6
            ? projectLatLngByVelocity(
                basePos,
                targetHeading,
                liveTelemetryBus.speedMps,
                elapsedSec,
              )
            : basePos;

        if (!smoothedPos) {
          smoothedPos = predictedTarget;
          smoothedHeading = targetHeading;
        } else {
          smoothedPos = lerpLatLng(smoothedPos, predictedTarget, 0.22);
          smoothedHeading = interpolateBearing(smoothedHeading, targetHeading, 0.16);
        }

        if (!vehicleMarkerRef.current) {
          vehicleMarkerRef.current = new Marker({
            element: createVehicleMarkerElement(),
            rotationAlignment: "map",
            pitchAlignment: "map",
          })
            .setLngLat([smoothedPos.lng, smoothedPos.lat])
            .setRotation(smoothedHeading)
            .addTo(map);
        } else {
          vehicleMarkerRef.current
            .setLngLat([smoothedPos.lng, smoothedPos.lat])
            .setRotation(smoothedHeading);
        }

        if (followCameraRef.current) {
          const is3D = viewModeRef.current === "3D";
          const alt = cameraAltitudeRef.current;
          const zoomLevel = alt === "HIGH" ? 16.5 : alt === "MEDIUM" ? 17.2 : 18.0;
          const pitchLevel = !is3D ? 0 : alt === "HIGH" ? 44 : alt === "MEDIUM" ? 52 : 60;
          navCameraLockedRef.current = true;
          map.jumpTo({
            center: [smoothedPos.lng, smoothedPos.lat],
            bearing: smoothedHeading,
            pitch: pitchLevel,
            zoom: zoomLevel,
          });
        } else {
          navCameraLockedRef.current = false;
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [mapReady, isNavigating]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full"
      aria-label="Bản đồ 3D Việt Nam TimeWay (MapLibre + TomTom Live Traffic)"
    />
  );
}
