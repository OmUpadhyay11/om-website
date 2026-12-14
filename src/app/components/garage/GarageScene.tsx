"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type GLProps } from "@react-three/fiber";
import { Grid, Html, Line, Billboard, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import gsap from "gsap";
import AmgBlackSeries from "./AmgCoupe";
import Corvette from "./Corvette";
import Hypercar from "./Hypercar";
import { BayContactShadow, ShowroomReflections } from "./ShowroomFinish";

export type GaragePhase = "closed" | "opening" | "open";
type RendererFactory = Extract<GLProps, (...args: never[]) => Promise<unknown>>;

export type GarageSceneProps = {
  pathname: string;
  reducedMotion: boolean;
  phase: GaragePhase;
  beginRequested: boolean;
  instantOpen?: boolean;
  bypassDoor?: boolean;
  /** Hint shown under the door stencil. */
  beginHint?: string | null;
  onOpeningStart: () => void;
  onOpened: () => void;
  onFlyStart: () => void;
  onReveal: () => void;
  onNavigate: (route: string) => void;
  onReady?: () => void;
  onUnavailable: () => void;
};

const ACCENT = "#E82127";
const CONCRETE = "#26282e";
const CONCRETE_DARK = "#1d1f24";
const FLOOR = "#24222a";
const WALL = "#211e29";
const COVE_VIOLET = "#ad86fa";

const DOOR_W = 12;
const DOOR_H = 5;
const DOOR_Z = 5.8;
const SECTIONS = 5;
const DOOR_SIGNAL = COVE_VIOLET;

const CAM_CLOSED = { pos: [0, 3.4, 19.5] as const, look: [0, 2.9, 6] as const };
const CAM_OPEN = { pos: [0, 3.7, 11.8] as const, look: [0, 1.55, -2] as const };
const BASE_FOV = 45;
const MIN_SHOWROOM_ASPECT = 1.42;
const MAX_SHOWROOM_FOV = 104;
const FLIGHT_SECONDS = 0.82;
const SHOWROOM_PIXEL_BUDGET = 2_500_000;
const ORBIT_PIXEL_BUDGET = 1_350_000;

type CameraView = { position: THREE.Vector3; look: THREE.Vector3 };
type StationFlight = { route: string; wide: CameraView; close: CameraView };

const SHOWROOM_ROW_Z = -1.6;
const BAY_SPACING = 4.45;
const BAY_WIDTH = 4.2;
const BAY_DEPTH = 5.6;
const LABEL_OFFSET: [number, number, number] = [0, 2.44, 0];

function showroomFov(aspect: number) {
  if (aspect >= MIN_SHOWROOM_ASPECT) return BASE_FOV;
  const halfAngle = Math.tan(THREE.MathUtils.degToRad(BASE_FOV / 2));
  return Math.min(MAX_SHOWROOM_FOV, THREE.MathUtils.radToDeg(2 * Math.atan(halfAngle * MIN_SHOWROOM_ASPECT / aspect)));
}

type Station = {
  id: string;
  label: string;
  route: string;
  position: [number, number, number];
  hitSize: [number, number, number];
  hitCenterY: number;
  Machine: React.ComponentType<{ reducedMotion?: boolean }>;
  iconSvg: string;
};

const ICON_SVG = {
  folder: `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H20a2 2 0 0 1 2 2v1"/><path d="M8 16h10l2.5-6H10.5L8 16Z"/></svg>`,
  briefcase: `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/></svg>`,
  user: `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
} as const;

const STATIONS: Station[] = [
  {
    id: "projects",
    label: "Projects",
    route: "/projects",
    position: [-BAY_SPACING, 0, SHOWROOM_ROW_Z],
    hitSize: [2.4, 1.5, 4.9],
    hitCenterY: 0.75,
    Machine: memo(Hypercar),
    iconSvg: ICON_SVG.folder,
  },
  {
    id: "experience",
    label: "Experience",
    route: "/experience",
    position: [0, 0, SHOWROOM_ROW_Z],
    hitSize: [2.2, 1.5, 4.7],
    hitCenterY: 0.75,
    Machine: memo(AmgBlackSeries),
    iconSvg: ICON_SVG.briefcase,
  },
  {
    id: "about",
    label: "About Me",
    route: "/about",
    position: [BAY_SPACING, 0, SHOWROOM_ROW_Z],
    hitSize: [2.2, 1.4, 4.7],
    hitCenterY: 0.7,
    Machine: memo(Corvette),
    iconSvg: ICON_SVG.user,
  },
];

function rectPoints(w: number, d: number): Array<[number, number, number]> {
  const hw = w / 2;
  const hd = d / 2;
  return [
    [-hw, 0, -hd],
    [hw, 0, -hd],
    [hw, 0, hd],
    [-hw, 0, hd],
    [-hw, 0, -hd],
  ];
}

const BAY_OUTLINE = rectPoints(BAY_WIDTH, BAY_DEPTH);

const BRAND_LINKS = [
  { href: "https://github.com/omupadhyay11", label: "GitHub", x: -1.97 },
  { href: "https://linkedin.com/in/-om-upadhyay", label: "LinkedIn", x: -0.66 },
  { href: "mailto:o2upadhy@uwaterloo.ca", label: "Email", x: 0.66 },
  { href: "https://devpost.com/omupadhyay", label: "Devpost", x: 1.97 },
] as const;

const BRAND_ICON_SVG: Record<(typeof BRAND_LINKS)[number]["label"], string> = {
  GitHub: `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>`,
  LinkedIn: `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/></svg>`,
  Email: `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/></svg>`,
  Devpost: `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1.2 21.6 6.7v10.6L12 22.8 2.4 17.3V6.7L12 1.2z"/><path d="M8.75 7.5h3.5a4.5 4.5 0 0 1 0 9h-3.5v-9z"/></svg>`,
};

function cssFont(varName: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return v || fallback;
}

function loadSvgImage(svg: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load brand icon"));
    };
    img.src = url;
  });
}

