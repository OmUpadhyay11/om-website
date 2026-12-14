"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { curve, loft, sectionAt, tubeBatch, wheelArchHeight, type Point, type Section } from "./carGeometry";

// C190 Black Series proportions: 4.604 m long, 1.939 m wide, 2.630 m wheelbase.
const FRONT = 2.23;
const REAR = -2.302;
const NOSE_SWEEP = 0.166;
const TAIL_SWEEP = 0.094;
const BODY: Section[] = [
  [REAR, 0.818, 0.660, 0.738], [-2.22, 0.870, 0.705, 0.778],
  [-2.05, 0.916, 0.757, 0.826], [-1.83, 0.950, 0.803, 0.865],
  [-1.47, 0.9695, 0.835, 0.894], [-1.16, 0.951, 0.829, 0.884],
  [-0.82, 0.907, 0.811, 0.866], [-0.37, 0.864, 0.771, 0.843],
  [0.10, 0.866, 0.752, 0.838], [0.48, 0.891, 0.759, 0.857],
  [0.84, 0.939, 0.788, 0.869], [1.23, 0.9695, 0.816, 0.848],
  [1.55, 0.962, 0.795, 0.802], [1.81, 0.943, 0.722, 0.735],
  [2.06, 0.912, 0.658, 0.680], [FRONT, 0.872, 0.565, 0.622],
];
const CABIN: Section[] = [
  [-2.01, 0.620, 0.798, 0.816], [-1.81, 0.655, 0.829, 0.922],
  [-1.59, 0.683, 0.845, 1.027], [-1.34, 0.707, 0.845, 1.133],
  [-1.10, 0.713, 0.833, 1.219], [-0.85, 0.714, 0.812, 1.266],
  [-0.59, 0.714, 0.792, 1.269], [-0.37, 0.711, 0.776, 1.247],
  [-0.17, 0.702, 0.764, 1.185], [0.05, 0.690, 0.760, 1.057],
  [0.26, 0.680, 0.765, 0.931], [0.46, 0.668, 0.779, 0.845],
];
const AXLES = [
  { z: -1.40, radius: 0.354, width: 0.335 },
  { z: 1.23, radius: 0.341, width: 0.285 },
];
const PAINT = ["#393b40", "#3a3b40", "#3a3c41", "#38393e", "#3e4046", "#36383e", "#303238", "#292b30", "#222428", "#121317"];
const WINDOW = ["#3e4a56", "#3a4651", "#303b47", "#212a35", "#161b23"];
const ROOF = ["#292c31", "#2b2d32", "#2b2d32", "#24272c", "#1e2025"];

function bodyProfile([z, width, shoulder, crown]: Section): Point[] {
  const sill = wheelArchHeight(z, AXLES);
  const belt = Math.max(shoulder, sill + 0.041);
  const dome = 0.027 * THREE.MathUtils.smoothstep(z, 0.38, 0.87)
    * (1 - THREE.MathUtils.smoothstep(z, 1.33, 1.87));
  const sweep = NOSE_SWEEP * THREE.MathUtils.smoothstep(z, 1.57, FRONT);
  const tail = TAIL_SWEEP * (1 - THREE.MathUtils.smoothstep(z, REAR, -1.95));
  const cross: [number, number][] = [
    [0, crown], [0.22, crown - 0.006 + dome], [0.44, crown - 0.014 + dome * 0.52],
    [0.64, crown - 0.026],
    [0.84, Math.max(crown - 0.037, belt + 0.029)], [0.975, belt + 0.004],
    [1, THREE.MathUtils.lerp(sill, belt, 0.82)],
    [0.968, THREE.MathUtils.lerp(sill, belt, 0.39)], [0.917, sill], [0, 0.16],
  ];
  return cross.map(([x, y]) => [x * width, y, z + (tail - sweep) * x * x]);
}

function cabinProfile([z, width, shoulder, crown]: Section): Point[] {
  const drop = crown - shoulder;
  return [[0, crown, z], [width * 0.50, crown - drop * 0.037, z],
    [width * 0.75, crown - drop * 0.135, z], [width, shoulder, z], [0, shoulder - 0.055, z]];
}

