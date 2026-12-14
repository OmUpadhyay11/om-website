"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { geoDistance, geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import Image from "next/image";
import styles from "./WorldTravelMap.module.css";

type TravelLocation = {
  name: string;
  coordinates: [number, number]; // [longitude, latitude]
  visitDate?: string;
  description?: string;
  photos?: string[];
};

const MAP_WIDTH = 1000;
const MAP_HEIGHT = 760;
const MIN_SCALE = 0.85;
const MAX_SCALE = 7.5;
const INITIAL_ZOOM_SCALE = 1.25;
const BASE_GLOBE_SCALE = 285;
const INITIAL_ROTATION: [number, number] = [100, -28];
const AUTO_ROTATE_DEG_PER_SEC = 4.76;
const AUTO_ROTATE_MAX_ZOOM = MAP_WIDTH / (2 * BASE_GLOBE_SCALE);
const DRAG_ROTATE_SENSITIVITY = 0.15;
const MIN_DRAG_ROTATE_SENSITIVITY = 0.04;
const INERTIA_DAMPING_PER_SEC = 4.5;
const MIN_INERTIA_SPEED = 10;
// Coarser paths = fewer SVG segments per frame. Fixed value (no mid-spin switching).
const PROJECTION_PRECISION = 2.15;
const WHEEL_ZOOM_SENSITIVITY = 0.005;
const MAX_WHEEL_ZOOM_DELTA = 120;
const ZOOM_INTERVAL_FACTOR = 1.45;
const LABELS_AND_SPIN_OFFSET_INTERVALS = 2;
const EARLIER_TRIGGER_FACTOR =
  Math.pow(ZOOM_INTERVAL_FACTOR, LABELS_AND_SPIN_OFFSET_INTERVALS);
const AUTO_ROTATE_STOP_ZOOM = Math.max(
  INITIAL_ZOOM_SCALE + 0.25,
  AUTO_ROTATE_MAX_ZOOM / EARLIER_TRIGGER_FACTOR,
);
const PIN_LABELS_SHOW_ZOOM = AUTO_ROTATE_STOP_ZOOM;
// Precompute once — recreating this every frame was wasted work.
const GRATICULE = geoGraticule10();
const COUNTRY_LABELS: {
  name: string;
  coordinates: [number, number];
  offset?: [number, number];
  align?: "start";
}[] = [
  { name: "Canada", coordinates: [-106, 57] },
  { name: "USA", coordinates: [-97, 39] },
  { name: "Mexico", coordinates: [-103, 26.5] },
  // Give the smaller countries' text room beside their travel pins.
  { name: "Bahamas", coordinates: [-76.5, 24.5], offset: [13, 5], align: "start" },
  { name: "India", coordinates: [81.5, 23.5] },
  { name: "UAE", coordinates: [54.3, 24.2], offset: [0, 24] },
];