/** Draw letter-spaced text centered, scaled to fit maxWidth so ends never clip. */
function fillFittedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  fontCss: string,
  trackingEm: number,
  maxWidth: number,
  fillStyle: string,
) {
  ctx.font = fontCss;
  const fontSizeMatch = fontCss.match(/([\d.]+)px/);
  const fontSize = fontSizeMatch ? Number(fontSizeMatch[1]) : 16;
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const tracking = fontSize * trackingEm;
  const total = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  const scale = total > maxWidth ? maxWidth / total : 1;

  ctx.save();
  ctx.fillStyle = fillStyle;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  let x = -total / 2;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], x, 0);
    x += widths[i] + tracking;
  }
  ctx.restore();
}

async function paintBrandCanvas(
  canvas: HTMLCanvasElement,
  icons: Record<(typeof BRAND_LINKS)[number]["label"], HTMLImageElement>,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const michroma = cssFont("--font-michroma", "Michroma, sans-serif");
  const chakra = cssFont("--font-chakra", "Chakra Petch, sans-serif");
  const pad = w * 0.04;

  ctx.shadowColor = "rgba(0,0,0,0.85)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 4;

  fillFittedText(
    ctx,
    "OM UPADHYAY",
    w / 2,
    h * 0.29,
    `400 248px ${michroma}`,
    0.13,
    w - pad,
    "#ffffff",
  );

  fillFittedText(
    ctx,
    "MECHATRONICS ENGINEERING • UNIVERSITY OF WATERLOO",
    w / 2,
    h * 0.52,
    `500 70px ${chakra}`,
    0.22,
    w - pad * 2,
    "rgba(255,255,255,0.95)",
  );

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const gap = 240;
  const iconSize = 96;
  const iconY = h * 0.78;
  const startX = w / 2 - gap * 1.5;
  BRAND_LINKS.forEach((link, i) => {
    const img = icons[link.label];
    if (!img) return;
    ctx.drawImage(img, startX + i * gap - iconSize / 2, iconY - iconSize / 2, iconSize, iconSize);
  });
}

/**
 * Real mesh brand on the back wall — depth-tested like machines so walls can
 * partially occlude it (DOM Html can only fully show/hide).
 */