function surfacePoint(profile: Point[], y: number, offset: number): Point {
  for (let i = 1; i < profile.length; i++) {
    const [xa, ya, za] = profile[i - 1];
    const [xb, yb, zb] = profile[i];
    if (y <= ya && y >= yb && ya !== yb) {
      const t = (ya - y) / (ya - yb);
      return [THREE.MathUtils.lerp(xa, xb, t) + offset, y, THREE.MathUtils.lerp(za, zb, t)];
    }
  }
  const [x, height, z] = y > profile[0][1] ? profile[0] : profile[profile.length - 1];
  return [x + offset, height, z];
}

const sidePoint = (z: number, y: number, offset = 0.006) => surfacePoint(bodyProfile(sectionAt(BODY, z)).slice(5, 9), y, offset);
const glassPoint = (z: number, fraction: number, offset = 0.006) => {
  const section = sectionAt(CABIN, z);
  return surfacePoint(cabinProfile(section).slice(0, 4), THREE.MathUtils.lerp(section[2], section[3], fraction), offset);
};

const DOOR_SEAMS = [
  curve([sidePoint(0.38, 0.755), sidePoint(0.44, 0.60), sidePoint(0.48, 0.37), sidePoint(0.40, 0.27)]),
  curve([sidePoint(-0.98, 0.812), sidePoint(-0.93, 0.63), sidePoint(-0.81, 0.36), sidePoint(-0.70, 0.27)]),
  curve([-0.70, -0.46, -0.20, 0.06, 0.29, 0.40].map((z) => sidePoint(z, 0.27))),
];
const WINDOW_TRIM = curve([
  glassPoint(0.30, 0.11), glassPoint(0.07, 0.54), glassPoint(-0.18, 0.78),
  glassPoint(-0.43, 0.835), glassPoint(-0.75, 0.775), glassPoint(-1.04, 0.63),
  glassPoint(-1.31, 0.43), glassPoint(-1.59, 0.205),
  glassPoint(-1.44, 0.034), glassPoint(-1.01, 0.032), glassPoint(-0.51, 0.031),
  glassPoint(-0.04, 0.04),
], true);
const WINDOW_PILLAR = curve([glassPoint(-0.92, 0.69), glassPoint(-1.01, 0.35), glassPoint(-1.10, 0.041)]);
const ROCKER = curve([[0.89, 0.25, -0.96], [0.88, 0.173, -0.91], [0.82, 0.149, -0.55],
  [0.82, 0.149, -0.08], [0.85, 0.153, 0.50], [0.89, 0.182, 0.71], [0.92, 0.25, 0.76]]);

type FacePoint = [x: number, y: number];
const nosePoint = (x: number, y: number, offset = 0.013): Point =>
  [x, y, FRONT - NOSE_SWEEP * (x / BODY[BODY.length - 1][1]) ** 2 + offset];

const GRILLE = new THREE.Shape();
GRILLE.moveTo(-0.49, 0.215);
GRILLE.bezierCurveTo(-0.61, 0.22, -0.69, 0.30, -0.702, 0.452);
GRILLE.quadraticCurveTo(-0.720, 0.520, -0.642, 0.537);
GRILLE.quadraticCurveTo(0, 0.620, 0.642, 0.537);
GRILLE.quadraticCurveTo(0.720, 0.520, 0.702, 0.452);
GRILLE.bezierCurveTo(0.69, 0.30, 0.61, 0.22, 0.49, 0.215);
GRILLE.quadraticCurveTo(0, 0.199, -0.49, 0.215);
GRILLE.closePath();
const GRILLE_LOOP = GRILLE.getPoints(6).slice(0, -1).map(({ x, y }): FacePoint => [x, y]);
const GRILLE_SURROUND = curve(GRILLE_LOOP.map(([x, y]) => nosePoint(x, y, 0.018)), true);
const GRILLE_SLATS = Array.from({ length: 15 }, (_, i) => {
  const x = (i - 7) * 0.092;
  const edge = Math.abs(x) / 0.644;
  const bottom = 0.216 + edge ** 4 * 0.032;
  const top = 0.578 - edge ** 2 * 0.05;
  return curve([
    nosePoint(x * 0.845, bottom, 0.02),
    nosePoint(x * 0.94, 0.33, 0.034),
    nosePoint(x, 0.46, 0.030),
    nosePoint(x * 0.98, top, 0.019),
  ]);
});
const STAR = new THREE.Shape(
  Array.from({ length: 6 }, (_, i) => {
    const angle = Math.PI / 2 + i * Math.PI / 3;
    const radius = i % 2 === 0 ? 0.069 : 0.018;
    return new THREE.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }),
);
STAR.closePath();

