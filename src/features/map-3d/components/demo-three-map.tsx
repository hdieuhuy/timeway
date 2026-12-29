"use client";

import * as React from "react";
import * as THREE from "three";
import { TRAFFIC_COLORS } from "@/constants/vietnam-map";
import { decodePolyline } from "@/features/map-3d/utils/polyline-decoder";
import { useMapStore } from "@/stores/map-store";
import { useNavigationStore } from "@/stores/navigation-store";
import { useThemeStore } from "@/stores/theme-store";
import type { LatLng, RouteOption, TravelMode } from "@/types/geo";

interface DemoThreeMapProps {
  routes: RouteOption[];
  selectedRouteId: string | null;
  travelMode: TravelMode;
}

const WORLD_SCALE = 11100; // ~10m per world unit

function latLngToWorld(point: LatLng, anchor: LatLng): THREE.Vector3 {
  const cosLat = Math.cos((anchor.lat * Math.PI) / 180);
  const x = (point.lng - anchor.lng) * WORLD_SCALE * cosLat;
  const z = -(point.lat - anchor.lat) * WORLD_SCALE;
  return new THREE.Vector3(x, 0, z);
}

function createVehicleMesh(travelMode: TravelMode): THREE.Group {
  const group = new THREE.Group();

  // Glow GPS pulse ring
  const ringGeo = new THREE.RingGeometry(1.4, 2.2, 32);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.45,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.08;
  group.add(ring);

  // Navigation arrow / vehicle body
  const bodyGeo =
    travelMode === "DRIVE"
      ? new THREE.BoxGeometry(1.3, 0.7, 2.6)
      : new THREE.ConeGeometry(0.95, 2.5, 4);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0369a1,
    emissiveIntensity: 0.4,
    roughness: 0.25,
    metalness: 0.4,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  if (travelMode === "TWO_WHEELER") {
    body.rotation.x = -Math.PI / 2;
    body.rotation.y = Math.PI / 4;
    body.position.y = 0.65;
  } else {
    body.position.y = 0.45;
  }
  group.add(body);

  // Direction beacon nose
  const noseGeo = new THREE.SphereGeometry(0.28, 12, 12);
  const noseMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const nose = new THREE.Mesh(noseGeo, noseMat);
  nose.position.set(0, 0.7, -1.35);
  group.add(nose);

  return group;
}