// Editable list of locations you've been to.
const TRAVEL_LOCATIONS: TravelLocation[] = [
  {
    name: "Edmonton, Canada",
    coordinates: [-113.4938, 53.5461],
    description: "spawnpoint est. 2006",
  },
  {
    name: "Calgary, Canada",
    coordinates: [-114.0719, 51.0447],
    description: "i go here like 5x a year",
  },
  { name: "Vancouver, Canada", coordinates: [-123.1207, 49.2827] },
  { name: "Toronto, Canada", coordinates: [-79.3832, 43.6532] },
  { name: "Ottawa, Canada", coordinates: [-75.6972, 45.4215] },
  { name: "Montreal, Canada", coordinates: [-73.5673, 45.5017], visitDate: "Aug 2026" },
  {
    name: "Waterloo, Canada",
    coordinates: [-80.5204, 43.4643],
    description: "engineering @ UW, 2024-2029",
  },
  { name: "Victoria, BC, Canada", coordinates: [-123.3656, 48.4284] },
  { name: "Regina, Canada", coordinates: [-104.6189, 50.4452] },
  {
    name: "Banff, Canada",
    coordinates: [-115.5708, 51.1784],
    photos: [
      "/banff_pics_website/IMG_6254.JPG",
      "/banff_pics_website/IMG_6269.JPG",
      "/banff_pics_website/IMG_6607.JPG",
      "/banff_pics_website/IMG_7408.JPG",
      "/banff_pics_website/IMG_7453.JPG",
      "/banff_pics_website/IMG_9442.HEIC",
      "/banff_pics_website/IMG_9446.HEIC",
      "/banff_pics_website/IMG_9464.HEIC",
    ],
  },
  {
    name: "Jasper, Canada",
    coordinates: [-118.0814, 52.8737],
    photos: [
      "/jasper_pics_website/IMG_6938.jpeg",
      "/jasper_pics_website/IMG_6945.jpeg",
      "/jasper_pics_website/IMG_6951.jpeg",
      "/jasper_pics_website/IMG_6956.jpeg",
      "/jasper_pics_website/IMG_6963.jpeg",
    ],
  },
  {
    name: "Hawaii, USA",
    coordinates: [-157.8583, 21.3069],
    visitDate: "Jan 2026",
    photos: [
      "/gg_hawaii_pics/IMG_7434.jpeg",
      "/gg_hawaii_pics/IMG_7468.jpeg",
      "/gg_hawaii_pics/IMG_7528.jpeg",
      "/gg_hawaii_pics/IMG_7659.jpeg",
      "/gg_hawaii_pics/IMG_7736.jpeg",
      "/gg_hawaii_pics/IMG_7772.jpeg",
      "/gg_hawaii_pics/IMG_7800.jpeg",
      "/gg_hawaii_pics/IMG_7827.jpeg",
      "/gg_hawaii_pics/IMG_7853.jpeg",
      "/gg_hawaii_pics/IMG_7862.jpeg",
      "/gg_hawaii_pics/IMG_7898.jpeg",
      "/gg_hawaii_pics/IMG_7924.jpeg",
    ],
  },
  { name: "Dubai, UAE", coordinates: [55.2708, 25.2048], visitDate: "Dec 2019" },
  { name: "Gujarat, India", coordinates: [72.5714, 23.0225] },
  {
    name: "Maharashtra, India",
    coordinates: [72.8777, 19.076],
    visitDate: "Jul 2024",
    photos: [
      "/maharastra_pics_website/IMG_4010.jpeg",
      "/maharastra_pics_website/IMG_4018.jpeg",
      "/maharastra_pics_website/IMG_4029.jpeg",
      "/maharastra_pics_website/IMG_4081.jpeg",
      "/maharastra_pics_website/IMG_4137.jpeg",
      "/maharastra_pics_website/IMG_4153.jpeg",
    ],
  },
  {
    name: "Uttarakhand, India",
    coordinates: [79.0193, 30.0668],
    visitDate: "Aug 2024",
    photos: [
      "/uttrakhand_pics_website/IMG_4248.jpeg",
      "/uttrakhand_pics_website/IMG_4255.jpeg",
      "/uttrakhand_pics_website/IMG_4300.jpeg",
      "/uttrakhand_pics_website/IMG_4348.jpeg",
      "/uttrakhand_pics_website/IMG_4353.jpeg",
      "/uttrakhand_pics_website/IMG_4379.jpeg",
      "/uttrakhand_pics_website/IMG_4413.jpeg",
      "/uttrakhand_pics_website/IMG_4419.jpeg",
      "/uttrakhand_pics_website/IMG_4453.jpeg",
      "/uttrakhand_pics_website/IMG_4470.jpeg",
      "/uttrakhand_pics_website/IMG_4502.jpeg",
      "/uttrakhand_pics_website/IMG_4554.jpeg",
      "/uttrakhand_pics_website/IMG_4573.jpeg",
      "/uttrakhand_pics_website/IMG_4584.jpeg",
      "/uttrakhand_pics_website/IMG_4620.jpeg",
      "/uttrakhand_pics_website/IMG_4634.jpeg",
      "/uttrakhand_pics_website/IMG_4659.jpeg",
      "/uttrakhand_pics_website/IMG_4669.jpeg",
    ],
  },
  {
    name: "Miami, USA",
    coordinates: [-80.1918, 25.7617],
    visitDate: "Mar 2026",
    photos: [
      "/miami_pics_website/IMG_5883.jpeg",
      "/miami_pics_website/IMG_8465.jpeg",
      "/miami_pics_website/IMG_8575.jpeg",
      "/miami_pics_website/IMG_9078.jpeg",
      "/miami_pics_website/IMG_9092.jpeg",
      "/miami_pics_website/IMG_9096.jpeg",
      "/miami_pics_website/IMG_9104.jpeg",
    ],
  },
  {
    name: "The Bahamas",
    coordinates: [-77.3554, 25.0443],
    visitDate: "Apr 2026",
    photos: [
      "/bahamas_pics_website/IMG_6176.jpeg",
      "/bahamas_pics_website/IMG_6326.jpeg",
      "/bahamas_pics_website/IMG_6344.jpeg",
      "/bahamas_pics_website/IMG_8643.jpeg",
      "/bahamas_pics_website/IMG_8658.jpeg",
      "/bahamas_pics_website/IMG_8800.jpeg",
      "/bahamas_pics_website/IMG_8810.jpeg",
      "/bahamas_pics_website/IMG_8820.jpg",
    ],
  },
  { name: "Cancun, Mexico", coordinates: [-86.8515, 21.1619], visitDate: "Dec 2023" },
  { name: "Puerto Vallarta, Mexico", coordinates: [-105.2306, 20.6534] },
  { name: "Seattle, USA", coordinates: [-122.3321, 47.6062] },
  {
    name: "Yellowstone, USA",
    coordinates: [-110.5885, 44.4279],
    visitDate: "Jul 2025",
    photos: [
      "/yellowstone_pics_website/IMG_6351.jpeg",
      "/yellowstone_pics_website/IMG_6377.jpeg",
      "/yellowstone_pics_website/IMG_6430.jpeg",
      "/yellowstone_pics_website/IMG_6479.jpeg",
      "/yellowstone_pics_website/IMG_6529.jpeg",
      "/yellowstone_pics_website/IMG_6547.jpeg",
      "/yellowstone_pics_website/IMG_6562.jpeg",
      "/yellowstone_pics_website/IMG_6604.jpeg",
      "/yellowstone_pics_website/IMG_6646.jpeg",
      "/yellowstone_pics_website/IMG_6671.jpeg",
      "/yellowstone_pics_website/IMG_6673.jpeg",
      "/yellowstone_pics_website/IMG_6684.jpeg",
      "/yellowstone_pics_website/IMG_6688.jpeg",
      "/yellowstone_pics_website/IMG_6710.jpeg",
      "/yellowstone_pics_website/IMG_6734.jpeg",
      "/yellowstone_pics_website/IMG_6750.jpeg",
      "/yellowstone_pics_website/IMG_6767.jpeg",
    ],
  },
  { name: "San Francisco, USA", coordinates: [-122.4194, 37.7749], visitDate: "Aug 2022" },
  { name: "Los Angeles, USA", coordinates: [-118.2437, 34.0522], visitDate: "Jul 2019" },
  { name: "Las Vegas, USA", coordinates: [-115.1398, 36.1699], visitDate: "Dec 2018" },
  { name: "New York City, USA", coordinates: [-74.0060, 40.7128], visitDate: "Aug 2026" },
  { name: "Boston, USA", coordinates: [-71.0589, 42.3601], visitDate: "Aug 2026" },
  { name: "Philadelphia, USA", coordinates: [-75.1652, 39.9526], visitDate: "Aug 2026" },
];