function hoodPoint(x: number, z: number, offset = 0.010): Point {
  const profile = bodyProfile(sectionAt(BODY, z));
  for (let i = 1; i < 7; i++) {
    const [xa, ya, za] = profile[i - 1];
    const [xb, yb, zb] = profile[i];
    if (x <= xb) {
      const t = (x - xa) / (xb - xa);
      return [x, THREE.MathUtils.lerp(ya, yb, t) + offset, THREE.MathUtils.lerp(za, zb, t)];
    }
  }
  const [edge, y, sweptZ] = profile[6];
  return [edge, y + offset, sweptZ];
}

// Subdivide before projection so the detailing follows the body instead of cutting through it.
function panel(outline: FacePoint[], project: (u: number, v: number) => Point, depth = 2) {
  const vertices: number[] = [];
  function triangle(a: FacePoint, b: FacePoint, c: FacePoint, steps: number) {
    if (!steps) {
      vertices.push(...project(...a), ...project(...b), ...project(...c));
      return;
    }
    const midpoint = ([x, y]: FacePoint, [u, v]: FacePoint): FacePoint => [(x + u) / 2, (y + v) / 2];
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    triangle(a, ab, ca, steps - 1);
    triangle(ab, b, bc, steps - 1);
    triangle(ca, bc, c, steps - 1);
    triangle(ab, bc, ca, steps - 1);
  }
  const faces = THREE.ShapeUtils.triangulateShape(outline.map(([x, y]) => new THREE.Vector2(x, y)), []);
  for (const [a, b, c] of faces) triangle(outline[a], outline[b], outline[c], depth);
  return new Float32Array(vertices);
}

const GRILLE_FACE = panel(GRILLE_LOOP, nosePoint, 3);
const AIR_CURTAIN = panel([[0.742, 0.258], [0.801, 0.272], [0.842, 0.389], [0.846, 0.484],
  [0.807, 0.469], [0.784, 0.355]], nosePoint);