function BackWallBrand({ visible }: { visible: boolean }) {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 3072;
    canvas.height = 900;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }, []);

  useEffect(() => {
    let alive = true;
    const paint = async () => {
      const entries = await Promise.all(
        BRAND_LINKS.map(async (link) => [link.label, await loadSvgImage(BRAND_ICON_SVG[link.label])] as const),
      );
      if (!alive) return;
      const icons = Object.fromEntries(entries) as Record<
        (typeof BRAND_LINKS)[number]["label"],
        HTMLImageElement
      >;
      const run = () => {
        if (!alive) return;
        void paintBrandCanvas(texture.image as HTMLCanvasElement, icons);
        texture.needsUpdate = true;
      };
      run();
      void document.fonts.ready.then(run);
    };
    void paint();
    return () => {
      alive = false;
      texture.dispose();
    };
  }, [texture]);

  const openLink = useCallback((href: string) => {
    if (href.startsWith("mailto:")) {
      window.location.href = href;
      return;
    }
    window.open(href, "_blank", "noopener,noreferrer");
  }, []);

  if (!visible) return null;

  const planeW = 16.8;
  const planeH = 4.15;
  const iconY = -1.2;

  return (
    <group position={[0, 6.05, -7.92]}>
      <mesh>
        <planeGeometry args={[planeW, planeH]} />
        <meshBasicMaterial
          map={texture}
          transparent
          alphaTest={0.08}
          depthTest
          depthWrite
          toneMapped={false}
        />
      </mesh>
      {BRAND_LINKS.map((link) => (
        <mesh
          key={link.label}
          position={[link.x, iconY, 0.03]}
          onClick={(e) => {
            e.stopPropagation();
            openLink(link.href);
          }}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "auto";
          }}
        >
          <planeGeometry args={[0.55, 0.55]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

const STATION_LABEL_WIDTH = 1536;
const STATION_LABEL_HEIGHT = 384;

function sharpenStationLabel(shader: Parameters<THREE.Material["onBeforeCompile"]>[0]) {
  // Sample a finer mip for the small lettering, but still blend mip levels
  // so the labels don't shimmer as their size changes during an orbit.
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <map_fragment>",
    THREE.ShaderChunk.map_fragment.replace(
      "texture2D( map, vMapUv )",
      "texture2D( map, vMapUv, -0.75 )",
    ),
  );
}

/**
 * Machine section label as real meshes (billboard + depth test) so walls
 * clip them like the machines — DOM Html would show through walls.
 */
function StationLabel({
  label,
  iconSvg,
  position,
  hovered,
  interactive,
  reducedMotion,
  onHover,
  onSelect,
}: {
  label: string;
  iconSvg: string;
  position: [number, number, number];
  hovered: boolean;
  interactive: boolean;
  reducedMotion: boolean;
  onHover: (on: boolean) => void;
  onSelect: () => void;
}) {
  const dot = useRef<THREE.Mesh>(null);
  const gl = useThree((state) => state.gl);
  const textures = useMemo(() => Array.from({ length: 2 }, () => {
    const canvas = document.createElement("canvas");
    canvas.width = STATION_LABEL_WIDTH;
    canvas.height = STATION_LABEL_HEIGHT;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
    return tex;
  }), [gl]);

  useEffect(() => {
    let alive = true;
    const paint = (texture: THREE.CanvasTexture, icon: HTMLImageElement, highlight: boolean) => {
      const canvas = texture.image as HTMLCanvasElement;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const { width: w, height: h } = canvas;
      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      const chakra = cssFont("--font-chakra", "Chakra Petch, sans-serif");
      const pillH = 220;
      const pillY = (h - pillH) / 2;
      const pillR = pillH / 2;
      const iconSize = 96;
      ctx.font = `600 92px ${chakra}`;
      ctx.letterSpacing = "0.12em";
      const text = label.toUpperCase();
      const textW = ctx.measureText(text).width;
      const pillW = Math.min(w - 48, 72 + iconSize + 40 + textW + 72);
      const pillX = (w - pillW) / 2;

      // Soft shadow behind pill for readability
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 8;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, pillR);
      ctx.fillStyle = highlight ? "rgba(20,21,24,0.98)" : "rgba(12,13,16,0.94)";
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, pillR);
      ctx.lineWidth = 8;
      ctx.strokeStyle = highlight ? ACCENT : "rgba(255,255,255,0.35)";
      ctx.stroke();

      const iconX = pillX + 52;
      const iconY = pillY + (pillH - iconSize) / 2;
      ctx.drawImage(icon, iconX, iconY, iconSize, iconSize);

      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.font = `600 92px ${chakra}`;
      ctx.letterSpacing = "0.12em";
      ctx.fillText(text, iconX + iconSize + 28, h / 2 + 2);

      texture.needsUpdate = true;
      gl.initTexture(texture);
    };
    void Promise.all([loadSvgImage(iconSvg), document.fonts.ready]).then(([icon]) => {
      if (alive) textures.forEach((texture, i) => paint(texture, icon, i === 1));
    });
    return () => {
      alive = false;
    };
  }, [gl, iconSvg, label, textures]);

  useEffect(() => () => textures.forEach((texture) => texture.dispose()), [textures]);

  useFrame(({ clock }) => {
    if (!dot.current || reducedMotion) return;
    const s = 1 + Math.sin(clock.getElapsedTime() * Math.PI) * 0.18;
    dot.current.scale.setScalar(s);
  });

  // World size — larger + sharper than the old DOM pills at typical garage distance
  const planeW = Math.min(4.2, 1.65 + label.length * 0.18);
  const planeH = 0.78;
  const pillY = 0.55;

  return (
    <Billboard position={position} follow>
      <group>
        <mesh
          position={[0, pillY, 0]}
          onPointerOver={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            onHover(true);
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            onHover(false);
            document.body.style.cursor = "auto";
          }}
          onClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            document.body.style.cursor = "auto";
            onSelect();
          }}
        >
          <planeGeometry args={[planeW, planeH]} />
          <meshBasicMaterial
            map={textures[hovered ? 1 : 0]}
            onBeforeCompile={sharpenStationLabel}
            transparent
            alphaTest={0.08}
            depthTest
            depthWrite
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>

        <mesh position={[0, 0.12, 0]}>
          <boxGeometry args={[0.028, 0.32, 0.028]} />
          <meshBasicMaterial
            color={hovered ? ACCENT : "#ffffff"}
            transparent
            opacity={hovered ? 0.95 : 0.4}
            depthTest
            depthWrite
            toneMapped={false}
          />
        </mesh>

        <mesh ref={dot} position={[0, -0.1, 0]}>
          <sphereGeometry args={[0.07, 16, 16]} />
          <meshStandardMaterial
            color={ACCENT}
            emissive={ACCENT}
            emissiveIntensity={hovered ? 1.2 : 0.9}
            roughness={0.35}
            metalness={0.1}
          />
        </mesh>
      </group>
    </Billboard>
  );
}

/** One machine parking spot: hover lift, glowing bay, label, click-to-fly. */
function MachineStation({
  station,
  visible,
  interactive,
  reducedMotion,
  onSelect,
}: {
  station: Station;
  visible: boolean;
  interactive: boolean;
  reducedMotion: boolean;
  onSelect: (station: Station) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const lift = useRef<THREE.Group>(null);
  const { Machine } = station;

  useEffect(() => {
    if (!interactive) setHovered(false);
  }, [interactive]);

  useFrame((_, delta) => {
    if (!lift.current) return;
    if (reducedMotion) {
      lift.current.position.y = 0;
      return;
    }
    const target = hovered && interactive ? 0.16 : 0;
    lift.current.position.y = THREE.MathUtils.damp(
      lift.current.position.y,
      target,
      8,
      delta,
    );
  });

  const setCursor = (on: boolean) => {
    document.body.style.cursor = on ? "pointer" : "auto";
  };

  return (
    <group position={station.position}>
      {visible && <BayContactShadow width={station.hitSize[0] + 0.8} depth={station.hitSize[2] + 0.7} car={lift} />}
      <Line
        points={BAY_OUTLINE}
        color={hovered && interactive ? ACCENT : "#6c727c"}
        lineWidth={hovered && interactive ? 3 : 1.5}
        position={[0, 0.02, 0]}
      />

      <group ref={lift}>
        <Machine reducedMotion={reducedMotion} />

        {/* Invisible hit volume for easy pointing */}
        <mesh
          position={[0, station.hitCenterY, 0]}
          visible={false}
          onPointerOver={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            setHovered(true);
            setCursor(true);
          }}
          onPointerOut={() => {
            setHovered(false);
            setCursor(false);
          }}
          onClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            setCursor(false);
            onSelect(station);
          }}
        >
          <boxGeometry args={station.hitSize} />
        </mesh>

        {visible && (
          <StationLabel
            label={station.label}
            iconSvg={station.iconSvg}
            position={LABEL_OFFSET}
            hovered={hovered}
            interactive={interactive}
            reducedMotion={reducedMotion}
            onHover={setHovered}
            onSelect={() => onSelect(station)}
          />
        )}
      </group>
    </group>
  );
}

