"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { boxSpokes, curve, loft, sectionAt, wheelArchHeight, type Point, type Section } from "./carGeometry";

// C8 Stingray coupe: 4.63 m long, 1.93 m wide, 1.23 m tall, 2.72 m wheelbase.
const NOSE = 2.315;
const TAIL = -2.315;
const BODY: Section[] = [
  [TAIL, 0.878, 0.69, 0.76], [-2.18, 0.925, 0.75, 0.81],
  [-1.87, 0.951, 0.80, 0.86], [-1.38, 0.967, 0.85, 0.88],
  [-0.95, 0.947, 0.82, 0.86], [-0.53, 0.887, 0.75, 0.82],
  [-0.10, 0.825, 0.72, 0.81], [0.37, 0.831, 0.71, 0.81],
  [0.80, 0.885, 0.74, 0.80], [1.32, 0.941, 0.80, 0.76],
  [1.62, 0.932, 0.77, 0.69], [1.95, 0.901, 0.67, 0.60],
  [2.16, 0.865, 0.57, 0.55], [NOSE, 0.796, 0.48, 0.51],
];
const CABIN: Section[] = [
  [-1.76, 0.54, 0.83, 0.86], [-1.43, 0.61, 0.835, 0.96],
  [-1.13, 0.65, 0.826, 1.052], [-0.83, 0.666, 0.807, 1.134],
  [-0.49, 0.681, 0.778, 1.207], [-0.19, 0.684, 0.767, 1.222],
  [0.11, 0.679, 0.761, 1.200], [0.34, 0.661, 0.757, 1.134],
  [0.62, 0.628, 0.76, 0.969], [0.91, 0.591, 0.758, 0.804],
];
const AXLES = [
  { z: -1.392, radius: 0.363, width: 0.30 },
  { z: 1.330, radius: 0.338, width: 0.245 },
];
const PAINT = ["#d61a23", "#df1d26", "#dd1a20", "#dc1921", "#c3171d", "#ac1119", "#971018", "#700e17", "#3b1019"];
const GLASS = ["#374759", "#344457", "#29394d", "#1a273b", "#141d27"];
const ROOF = ["#d01d24", "#d01a22", "#c61922", "#8d151c", "#621018"];

function bodyProfile([z, width, shoulder, crown]: Section): Point[] {
  const arch = wheelArchHeight(z, AXLES);
  const belt = Math.max(shoulder, arch + 0.045);
  const sweep = 0.240 * THREE.MathUtils.smoothstep(z, 1.60, NOSE);
  const tail = 0.092 * (1 - THREE.MathUtils.smoothstep(z, TAIL, -1.93));
  const cross = [[0, crown], [0.38, crown - 0.027], [0.72, Math.max(crown - 0.022, belt + 0.016)],
    [0.91, belt + 0.009], [1, THREE.MathUtils.lerp(arch, belt, 0.85)],
    [0.976, THREE.MathUtils.lerp(arch, belt, 0.58)], [0.914, THREE.MathUtils.lerp(arch, belt, 0.25)],
    [0.959, arch], [0, 0.16]];
  return cross.map(([x, y]) => [x * width, y, z + (tail - sweep) * x * x]);
}

function glassProfile([z, width, shoulder, crown]: Section): Point[] {
  const height = crown - shoulder;
  return [[0, crown, z], [width * 0.61, crown - 0.025 * height, z],
    [width * 0.82, crown - 0.14 * height, z], [width, shoulder, z], [0, shoulder - 0.055, z]];
}

type Outline = [u: number, v: number][];
type Surface = (u: number, v: number) => Point;
function projectedPanel(outline: Outline, project: Surface, divisions = 2) {
  const vertices: number[] = [];
  function triangle(a: Outline[number], b: Outline[number], c: Outline[number], depth: number) {
    if (!depth) {
      vertices.push(...project(...a), ...project(...b), ...project(...c));
      return;
    }
    const midpoint = ([x, y]: Outline[number], [u, v]: Outline[number]): Outline[number] => [(x + u) / 2, (y + v) / 2];
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    triangle(a, ab, ca, depth - 1);
    triangle(ab, b, bc, depth - 1);
    triangle(ca, bc, c, depth - 1);
    triangle(ab, bc, ca, depth - 1);
  }
  const faces = THREE.ShapeUtils.triangulateShape(outline.map(([x, y]) => new THREE.Vector2(x, y)), []);
  for (const [a, b, c] of faces) triangle(outline[a], outline[b], outline[c], divisions);
  return new Float32Array(vertices);
}