const FLICS = [0.239, 0.355].map((height) => panel(
  [[0.724, 0.025], [0.844, 0.005], [0.952, -0.099], [0.926, -0.134], [0.82, -0.070]],
  (x, z) => nosePoint(x, height + 0.25 * (x - 0.72), z), 0,
));
const SPLITTER = new THREE.Shape([
  [-0.959, 1.77], [-0.966, 2.03], [-0.84, 2.151], [-0.57, 2.245], [-0.28, 2.288],
  [0, 2.29], [0.28, 2.288], [0.57, 2.245], [0.84, 2.151], [0.966, 2.03], [0.959, 1.77],
].map(([x, z]) => new THREE.Vector2(x, z)));
const LAMP_OUTLINE: FacePoint[] = [
  [0.622, 2.226], [0.721, 2.225], [0.831, 2.16], [0.908, 1.968], [0.905, 1.79],
  [0.864, 1.817], [0.771, 1.956], [0.660, 2.05],
];
const LAMP_HOUSING = panel(LAMP_OUTLINE, (x, z) => hoodPoint(x, z, 0.014), 3);
const HEADLAMP = curve([
  hoodPoint(0.890, 1.844, 0.024), hoodPoint(0.861, 2.005, 0.024), hoodPoint(0.798, 2.139, 0.024),
  hoodPoint(0.728, 2.195, 0.024), hoodPoint(0.648, 2.191, 0.024),
]);
const PROJECTORS = [
  { position: hoodPoint(0.716, 2.126, 0.025), radius: 0.026 },
  { position: hoodPoint(0.799, 2.050, 0.025), radius: 0.033 },
];
const HOOD_OUTLET = panel([
  [0.215, 0.66], [0.492, 0.69], [0.516, 1.14], [0.459, 1.50],
  [0.280, 1.63], [0.225, 1.51], [0.18, 1.08],
], hoodPoint, 3);
const HOOD_VANES = [0.78, 0.93, 1.08, 1.23, 1.38, 1.50].map((z, i) => curve([
  hoodPoint(0.221 + 0.012 * Math.max(0, i - 2), z, 0.017),
  hoodPoint(0.35, z - 0.025, 0.018),
  hoodPoint(0.484 - 0.021 * Math.max(0, i - 2), z - 0.055, 0.017),
]));
const FENDER_LOUVRES = [0.98, 1.10, 1.22, 1.34, 1.46].map((z) => curve([
  hoodPoint(0.706, z + 0.022, 0.014),
  hoodPoint(0.796, z, 0.016),
  hoodPoint(0.879, z - 0.031, 0.015),
]));
const FENDER_OUTLET = panel([[0.52, 0.40], [0.58, 0.66], [0.797, 0.744], [0.76, 0.54], [0.68, 0.44]],
  (z, y) => sidePoint(z, y, 0.014));
const TAIL_LAMP = curve([[0.24, 0.681, -2.317], [0.48, 0.686, -2.296], [0.71, 0.693, -2.243], [0.852, 0.714, -2.178]]);

const ENDPLATE = new THREE.Shape(
  [[-2.27, 1.03], [-1.94, 1.07], [-1.87, 1.34], [-1.96, 1.44], [-2.26, 1.45], [-2.31, 1.37]]
    .map(([z, y]) => new THREE.Vector2(-z, y)),
);
const WING_MOUNT = new THREE.Shape(
  [[-1.98, 0.80], [-1.80, 0.86], [-1.76, 0.97], [-1.84, 1.18], [-1.99, 1.36], [-2.16, 1.37],
    [-2.12, 1.30], [-2.04, 1.27], [-1.88, 1.02], [-1.92, 0.96], [-2.04, 0.91]]
    .map(([z, y]) => new THREE.Vector2(-z, y)),
);
const UPPER_WING: Section[] = [
  [-0.962, 0.124, 0, 0.009], [-0.76, 0.168, 0, 0.026], [-0.34, 0.189, 0, 0.032],
  [0.34, 0.189, 0, 0.032], [0.76, 0.168, 0, 0.026], [0.962, 0.124, 0, 0.009],
];
const LOWER_WING: Section[] = [
  [-0.962, 0.105, 0, 0.011], [-0.66, 0.126, 0, 0.023], [0.66, 0.126, 0, 0.023], [0.962, 0.105, 0, 0.011],
];
const WING_PAINT = ["#44484f", "#3b3e45", "#272a30", "#17191d"];
const wingProfile = ([x, chord, , thickness]: Section): Point[] =>
  [[0, thickness, x], [chord * 0.59, thickness * 0.82, x], [chord, 0, x], [0, -thickness * 0.38, x]];
const SPLITTER_EDGE = { depth: 0.034, bevelSize: 0.008, bevelThickness: 0.005, bevelSegments: 2 };
const WING_PLATE_EDGE = { depth: 0.014, bevelSize: 0.005, bevelThickness: 0.003, bevelSegments: 2 };