/** Sectional matte garage door — fully opaque so the bay stays hidden until open. */
function GarageDoor({
  doorRef,
  signalMats,
  stencilRef,
  onOpen,
  interactive,
  raised = false,
  beginHint = null,
}: {
  doorRef: React.RefObject<THREE.Group | null>;
  signalMats: React.RefObject<Array<THREE.MeshStandardMaterial | null>>;
  stencilRef: React.RefObject<HTMLDivElement | null>;
  onOpen: () => void;
  interactive: boolean;
  raised?: boolean;
  beginHint?: string | null;
}) {
  const sectionH = DOOR_H / SECTIONS;
  // Slight vertical overlap so no light leaks between tiles.
  const panelH = sectionH + 0.02;
  const cellW = (DOOR_W - 0.9) / 4;
  const insetW = cellW - 0.16;

  return (
    <group ref={doorRef} position={[0, raised ? DOOR_H + 0.6 : 0, DOOR_Z]}>
      {/* Outer frame — catches exterior light so the door reads clearly when the lamp is off */}
      <mesh position={[0, DOOR_H / 2, -0.02]}>
        <boxGeometry args={[DOOR_W + 0.28, DOOR_H + 0.28, 0.12]} />
        <meshStandardMaterial color="#3d4149" roughness={0.88} metalness={0.12} />
      </mesh>

      {Array.from({ length: SECTIONS }, (_, i) => (
        <group key={i} position={[0, sectionH * (i + 0.5), 0]}>
          {/* Solid matte panel (opaque) */}
          <mesh>
            <boxGeometry args={[DOOR_W, panelH, 0.16]} />
            <meshStandardMaterial color="#44505b" roughness={0.83} metalness={0.24} />
          </mesh>
          {/* Recessed inset tiles — darker for readable panel grid */}
          {Array.from({ length: 4 }, (_, j) => (
            <mesh
              key={j}
              position={[-DOOR_W / 2 + 0.45 + (j + 0.5) * cellW, 0, 0.095]}
            >
              <boxGeometry args={[insetW, sectionH - 0.2, 0.05]} />
              <meshStandardMaterial color="#303c47" roughness={0.88} metalness={0.18} />
            </mesh>
          ))}
          {/* Horizontal rib between sections */}
          <mesh position={[0, -sectionH / 2, 0.11]}>
            <boxGeometry args={[DOOR_W + 0.06, 0.07, 0.07]} />
            <meshStandardMaterial color="#343840" roughness={0.85} metalness={0.15} />
          </mesh>
        </group>
      ))}

      {/* Top + bottom edge rails */}
      <mesh position={[0, DOOR_H - 0.04, 0.12]}>
        <boxGeometry args={[DOOR_W + 0.08, 0.08, 0.08]} />
        <meshStandardMaterial color="#343840" roughness={0.85} metalness={0.15} />
      </mesh>
      <mesh position={[0, 0.04, 0.12]}>
        <boxGeometry args={[DOOR_W + 0.08, 0.08, 0.08]} />
        <meshStandardMaterial color="#343840" roughness={0.85} metalness={0.15} />
      </mesh>

      {[-1, 1].map((side, i) => (
        <group key={side} position={[side * 5.2, 0, 0.17]}>
          <mesh position={[0, 2.5, 0]}>
            <boxGeometry args={[0.085, 4.31, 0.035]} />
            <meshStandardMaterial color="#251d32" metalness={0.45} roughness={0.5} />
          </mesh>
          <mesh position={[0, 2.5, 0.026]}>
            <boxGeometry args={[0.024, 3.78, 0.015]} />
            <meshStandardMaterial
              ref={(mat) => { signalMats.current[i] = mat; }}
              color="#7655a1"
              emissive={DOOR_SIGNAL}
              emissiveIntensity={0.27}
            />
          </mesh>
          {[-1, 1].map((end) => (
            <mesh key={end} position={[-side * 0.64, 2.5 + end * 1.89, 0.026]}>
              <boxGeometry args={[1.14, 0.027, 0.015]} />
              <meshBasicMaterial color="#9870cb" />
            </mesh>
          ))}
        </group>
      ))}
      <mesh position={[0, 0.19, 0.174]}>
        <boxGeometry args={[10.4, 0.034, 0.02]} />
        <meshStandardMaterial
          ref={(mat) => { signalMats.current[2] = mat; }}
          color="#7655a1"
          emissive={DOOR_SIGNAL}
          emissiveIntensity={0.14}
        />
      </mesh>

      {/* Stenciled name on the door */}
      <Html transform position={[0, 2.85, 0.14]} scale={0.5} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
        <div
          ref={stencilRef}
          style={{
            position: "relative",
            textAlign: "center",
            color: "rgba(245,247,250,0.95)",
            whiteSpace: "nowrap",
            userSelect: "none",
            lineHeight: 1.15,
            opacity: raised ? 0 : 1,
            textShadow: "0 2px 10px rgba(0,0,0,0.55)",
          }}
        >
          <div
            style={{
              fontFamily: "var(--font-michroma)",
              fontSize: 52,
              letterSpacing: "0.28em",
            }}
          >
            OM UPADHYAY
          </div>
          <div
            style={{
              marginTop: 10,
              fontFamily: "var(--font-chakra)",
              fontSize: 26,
              letterSpacing: "0.38em",
              textTransform: "uppercase",
              color: "rgba(220,226,234,0.82)",
            }}
          >
            Engineering Portfolio
          </div>
          {beginHint && (
            <div
              style={{
                position: "absolute",
                top: "100%",
                left: "50%",
                transform: "translateX(-50%)",
                marginTop: 50,
                fontFamily: "var(--font-jetbrains)",
                fontSize: 14,
                letterSpacing: "0.28em",
                textTransform: "uppercase",
                color: "#b1deeb",
                whiteSpace: "nowrap",
              }}
            >
              {beginHint}
            </div>
          )}
        </div>
      </Html>

      {/* Full-door click target (also covered by the landing overlay) */}
      {interactive && (
        <mesh
          position={[0, DOOR_H / 2, 0.12]}
          visible={false}
          onClick={(e) => {
            e.stopPropagation();
            document.body.style.cursor = "auto";
            onOpen();
          }}
          onPointerOver={() => {
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => {
            document.body.style.cursor = "auto";
          }}
        >
          <boxGeometry args={[DOOR_W, DOOR_H, 0.4]} />
        </mesh>
      )}
    </group>
  );
}

function coveGlowTexture() {
  const width = 128;
  const height = 192;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const distance = Math.abs(2 * (y + 0.5) / height - 1);
    const halo = 0.24 * (1 - distance) ** 2.7;
    const bloom = 0.18 * Math.exp(-65 * distance ** 2);
    const diffuser = 0.46 * (1 - THREE.MathUtils.smoothstep(distance, 0.004, 0.019));
    for (let x = 0; x < width; x++) {
      const edgeFade = THREE.MathUtils.smoothstep(Math.min(x, width - x - 1), 0, 6);
      const pixel = (y * width + x) * 4;
      data[pixel] = data[pixel + 1] = data[pixel + 2] = 255;
      data[pixel + 3] = Math.round(255 * edgeFade * (halo + bloom + diffuser));
    }
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const WALL_COVES = [
  { position: [0, 1.35, -7.985], rotation: 0, width: 19.2 },
  { position: [-10.085, 1.35, -1.05], rotation: Math.PI / 2, width: 12.8 },
  { position: [10.085, 1.35, -1.05], rotation: -Math.PI / 2, width: 12.8 },
] satisfies { position: [number, number, number]; rotation: number; width: number }[];

function GarageAmbientLighting({ power }: { power: React.RefObject<number> }) {
  const overhead = useRef<THREE.HemisphereLight>(null);
  const softKey = useRef<THREE.DirectionalLight>(null);
  const rim = useRef<THREE.DirectionalLight>(null);
  const glow = useMemo(coveGlowTexture, []);

  useEffect(() => () => glow.dispose(), [glow]);

  // Fade the light sources and their visible wall glow together during the door reveal.
  useFrame(() => {
    const level = power.current;
    if (overhead.current) overhead.current.intensity = level * 0.82;
    if (softKey.current) softKey.current.intensity = level * 1.03;
    if (rim.current) rim.current.intensity = level * 0.69;
  });

  return (
    <>
      <hemisphereLight ref={overhead} args={["#e3cef8", "#49384e", 0]} />
      <directionalLight ref={softKey} position={[-3, 8, 6]} color="#f2e7fb" intensity={0} />
      <directionalLight ref={rim} position={[5, 6, -7]} color="#d9b8fa" intensity={0} />
      {WALL_COVES.map(({ position, rotation, width }, index) => (
        <group key={index} position={position} rotation={[0, rotation, 0]}>
          <CoveStrip power={power} width={width} glow={glow} />
        </group>
      ))}
    </>
  );
}

function CoveStrip({
  power,
  width,
  glow,
}: {
  power: React.RefObject<number>;
  width: number;
  glow: THREE.Texture;
}) {
  const pool = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(() => {
    if (pool.current) pool.current.opacity = power.current;
  });

  return (
    <mesh>
      <planeGeometry args={[width, 2.6]} />
      <meshBasicMaterial
        ref={pool} map={glow} color={COVE_VIOLET} opacity={0}
        blending={THREE.AdditiveBlending} transparent depthWrite={false} toneMapped={false}
      />
    </mesh>
  );
}

function SceneContents({
  pathname,
  reducedMotion,
  phase,
  beginRequested,
  instantOpen = false,
  bypassDoor = false,
  beginHint = null,
  onOpeningStart,
  onOpened,
  onFlyStart,
  onReveal,
  onNavigate,
  onReady,
}: GarageSceneProps) {
  const camera = useThree((s) => s.camera);
  const controls = useRef<OrbitControlsImpl>(null);
  const orbitTarget = useMemo(() => new THREE.Vector3(...CAM_OPEN.look), []);
  const lastOrbitMotion = useRef(-Infinity);
  const noteOrbitMotion = useCallback(() => { lastOrbitMotion.current = performance.now(); }, []);

  const doorRef = useRef<THREE.Group>(null);
  const signalMats = useRef<Array<THREE.MeshStandardMaterial | null>>([]);
  const stencilRef = useRef<HTMLDivElement>(null);
  const lampLight = useRef<THREE.SpotLight>(null);
  const lampTargetRef = useRef<THREE.Object3D>(null);
  const lampBulbMat = useRef<THREE.MeshStandardMaterial>(null);
  const exteriorKey = useRef<THREE.DirectionalLight>(null);
  const exteriorFill = useRef<THREE.DirectionalLight>(null);
  const interiorPower = useRef(instantOpen ? 1 : 0);
  const motionTimeline = useRef<gsap.core.Timeline | null>(null);
  const frames = useRef(0);
  const lookTarget = useRef(
    new THREE.Vector3(...(instantOpen ? CAM_OPEN.look : CAM_CLOSED.look)),
  );
  const flying = useRef<"in" | "out" | null>(null);
  const opening = useRef(false);
  const flight = useRef<StationFlight | null>(null);
  const awayPath = useRef<string | null>(null);
  const revealOnFrame = useRef(false);

  const active = pathname === "/";
  const isOpen = phase === "open";

  const setLampGlow = useCallback((lightIntensity: number, bulbGlow: number) => {
    if (lampLight.current) lampLight.current.intensity = lightIntensity;
    if (lampBulbMat.current) lampBulbMat.current.emissiveIntensity = bulbGlow;
  }, []);

  useEffect(() => () => { motionTimeline.current?.kill(); }, []);

  // Aim the barn lamp at the door and set the initial camera.
  useEffect(() => {
    if (instantOpen) {
      camera.position.set(...CAM_OPEN.pos);
      lookTarget.current.set(...CAM_OPEN.look);
    } else {
      camera.position.set(...CAM_CLOSED.pos);
    }
    camera.lookAt(lookTarget.current);
    if (lampLight.current && lampTargetRef.current) {
      lampLight.current.target = lampTargetRef.current;
    }
  }, [camera, instantOpen]);

  // Keep the camera aimed while GSAP drives it (controls take over once open).
  useFrame(({ size, viewport, setDpr }) => {
    // Let the canvas finish a frame behind the loader before fading it away.
    if (frames.current < 2 && ++frames.current === 2) onReady?.();
    if (revealOnFrame.current) {
      revealOnFrame.current = false;
      onReveal();
    }
    if (!isOpen || flying.current) {
      camera.lookAt(lookTarget.current);
    }
    if (camera instanceof THREE.PerspectiveCamera) {
      // Widen the shot during the dolly on narrow screens so the outer bays stay visible.
      const progress = isOpen || instantOpen ? 1 : THREE.MathUtils.clamp(
        (CAM_CLOSED.pos[2] - camera.position.z) / (CAM_CLOSED.pos[2] - CAM_OPEN.pos[2]), 0, 1,
      );
      const fov = THREE.MathUtils.lerp(BASE_FOV, showroomFov(camera.aspect), progress);
      if (camera.fov !== fov) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    if (isOpen && size.width && size.height) {
      // Keep input responsive without repeatedly reallocating the framebuffer.
      // Let the damping settle before restoring the crisp resting resolution.
      const moving = flying.current !== null || performance.now() - lastOrbitMotion.current < 140;
      const budget = moving ? ORBIT_PIXEL_BUDGET : SHOWROOM_PIXEL_BUDGET;
      const density = moving ? Math.min(viewport.initialDpr, 1.4) : viewport.initialDpr;
      const dpr = Math.min(density, Math.sqrt(budget / (size.width * size.height)));
      if (Math.abs(viewport.dpr - dpr) > 0.01) setDpr(dpr);
    }
  });

  const setInteriorPower = useCallback((level: number) => {
    interiorPower.current = level;
    if (exteriorKey.current) exteriorKey.current.intensity = THREE.MathUtils.lerp(1.35, 0.45, level);
    if (exteriorFill.current) exteriorFill.current.intensity = THREE.MathUtils.lerp(0.45, 0.2, level);
  }, []);

  const revealInstant = useCallback(() => {
    if (doorRef.current) doorRef.current.position.y = DOOR_H + 0.6;
    if (stencilRef.current) stencilRef.current.style.opacity = "0";
    setLampGlow(2.4, 0.9);
    setInteriorPower(1);
    signalMats.current.forEach((mat) => { if (mat) mat.emissiveIntensity = 0.25; });
    camera.position.set(...CAM_OPEN.pos);
    lookTarget.current.set(...CAM_OPEN.look);
    camera.lookAt(lookTarget.current);
    onOpened();
  }, [camera, onOpened, setInteriorPower, setLampGlow]);

  const openDoor = useCallback(() => {
    if (opening.current || phase !== "closed") return;
    opening.current = true;
    onOpeningStart();

    if (reducedMotion || bypassDoor || instantOpen) {
      revealInstant();
      return;
    }

    const door = doorRef.current;
    const lamp = lampLight.current;
    if (!door || !lamp) {
      revealInstant();
      return;
    }

    // Power, lift and dolly overlap instead of stopping between beats.
    const power = { lamp: 0, glow: 0, interior: 0 };
    const rails = signalMats.current.filter((mat) => mat !== null);
    const tl = gsap.timeline({ defaults: { ease: "sine.inOut" }, onComplete: onOpened });
    motionTimeline.current = tl;
    if (rails.length) {
      tl.to(rails, { emissiveIntensity: 1.4, duration: 0.4, stagger: 0.07 }, 0)
        .to(rails, { emissiveIntensity: 0.25, duration: 0.52 }, 1.12);
    }
    tl.to(power, { lamp: 2.4, glow: 0.9, duration: 0.6, onUpdate: () => setLampGlow(power.lamp, power.glow) }, 0);
    tl.to(door.position, { y: DOOR_H + 0.6, duration: 1.52, ease: "power2.inOut" }, 0.15);
    if (stencilRef.current) tl.to(stencilRef.current, { opacity: 0, duration: 0.5 }, 0.16);
    tl.to(power, { interior: 1, duration: 1.15, onUpdate: () => setInteriorPower(power.interior) }, 0.4);
    tl.addLabel("dolly", 0.62);
    tl.to(
      camera.position,
      { x: CAM_OPEN.pos[0], y: CAM_OPEN.pos[1], z: CAM_OPEN.pos[2], duration: 1.45 },
      "dolly",
    );
    tl.to(
      lookTarget.current,
      { x: CAM_OPEN.look[0], y: CAM_OPEN.look[1], z: CAM_OPEN.look[2], duration: 1.45 },
      "dolly",
    );
  }, [bypassDoor, camera, instantOpen, onOpened, onOpeningStart, phase, reducedMotion, revealInstant, setInteriorPower, setLampGlow]);

  // Landing overlay / keyboard "click anywhere" signal.
  useEffect(() => {
    if (active && beginRequested && phase === "closed") openDoor();
  }, [active, beginRequested, openDoor, phase]);

  useEffect(() => {
    if (phase !== "opening" || !reducedMotion) return;
    motionTimeline.current?.kill();
    revealInstant();
  }, [phase, reducedMotion, revealInstant]);

  const setView = useCallback((view: CameraView) => {
    camera.position.copy(view.position);
    lookTarget.current.copy(view.look);
    camera.lookAt(view.look);
  }, [camera]);

  const restoreWideView = useCallback((view: CameraView) => {
    setView(view);
    flying.current = null;
    if (controls.current) {
      controls.current.target.copy(view.look);
      controls.current.enabled = true;
    }
  }, [setView]);

  const flyTo = useCallback(({ position, look }: CameraView, onComplete: () => void) => {
    if (controls.current) controls.current.enabled = false;
    motionTimeline.current = gsap.timeline({
      defaults: { duration: FLIGHT_SECONDS, ease: "power2.inOut" },
      onComplete,
    })
      .to(camera.position, { x: position.x, y: position.y, z: position.z }, 0)
      .to(lookTarget.current, {
        x: look.x,
        y: look.y,
        z: look.z,
        onUpdate: () => camera.lookAt(lookTarget.current),
      }, 0);
  }, [camera]);

  const selectStation = useCallback((station: Station) => {
    if (!active || !isOpen || flying.current) return;
    if (reducedMotion) {
      flight.current = null;
      onNavigate(station.route);
      return;
    }

    const wide = {
      position: camera.position.clone(),
      look: (controls.current?.target ?? lookTarget.current).clone(),
    };
    const look = new THREE.Vector3(
      station.position[0],
      station.position[1] + station.hitCenterY + 0.4,
      station.position[2],
    );
    const position = wide.position.clone().sub(look).setLength(3.4).add(look);
    position.y = Math.max(position.y, 1.7);
    const close = { position, look };
    flight.current = { route: station.route, wide, close };
    lookTarget.current.copy(wide.look);
    flying.current = "in";
    onFlyStart();
    flyTo(close, () => onNavigate(station.route));
  }, [active, camera, flyTo, isOpen, onFlyStart, onNavigate, reducedMotion]);

  // Both the page's Back to Garage link and browser history reactivate this
  // canvas. Resume at the original close-up before revealing the reverse move.
  useLayoutEffect(() => {
    const lastFlight = flight.current;
    if (!active) {
      awayPath.current = pathname;
      if (flying.current) {
        motionTimeline.current?.kill();
        flying.current = null;
      }
      if (lastFlight?.route === pathname && !reducedMotion) onFlyStart();
      return;
    }

    const from = awayPath.current;
    if (from === null) return;
    awayPath.current = null;
    revealOnFrame.current = true;
    if (!lastFlight) return;
    if (from !== lastFlight.route || reducedMotion) {
      restoreWideView(lastFlight.wide);
      if (from !== lastFlight.route) flight.current = null;
      return;
    }

    setView(lastFlight.close);
    flying.current = "out";
    flyTo(lastFlight.wide, () => restoreWideView(lastFlight.wide));
  }, [active, flyTo, onFlyStart, pathname, reducedMotion, restoreWideView, setView]);

  useLayoutEffect(() => {
    const lastFlight = flight.current;
    const direction = flying.current;
    if (!active || !reducedMotion || !direction || !lastFlight) return;
    motionTimeline.current?.kill();
    restoreWideView(lastFlight.wide);
    onReveal();
    if (direction === "in") {
      flight.current = null;
      onNavigate(lastFlight.route);
    }
  }, [active, onNavigate, onReveal, reducedMotion, restoreWideView]);

  return (
    <>
      {/* Exterior fill — original closed-door look */}
      <hemisphereLight args={["#4a5262", "#0a0b0d", 0.55]} />
      <ambientLight intensity={0.3} />
      <directionalLight ref={exteriorKey} position={[6, 9, 20]} intensity={instantOpen ? 0.45 : 1.35} color="#aebdd2" />
      <directionalLight ref={exteriorFill} position={[-8, 5, 14]} intensity={instantOpen ? 0.2 : 0.45} color="#7d8aa0" />

      {/* Exterior barn lamp above the door */}
      <spotLight
        ref={lampLight}
        position={[0, 6.5, 7.6]}
        angle={0.72}
        penumbra={0.55}
        intensity={0}
        decay={0}
        color="#ffe8c4"
      />
      <object3D ref={lampTargetRef} position={[0, 2.2, 5.9]} />

      <group>
        {/* ── Exterior facade ── */}
        {/* Lintel above the door (hides the raised door) */}
        <mesh position={[0, DOOR_H + 2.5, DOOR_Z + 0.35]}>
          <boxGeometry args={[DOOR_W + 8.2, 5, 0.5]} />
          <meshStandardMaterial color={CONCRETE} roughness={0.9} metalness={0.05} />
        </mesh>
        {/* The facade is outside the showroom and otherwise blocks the cars at wider orbit angles. */}
        {!isOpen && (
          <>
            <mesh position={[-(DOOR_W / 2 + 2.05), 4, DOOR_Z + 0.35]}>
              <boxGeometry args={[4.1, 8, 0.5]} />
              <meshStandardMaterial color={CONCRETE} roughness={0.9} metalness={0.05} />
            </mesh>
            <mesh position={[DOOR_W / 2 + 2.05, 4, DOOR_Z + 0.35]}>
              <boxGeometry args={[4.1, 8, 0.5]} />
              <meshStandardMaterial color={CONCRETE} roughness={0.9} metalness={0.05} />
            </mesh>
          </>
        )}
        {/* Barn lamp fixture */}
        <group position={[0, 6.35, DOOR_Z + 0.85]}>
          <mesh position={[0, 0.35, -0.35]} rotation={[0.5, 0, 0]}>
            <cylinderGeometry args={[0.03, 0.03, 0.9, 8]} />
            <meshStandardMaterial color="#31343b" metalness={0.7} roughness={0.4} />
          </mesh>
          <mesh rotation={[0, 0, 0]}>
            <coneGeometry args={[0.42, 0.3, 16, 1, true]} />
            <meshStandardMaterial color="#2c2f36" metalness={0.75} roughness={0.35} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, -0.08, 0]}>
            <sphereGeometry args={[0.09, 10, 10]} />
            <meshStandardMaterial
              ref={lampBulbMat}
              color="#3a3834"
              emissive="#ffe8c4"
              emissiveIntensity={0}
              roughness={0.45}
              metalness={0.1}
            />
          </mesh>
        </group>
        {/* Concrete apron outside */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, DOOR_Z + 4.5]}>
          <planeGeometry args={[DOOR_W + 8.2, 9]} />
          <meshStandardMaterial color={CONCRETE_DARK} roughness={0.95} />
        </mesh>

        {/* ── Garage interior ── */}
        {/* Floor with subtle grid */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -1]}>
          <planeGeometry args={[20.4, 14.4]} />
          <meshStandardMaterial color={FLOOR} roughness={0.7} metalness={0.13} />
        </mesh>
        <Grid
          args={[20.4, 13.4]}
          position={[0, 0.012, -1.45]}
          cellSize={1}
          cellThickness={0.48}
          cellColor="#2d2837"
          sectionSize={4}
          sectionThickness={0.85}
          sectionColor="#393342"
          fadeDistance={34}
          fadeStrength={0.9}
        />
        {/* Back wall */}
        <mesh position={[0, 4, -8.1]}>
          <boxGeometry args={[20.4, 8, 0.2]} />
          <meshStandardMaterial color={WALL} roughness={0.9} />
        </mesh>
        <BackWallBrand visible={phase !== "closed" || instantOpen} />
        {/* Side walls */}
        <mesh position={[-10.2, 4, -1]}>
          <boxGeometry args={[0.2, 8, 14.4]} />
          <meshStandardMaterial color={WALL} roughness={0.9} />
        </mesh>
        <mesh position={[10.2, 4, -1]}>
          <boxGeometry args={[0.2, 8, 14.4]} />
          <meshStandardMaterial color={WALL} roughness={0.9} />
        </mesh>
        {/* Ceiling */}
        <mesh position={[0, 8.1, -1]}>
          <boxGeometry args={[20.4, 0.2, 14.4]} />
          <meshStandardMaterial color="#1a1c20" roughness={0.95} />
        </mesh>
        <GarageAmbientLighting power={interiorPower} />
        <ShowroomReflections ready={phase !== "closed" || instantOpen} power={interiorPower} />

        {/* ── The door ── */}
        {!isOpen && !instantOpen && (
          <GarageDoor
            doorRef={doorRef}
            signalMats={signalMats}
            stencilRef={stencilRef}
            onOpen={openDoor}
            interactive={phase === "closed"}
            raised={false}
            beginHint={beginHint}
          />
        )}

        {/* ── Machines ── */}
        {STATIONS.map((st) => (
          <MachineStation
            key={st.id}
            station={st}
            visible={phase !== "closed" || instantOpen}
            interactive={active && isOpen}
            reducedMotion={reducedMotion}
            onSelect={selectStation}
          />
        ))}
      </group>

      <OrbitControls
        ref={controls}
        enabled={active && isOpen}
        enableZoom={false}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.4}
        target={orbitTarget}
        onChange={noteOrbitMotion}
        minPolarAngle={1.12}
        maxPolarAngle={1.68}
        minAzimuthAngle={-0.55}
        maxAzimuthAngle={0.55}
      />
    </>
  );
}