function sample(profile: Point[], value: number, axis: 0 | 1): Point {
  for (let i = 1; i < profile.length; i++) {
    const a = profile[i - 1], b = profile[i];
    if ((value - a[axis]) * (value - b[axis]) <= 0 && a[axis] !== b[axis]) {
      const t = (value - a[axis]) / (b[axis] - a[axis]);
      return [THREE.MathUtils.lerp(a[0], b[0], t), THREE.MathUtils.lerp(a[1], b[1], t), THREE.MathUtils.lerp(a[2], b[2], t)];
    }
  }
  return [...profile.reduce((a, b) => Math.abs(a[axis] - value) < Math.abs(b[axis] - value) ? a : b)];
}

const front: Surface = (x, y) => [x, y, NOSE - 0.240 * (x / 0.796) ** 2 + 0.013];
const rear: Surface = (x, y) => [x, y, TAIL + 0.092 * (x / 0.878) ** 2 - 0.013];
function hood(x: number, z: number, offset = 0.013): Point {
  const p = sample(bodyProfile(sectionAt(BODY, z)).slice(0, 5), x, 0);
  p[1] += offset;
  return p;
}
function flank(z: number, y: number, offset = 0.011): Point {
  const p = sample(bodyProfile(sectionAt(BODY, z)).slice(3, 8), y, 1);
  p[0] += offset;
  return p;
}

const CENTER_INLET = projectedPanel([[-0.405, 0.235], [0.405, 0.235], [0.432, 0.361],
  [0.34, 0.387], [-0.34, 0.387], [-0.432, 0.361]], front);
const OUTER_INLET = projectedPanel([[0.48, 0.233], [0.704, 0.224], [0.815, 0.329], [0.827, 0.434],
  [0.68, 0.407], [0.494, 0.366]], front);
const FRONT_BLADES = [0.265, 0.304, 0.342].map((y) =>
  curve([front(-0.385, y), front(0, y - 0.007), front(0.385, y)].map(([x, y, z]): Point => [x, y, z + 0.006])));
const HEADLAMP = projectedPanel([[0.455, 2.225], [0.575, 2.246], [0.748, 2.133], [0.876, 1.836],
  [0.84, 1.858], [0.709, 2.024], [0.531, 2.135]], hood, 3);
const DRL = curve([hood(0.474, 2.207, 0.025), hood(0.576, 2.217, 0.025), hood(0.737, 2.108, 0.025),
  hood(0.809, 1.980, 0.026), hood(0.865, 1.864, 0.026)]);
const PROJECTORS = [hood(0.614, 2.150, 0.029), hood(0.671, 2.105, 0.029)];
const HOOD_CREASE = curve([hood(0.272, 2.201, 0.004), hood(0.326, 1.86, 0.005), hood(0.404, 1.43, 0.005), hood(0.47, 0.96, 0.005)]);
const SIDE_INLET = projectedPanel([[-0.86, 0.684], [-0.77, 0.797], [-0.34, 0.687], [0.065, 0.395], [-0.42, 0.313], [-0.83, 0.371]], flank, 3);
const SIDE_BLADE = curve([flank(-0.82, 0.780, 0.022), flank(-0.55, 0.732, 0.023),
  flank(-0.18, 0.512, 0.021), flank(0.065, 0.399, 0.018)]);
const DOOR = curve([flank(-0.71, 0.78), flank(-0.28, 0.735), flank(0.35, 0.697),
  flank(0.66, 0.680), flank(0.62, 0.410), flank(0.47, 0.275), flank(-0.40, 0.272)]);
const TAIL_HOUSING = projectedPanel([[0.252, 0.632], [0.324, 0.708], [0.806, 0.731],
  [0.863, 0.678], [0.785, 0.574], [0.35, 0.574]], rear);