const WHEELS = AXLES.map(({ z, radius, width }) => {
  const tyre = [
    [0.77 * radius, -0.5 * width], [0.81 * radius, -0.5 * width], [0.93 * radius, -0.47 * width],
    [0.984 * radius, -0.37 * width], [radius, -0.23 * width], [radius, 0.23 * width],
    [0.984 * radius, 0.37 * width], [0.93 * radius, 0.47 * width], [0.81 * radius, 0.5 * width],
    [0.77 * radius, 0.5 * width], [0.77 * radius, -0.5 * width],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const spokes = Array.from({ length: 10 }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const angle = Math.floor(i / 2) * Math.PI / 2.5;
    const points = [
      [0.16, 0.014 * side], [0.45, 0.059 * side], [0.785, 0.177 * side],
      [0.80, 0.119 * side], [0.51, 0.025 * side], [0.18, -0.022 * side],
    ].map(([r, spread]) => new THREE.Vector2(
      radius * r * Math.cos(angle + spread),
      radius * r * Math.sin(angle + spread),
    ));
    const shape = new THREE.Shape(points);
    shape.closePath();
    return shape;
  });
  return { z, radius, width, tyre, spokes };
});

function FacePanel({ vertices, color }: { vertices: Float32Array; color: string }) {
  return (
    <mesh>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[vertices, 3]} />
      </bufferGeometry>
      <meshBasicMaterial color={color} side={THREE.DoubleSide} />
    </mesh>
  );
}

