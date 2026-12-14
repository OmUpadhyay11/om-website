"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

// A small studio-light map gives the clearcoat and glass soft highlights at
// any viewing angle. Bake it once instead of rendering another camera pass.
function makeStudioMap(renderer: THREE.WebGLRenderer) {
  const width = 256;
  const height = 128;
  const pixels = new Uint16Array(width * height * 4);
  const panels = [
    { yaw: -1.02, pitch: 0.94, width: 0.68, height: 0.14, brightness: 3.1 },
    { yaw: 1.34, pitch: 1.1, width: 0.8, height: 0.16, brightness: 2.4 },
    { yaw: 2.9, pitch: 0.36, width: 0.66, height: 0.07, brightness: 1.6 },
  ];

  for (let y = 0; y < height; y++) {
    const pitch = ((y + 0.5) / height - 0.5) * Math.PI;
    for (let x = 0; x < width; x++) {
      const yaw = ((x + 0.5) / width - 0.5) * Math.PI * 2;
      const bounce = 0.025 + 0.12 * Math.exp(-((pitch + 0.02) ** 2) / 0.12);
      let light = 0;
      for (const panel of panels) {
        const angle = THREE.MathUtils.euclideanModulo(yaw - panel.yaw + Math.PI, Math.PI * 2) - Math.PI;
        const horizontal = 1 - THREE.MathUtils.smoothstep(Math.abs(angle), panel.width * 0.55, panel.width);
        const vertical = 1 - THREE.MathUtils.smoothstep(Math.abs(pitch - panel.pitch), panel.height * 0.35, panel.height);
        light += horizontal * vertical * panel.brightness;
      }

      const i = (y * width + x) * 4;
      pixels[i] = THREE.DataUtils.toHalfFloat(bounce * 0.82 + light * 0.88);
      pixels[i + 1] = THREE.DataUtils.toHalfFloat(bounce * 0.58 + light * 0.8);
      pixels[i + 2] = THREE.DataUtils.toHalfFloat(bounce * 1.32 + light);
      pixels[i + 3] = THREE.DataUtils.toHalfFloat(1);
    }
  }

  const source = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.HalfFloatType);
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.minFilter = source.magFilter = THREE.LinearFilter;
  source.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromEquirectangular(source);
  generator.dispose();
  source.dispose();
  return target;
}

export function ShowroomReflections({ ready, power }: { ready: boolean; power: RefObject<number> }) {
  const renderer = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const reflectionMap = useRef<THREE.Texture | null>(null);

  useEffect(() => {
    if (!ready || !(
      renderer.extensions.has("EXT_color_buffer_float") ||
      renderer.extensions.has("EXT_color_buffer_half_float")
    )) return;
    const previous = scene.environment;
    const previousIntensity = scene.environmentIntensity;
    const studio = makeStudioMap(renderer);
    reflectionMap.current = scene.environment = studio.texture;
    scene.environmentIntensity = power.current * 0.92;
    return () => {
      reflectionMap.current = null;
      scene.environment = previous;
      scene.environmentIntensity = previousIntensity;
      studio.dispose();
    };
  }, [power, ready, renderer, scene]);

  useFrame(() => {
    if (reflectionMap.current) scene.environmentIntensity = power.current * 0.92;
  });

  return null;
}

const SHADOW_VERTEX = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHADOW_FRAGMENT = `
  uniform float lift;
  varying vec2 vUv;
  void main() {
    vec2 p = abs(vUv * 2.0 - 1.0);
    float body = 1.0 - smoothstep(0.42, 0.98, length(p * vec2(0.96, 0.90)));
    float tires = 1.0 - smoothstep(0.18, 1.0, length((p - vec2(0.58, 0.49)) * vec2(4.2, 5.0)));
    gl_FragColor = vec4(0.022, 0.012, 0.036, body * (0.53 - lift * 0.19) + tires * (0.29 - lift * 0.19));
  }
`;

export function BayContactShadow({
  width, depth, car,
}: {
  width: number;
  depth: number;
  car: RefObject<THREE.Group | null>;
}) {
  const uniforms = useMemo(() => ({ lift: { value: 0 } }), []);
  const mesh = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const height = car.current?.position.y ?? 0;
    uniforms.lift.value = Math.min(1, height / 0.16);
    if (mesh.current) mesh.current.scale.setScalar(1 + height * 0.26);
  });

  return (
    <mesh ref={mesh} position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[width, depth]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={SHADOW_VERTEX}
        fragmentShader={SHADOW_FRAGMENT}
      />
    </mesh>
  );
}
