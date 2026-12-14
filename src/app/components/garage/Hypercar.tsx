"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { boxSpokes, curve, loft, wheelArchHeight, type Point, type Section } from "./carGeometry";

const BODY: Section[] = [
  [-2.32, 0.88, 0.56, 0.70],
  [-2.13, 1.06, 0.71, 0.83],
  [-1.64, 1.19, 0.94, 0.98],
  [-1.31, 1.19, 0.96, 0.99],
  [-0.84, 1.11, 0.82, 0.94],
  [-0.25, 1.01, 0.68, 0.90],
  [0.40, 1.00, 0.68, 0.87],
  [0.90, 1.08, 0.82, 0.86],
  [1.37, 1.16, 0.88, 0.87],
  [1.62, 1.15, 0.84, 0.83],
  [1.94, 1.08, 0.69, 0.73],
  [2.22, 0.95, 0.57, 0.64],
  [2.38, 0.74, 0.49, 0.55],
];

const CANOPY: Section[] = [
  [-1.29, 0.56, 0.90, 0.97],
  [-1.01, 0.65, 0.91, 1.12],
  [-0.66, 0.69, 0.90, 1.32],
  [-0.32, 0.70, 0.88, 1.42],
  [0.01, 0.66, 0.86, 1.43],
  [0.35, 0.60, 0.84, 1.34],
  [0.68, 0.54, 0.82, 1.11],
  [0.99, 0.49, 0.81, 0.86],
];

const WHEELS = [
  { z: -1.40, radius: 0.42, width: 0.32 },
  { z: 1.38, radius: 0.38, width: 0.29 },
];

const PAINT = ["#327de0", "#2c70c7", "#265da3", "#1a416f", "#0c1725", "#0b111a"];
const GLASS = ["#496c90", "#355879", "#233b52", "#182b3e"];

function bodyProfile([z, width, shoulder, crown]: Section): Point[] {
  const sill = wheelArchHeight(z, WHEELS);
  return [
    [0, crown, z],
    [0.55 * width, crown - 0.018, z],
    [0.86 * width, Math.max(crown - 0.044, sill + 0.065), z],
    [width, Math.max(shoulder, sill + 0.032), z],
    [0.98 * width, sill, z],
    [0, 0.18, z],
  ];
}

function glassProfile([z, width, shoulder, crown]: Section): Point[] {
  return [[0, crown, z], [0.60 * width, crown - 0.025, z], [width, shoulder, z], [0, shoulder - 0.09, z]];
}

const HEADLAMP = curve([[0.29, 0.565, 2.385], [0.55, 0.598, 2.325], [0.77, 0.622, 2.255], [0.98, 0.688, 2.085]]);
const INTAKE_TRIM = curve([[1.145, 0.84, -1.18], [1.112, 0.74, -0.91], [1.084, 0.53, -0.63], [1.030, 0.37, -0.29], [1.015, 0.36, 0.37]]);
const TAIL_LIGHT = curve([[-0.83, 0.55, -2.332], [-0.55, 0.57, -2.337], [0, 0.57, -2.337], [0.55, 0.57, -2.337], [0.83, 0.55, -2.332]]);
const GRILLE = new THREE.Shape();
GRILLE.moveTo(-0.15, 0.23);
GRILLE.quadraticCurveTo(-0.24, 0.24, -0.26, 0.41);
GRILLE.quadraticCurveTo(-0.28, 0.55, 0, 0.55);
GRILLE.quadraticCurveTo(0.28, 0.55, 0.26, 0.41);
GRILLE.quadraticCurveTo(0.24, 0.24, 0.15, 0.23);
GRILLE.closePath();