export default function AmgBlackSeries() {
  const body = useMemo(() => loft(BODY, PAINT, bodyProfile, 0.025), []);
  const cabin = useMemo(() => loft(CABIN, WINDOW, cabinProfile, 0.05), []);
  const roof = useMemo(() => loft(
    CABIN.slice(4, 9).map(([z, width, shoulder, crown], i): Section =>
      [z, width * (i === 0 || i === 4 ? 0.70 : 0.85), crown - (crown - shoulder) * 0.23, crown + 0.011]),
    ROOF,
    cabinProfile,
    0.045,
  ), []);
  const wings = useMemo(() => [UPPER_WING, LOWER_WING].map((sections) =>
    loft(sections, WING_PAINT, wingProfile, 0.16)), []);
  const trim = useMemo(() => ({
    grille: tubeBatch(GRILLE_SLATS, 12, 0.0085, 6),
    hood: tubeBatch(HOOD_VANES, 8, 0.010, 6),
    fender: tubeBatch(FENDER_LOUVRES, 8, 0.011, 6),
    doors: tubeBatch(DOOR_SEAMS, 22, 0.0065, 5),
  }), []);
  useEffect(() => () => {
    body.dispose();
    cabin.dispose();
    roof.dispose();
    wings.forEach((wing) => wing.dispose());
    Object.values(trim).forEach((geometry) => geometry.dispose());
  }, [body, cabin, roof, trim, wings]);

  return (
    <group>
      <mesh geometry={body} castShadow>
        <meshStandardMaterial vertexColors metalness={0.06} roughness={0.83} />
      </mesh>
      <mesh geometry={cabin}>
        <meshPhysicalMaterial vertexColors metalness={0.10} roughness={0.34}
          clearcoat={0.28} clearcoatRoughness={0.28} specularIntensity={0.60} />
      </mesh>
      <mesh geometry={roof}>
        <meshStandardMaterial vertexColors metalness={0.06} roughness={0.83} />
      </mesh>

      <FacePanel vertices={GRILLE_FACE} color="#090a0d" />
      <group position={hoodPoint(0, 2.145, 0.013)} rotation={[-1.24, 0, 0]}>
        <mesh>
          <circleGeometry args={[0.026, 20]} />
          <meshStandardMaterial color="#aeb6bf" metalness={0.35} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0, 0.0015]} scale={0.24}>
          <shapeGeometry args={[STAR]} />
          <meshBasicMaterial color="#282c32" />
        </mesh>
      </group>
      <mesh>
        <tubeGeometry args={[GRILLE_SURROUND, 64, 0.013, 8, true]} />
        <meshStandardMaterial color="#41454a" metalness={0.38} roughness={0.47} />
      </mesh>
      <mesh geometry={trim.grille}>
        <meshStandardMaterial color="#727981" metalness={0.43} roughness={0.39} />
      </mesh>
      <group position={nosePoint(0, 0.411, 0.045)}>
        <mesh>
          <circleGeometry args={[0.082, 32]} />
          <meshBasicMaterial color="#14171c" />
        </mesh>
        <mesh position={[0, 0, 0.008]}>
          <torusGeometry args={[0.084, 0.006, 6, 36]} />
          <meshBasicMaterial color="#b4bbc3" />
        </mesh>
        <mesh position={[0, 0, 0.011]}>
          <shapeGeometry args={[STAR]} />
          <meshBasicMaterial color="#e0e5e9" />
        </mesh>
      </group>
      <mesh position={[0, 0.157, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <extrudeGeometry args={[SPLITTER, SPLITTER_EDGE]} />
        <meshStandardMaterial color="#2a2d32" metalness={0.30} roughness={0.58} />
      </mesh>
      <mesh geometry={wings[0]} position={[0, 1.36, -2.09]} rotation={[0.14, Math.PI / 2, 0, "XYZ"]}>
        <meshStandardMaterial vertexColors metalness={0.29} roughness={0.57} />
      </mesh>
      <mesh geometry={wings[1]} position={[0, 1.066, -2.13]} rotation={[0.14, Math.PI / 2, 0, "XYZ"]}>
        <meshStandardMaterial vertexColors metalness={0.29} roughness={0.57} />
      </mesh>
      <mesh position={[0, 0.255, REAR + 0.018]}>
        <boxGeometry args={[1.45, 0.137, 0.12]} />
        <meshStandardMaterial color="#1a1b1f" roughness={0.69} />
      </mesh>
      {[-0.46, -0.24, 0, 0.24, 0.46].map((x) => (
        <mesh key={x} position={[x, 0.192, REAR + 0.015]} rotation={[-0.18, 0, 0]}>
          <boxGeometry args={[0.018, 0.118, 0.21]} />
          <meshStandardMaterial color="#25272c" roughness={0.68} />
        </mesh>
      ))}

      {[-1, 1].map((side) => (
        <group key={side} scale={[side, 1, 1]}>
          <mesh position={[0.953, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <extrudeGeometry args={[ENDPLATE, WING_PLATE_EDGE]} />
            <meshStandardMaterial color="#36393f" metalness={0.32} roughness={0.58} />
          </mesh>
          <mesh position={[0.49, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <extrudeGeometry args={[WING_MOUNT, WING_PLATE_EDGE]} />
            <meshStandardMaterial color="#25282d" metalness={0.42} roughness={0.55} />
          </mesh>
          <FacePanel vertices={HOOD_OUTLET} color="#0e1013" />
          <FacePanel vertices={FENDER_OUTLET} color="#13151a" />
          <FacePanel vertices={AIR_CURTAIN} color="#111317" />
          <FacePanel vertices={LAMP_HOUSING} color="#111720" />
          {FLICS.map((vertices, i) => <FacePanel key={i} vertices={vertices} color="#34363d" />)}
          <mesh geometry={trim.hood}>
            <meshStandardMaterial color="#31343a" roughness={0.70} />
          </mesh>
          <mesh geometry={trim.fender}>
            <meshBasicMaterial color="#16191d" />
          </mesh>
          <mesh>
            <tubeGeometry args={[HEADLAMP, 32, 0.0095, 8, false]} />
            <meshBasicMaterial color="#dcf3ff" toneMapped={false} />
          </mesh>
          {PROJECTORS.map(({ position, radius }) => (
            <group key={radius} position={position} rotation={[-0.83, 0.39, 0]} scale={[0.86, 1, 1]}>
              <mesh>
                <circleGeometry args={[radius, 16]} />
                <meshBasicMaterial color="#708494" />
              </mesh>
              <mesh position={[0, 0, 0.004]}>
                <circleGeometry args={[radius * 0.58, 16]} />
                <meshBasicMaterial color="#f0f8ff" toneMapped={false} />
              </mesh>
            </group>
          ))}
          <mesh>
            <tubeGeometry args={[WINDOW_TRIM, 80, 0.009, 6, true]} />
            <meshStandardMaterial color="#575c64" metalness={0.36} roughness={0.58} />
          </mesh>
          <mesh>
            <tubeGeometry args={[WINDOW_PILLAR, 14, 0.022, 6, false]} />
            <meshStandardMaterial color="#24262b" roughness={0.7} />
          </mesh>
          <mesh>
            <tubeGeometry args={[ROCKER, 26, 0.027, 6, false]} />
            <meshStandardMaterial color="#34373d" roughness={0.63} />
          </mesh>
          <mesh geometry={trim.doors}>
            <meshBasicMaterial color="#1b1d21" />
          </mesh>
          <mesh position={sidePoint(-0.74, 0.758, 0.014)} scale={[0.015, 0.017, 0.079]}>
            <sphereGeometry args={[1, 16, 8]} />
            <meshStandardMaterial color="#555a62" metalness={0.32} roughness={0.54} />
          </mesh>
          <mesh position={[0.924, 0.894, 0.103]} scale={[0.113, 0.048, 0.082]}>
            <sphereGeometry args={[1, 16, 8]} />
            <meshStandardMaterial color="#2e3137" roughness={0.73} />
          </mesh>
          <mesh position={[0.843, 0.845, 0.10]} rotation={[0, 0, 0.36]}>
            <boxGeometry args={[0.18, 0.039, 0.047]} />
            <meshStandardMaterial color="#202226" roughness={0.78} />
          </mesh>

          {WHEELS.map(({ z, radius, width, tyre, spokes }) => (
            <group key={z} position={[0.978 - width / 2, radius, z]} rotation={[0, 0, -Math.PI / 2]}>
              <mesh>
                <latheGeometry args={[tyre, 40]} />
                <meshStandardMaterial color="#1b1d20" roughness={0.92} />
              </mesh>
              <mesh position={[0, width * 0.43, 0]}>
                <cylinderGeometry args={[radius * 0.64, radius * 0.64, 0.012, 28]} />
                <meshStandardMaterial color="#34373b" metalness={0.45} roughness={0.58} />
              </mesh>
              <mesh position={[radius * 0.58, width * 0.455, radius * 0.10]} rotation={[0, -0.18, 0]}>
                <boxGeometry args={[0.042, 0.018, radius * 0.44]} />
                <meshStandardMaterial color="#b39758" metalness={0.33} roughness={0.55} />
              </mesh>
              <mesh position={[0, width / 2 + 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[radius * 0.764, radius * 0.83, 40]} />
                <meshStandardMaterial color="#9298a0" metalness={0.46} roughness={0.39} />
              </mesh>
              <mesh position={[0, width / 2 + 0.013, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <shapeGeometry args={[spokes]} />
                <meshStandardMaterial color="#555b64" metalness={0.47} roughness={0.39} />
              </mesh>
              <mesh position={[0, width / 2 + 0.015, 0]}>
                <cylinderGeometry args={[radius * 0.193, radius * 0.193, 0.03, 20]} />
                <meshStandardMaterial color="#777f89" metalness={0.35} roughness={0.49} />
              </mesh>
            </group>
          ))}

          <mesh>
            <tubeGeometry args={[TAIL_LAMP, 28, 0.017, 8, false]} />
            <meshBasicMaterial color="#ef2741" toneMapped={false} />
          </mesh>
          {[0.57, 0.75].map((x) => (
            <group key={x} position={[x, 0.29, REAR + TAIL_SWEEP * (x / BODY[0][1]) ** 2]}>
              <mesh>
                <boxGeometry args={[0.135, 0.074, 0.084]} />
                <meshStandardMaterial color="#454952" metalness={0.56} roughness={0.46} />
              </mesh>
              <mesh position={[0, 0, -0.043]}>
                <boxGeometry args={[0.107, 0.048, 0.002]} />
                <meshBasicMaterial color="#090a0c" />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}
