import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Each section is [position along the car, half-width, shoulder height, crown height].
export type Section = readonly [z: number, width: number, shoulder: number, crown: number];
export type Point = [x: number, y: number, z: number];

export function interpolateSection(a: Section, b: Section, t: number): Section {
  const lerp = (k: 0 | 1 | 2 | 3) => THREE.MathUtils.lerp(a[k], b[k], t);
  return [lerp(0), lerp(1), lerp(2), lerp(3)];
}

export function sectionAt(sections: readonly Section[], z: number): Section {
  if (z <= sections[0][0]) return sections[0];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1];
    const b = sections[i];
    if (z <= b[0]) return interpolateSection(a, b, (z - a[0]) / (b[0] - a[0]));
  }
  return sections[sections.length - 1];
}

export function wheelArchHeight(z: number, axles: readonly { z: number; radius: number }[]) {
  let sill = 0.22;
  for (const { z: hubZ, radius } of axles) {
    const clearance = radius + 0.045;
    const offset = z - hubZ;
    if (Math.abs(offset) < clearance) {
      sill = Math.max(sill, radius + Math.sqrt(clearance ** 2 - offset ** 2));
    }
  }
  return sill;
}

/** Match mirrored half-profiles along the length of the car and cap both ends. */
export function loft(
  sections: readonly Section[],
  palette: readonly string[],
  profile: (section: Section) => readonly Point[],
  maxStep = Infinity,
) {
  const positions: number[] = [];
  const indices: number[] = [];
  const colors: number[] = [];
  const paint = palette.map((color) => new THREE.Color(color));
  const ringSize = (paint.length - 1) * 2;

  function addVertex(point: Point, color: THREE.Color) {
    positions.push(...point);
    colors.push(color.r, color.g, color.b);
  }

  function addRing(section: Section) {
    const side = profile(section);
    const ringStart = positions.length / 3;
    side.forEach((point, i) => addVertex(point, paint[i]));
    for (let i = side.length - 2; i > 0; i--) {
      const [x, y, z] = side[i];
      addVertex([-x, y, z], paint[i]);
    }

    if (ringStart === 0) return;
    const previous = ringStart - ringSize;
    for (let i = 0; i < ringSize; i++) {
      const j = (i + 1) % ringSize;
      indices.push(previous + i, ringStart + i, previous + j, previous + j, ringStart + i, ringStart + j);
    }
  }

  addRing(sections[0]);
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1];
    const b = sections[i];
    const steps = Math.max(1, Math.ceil((b[0] - a[0]) / maxStep));
    for (let j = 1; j <= steps; j++) addRing(interpolateSection(a, b, j / steps));
  }

  const lastRing = positions.length / 3 - ringSize;
  for (const rear of [true, false]) {
    const source = rear ? 0 : lastRing;
    const start = positions.length / 3;
    for (let i = 0; i < ringSize; i++) {
      const at = (source + i) * 3;
      positions.push(positions[at], positions[at + 1], positions[at + 2]);
      colors.push(colors[at], colors[at + 1], colors[at + 2]);
    }
    for (let i = 1; i < ringSize - 1; i++) {
      indices.push(start, start + (rear ? i : i + 1), start + (rear ? i + 1 : i));
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function curve(points: readonly Point[], closed = false) {
  return new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)), closed);
}

function mergeParts(parts: THREE.BufferGeometry[]) {
  const combined = mergeGeometries(parts);
  parts.forEach((geometry) => geometry.dispose());
  if (!combined) throw new Error("Cannot batch incompatible car geometry");
  return combined;
}

export function tubeBatch(paths: readonly THREE.Curve<THREE.Vector3>[], segments: number, radius: number, sides: number) {
  return mergeParts(paths.map((path) => new THREE.TubeGeometry(path, segments, radius, sides)));
}

/** Bake the wheel's repeated same-material spokes into one draw call. */
export function boxSpokes(
  count: number,
  size: Point,
  offset: Point,
  angles: (index: number) => [rotation: number, cant: number],
) {
  const parts = Array.from({ length: count }, (_, index) => {
    const [rotation, cant] = angles(index);
    return new THREE.BoxGeometry(...size).rotateY(cant).translate(...offset).rotateY(rotation);
  });
  return mergeParts(parts);
}