export default function GarageScene(props: GarageSceneProps) {
  const { onUnavailable } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const createRenderer = useCallback<RendererFactory>(async (defaults) => {
    try {
      return new THREE.WebGLRenderer({
        ...defaults,
        canvas: defaults.canvas as HTMLCanvasElement,
        antialias: true,
      });
    } catch {
      onUnavailable();
      // Canvas doesn't catch a rejected renderer factory. Leave initialization
      // pending while the parent replaces this canvas with the fallback.
      return new Promise<never>(() => {});
    }
  }, [onUnavailable]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.addEventListener("webglcontextlost", onUnavailable);
    return () => canvas.removeEventListener("webglcontextlost", onUnavailable);
  }, [onUnavailable]);

  const startCam = props.instantOpen ? CAM_OPEN.pos : CAM_CLOSED.pos;
  return (
    <Canvas
      ref={canvasRef}
      frameloop={props.pathname === "/" ? "always" : "never"}
      dpr={[1, 1.75]}
      camera={{ fov: BASE_FOV, near: 0.1, far: 80, position: startCam as unknown as [number, number, number] }}
      gl={createRenderer}
      style={{ position: "absolute", inset: 0 }}
    >
      <color attach="background" args={["#07080A"]} />
      <fog attach="fog" args={["#07080A", 24, 44]} />
      <SceneContents {...props} />
    </Canvas>
  );
}
