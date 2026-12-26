"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, BufferAttribute, BufferGeometry, CapsuleGeometry, Color, DoubleSide, type InstancedMesh, MeshBasicMaterial, Object3D, ShaderMaterial, SphereGeometry } from "three";
import type { Derived } from "@/lib/derived";
import { pointAt, type BuiltRoute } from "@/lib/routes";
import { ease, scene as live } from "@/lib/sceneState";
import { useApp } from "@/lib/store";

const WIDTH = 0.95;
const TOKENS = 7;

/** A flat ribbon along the route: u = metres along it, v = across (-1..1). */
function ribbon(route: BuiltRoute): BufferGeometry {
  const n = route.points.length / 2;
  const pos = new Float32Array(n * 6);
  const uv = new Float32Array(n * 4);
  const idx: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = route.points[i * 2];
    const z = route.points[i * 2 + 1];
    const px = route.points[Math.max(0, i - 1) * 2];
    const pz = route.points[Math.max(0, i - 1) * 2 + 1];
    const nx = route.points[Math.min(n - 1, i + 1) * 2];
    const nz = route.points[Math.min(n - 1, i + 1) * 2 + 1];
    // Mitre: the average of the two segment normals, stretched so the width holds through a turn.
    let ax = x - px, az = z - pz, bx = nx - x, bz = nz - z;
    const al = Math.hypot(ax, az) || 1, bl = Math.hypot(bx, bz) || 1;
    ax /= al; az /= al; bx /= bl; bz /= bl;
    if (i === 0) { ax = bx; az = bz; }
    if (i === n - 1) { bx = ax; bz = az; }
    let mx = -(az + bz), mz = ax + bx;
    const ml = Math.hypot(mx, mz) || 1;
    mx /= ml; mz /= ml;
    const stretch = Math.min(2.2, 1 / Math.max(0.35, mx * -az + mz * ax));
    const w = (WIDTH / 2) * stretch;
    pos.set([x + mx * w, 0, z + mz * w, x - mx * w, 0, z - mz * w], i * 6);
    uv.set([route.at[i], 1, route.at[i], -1], i * 4);
    if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(pos, 3));
  g.setAttribute("uv", new BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/**
 * People, material, product and waste routes: a ribbon of moving chevrons along the walkable
 * path through the real doors, with tokens travelling it.
 */
export function FlowLayer({ derived }: { derived: Derived }) {
  const active = useApp((s) => s.mode === "flows");
  const id = useApp((s) => s.route);
  const route = useMemo(() => derived.routes.find((r) => r.id === id) ?? derived.routes[0], [derived, id]);
  const geometry = useMemo(() => ribbon(route), [route]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const tokens = useRef<InstancedMesh>(null);
  const level = useRef(0);

  const material = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthTest: false,
        side: DoubleSide,
        uniforms: { color: { value: new Color() }, time: { value: 0 }, opacity: { value: 0 }, head: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform vec3 color;
          uniform float time;
          uniform float opacity;
          uniform float head;
          varying vec2 vUv;
          void main() {
            // Chevrons marching along the route.
            float p = fract((vUv.x - abs(vUv.y) * 0.55) * 0.42 - time * 0.9);
            float chevron = smoothstep(0.0, 0.08, p) * (1.0 - smoothstep(0.5, 0.62, p));
            float edge = 1.0 - smoothstep(0.72, 1.0, abs(vUv.y));
            float a = (0.3 + 0.7 * chevron) * edge;
            // The route draws itself in from its start.
            a *= 1.0 - smoothstep(head - 2.0, head, vUv.x);
            gl_FragColor = vec4(color * (1.0 + 1.6 * chevron), a * opacity);
          }`,
      }),
    [],
  );
  // What travels the route: people, pallets, the batch, waste bins.
  const tokenGeo = useMemo(() => {
    if (id === "people") return new CapsuleGeometry(0.26, 0.95, 4, 12).translate(0, 0.25, 0);
    if (id === "material") return new BoxGeometry(0.95, 0.8, 0.95);
    if (id === "waste") return new BoxGeometry(0.6, 0.75, 0.6);
    return new SphereGeometry(0.42, 16, 12);
  }, [id]);
  useEffect(() => () => tokenGeo.dispose(), [tokenGeo]);
  const tokenMat = useMemo(() => new MeshBasicMaterial({ transparent: true, opacity: 0 }), []);

  // Each route draws itself in again when it is picked.
  const head = useRef(0);
  useEffect(() => {
    head.current = 0;
  }, [route]);

  const o = useMemo(() => new Object3D(), []);
  const p = useMemo<[number, number]>(() => [0, 0], []);
  useFrame((_, dt) => {
    level.current = ease(level.current, active ? 1 : 0, 4, dt);
    const k = level.current * live.open;
    if (active) head.current = Math.min(route.length + 3, head.current + dt * Math.max(26, route.length / 3.2));
    material.uniforms.time.value = live.time;
    material.uniforms.opacity.value = k;
    material.uniforms.head.value = head.current;
    (material.uniforms.color.value as Color).set(route.color);
    tokenMat.opacity = k;
    tokenMat.color.set(route.color).multiplyScalar(id === "product" ? 2.2 : 1.5);
    const mesh = tokens.current;
    if (!mesh) return;
    mesh.visible = k > 0.02 && route.length > 1;
    for (let i = 0; i < TOKENS; i++) {
      const d = (live.time * 3.4 + (i * route.length) / TOKENS) % Math.max(1, route.length);
      pointAt(route, d, p);
      o.position.set(p[0], 0.75, p[1]);
      o.scale.setScalar(d < head.current ? 1 : 0.001);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <mesh geometry={geometry} material={material} position-y={0.16} renderOrder={7} frustumCulled={false} visible={active} />
      <instancedMesh key={id} ref={tokens} args={[tokenGeo, tokenMat, TOKENS]} frustumCulled={false} renderOrder={9} />
    </>
  );
}