export default function Hypercar() {
  const body = useMemo(() => loft(BODY, PAINT, bodyProfile, 0.035), []);
  const canopy = useMemo(() => loft(CANOPY, GLASS, glassProfile), []);
  const spokes = useMemo(() => WHEELS.map(({ radius, width }) =>
    boxSpokes(5, [0.053, 0.024, radius * 0.63], [0, width * 0.5 + 0.026, radius * 0.47],
      (i) => [i * Math.PI * 2 / 5, 0.24]),
  ), []);
  useEffect(() => () => {
    body.dispose();
    canopy.dispose();
    spokes.forEach((geometry) => geometry.dispose());
  }, [body, canopy, spokes]);

  return (
    <group>
      <mesh geometry={body} castShadow>
        <meshPhysicalMaterial vertexColors metalness={0.42} roughness={0.34} clearcoat={0.9} clearcoatRoughness={0.23} />
      </mesh>
      <mesh geometry={canopy} castShadow>
        <meshPhysicalMaterial vertexColors metalness={0.18} roughness={0.22} clearcoat={1} />
      </mesh>

      <mesh position={[0, 0, 2.389]}>
        <shapeGeometry args={[GRILLE]} />
        <meshStandardMaterial color="#080c12" roughness={0.72} />
      </mesh>
      <lineLoop position={[0, 0, 2.396]}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[new Float32Array(GRILLE.getPoints(8).flatMap(({ x, y }) => [x, y, 0])), 3]} />
        </bufferGeometry>
        <lineBasicMaterial color="#8998a9" />
      </lineLoop>
      {[0.32, 0.38, 0.44].map((y) => (
        <mesh key={y} position={[0, y, 2.397]}>
          <boxGeometry args={[0.39, 0.014, 0.018]} />
          <meshStandardMaterial color="#222e3d" roughness={0.58} />
        </mesh>
      ))}
      <mesh position={[0, 0.225, 2.22]}>
        <boxGeometry args={[1.58, 0.085, 0.37]} />
        <meshStandardMaterial color="#101720" metalness={0.26} roughness={0.48} />
      </mesh>

      {[-1, 1].map((side) => (
        <group key={side} scale={[side, 1, 1]}>
          <mesh>
            <tubeGeometry args={[HEADLAMP, 20, 0.041, 8, false]} />
            <meshStandardMaterial color="#132337" roughness={0.38} />
          </mesh>
          <mesh position={[0, 0.021, 0.021]}>
            <tubeGeometry args={[HEADLAMP, 20, 0.017, 8, false]} />
            <meshBasicMaterial color="#ceeaff" toneMapped={false} />
          </mesh>
          <mesh>
            <tubeGeometry args={[INTAKE_TRIM, 24, 0.021, 8, false]} />
            <meshStandardMaterial color="#7ab6ec" metalness={0.45} roughness={0.36} />
          </mesh>
          <mesh position={[0.72, 0.97, 0.42]} scale={[0.15, 0.055, 0.105]}>
            <sphereGeometry args={[1, 12, 8]} />
            <meshStandardMaterial color="#1e5ca4" metalness={0.38} roughness={0.35} />
          </mesh>

          {WHEELS.map(({ z, radius, width }, i) => (
            <group key={z} position={[0.98, radius, z]} rotation={[0, 0, -Math.PI / 2]}>
              <mesh>
                <cylinderGeometry args={[radius, radius, width, 28]} />
                <meshStandardMaterial color="#151820" roughness={0.84} />
              </mesh>
              <mesh position={[0, width * 0.5 + 0.009, 0]}>
                <cylinderGeometry args={[radius * 0.83, radius * 0.83, 0.024, 24]} />
                <meshStandardMaterial color="#27303d" metalness={0.48} roughness={0.46} />
              </mesh>
              <mesh geometry={spokes[i]}>
                <meshStandardMaterial color="#8796ab" metalness={0.59} roughness={0.33} />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      <mesh>
        <tubeGeometry args={[TAIL_LIGHT, 20, 0.023, 8, false]} />
        <meshBasicMaterial color="#ff3144" toneMapped={false} />
      </mesh>
    </group>
  );
}