const TAIL_LEDS = [0.29, 0.56].map((x) => curve([
  rear(x, 0.627), rear(x + 0.063, 0.683), rear(x + 0.204, 0.688),
  rear(x + 0.250, 0.660), rear(x + 0.206, 0.610), rear(x + 0.047, 0.609),
].map(([x, y, z]): Point => [x, y, z - 0.011])));
const REAR_DIFFUSER = projectedPanel([[-0.83, 0.213], [0.83, 0.213], [0.862, 0.369],
  [0.73, 0.431], [-0.73, 0.431], [-0.862, 0.369]], rear);
const SPOILER = curve([[-0.89, 0.798, -2.16], [-0.67, 0.856, -2.26],
  [0, 0.863, -2.293], [0.67, 0.856, -2.26], [0.89, 0.798, -2.16]]);
const SPLITTER = curve([[-0.92, 0.202, 1.973], [-0.66, 0.205, 2.167], [-0.31, 0.204, 2.29],
  [0, 0.205, 2.332], [0.31, 0.204, 2.29], [0.66, 0.205, 2.167], [0.92, 0.202, 1.973]]);
const FLAG = new THREE.Shape([[-0.047, 0.025], [-0.006, -0.02], [-0.007, -0.041], [-0.025, -0.024]]
  .map(([x, y]) => new THREE.Vector2(x, y)));

const RIMS = AXLES.map(({ radius, width }) =>
  [[0.78, -0.5], [0.89, -0.5], [0.98, -0.41], [1, -0.27], [1, 0.27], [0.98, 0.41],
    [0.89, 0.5], [0.78, 0.5], [0.78, -0.5]].map(([r, y]) => new THREE.Vector2(r * radius, y * width)));

function Panel({ vertices, color }: { vertices: Float32Array; color: string }) {
  return (
    <mesh>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[vertices, 3]} />
      </bufferGeometry>
      <meshBasicMaterial color={color} side={THREE.DoubleSide} />
    </mesh>
  );
}

