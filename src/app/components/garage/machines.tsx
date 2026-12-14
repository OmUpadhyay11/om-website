"use client";

/**
 * Procedural low-poly machines with a CAD "shaded with edges" look.
 * Each machine is a self-contained group so it can later be swapped for a
 * real glTF/GLB model without touching the camera, labels, or navigation:
 * replace the component body with a <primitive object={gltf.scene} /> and
 * keep the same root group and approximate footprint.
 */

import { Edges } from "@react-three/drei";
import * as THREE from "three";

export const ACCENT = "#E82127";
const STEEL = "#8e959f";
const STEEL_DARK = "#565c66";
const TIRE = "#26282c";
const EDGE = "#15171b";

export type MachineProps = {
  hovered?: boolean;
  reducedMotion?: boolean;
};

/** A box/cylinder part with dark CAD-style edge lines. */
function Part({
  geometry,
  color = STEEL,
  position,
  rotation,
  scale,
  metalness = 0.7,
  roughness = 0.38,
  emissive,
  emissiveIntensity = 0,
  edgeColor = EDGE,
}: {
  geometry: React.ReactNode;
  color?: string;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  metalness?: number;
  roughness?: number;
  emissive?: string;
  emissiveIntensity?: number;
  edgeColor?: string;
}) {
  return (
    <mesh position={position} rotation={rotation} scale={scale} castShadow>
      {geometry}
      <meshStandardMaterial
        color={color}
        metalness={metalness}
        roughness={roughness}
        emissive={emissive ?? "#000000"}
        emissiveIntensity={emissiveIntensity}
      />
      <Edges color={edgeColor} threshold={20} />
    </mesh>
  );
}

function Wheel({
  position,
  radius = 0.42,
  width = 0.3,
}: {
  position: [number, number, number];
  radius?: number;
  width?: number;
}) {
  return (
    <group position={position} rotation={[0, 0, Math.PI / 2]}>
      <Part
        geometry={<cylinderGeometry args={[radius, radius, width, 18]} />}
        color={TIRE}
        metalness={0.2}
        roughness={0.85}
      />
      <Part
        geometry={<cylinderGeometry args={[radius * 0.55, radius * 0.55, width + 0.02, 12]} />}
        color={STEEL_DARK}
      />
    </group>
  );
}

function panelOutline(points: [number, number][]) {
  const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  outline.closePath();
  return outline;
}

/* Parked fighter jet: matte olive-gray skin, swept wings, twin tails. */
const JET_SKIN = "#787e6d";
const JET_PANELS = "#656d5f";
const JET_FUSELAGE = [
  [0, -2.35], [0.33, -2.35], [0.50, -1.60], [0.57, -0.60],
  [0.52, 0.33], [0.42, 1.05], [0.30, 1.59], [0.12, 2.22],
  [0.035, 2.51], [0, 2.54],
].map(([radius, z]) => new THREE.Vector2(radius, z));
const JET_WING = panelOutline([
  [0.35, 0.87], [1.93, -0.63], [1.86, -1.22], [0.43, -1.59],
]);
const JET_STABILIZER = panelOutline([
  [0.35, -1.46], [1.15, -2.06], [1.06, -2.38], [0.37, -2.26],
]);
const JET_FIN = panelOutline([
  [-2.26, 0], [-1.30, 0], [-1.74, 0.76], [-2.10, 0.76],
]);
const JET_PANEL_DEPTH = { depth: 0.09, bevelEnabled: false };

export function ParkedFighterJet() {
  return (
    <group>
      <Part
        geometry={<latheGeometry args={[JET_FUSELAGE, 10]} />}
        position={[0, 0.88, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[1, 1, 0.65]}
        color={JET_SKIN}
        metalness={0.38}
        roughness={0.61}
      />
      <Part
        geometry={<sphereGeometry args={[1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2]} />}
        position={[0, 1.07, 0.67]}
        scale={[0.35, 0.42, 0.86]}
        color="#435967"
        metalness={0.35}
        roughness={0.24}
      />

      {[-1, 1].map((side) => (
        <group key={side} scale={[side, 1, 1]}>
          <Part
            geometry={<extrudeGeometry args={[JET_WING, JET_PANEL_DEPTH]} />}
            position={[0, 0.88, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            color={JET_PANELS}
            metalness={0.32}
            roughness={0.64}
          />
          <Part
            geometry={<extrudeGeometry args={[JET_STABILIZER, JET_PANEL_DEPTH]} />}
            position={[0, 0.96, 0]}
            rotation={[Math.PI / 2, 0, 0]}
            color={JET_SKIN}
          />
          <group position={[0.36, 0.99, 0]} rotation={[0, 0, -0.24]}>
            <Part
              geometry={<extrudeGeometry args={[JET_FIN, JET_PANEL_DEPTH]} />}
              rotation={[0, -Math.PI / 2, 0]}
              color={JET_SKIN}
              metalness={0.38}
              roughness={0.61}
            />
          </group>
          <Part
            geometry={<cylinderGeometry args={[0.20, 0.23, 1.45, 10]} />}
            position={[0.34, 0.80, -1.60]}
            rotation={[Math.PI / 2, 0, 0]}
            color={JET_PANELS}
          />
          <Part
            geometry={<cylinderGeometry args={[0.19, 0.21, 0.16, 10]} />}
            position={[0.34, 0.80, -2.37]}
            rotation={[Math.PI / 2, 0, 0]}
            color={TIRE}
          />
          {/* Low-visibility paint stripes on the wing. */}
          <mesh position={[1.49, 0.884, -1.02]} rotation={[0, -0.13, 0]}>
            <boxGeometry args={[0.09, 0.008, 0.37]} />
            <meshStandardMaterial color="#b4b69d" roughness={0.8} />
          </mesh>
          <mesh position={[1.65, 0.884, -1.04]} rotation={[0, -0.13, 0]}>
            <boxGeometry args={[0.045, 0.008, 0.37]} />
            <meshStandardMaterial color="#b4b69d" roughness={0.8} />
          </mesh>
          <Part geometry={<boxGeometry args={[0.095, 0.65, 0.12]} />} position={[0.59, 0.47, -0.74]} />
          <Wheel position={[0.59, 0.18, -0.74]} radius={0.18} width={0.14} />
        </group>
      ))}
      <Part geometry={<boxGeometry args={[0.085, 0.55, 0.10]} />} position={[0, 0.40, 1.51]} />
      <Wheel position={[0, 0.135, 1.51]} radius={0.135} width={0.12} />

      <mesh position={[0, 0.016, -0.12]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.8, 5.2]} />
        <shaderMaterial
          transparent
          depthWrite={false}
          vertexShader={`
            varying vec2 vUv;
            void main() {
              vUv = uv;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `}
          fragmentShader={`
            varying vec2 vUv;
            void main() {
              float opacity = 0.46 * (1.0 - smoothstep(0.10, 1.0, length(vUv * 2.0 - 1.0)));
              gl_FragColor = vec4(0.0, 0.0, 0.0, opacity);
            }
          `}
        />
      </mesh>
    </group>
  );
}
