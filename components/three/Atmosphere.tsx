"use client";

import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BackSide,
  Color,
  type DirectionalLight,
  Fog,
  type HemisphereLight,
  type AmbientLight,
  ShaderMaterial,
} from "three";
import { ease, scene as live } from "@/lib/sceneState";
import { useApp } from "@/lib/store";

/** Looks: [day, night]. */
const LOOK = {
  zenith: [new Color("#7fb1dc"), new Color("#030a11")],
  horizon: [new Color("#e3edf3"), new Color("#0a2231")],
  ground: [new Color("#c3ccd1"), new Color("#07121a")],
  line: [new Color("#aab6bd"), new Color("#124058")],
  sun: [new Color("#fff1dc"), new Color("#b9cdff")],
  hemiSky: [new Color("#dcecf8"), new Color("#7ea9cd")],
  hemiGround: [new Color("#8f989c"), new Color("#101f2a")],
} as const;

const mix = (pair: readonly [Color, Color], night: number, out: Color) => out.copy(pair[0]).lerp(pair[1], night);

/** Sky dome, fog, sun or moon, fill light and the blueprint ground. Eases between day and night. */
export function Atmosphere({ shadowSize }: { shadowSize: number }) {
  const night = useApp((s) => s.night);
  const sun = useRef<DirectionalLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const work = useRef<AmbientLight>(null);

  const sky = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { zenith: { value: new Color() }, horizon: { value: new Color() }, glow: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 zenith;
          uniform vec3 horizon;
          uniform float glow;
          varying vec3 vDir;
          float hash(vec3 p) {
            return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453);
          }
          void main() {
            float h = clamp(vDir.y, 0.0, 1.0);
            vec3 c = mix(horizon, zenith, pow(h, 0.55));
            // A faint band of city light on the night horizon.
            c += vec3(0.02, 0.09, 0.14) * glow * exp(-h * 9.0);
            // Stars: sparse cells on a fine grid of directions, well above the horizon.
            vec3 cell = floor(normalize(vDir) * 240.0);
            float star = step(0.9972, hash(cell)) * smoothstep(0.06, 0.3, h);
            c += vec3(0.75, 0.86, 1.0) * star * glow * (0.35 + 0.65 * hash(cell + 7.0));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );

  const ground = useMemo(
    () =>
      new ShaderMaterial({
        fog: false,
        uniforms: {
          base: { value: new Color() },
          line: { value: new Color() },
          far: { value: new Color() },
          grid: { value: 1 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorld;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vWorld = w.xyz;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 base;
          uniform vec3 line;
          uniform vec3 far;
          uniform float grid;
          varying vec3 vWorld;
          float lines(vec2 p, float size) {
            vec2 g = abs(fract(p / size - 0.5) - 0.5) / fwidth(p / size);
            return 1.0 - min(min(g.x, g.y), 1.0);
          }
          void main() {
            float d = length(vWorld.xz);
            float fine = lines(vWorld.xz, 10.0) * (1.0 - smoothstep(180.0, 520.0, d));
            float coarse = lines(vWorld.xz, 50.0) * (1.0 - smoothstep(500.0, 1300.0, d));
            vec3 c = mix(base, line, clamp(fine * 0.45 + coarse * 0.8, 0.0, 1.0) * grid);
            c = mix(c, far, smoothstep(520.0, 1700.0, d));
            gl_FragColor = vec4(c, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );

  const fog = useMemo(() => new Fog("#0a2231", 700, 2300), []);

  useFrame((_, dt) => {
    live.night = ease(live.night, night ? 1 : 0, 2.4, dt);
    const n = live.night;
    mix(LOOK.zenith, n, sky.uniforms.zenith.value as Color);
    mix(LOOK.horizon, n, sky.uniforms.horizon.value as Color);
    sky.uniforms.glow.value = n;
    mix(LOOK.ground, n, ground.uniforms.base.value as Color);
    mix(LOOK.line, n, ground.uniforms.line.value as Color);
    (ground.uniforms.far.value as Color).copy(sky.uniforms.horizon.value as Color);
    ground.uniforms.grid.value = 0.35 + 0.65 * n;
    fog.color.copy(sky.uniforms.horizon.value as Color);
    if (sun.current) {
      mix(LOOK.sun, n, sun.current.color);
      sun.current.intensity = 3.1 - 0.75 * n;
      // Shadows follow the block when it is open, the campus otherwise.
      const cam = sun.current.shadow.camera;
      const wide = live.open < 0.5;
      const half = wide ? 330 : 120;
      if (cam.right !== half) {
        cam.left = -half;
        cam.right = half;
        cam.top = wide ? 300 : 80;
        cam.bottom = wide ? -300 : -80;
        cam.updateProjectionMatrix();
      }
    }
    if (hemi.current) {
      mix(LOOK.hemiSky, n, hemi.current.color);
      mix(LOOK.hemiGround, n, hemi.current.groundColor);
      hemi.current.intensity = 1.25 - 0.1 * n;
    }
    // A work light inside the opened block, so the plan reads at night.
    if (work.current) work.current.intensity = live.open * n * 0.85 * (1 - live.inside) + live.inside * 0.42;
  });

  return (
    <>
      <primitive object={fog} attach="fog" />
      <mesh material={sky} scale={2600} frustumCulled={false} renderOrder={-10}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <mesh material={ground} rotation-x={-Math.PI / 2} position-y={-0.82} receiveShadow={false}>
        <planeGeometry args={[6000, 6000]} />
      </mesh>
      <hemisphereLight ref={hemi} />
      <ambientLight ref={work} color="#cfe6ff" intensity={0} />
      <directionalLight
        ref={sun}
        position={[190, 215, 150]}
        castShadow
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.0006}
        shadow-normalBias={0.35}
        shadow-camera-near={10}
        shadow-camera-far={900}
      />
    </>
  );
}