export default function Corvette() {
  const model = useMemo(() => ({
    body: loft(BODY, PAINT, bodyProfile, 0.027),
    glass: loft(CABIN, GLASS, glassProfile, 0.04),
    roof: loft(CABIN.slice(3, 8).map(([z, width, shoulder, crown], i): Section =>
      [z, width * (i === 0 || i === 4 ? 0.72 : 0.88), crown - 0.17 * (crown - shoulder), crown + 0.010]),
    ROOF, glassProfile, 0.04),
  }), []);
  const spokes = useMemo(() => AXLES.map(({ radius, width }) =>
    boxSpokes(10, [0.026, 0.019, radius * 0.61], [0, width / 2 + 0.009, radius * 0.49],
      (j) => [Math.floor(j / 2) * Math.PI / 2.5 + (j % 2 ? 0.10 : -0.10), j % 2 ? 0.15 : -0.15]),
  ), []);
  useEffect(() => () => {
    Object.values(model).forEach((geometry) => geometry.dispose());
    spokes.forEach((geometry) => geometry.dispose());
  }, [model, spokes]);

  return (
    <group>
      <mesh geometry={model.body} castShadow>
        <meshPhysicalMaterial vertexColors metalness={0.16} roughness={0.36} clearcoat={0.64} clearcoatRoughness={0.32} />
      </mesh>
      <mesh geometry={model.glass}>
        <meshPhysicalMaterial vertexColors metalness={0.08} roughness={0.31} clearcoat={0.32} specularIntensity={0.65} />
      </mesh>
      <mesh geometry={model.roof}>
        <meshPhysicalMaterial vertexColors metalness={0.16} roughness={0.36} clearcoat={0.54} />
      </mesh>
      <Panel vertices={CENTER_INLET} color="#101216" />
      <Panel vertices={REAR_DIFFUSER} color="#14161d" />
      {FRONT_BLADES.map((path, i) => <mesh key={i}><tubeGeometry args={[path, 12, 0.009, 5]} /><meshBasicMaterial color="#252932" /></mesh>)}
      <mesh>
        <tubeGeometry args={[SPLITTER, 40, 0.023, 7]} />
        <meshStandardMaterial color="#23262d" roughness={0.65} />
      </mesh>
      <mesh scale={[1, 0.66, 1]} position={[0, 0.287, 0]}>
        <tubeGeometry args={[SPOILER, 40, 0.045, 8]} />
        <meshStandardMaterial color="#262831" roughness={0.53} />
      </mesh>
      <group position={hood(0, 2.125, 0.018)} rotation={[-1.28, 0, 0]}>
        <mesh><shapeGeometry args={[FLAG]} /><meshBasicMaterial color="#dce1ea" side={THREE.DoubleSide} /></mesh>
        <mesh scale={[-1, 1, 1]}><shapeGeometry args={[FLAG]} /><meshBasicMaterial color="#4d131b" side={THREE.DoubleSide} /></mesh>
      </group>

      {[-1, 1].map((sign) => (
        <group key={sign} scale={[sign, 1, 1]}>
          <Panel vertices={OUTER_INLET} color="#14151a" />
          <Panel vertices={HEADLAMP} color="#1b2634" />
          <Panel vertices={SIDE_INLET} color="#101318" />
          <Panel vertices={TAIL_HOUSING} color="#1d1620" />
          <mesh><tubeGeometry args={[DRL, 28, 0.010, 7]} /><meshBasicMaterial color="#e2f4ff" toneMapped={false} /></mesh>
          <mesh><tubeGeometry args={[HOOD_CREASE, 24, 0.0055, 5]} /><meshStandardMaterial color="#a2141b" roughness={0.54} /></mesh>
          <mesh><tubeGeometry args={[SIDE_BLADE, 24, 0.021, 7]} /><meshStandardMaterial color="#3b414a" roughness={0.55} /></mesh>
          <mesh><tubeGeometry args={[DOOR, 32, 0.004, 5]} /><meshBasicMaterial color="#5e0d13" /></mesh>
          {PROJECTORS.map((position, i) => (
            <mesh key={i} position={position} rotation={[-0.78, 0.25, 0]}><circleGeometry args={[0.020, 12]} /><meshBasicMaterial color="#c2dbf4" /></mesh>
          ))}
          {TAIL_LEDS.map((path, i) => <mesh key={i}><tubeGeometry args={[path, 22, 0.014, 6]} /><meshBasicMaterial color="#ff2038" toneMapped={false} /></mesh>)}
          <mesh position={[0.765, 0.888, 0.49]} rotation={[0, 0, 0.24]}>
            <boxGeometry args={[0.20, 0.035, 0.052]} /><meshStandardMaterial color="#222630" roughness={0.59} />
          </mesh>
          <mesh position={[0.929, 0.916, 0.48]} scale={[0.124, 0.041, 0.071]}>
            <sphereGeometry args={[1, 16, 10]} /><meshPhysicalMaterial color="#c21820" roughness={0.42} clearcoat={0.55} />
          </mesh>
          {[0.61, 0.755].map((x) => (
            <group key={x} position={rear(x, 0.263)}>
              <mesh><boxGeometry args={[0.122, 0.078, 0.059]} /><meshStandardMaterial color="#8f979d" metalness={0.60} roughness={0.47} /></mesh>
              <mesh position={[0, 0, -0.030]}><planeGeometry args={[0.097, 0.056]} /><meshBasicMaterial color="#11131a" side={THREE.DoubleSide} /></mesh>
            </group>
          ))}
          {AXLES.map(({ z, radius, width }, i) => (
            <group key={z} position={[0.957 - width / 2, radius, z]} rotation={[0, 0, -Math.PI / 2]}>
              <mesh><latheGeometry args={[RIMS[i], 32]} /><meshStandardMaterial color="#191c22" roughness={0.93} /></mesh>
              <mesh position={[0, width * 0.44, 0]}><cylinderGeometry args={[radius * 0.68, radius * 0.68, 0.016, 24]} />
                <meshStandardMaterial color="#434751" metalness={0.46} roughness={0.58} /></mesh>
              <mesh position={[0, width / 2 + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <ringGeometry args={[radius * 0.758, radius * 0.824, 32]} /><meshStandardMaterial color="#89939e" metalness={0.57} roughness={0.41} />
              </mesh>
              <mesh geometry={spokes[i]}><meshStandardMaterial color="#a9b3bf" metalness={0.56} roughness={0.36} /></mesh>
              <mesh position={[0, width / 2 + 0.012, 0]}><cylinderGeometry args={[radius * 0.20, radius * 0.20, 0.026, 16]} />
                <meshStandardMaterial color="#666d79" metalness={0.42} roughness={0.50} /></mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}