type PhotoSize = "thumbnail" | "large";

function photoVariant(path: string, size: PhotoSize) {
  return `/travel-photos/${size}${path}.webp`;
}

function isOverGlobe(clientX: number, clientY: number, rect: DOMRect, radius: number) {
  if (!rect.width || !rect.height) return false;
  const x = ((clientX - rect.left) / rect.width) * MAP_WIDTH;
  const y = ((clientY - rect.top) / rect.height) * MAP_HEIGHT;
  if (x < 0 || x > MAP_WIDTH || y < 0 || y > MAP_HEIGHT) return false;

  const dx = x - MAP_WIDTH / 2;
  const dy = y - MAP_HEIGHT / 2;
  return dx * dx + dy * dy <= radius * radius;
}

function touchDistance(positions: Map<number, [number, number]>) {
  const [first, second] = Array.from(positions.values());
  return first && second ? Math.hypot(first[0] - second[0], first[1] - second[1]) : null;
}

function TravelPhotoImage({
  path,
  size,
  alt,
  eager = false,
  crop = false,
  onLoad,
}: {
  path: string;
  size: PhotoSize;
  alt: string;
  eager?: boolean;
  crop?: boolean;
  onLoad?: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  const [useOriginal, setUseOriginal] = useState(false);

  return (
    <Image
      src={useOriginal ? path : photoVariant(path, size)}
      alt={alt}
      fill
      unoptimized
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager && size === "large" ? "high" : undefined}
      className={`${styles.photoImage} ${crop ? "object-cover" : "object-contain"}`}
      data-loaded={loaded}
      onLoad={() => {
        setLoaded(true);
        onLoad?.();
      }}
      onError={() => setUseOriginal(true)}
    />
  );
}