export function DemoThreeMap({
  routes,
  selectedRouteId,
  travelMode,
}: DemoThreeMapProps): React.ReactElement {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const theme = useThemeStore((s) => s.theme);
  const viewMode = useMapStore((s) => s.viewMode);
  const setFollowCamera = useNavigationStore((s) => s.setFollowCamera);

  const selectedRoute = React.useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? routes[0] ?? null,
    [routes, selectedRouteId],
  );

  const anchor = React.useMemo<LatLng>(() => {
    if (!selectedRoute) return { lat: 10.7769, lng: 106.7009 };
    const pts = decodePolyline(selectedRoute.encodedPolyline);
    if (pts.length === 0) return { lat: 10.7769, lng: 106.7009 };
    const mid = pts[Math.floor(pts.length / 2)];
    return mid;
  }, [selectedRoute]);

  const cameraOrbitRef = React.useRef({
    yaw: 0.2,
    distance: 62,
    panX: 0,
    panZ: 0,
    isDragging: false,
    lastX: 0,
    lastY: 0,
  });

  const viewModeRef = React.useRef(viewMode);
  React.useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isDark = theme === "dark";
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isDark ? 0x0b1220 : 0xeef2f6);
    scene.fog = new THREE.Fog(isDark ? 0x0b1220 : 0xeef2f6, 90, 260);

    const camera = new THREE.PerspectiveCamera(
      48,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.5,
      500,
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Lights
    const ambient = new THREE.AmbientLight(0xffffff, isDark ? 0.7 : 1.05);
    scene.add(ambient);
    const dirLight = new THREE.DirectionalLight(0xe0f2fe, isDark ? 0.95 : 1.15);
    dirLight.position.set(45, 85, 35);
    scene.add(dirLight);

    // City road grid
    const grid = new THREE.GridHelper(
      260,
      44,
      isDark ? 0x1e293b : 0xcbd5e1,
      isDark ? 0x152033 : 0xdbe3ec,
    );
    scene.add(grid);

    // Procedural 3D city buildings (deterministic)
    const buildingGroup = new THREE.Group();
    const buildingMat = new THREE.MeshStandardMaterial({
      color: isDark ? 0x1e293b : 0xcbd5e1,
      roughness: 0.7,
      metalness: 0.15,
      transparent: true,
      opacity: 0.85,
    });
    const edgeMat = new THREE.LineBasicMaterial({
      color: isDark ? 0x334155 : 0x94a3b8,
      transparent: true,
      opacity: 0.4,
    });

    for (let gx = -90; gx <= 90; gx += 14) {
      for (let gz = -90; gz <= 90; gz += 14) {
        const hash = Math.abs(Math.sin(gx * 12.9898 + gz * 78.233) * 43758.5453) % 1;
        if (hash < 0.42) continue;
        const height = 2.5 + hash * 14;
        const width = 4 + (hash * 4);
        const depth = 4 + ((1 - hash) * 4);
        const boxGeo = new THREE.BoxGeometry(width, height, depth);
        const mesh = new THREE.Mesh(boxGeo, buildingMat);
        mesh.position.set(gx + (hash - 0.5) * 4, height / 2, gz + (hash - 0.5) * 4);
        buildingGroup.add(mesh);

        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), edgeMat);
        edges.position.copy(mesh.position);
        buildingGroup.add(edges);
      }
    }
    scene.add(buildingGroup);

    // Draw routes with traffic-aware colors
    const routeGroup = new THREE.Group();
    let startPos3D: THREE.Vector3 | null = null;
    let endPos3D: THREE.Vector3 | null = null;

    routes.forEach((route) => {
      const pts = decodePolyline(route.encodedPolyline);
      if (pts.length < 2) return;
      const isSelected = route.id === selectedRoute?.id;
      const worldPts = pts.map((p) => latLngToWorld(p, anchor));

      if (isSelected) {
        startPos3D = worldPts[0];
        endPos3D = worldPts[worldPts.length - 1];

        const segments =
          route.trafficSegments.length > 0
            ? route.trafficSegments
            : [{ startPolylinePointIndex: 0, endPolylinePointIndex: worldPts.length - 1, speed: "NORMAL" as const }];

        segments.forEach((seg) => {
          const slice = worldPts.slice(
            Math.max(0, seg.startPolylinePointIndex),
            Math.min(worldPts.length, seg.endPolylinePointIndex + 1),
          );
          if (slice.length < 2) return;
          const curve = new THREE.CatmullRomCurve3(
            slice.map((v) => new THREE.Vector3(v.x, 0.35, v.z)),
          );
          const tubeGeo = new THREE.TubeGeometry(curve, Math.max(8, slice.length * 2), 0.72, 8, false);
          const colorHex = TRAFFIC_COLORS[seg.speed];
          const tubeMat = new THREE.MeshStandardMaterial({
            color: colorHex,
            emissive: colorHex,
            emissiveIntensity: 0.35,
            roughness: 0.3,
          });
          routeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
        });
      } else {
        const curve = new THREE.CatmullRomCurve3(
          worldPts.map((v) => new THREE.Vector3(v.x, 0.2, v.z)),
        );
        const tubeGeo = new THREE.TubeGeometry(curve, 32, 0.36, 6, false);
        const tubeMat = new THREE.MeshBasicMaterial({
          color: isDark ? 0x475569 : 0x94a3b8,
          transparent: true,
          opacity: 0.48,
        });
        routeGroup.add(new THREE.Mesh(tubeGeo, tubeMat));
      }
    });
    scene.add(routeGroup);

    // Start & End markers
    if (startPos3D) {
      const startPin = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.1, 0.6, 20),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.5 }),
      );
      startPin.position.set((startPos3D as THREE.Vector3).x, 0.5, (startPos3D as THREE.Vector3).z);
      scene.add(startPin);
    }
    if (endPos3D) {
      const endPin = new THREE.Mesh(
        new THREE.ConeGeometry(1.4, 3.6, 16),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.5 }),
      );
      endPin.rotation.x = Math.PI;
      endPin.position.set((endPos3D as THREE.Vector3).x, 2.2, (endPos3D as THREE.Vector3).z);
      scene.add(endPin);
    }

    // 3D Vehicle marker
    const vehicle = createVehicleMesh(travelMode);
    vehicle.visible = false;
    scene.add(vehicle);

    // Mouse interaction for pan/rotate/zoom
    const dom = renderer.domElement;
    const onPointerDown = (e: PointerEvent) => {
      cameraOrbitRef.current.isDragging = true;
      cameraOrbitRef.current.lastX = e.clientX;
      cameraOrbitRef.current.lastY = e.clientY;
      setFollowCamera(false);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!cameraOrbitRef.current.isDragging) return;
      const dx = e.clientX - cameraOrbitRef.current.lastX;
      const dy = e.clientY - cameraOrbitRef.current.lastY;
      cameraOrbitRef.current.lastX = e.clientX;
      cameraOrbitRef.current.lastY = e.clientY;
      cameraOrbitRef.current.yaw -= dx * 0.006;
      cameraOrbitRef.current.panZ = Math.max(-60, Math.min(60, cameraOrbitRef.current.panZ + dy * 0.12));
    };
    const onPointerUp = () => {
      cameraOrbitRef.current.isDragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      cameraOrbitRef.current.distance = Math.max(
        18,
        Math.min(130, cameraOrbitRef.current.distance + e.deltaY * 0.06),
      );
    };

    dom.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });

    const onResize = () => {
      if (!container) return;
      camera.aspect = container.clientWidth / Math.max(container.clientHeight, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(container.clientWidth, container.clientHeight);
    };
    window.addEventListener("resize", onResize);

    // 60fps Render Loop
    let rafId = 0;
    const lookTarget = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();

    const animate = () => {
      const nav = useNavigationStore.getState();
      const is3D = viewModeRef.current === "3D";

      if (nav.isNavigating && nav.currentPosition) {
        const vPos = latLngToWorld(nav.currentPosition, anchor);
        vehicle.visible = true;
        vehicle.position.lerp(vPos, 0.25);
        const radHeading = (nav.heading * Math.PI) / 180;
        vehicle.rotation.y = -radHeading;

        if (nav.followCamera) {
          const backDist = is3D ? 18 : 2;
          const height = is3D ? 15 : 58;
          desiredCamPos.set(
            vehicle.position.x - Math.sin(radHeading) * backDist,
            height,
            vehicle.position.z + Math.cos(radHeading) * backDist,
          );
          camera.position.lerp(desiredCamPos, 0.1);
          lookTarget.set(
            vehicle.position.x + Math.sin(radHeading) * 8,
            0.5,
            vehicle.position.z - Math.cos(radHeading) * 8,
          );
          camera.lookAt(lookTarget);
        }
      } else {
        vehicle.visible = false;
        const { yaw, distance, panX, panZ } = cameraOrbitRef.current;
        const camHeight = is3D ? distance * 0.62 : distance * 1.15;
        const horiz = is3D ? distance * 0.78 : 2;
        desiredCamPos.set(
          panX + Math.sin(yaw) * horiz,
          camHeight,
          panZ + Math.cos(yaw) * horiz,
        );
        camera.position.lerp(desiredCamPos, 0.08);
        lookTarget.set(panX, 0, panZ);
        camera.lookAt(lookTarget);
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(animate);
    };
    rafId = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(rafId);
      dom.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      window.removeEventListener("resize", onResize);
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, [routes, selectedRoute, anchor, theme, travelMode, setFollowCamera]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full cursor-grab active:cursor-grabbing"
      aria-label="Bản đồ 3D mô phỏng TimeWay"
    />
  );
}
