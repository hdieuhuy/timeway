"use client";

import * as React from "react";
import { APIProvider, Map as GoogleMap, useMap } from "@vis.gl/react-google-maps";
import { TRAFFIC_COLORS } from "@/constants/vietnam-map";
import { decodePolyline } from "@/features/map-3d/utils/polyline-decoder";
import { useMapStore } from "@/stores/map-store";
import { useNavigationStore } from "@/stores/navigation-store";
import type { RouteOption } from "@/types/geo";

interface GoogleVectorMap3DProps {
  apiKey: string;
  mapId: string;
  routes: RouteOption[];
  selectedRouteId: string | null;
}

function MapOverlaysController({
  routes,
  selectedRouteId,
}: {
  routes: RouteOption[];
  selectedRouteId: string | null;
}): null {
  const map = useMap();
  const showTrafficLayer = useMapStore((s) => s.showTrafficLayer);
  const center = useMapStore((s) => s.center);
  const zoom = useMapStore((s) => s.zoom);
  const tilt = useMapStore((s) => s.tilt);
  const heading = useMapStore((s) => s.heading);
  const isNavigating = useNavigationStore((s) => s.isNavigating);
  const currentPosition = useNavigationStore((s) => s.currentPosition);
  const navHeading = useNavigationStore((s) => s.heading);
  const followCamera = useNavigationStore((s) => s.followCamera);

  // Traffic Layer toggle
  React.useEffect(() => {
    if (!map || typeof google === "undefined") return;
    const layer = new google.maps.TrafficLayer();
    if (showTrafficLayer) {
      layer.setMap(map);
    }
    return () => {
      layer.setMap(null);
    };
  }, [map, showTrafficLayer]);

  // Sync camera tilt/heading/center
  React.useEffect(() => {
    if (!map) return;
    if (isNavigating && followCamera && currentPosition) {
      map.moveCamera({
        center: currentPosition,
        tilt,
        heading: navHeading,
        zoom: 18.5,
      });
      return;
    }
    map.moveCamera({ center, tilt, heading, zoom });
  }, [map, center, tilt, heading, zoom, isNavigating, followCamera, currentPosition, navHeading]);

  // Draw traffic-aware polylines
  React.useEffect(() => {
    if (!map || typeof google === "undefined") return;
    const polylines: google.maps.Polyline[] = [];
    const selected = routes.find((r) => r.id === selectedRouteId) ?? routes[0];

    routes.forEach((route) => {
      const path = decodePolyline(route.encodedPolyline);
      if (path.length < 2) return;
      const isSelected = route.id === selected?.id;

      if (!isSelected) {
        polylines.push(
          new google.maps.Polyline({
            path,
            strokeColor: "#64748b",
            strokeOpacity: 0.45,
            strokeWeight: 5,
            zIndex: 1,
            map,
          }),
        );
        return;
      }

      const segments =
        route.trafficSegments.length > 0
          ? route.trafficSegments
          : [{ startPolylinePointIndex: 0, endPolylinePointIndex: path.length - 1, speed: "NORMAL" as const }];

      segments.forEach((seg) => {
        const subPath = path.slice(
          Math.max(0, seg.startPolylinePointIndex),
          Math.min(path.length, seg.endPolylinePointIndex + 1),
        );
        if (subPath.length < 2) return;
        polylines.push(
          new google.maps.Polyline({
            path: subPath,
            strokeColor: TRAFFIC_COLORS[seg.speed],
            strokeOpacity: 0.95,
            strokeWeight: 7,
            zIndex: 10,
            map,
          }),
        );
      });
    });

    if (selected && !isNavigating) {
      const pts = decodePolyline(selected.encodedPolyline);
      if (pts.length >= 2) {
        const bounds = new google.maps.LatLngBounds();
        pts.forEach((pt) => bounds.extend(pt));
        map.fitBounds(bounds, { top: 80, right: 60, bottom: 80, left: 420 });
      }
    }

    return () => {
      polylines.forEach((line) => line.setMap(null));
    };
  }, [map, routes, selectedRouteId, isNavigating]);

  // Live GPS navigation marker (rotating vector arrow)
  React.useEffect(() => {
    if (!map || typeof google === "undefined" || !isNavigating || !currentPosition) {
      return;
    }
    const marker = new google.maps.Marker({
      position: currentPosition,
      map,
      icon: {
        path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
        scale: 7,
        fillColor: "#0ea5e9",
        fillOpacity: 1,
        strokeColor: "#ffffff",
        strokeWeight: 2,
        rotation: navHeading,
      },
      zIndex: 100,
    });
    return () => marker.setMap(null);
  }, [map, isNavigating, currentPosition, navHeading]);

  return null;
}

export function GoogleVectorMap3D({
  apiKey,
  mapId,
  routes,
  selectedRouteId,
}: GoogleVectorMap3DProps): React.ReactElement {
  const center = useMapStore((s) => s.center);
  const zoom = useMapStore((s) => s.zoom);
  const tilt = useMapStore((s) => s.tilt);
  const setFollowCamera = useNavigationStore((s) => s.setFollowCamera);

  return (
    <APIProvider apiKey={apiKey} language="vi" region="VN">
      <GoogleMap
        defaultCenter={center}
        defaultZoom={zoom}
        defaultTilt={tilt}
        mapId={mapId || undefined}
        gestureHandling="greedy"
        disableDefaultUI
        onDragstart={() => setFollowCamera(false)}
        className="h-full w-full"
      >
        <MapOverlaysController routes={routes} selectedRouteId={selectedRouteId} />
      </GoogleMap>
    </APIProvider>
  );
}