export default function WorldTravelMap({ galleryId }: { galleryId: string }) {
  const oceanId = `${galleryId}-ocean`;
  const landId = `${galleryId}-land`;
  const atmosphereId = `${galleryId}-atmosphere`;
  const rimId = `${galleryId}-rim`;
  const [land, setLand] = useState<GeoJSON.Feature | null>(null);
  const [borders, setBorders] = useState<GeoJSON.MultiLineString | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<TravelLocation | null>(null);
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [isInView, setIsInView] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isFlinging, setIsFlinging] = useState(false);
  const [zoomScale, setZoomScale] = useState(INITIAL_ZOOM_SCALE);
  const [rotation, setRotation] = useState<[number, number]>(INITIAL_ROTATION);
  const [tabVisible, setTabVisible] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [focusInMap, setFocusInMap] = useState(false);
  const globeRadius = BASE_GLOBE_SCALE * zoomScale;

  const selectedPhotoList = selectedLocation?.photos ?? [];
  const selectedPhotoIndex = selectedPhoto ? selectedPhotoList.indexOf(selectedPhoto) : -1;
  const hasPhotoGallery = selectedPhotoList.length > 0;

  function goToPreviousPhoto() {
    if (!selectedPhotoList.length || selectedPhotoIndex < 0) return;
    const prevIndex =
      (selectedPhotoIndex - 1 + selectedPhotoList.length) % selectedPhotoList.length;
    setSelectedPhoto(selectedPhotoList[prevIndex]);
  }

  function goToNextPhoto() {
    if (!selectedPhotoList.length || selectedPhotoIndex < 0) return;
    const nextIndex = (selectedPhotoIndex + 1) % selectedPhotoList.length;
    setSelectedPhoto(selectedPhotoList[nextIndex]);
  }

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const mousePositionRef = useRef<[number, number] | null>(null);
  const mouseOverGlobeRef = useRef(false);
  const touchPositionsRef = useRef(new Map<number, [number, number]>());
  const pinchDistanceRef = useRef<number | null>(null);
  const activeMarkerRef = useRef<SVGGElement | null>(null);
  const activeThumbnailRef = useRef<HTMLButtonElement | null>(null);
  const warmedPhotosRef = useRef(new Set<string>());
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startRotation: [number, number];
  } | null>(null);
  const movedDuringPointerRef = useRef(false);
  const rotationRef = useRef<[number, number]>(INITIAL_ROTATION);
  const velocityRef = useRef<{ lon: number; lat: number }>({ lon: 0, lat: 0 });
  const lastMoveRef = useRef<{ x: number; y: number; ts: number } | null>(null);
  const flingFrameRef = useRef<number | null>(null);
  const dragFrameRef = useRef<number | null>(null);
  const pendingRotationRef = useRef<[number, number] | null>(null);
  const autoRotateStateRef = useRef({
    isInView: false,
    isDragging: false,
    isFlinging: false,
    zoomScale: INITIAL_ZOOM_SCALE,
    hasOpenModal: false,
    focusInMap: false,
    tabVisible: true,
    prefersReducedMotion: false,
  });

  useEffect(() => {
    rotationRef.current = rotation;
  }, [rotation]);

  useEffect(() => {
    const onVisibility = () => setTabVisible(document.visibilityState === "visible");
    onVisibility();
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMq = () => setPrefersReducedMotion(mq.matches);
    onMq();
    mq.addEventListener("change", onMq);
    return () => mq.removeEventListener("change", onMq);
  }, []);

  useEffect(() => {
    const el = mapContainerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setIsInView(entry?.isIntersecting ?? false);
      },
      { threshold: 0.12, rootMargin: "120px 0px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!isInView || land) return;
    const controller = new AbortController();

    async function loadMap() {
      try {
        const res = await fetch(
          "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json",
          { signal: controller.signal },
        );
        const topo = await res.json();
        const landFeature = feature(topo, topo.objects.land) as GeoJSON.Feature;
        const bordersMesh = mesh(
          topo,
          topo.objects.countries,
          (a, b) => a !== b,
        ) as GeoJSON.MultiLineString;
        setLand(landFeature);
        setBorders(bordersMesh);
      } catch {
        // Ignore loading failures to keep the rest of the page interactive.
      }
    }

    loadMap();
    return () => controller.abort();
  }, [isInView, land]);

  function stopFling() {
    if (flingFrameRef.current !== null) {
      window.cancelAnimationFrame(flingFrameRef.current);
      flingFrameRef.current = null;
    }
    velocityRef.current = { lon: 0, lat: 0 };
    setIsFlinging(false);
  }

  useEffect(() => {
    return () => {
      if (dragFrameRef.current !== null) {
        window.cancelAnimationFrame(dragFrameRef.current);
      }
      if (flingFrameRef.current !== null) {
        window.cancelAnimationFrame(flingFrameRef.current);
      }
    };
  }, []);

  useEffect(() => {
    autoRotateStateRef.current = {
      isInView,
      isDragging,
      isFlinging,
      zoomScale,
      hasOpenModal: !!selectedLocation || !!selectedPhoto,
      focusInMap,
      tabVisible,
      prefersReducedMotion,
    };
  }, [
    isInView,
    isDragging,
    isFlinging,
    zoomScale,
    selectedLocation,
    selectedPhoto,
    focusInMap,
    tabVisible,
    prefersReducedMotion,
  ]);

  useEffect(() => {
    let frameId = 0;
    let lastTs = 0;
    const targetFrameMs = 1000 / 24; // ~24fps idle spin: smoother than 20, still cheap

    const tick = (ts: number) => {
      const state = autoRotateStateRef.current;
      const shouldAutoRotate =
        state.tabVisible &&
        !state.prefersReducedMotion &&
        state.isInView &&
        !state.isDragging &&
        !state.isFlinging &&
        state.zoomScale < AUTO_ROTATE_STOP_ZOOM &&
        !mouseOverGlobeRef.current &&
        !state.focusInMap &&
        !state.hasOpenModal;

      if (!shouldAutoRotate) {
        // Keep timestamp fresh so resuming auto-rotate doesn't jump.
        lastTs = ts;
        frameId = window.requestAnimationFrame(tick);
        return;
      }

      if (!lastTs) lastTs = ts;
      const elapsedMs = ts - lastTs;
      if (elapsedMs < targetFrameMs) {
        frameId = window.requestAnimationFrame(tick);
        return;
      }
      const deltaSec = elapsedMs / 1000;
      lastTs = ts;

      setRotation((prev) => [
        normalizeLongitude(prev[0] + AUTO_ROTATE_DEG_PER_SEC * deltaSec),
        prev[1],
      ]);

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  function warmAdjacentPhotos() {
    if (selectedPhotoList.length < 2 || selectedPhotoIndex < 0) return;
    const nextIndex = (selectedPhotoIndex + 1) % selectedPhotoList.length;
    const prevIndex =
      (selectedPhotoIndex - 1 + selectedPhotoList.length) % selectedPhotoList.length;
    const warmed = warmedPhotosRef.current;
    if (selectedPhoto) warmed.add(photoVariant(selectedPhoto, "large"));
    [selectedPhotoList[nextIndex], selectedPhotoList[prevIndex]].forEach((src) => {
      const url = photoVariant(src, "large");
      if (warmed.has(url)) return;
      warmed.add(url);
      const preloader = new window.Image();
      preloader.fetchPriority = "low";
      preloader.onerror = () => warmed.delete(url);
      preloader.src = url;
    });
  }

  const projection = useMemo(
    () =>
      geoOrthographic()
        .translate([MAP_WIDTH / 2, MAP_HEIGHT / 2])
        .scale(globeRadius)
        .rotate([rotation[0], rotation[1], 0])
        .clipAngle(90)
        .precision(PROJECTION_PRECISION),
    [rotation, globeRadius],
  );

  const path = useMemo(() => geoPath(projection), [projection]);
  const graticulePath = useMemo(() => path(GRATICULE) ?? "", [path]);
  const landPath = useMemo(() => (land ? path(land) ?? "" : ""), [land, path]);
  const bordersPath = useMemo(
    () => (borders ? path(borders) ?? "" : ""),
    [borders, path],
  );
  const showCityLabels = zoomScale >= PIN_LABELS_SHOW_ZOOM;

  const projectedPins = useMemo(() => {
    const center: [number, number] = [-rotation[0], -rotation[1]];

    return TRAVEL_LOCATIONS.map((location) => ({
      location,
      point: projection(location.coordinates),
      isFrontFacing: geoDistance(location.coordinates, center) <= Math.PI / 2,
    })).filter(
      (
        item,
      ): item is {
        location: TravelLocation;
        point: [number, number];
        isFrontFacing: true;
      } => !!item.point && item.isFrontFacing,
    );
  }, [projection, rotation]);

  const projectedCountryLabels = useMemo(() => {
    if (showCityLabels) return [];
    const center: [number, number] = [-rotation[0], -rotation[1]];

    return COUNTRY_LABELS.flatMap((label) => {
      if (geoDistance(label.coordinates, center) > Math.PI / 2) return [];
      const point = projection(label.coordinates);
      return point ? [{ ...label, point }] : [];
    });
  }, [projection, rotation, showCityLabels]);

  const labeledPins = useMemo(() => {
    const labels = new Map<string, { dx: number; dy: number; leader?: [number, number] }>();
    if (!showCityLabels) return labels;
    const visiblePins = projectedPins
      .filter(({ point: [x, y] }) => x >= 0 && x <= MAP_WIDTH && y >= 0 && y <= MAP_HEIGHT)
      .sort((a, b) => Number(!!b.location.photos?.length) - Number(!!a.location.photos?.length));
    const boxes: { left: number; right: number; top: number; bottom: number }[] = [];
    for (const { location, point: [x, y] } of visiblePins) {
      const halfWidth = location.name.split(",")[0].length * 3.6;
      const side = halfWidth + 15;
      const tryPlaceLabel = ([dx, dy]: number[]) => {
        const box = {
          left: x + dx - halfWidth,
          right: x + dx + halfWidth,
          top: y + dy - 13,
          bottom: y + dy + 4,
        };
        if (box.left < 0 || box.right > MAP_WIDTH || box.top < 0 || box.bottom > MAP_HEIGHT) return false;
        if (boxes.some((other) =>
          box.left < other.right + 4 && box.right > other.left - 4 &&
          box.top < other.bottom && box.bottom > other.top,
        )) return false;
        if (visiblePins.some(({ point: [px, py] }) =>
          box.left < px + 10 && box.right > px - 10 &&
          box.top < py + 10 && box.bottom > py - 10,
        )) return false;
        const leader: [number, number] | undefined = Math.abs(dx) > side || dy > 24 || dy < -14
          ? [dx - Math.sign(dx) * (halfWidth + 2), dy - (dx !== 0 ? 4 : dy > 0 ? 13 : -5)]
          : undefined;
        labels.set(location.name, { dx, dy, leader });
        boxes.push(box);
        return true;
      };

      const placed = [
        [0, 24], [0, -14], [side, 4], [-side, 4],
        [side, 21], [-side, 21], [side, -13], [-side, -13],
        [0, 38], [0, -32], [side + 20, 4], [-side - 20, 4],
        [side + 16, 34], [-side - 16, 34], [side + 16, -24], [-side - 16, -24],
        [0, 50], [0, -45],
      ].some(tryPlaceLabel);
      if (placed) continue;

      // In dense areas, extend the callout instead of making a city name disappear.
      for (let distance = 36; distance <= 180; distance += 18) {
        const outer = side + distance;
        if ([
          [0, 24 + distance], [0, -14 - distance], [outer, 4], [-outer, 4],
          [outer, 4 + distance], [-outer, 4 + distance],
          [outer, 4 - distance], [-outer, 4 - distance],
        ].some(tryPlaceLabel)) break;
      }
    }
    return labels;
  }, [projectedPins, showCityLabels]);

  useEffect(() => {
    if (isInView) return;
    stopFling();
  }, [isInView]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const syncGlobeHover = () => {
      const position = mousePositionRef.current;
      mouseOverGlobeRef.current =
        !!position && isOverGlobe(...position, svgEl.getBoundingClientRect(), globeRadius);
    };

    const wheelHandler = (event: WheelEvent) => {
      const rect = svgEl.getBoundingClientRect();
      if (!isOverGlobe(event.clientX, event.clientY, rect, globeRadius)) return;
      event.preventDefault();
      event.stopPropagation();
      // Normalize line/page wheel events and keep a single large event from jumping to a zoom limit.
      const { deltaMode, deltaY } = event;
      const pixelsPerUnit =
        deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
        deltaMode === WheelEvent.DOM_DELTA_PAGE ? rect.height : 1;
      const delta = Math.min(MAX_WHEEL_ZOOM_DELTA, Math.max(-MAX_WHEEL_ZOOM_DELTA, deltaY * pixelsPerUnit));
      setZoomScale((prev) => {
        const next = prev * Math.exp(-delta * WHEEL_ZOOM_SENSITIVITY);
        return Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
      });
    };

    // The globe can move or change size under a stationary mouse.
    syncGlobeHover();
    window.addEventListener("scroll", syncGlobeHover, { capture: true, passive: true });
    window.addEventListener("resize", syncGlobeHover);
    svgEl.addEventListener("wheel", wheelHandler, { passive: false });
    return () => {
      window.removeEventListener("scroll", syncGlobeHover, true);
      window.removeEventListener("resize", syncGlobeHover);
      svgEl.removeEventListener("wheel", wheelHandler);
    };
  }, [globeRadius]);

  function updateGlobeHover(event: React.PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== "mouse") return;
    mousePositionRef.current = [event.clientX, event.clientY];
    mouseOverGlobeRef.current = isOverGlobe(
      event.clientX,
      event.clientY,
      event.currentTarget.getBoundingClientRect(),
      globeRadius,
    );
  }

  function zoomBy(factor: number) {
    setZoomScale((prev) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, prev * factor)));
  }

  function resetView() {
    stopFling();
    setZoomScale(INITIAL_ZOOM_SCALE);
    setRotation(INITIAL_ROTATION);
  }

  function handleMapKeys(event: React.KeyboardEvent<SVGSVGElement>) {
    if (selectedLocation || event.ctrlKey || event.metaKey || event.altKey) return;
    switch (event.key) {
      case "+":
      case "=":
        zoomBy(ZOOM_INTERVAL_FACTOR);
        break;
      case "-":
        zoomBy(1 / ZOOM_INTERVAL_FACTOR);
        break;
      case "0":
        resetView();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  function trackTouchStart(event: React.PointerEvent<SVGSVGElement>) {
    if (event.pointerType !== "touch" || selectedLocation) return;
    const positions = touchPositionsRef.current;
    positions.set(event.pointerId, [event.clientX, event.clientY]);
    const distance = touchDistance(positions);
    if (distance === null) return;

    // Both touches belong to the pinch, even if a finger landed on a pin.
    stopFling();
    dragStateRef.current = null;
    pendingRotationRef.current = null;
    lastMoveRef.current = null;
    pinchDistanceRef.current = distance;
    setIsDragging(true);
    positions.forEach((_, id) => event.currentTarget.setPointerCapture(id));
  }

  function movePointer(event: React.PointerEvent<SVGSVGElement>) {
    updateGlobeHover(event);
    const positions = touchPositionsRef.current;
    if (event.pointerType === "touch" && positions.has(event.pointerId)) {
      positions.set(event.pointerId, [event.clientX, event.clientY]);
      const previousDistance = pinchDistanceRef.current;
      if (previousDistance !== null) {
        const distance = touchDistance(positions);
        if (distance !== null) {
          if (previousDistance > 0 && distance > 0) zoomBy(distance / previousDistance);
          pinchDistanceRef.current = distance;
        }
        return;
      }
    }
    dragGlobe(event);
  }

  function endPointer(event: React.PointerEvent<SVGSVGElement>) {
    const positions = touchPositionsRef.current;
    if (positions.delete(event.pointerId) && pinchDistanceRef.current !== null) {
      if (!positions.size) {
        pinchDistanceRef.current = null;
        setIsDragging(false);
      } else {
        pinchDistanceRef.current = touchDistance(positions) ?? pinchDistanceRef.current;
      }
      return;
    }
    endDrag(event);
  }

  function normalizeLongitude(value: number) {
    let normalized = value;
    while (normalized > 180) normalized -= 360;
    while (normalized < -180) normalized += 360;
    return normalized;
  }

  function startDrag(event: React.PointerEvent<SVGSVGElement>) {
    if (selectedLocation || (event.pointerType === "touch" && pinchDistanceRef.current !== null)) return;
    stopFling();
    movedDuringPointerRef.current = false;
    lastMoveRef.current = {
      x: event.clientX,
      y: event.clientY,
      ts: performance.now(),
    };
    velocityRef.current = { lon: 0, lat: 0 };
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRotation: rotationRef.current,
    };
    setIsDragging(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function dragGlobe(event: React.PointerEvent<SVGSVGElement>) {
    const dragState = dragStateRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId) return;

    const dx = event.clientX - dragState.startX;
    const dy = event.clientY - dragState.startY;
    if (Math.abs(dx) + Math.abs(dy) > 2) movedDuringPointerRef.current = true;
    const normalizedZoom = Math.max(zoomScale, 1);
    const effectiveSensitivity = Math.max(
      MIN_DRAG_ROTATE_SENSITIVITY,
      DRAG_ROTATE_SENSITIVITY / Math.pow(normalizedZoom, 0.72),
    );

    const move = lastMoveRef.current;
    const now = performance.now();
    if (move) {
      const dt = Math.max(1, now - move.ts);
      const vxPx = (event.clientX - move.x) / dt;
      const vyPx = (event.clientY - move.y) / dt;
      velocityRef.current = {
        lon: vxPx * 1000 * effectiveSensitivity,
        lat: -vyPx * 1000 * effectiveSensitivity,
      };
    }
    lastMoveRef.current = { x: event.clientX, y: event.clientY, ts: now };

    const nextLon = normalizeLongitude(
      dragState.startRotation[0] + dx * effectiveSensitivity,
    );
    const nextLat = Math.max(
      -85,
      Math.min(85, dragState.startRotation[1] - dy * effectiveSensitivity),
    );
    pendingRotationRef.current = [nextLon, nextLat];

    if (dragFrameRef.current === null) {
      dragFrameRef.current = window.requestAnimationFrame(() => {
        dragFrameRef.current = null;
        if (!pendingRotationRef.current) return;
        setRotation(pendingRotationRef.current);
      });
    }
  }

  function endDrag(event: React.PointerEvent<SVGSVGElement>) {
    if (dragStateRef.current?.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    lastMoveRef.current = null;
    pendingRotationRef.current = null;
    setIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    const startVelocity = velocityRef.current;
    const speed = Math.hypot(startVelocity.lon, startVelocity.lat);
    if (speed < MIN_INERTIA_SPEED) {
      velocityRef.current = { lon: 0, lat: 0 };
      return;
    }

    setIsFlinging(true);
    let lastTs = 0;

    const tick = (ts: number) => {
      if (!lastTs) lastTs = ts;
      const deltaSec = (ts - lastTs) / 1000;
      lastTs = ts;

      const damping = Math.exp(-INERTIA_DAMPING_PER_SEC * deltaSec);
      const nextLonVel = velocityRef.current.lon * damping;
      const nextLatVel = velocityRef.current.lat * damping;
      velocityRef.current = { lon: nextLonVel, lat: nextLatVel };

      setRotation((prev) => [
        normalizeLongitude(prev[0] + nextLonVel * deltaSec),
        Math.max(-85, Math.min(85, prev[1] + nextLatVel * deltaSec)),
      ]);

      const nextSpeed = Math.hypot(nextLonVel, nextLatVel);
      if (nextSpeed < MIN_INERTIA_SPEED) {
        stopFling();
        return;
      }

      flingFrameRef.current = window.requestAnimationFrame(tick);
    };

    flingFrameRef.current = window.requestAnimationFrame(tick);
  }

  function selectLocation(location: TravelLocation, marker: SVGGElement) {
    activeMarkerRef.current = marker;
    setSelectedLocation(location);
  }

  const closeLocation = useCallback(() => {
    setSelectedPhoto(null);
    setSelectedLocation(null);
    activeThumbnailRef.current = null;
  }, []);

  const locationOpen = selectedLocation !== null;
  const photoOpen = selectedPhoto !== null;

  useEffect(() => {
    if (!locationOpen) {
      activeMarkerRef.current?.focus({ preventScroll: true });
      activeMarkerRef.current = null;
    } else if (!photoOpen) {
      activeThumbnailRef.current?.focus({ preventScroll: true });
      activeThumbnailRef.current = null;
    }
  }, [locationOpen, photoOpen]);

  useEffect(() => {
    if (!locationOpen) return;

    function dismissGalleryOverlay(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.repeat) return;

      if (photoOpen) setSelectedPhoto(null);
      else closeLocation();
    }

    // Let the gallery dismiss its current layer before the page shortcut runs.
    document.addEventListener("keydown", dismissGalleryOverlay, true);
    return () => document.removeEventListener("keydown", dismissGalleryOverlay, true);
  }, [locationOpen, photoOpen, closeLocation]);

  return (
    <section className={styles.gallery} aria-labelledby={`${galleryId}-heading`}>
      <header className={styles.heading}>
        <h2 id={`${galleryId}-heading`}>Global Gallery</h2>
      </header>
      <p className="sr-only" id={`${galleryId}-keys`}>Use plus and minus to zoom, or 0 to reset the view.</p>

      <div ref={mapContainerRef} className={styles.stage}>
        {selectedLocation && (
          <div
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/45 p-4"
            onClick={closeLocation}
            inert={photoOpen}
          >
            <div
              role="dialog"
              aria-label={selectedLocation.name}
              className={`max-h-full overflow-y-auto rounded-xl border border-cyan-300/35 bg-[#0c1723] p-4 shadow-[0_0_26px_rgba(34,211,238,0.18)] ${
                hasPhotoGallery ? "w-full max-w-5xl md:w-[75%]" : "w-full max-w-md"
              }`}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="relative mb-3 flex items-center justify-center px-12 md:px-16">
                <p className={`${styles.locationTitle} text-center text-[15px] text-white md:text-[17px]`}>
                  {selectedLocation.name}
                  {selectedLocation.visitDate && (
                    <span className={`${styles.locationDate} text-[13px] font-medium text-white/85 md:text-[15px]`}>
                      {" • "}{selectedLocation.visitDate}
                    </span>
                  )}
                </p>
                <button
                  type="button"
                  autoFocus
                  onClick={closeLocation}
                  className="absolute right-0 top-1/2 -translate-y-1/2 rounded-md border border-white/20 px-2 py-1 text-xs text-white/90 transition hover:border-cyan-200/60 hover:text-white"
                >
                  Close
                </button>
              </div>
              {selectedLocation.photos?.length ? (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {selectedLocation.photos.map((photoPath, index) => (
                    <button
                      key={photoPath}
                      type="button"
                      onClick={(event) => {
                        activeThumbnailRef.current = event.currentTarget;
                        setSelectedPhoto(photoPath);
                      }}
                      className="relative aspect-[4/3] overflow-hidden rounded-lg border border-white/15 bg-zinc-800/70"
                      aria-label={`Open ${selectedLocation.name} photo ${index + 1}`}
                    >
                      <TravelPhotoImage
                        path={photoPath}
                        size="thumbnail"
                        alt={`${selectedLocation.name} photo ${index + 1}`}
                        eager={index < 4}
                        crop
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-center text-xs text-white/75 md:text-sm">
                  {selectedLocation.description ?? "Nothing here yet..."}
                </p>
              )}
            </div>
          </div>
        )}
        {selectedPhoto && (
          <div
            className="absolute inset-0 z-30 flex items-center justify-center bg-black/80 p-4"
            onClick={() => setSelectedPhoto(null)}
          >
            <div
              role="dialog"
              aria-label="Travel photo"
              className="relative h-full max-h-[85dvh] w-full max-w-5xl rounded-xl border border-white/20 bg-zinc-950/95 p-3 sm:w-[75%]"
              onClick={(event) => event.stopPropagation()}
            >
              {selectedPhotoList.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={goToPreviousPhoto}
                    className="absolute left-4 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/25 bg-black/55 px-3 py-2 text-lg text-white transition hover:border-cyan-200/70 hover:text-cyan-100"
                    aria-label="View previous photo"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={goToNextPhoto}
                    className="absolute right-4 top-1/2 z-10 -translate-y-1/2 rounded-full border border-white/25 bg-black/55 px-3 py-2 text-lg text-white transition hover:border-cyan-200/70 hover:text-cyan-100"
                    aria-label="View next photo"
                  >
                    ›
                  </button>
                </>
              )}
              <button
                type="button"
                autoFocus
                onClick={() => setSelectedPhoto(null)}
                className="absolute right-3 top-3 z-10 rounded-md border border-white/20 bg-zinc-900/80 px-2 py-1 text-xs text-white/90 transition hover:border-cyan-200/60 hover:text-white"
              >
                Close
              </button>
              <div key={selectedPhoto} className="relative h-full overflow-hidden rounded-lg">
                <TravelPhotoImage path={selectedPhoto} size="thumbnail" alt="" eager />
                <TravelPhotoImage
                  path={selectedPhoto}
                  size="large"
                  alt="Selected travel photo"
                  eager
                  onLoad={warmAdjacentPhotos}
                />
              </div>
            </div>
          </div>
        )}

        <div className={styles.viewport}>
          <svg
            ref={svgRef}
            viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
            role="group"
            aria-label="Interactive travel globe"
            aria-describedby={`${galleryId}-keys`}
            tabIndex={selectedLocation ? -1 : 0}
            className={`h-auto w-full touch-none select-none ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
            onKeyDown={handleMapKeys}
            onPointerDownCapture={trackTouchStart}
            onPointerDown={startDrag}
            onPointerMove={movePointer}
            onPointerUp={endPointer}
            onPointerCancel={endPointer}
            onPointerEnter={updateGlobeHover}
            onPointerLeave={(event) => {
              if (event.pointerType !== "mouse") return;
              mousePositionRef.current = null;
              mouseOverGlobeRef.current = false;
            }}
            onFocus={(event) => setFocusInMap(event.target.matches(":focus-visible"))}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setFocusInMap(false);
            }}
          >
            <defs>
              <radialGradient id={oceanId} cx="35%" cy="26%" r="74%">
                <stop offset="0" stopColor="#21546b" />
                <stop offset="0.57" stopColor="#123549" />
                <stop offset="1" stopColor="#080e20" />
              </radialGradient>
              <linearGradient id={landId} x1="13%" y1="0%" x2="88%" y2="100%" gradientUnits="userSpaceOnUse">
                <stop stopColor="#75b9ad" />
                <stop offset="0.58" stopColor="#367774" />
                <stop offset="1" stopColor="#19454e" />
              </linearGradient>
              <radialGradient id={atmosphereId}>
                <stop offset="0.93" stopColor="#5ccfea" stopOpacity="0" />
                <stop offset="0.95" stopColor="#5ccfea" stopOpacity="0.34" />
                <stop offset="1" stopColor="#5ccfea" stopOpacity="0" />
              </radialGradient>
              <linearGradient id={rimId} x2="85%" y2="100%">
                <stop stopColor="#b0f3ff" />
                <stop offset="0.55" stopColor="#529ab8" />
                <stop offset="1" stopColor="#29485f" />
              </linearGradient>
            </defs>

            <g aria-hidden="true">
              <circle cx={MAP_WIDTH / 2} cy={MAP_HEIGHT / 2} r={globeRadius + 20} fill={`url(#${atmosphereId})`} />
              {zoomScale <= INITIAL_ZOOM_SCALE && (
                <circle cx={MAP_WIDTH / 2} cy={MAP_HEIGHT / 2} r={globeRadius + 17} fill="none" stroke="#76c0d34f" strokeWidth="1" strokeDasharray="1 9" />
              )}
              <circle cx={MAP_WIDTH / 2} cy={MAP_HEIGHT / 2} r={globeRadius} fill={`url(#${oceanId})`} stroke={`url(#${rimId})`} strokeWidth="1.8" />
              <path d={graticulePath} fill="none" stroke="#7bb6cd" strokeOpacity={0.27} strokeWidth={0.7} />

              {landPath && (
                <path
                  d={landPath}
                  fill={`url(#${landId})`}
                  stroke="#a3d8c6"
                  strokeOpacity={0.64}
                  strokeWidth={0.75}
                />
              )}
              {bordersPath && (
                <path d={bordersPath} fill="none" stroke="#0a2939" strokeOpacity={0.6} strokeWidth={0.85} />
              )}
              {projectedCountryLabels.map((label) => (
                <text
                  key={label.name}
                  x={label.point[0] + (label.offset?.[0] ?? 0)}
                  y={label.point[1] + (label.offset?.[1] ?? 0)}
                  textAnchor={label.align ?? "middle"}
                  className={styles.countryLabel}
                >
                  {label.name}
                </text>
              ))}
            </g>

            <circle
              aria-hidden="true"
              className={styles.globeFocus}
              cx={MAP_WIDTH / 2}
              cy={MAP_HEIGHT / 2}
              r={Math.min(globeRadius - 4, MAP_HEIGHT / 2 - 8)}
              vectorEffect="non-scaling-stroke"
            />

            <g>
              {projectedPins.map(({ location, point: [x, y] }) => {
                const inView = x >= 0 && x <= MAP_WIDTH && y >= 0 && y <= MAP_HEIGHT;
                const label = labeledPins.get(location.name);
                return (
                  <g
                    key={location.name}
                    transform={`translate(${x.toFixed(3)}, ${y.toFixed(3)})`}
                    className={styles.marker}
                    data-label={!!label}
                    data-selected={selectedLocation?.name === location.name}
                    role="button"
                    aria-label={location.name}
                    aria-haspopup="dialog"
                    tabIndex={inView && !selectedLocation ? 0 : -1}
                    onPointerDown={(event) => event.stopPropagation()}
                    onClick={(event) => selectLocation(location, event.currentTarget)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") return;
                      event.preventDefault();
                      selectLocation(location, event.currentTarget);
                    }}
                  >
                    <title>{location.name}</title>
                    {label?.leader && (
                      <line
                        x2={label.leader[0]}
                        y2={label.leader[1]}
                        className="pointer-events-none"
                        stroke="#ff9a9e"
                        strokeOpacity={0.55}
                        aria-hidden="true"
                      />
                    )}
                    <g className={styles.markerGlyph} aria-hidden="true">
                      <circle r={13} fill="transparent" />
                      <circle r={10} className={styles.markerHalo} />
                      <circle r={6} className={styles.markerSymbol} />
                      <circle r={2.2} className={styles.markerCore} />
                    </g>
                    <text x={label?.dx ?? 0} y={label?.dy ?? (y > MAP_HEIGHT - 24 ? -16 : 24)} textAnchor="middle" className={styles.pinLabel} aria-hidden="true">
                      {location.name.split(",")[0]}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      </div>
    </section>
  );
}
