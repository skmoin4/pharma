"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  type InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  type Points,
  ShaderMaterial,
} from "three";
import type { Derived } from "@/lib/derived";
import type { Duct } from "@/lib/hvac";
import { ZONE_INFO } from "@/lib/program";
import { ease, scene as live, smooth } from "@/lib/sceneState";
import { useApp } from "@/lib/store";

export const SUPPLY_COLOR = "#1BA3E0";
export const RETURN_COLOR = "#FF9F6B";

const o = new Object3D();

function placeDuct(d: Duct, mesh: InstancedMesh, i: number) {
  const dx = Math.abs(d.bx - d.ax);
  const dy = Math.abs(d.by - d.ay);
  const dz = Math.abs(d.bz - d.az);
  o.position.set((d.ax + d.bx) / 2, (d.ay + d.by) / 2, (d.az + d.bz) / 2);
  o.rotation.set(0, 0, 0);
  // Runs are axis-aligned; the ends overlap a little so corners close.
  if (dy >= dx && dy >= dz) {
    const s = Math.min(d.w, d.h, 0.5);
    o.scale.set(s, dy, s);
  } else if (dx >= dz) o.scale.set(dx + d.h, d.h, d.w);
  else o.scale.set(d.w, d.h, dz + d.h);
  o.updateMatrix();
  mesh.setMatrixAt(i, o.matrix);
}

/**
 * The generated HVAC: air handling units on the service floor, supply (blue) and return (warm)
 * ducts, a terminal in every ceiling, risers in the classified rooms, and the air itself falling
 * from the terminal filters. Builds up as the design run advances.
 */
export function HvacLayer({ derived }: { derived: Derived }) {
  const mode = useApp((s) => s.mode);
  const tool = useApp((s) => s.tool);
  const view = useApp((s) => s.hvacView);
  const hvacRun = useApp((s) => s.hvacRun);
  const diagram = mode === "tools" && tool === "diagram";
  const diagramRun = useApp((s) => Boolean(s.toolRun.diagram));
  const active = mode === "hvac" || diagram;
  const running = mode === "hvac" ? hvacRun : diagramRun;
  const design = derived.hvac;

  const supply = useMemo(() => design.ducts.filter((d) => d.kind === "supply"), [design]);
  const ret = useMemo(() => design.ducts.filter((d) => d.kind === "return"), [design]);
  const supplyRef = useRef<InstancedMesh>(null);
  const returnRef = useRef<InstancedMesh>(null);
  const waterRef = useRef<InstancedMesh>(null);
  const terminalRef = useRef<InstancedMesh>(null);
  const riserRef = useRef<InstancedMesh>(null);
  const ahuRef = useRef<InstancedMesh>(null);
  const air = useRef<Points>(null);
  const progress = useRef(0);
  const level = useRef(0);

  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const mats = useMemo(
    () => ({
      supply: new MeshStandardMaterial({ color: "#2aa9e6", roughness: 0.5, metalness: 0.2, emissive: SUPPLY_COLOR, emissiveIntensity: 0.12, transparent: true }),
      ret: new MeshStandardMaterial({ color: RETURN_COLOR, roughness: 0.5, metalness: 0.2, emissive: RETURN_COLOR, emissiveIntensity: 0.1, transparent: true }),
      water: new MeshStandardMaterial({ roughness: 0.35, metalness: 0.5, emissive: "#0b5a82", emissiveIntensity: 0.5, transparent: true }),
      terminal: new MeshStandardMaterial({ color: "#eaf6ff", roughness: 0.3, emissive: "#bfe9ff", emissiveIntensity: 1.5, transparent: true }),
      ahu: new MeshStandardMaterial({ roughness: 0.5, metalness: 0.4, transparent: true }),
    }),
    [],
  );

  useLayoutEffect(() => {
    supply.forEach((d, i) => supplyRef.current && placeDuct(d, supplyRef.current, i));
    ret.forEach((d, i) => returnRef.current && placeDuct(d, returnRef.current, i));
    const w = waterRef.current;
    if (w) {
      const c = new Color();
      design.water.forEach((d, i) => {
        placeDuct(d, w, i);
        w.setColorAt(i, c.set(d.kind === "supply" ? "#6FE3FF" : "#2f8fc4"));
      });
      w.instanceMatrix.needsUpdate = true;
      if (w.instanceColor) w.instanceColor.needsUpdate = true;
      w.computeBoundingSphere();
    }
    const t = terminalRef.current;
    if (t) {
      design.terminals.forEach((term, i) => {
        o.position.set(term.x, term.y - 0.02, term.z);
        o.rotation.set(0, 0, 0);
        if (term.hepa) o.scale.set(1.22, 0.16, 0.61);
        else o.scale.set(0.6, 0.1, 0.6);
        o.updateMatrix();
        t.setMatrixAt(i, o.matrix);
      });
      t.instanceMatrix.needsUpdate = true;
    }
    const r = riserRef.current;
    if (r) {
      design.risers.forEach((riser, i) => {
        o.position.set(riser.x, riser.top / 2 + 0.15, riser.z);
        o.rotation.set(0, 0, 0);
        o.scale.set(0.34, riser.top - 0.3, 0.34);
        o.updateMatrix();
        r.setMatrixAt(i, o.matrix);
      });
      r.instanceMatrix.needsUpdate = true;
    }
    const a = ahuRef.current;
    if (a) {
      const c = new Color();
      design.ahus.forEach((ahu, i) => {
        o.position.set(ahu.x, ahu.y + 1.45, ahu.z - 3.2);
        o.rotation.set(0, 0, 0);
        o.scale.set(Math.min(11, 5 + ahu.flow / 12000), 2.7, 3);
        o.updateMatrix();
        a.setMatrixAt(i, o.matrix);
        a.setColorAt(i, c.set(ZONE_INFO[ahu.zone].color).lerp(new Color("#dfe7ec"), 0.55));
      });
      a.instanceMatrix.needsUpdate = true;
      if (a.instanceColor) a.instanceColor.needsUpdate = true;
    }
    for (const m of [supplyRef.current, returnRef.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [design, supply, ret]);

  // Air under the terminal filters: a few motes per filter, falling to the floor.
  const airGeo = useMemo(() => {
    const filters = design.terminals.filter((t) => t.hepa);
    const per = 5;
    const pos = new Float32Array(filters.length * per * 3);
    const seed = new Float32Array(filters.length * per * 2);
    filters.forEach((t, i) => {
      for (let k = 0; k < per; k++) {
        const n = i * per + k;
        const a = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1;
        const b = Math.abs(Math.sin(n * 78.233) * 12543.123) % 1;
        pos.set([t.x + (a - 0.5) * 1.1, t.y, t.z + (b - 0.5) * 0.55], n * 3);
        seed.set([a, t.y], n * 2);
      }
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("seed", new BufferAttribute(seed, 2));
    return g;
  }, [design]);
  const airMat = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        uniforms: { time: { value: 0 }, opacity: { value: 0 }, size: { value: 1 } },
        vertexShader: /* glsl */ `
          attribute vec2 seed;
          uniform float time;
          uniform float size;
          varying float vFade;
          void main() {
            float t = fract(time * 0.42 + seed.x * 7.0);
            vec3 p = position;
            p.y = seed.y - t * (seed.y - 0.15);
            vFade = sin(t * 3.14159);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            gl_PointSize = size * 46.0 / -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `
          uniform float opacity;
          varying float vFade;
          void main() {
            float d = length(gl_PointCoord - 0.5);
            float a = smoothstep(0.5, 0.05, d) * vFade * opacity;
            gl_FragColor = vec4(0.62, 0.9, 1.0, a);
          }`,
      }),
    [],
  );

  useFrame((state, dt) => {
    level.current = ease(level.current, active ? 1 : 0, 4, dt);
    // The run takes about seven seconds; leaving the view rewinds it.
    if (active && running) progress.current = Math.min(1, progress.current + dt / 7);
    else if (!running) progress.current = ease(progress.current, 0, 5, dt);
    live.hvac = progress.current;
    const k = level.current * live.open;
    const p = smooth(0, 1, progress.current);
    const zones = mode === "hvac" && view === "zones";
    const showSupply = diagram || view === "supply" || view === "zones";
    const showReturn = diagram || view === "return" || zones;

    const set = (mesh: InstancedMesh | null, total: number, on: boolean, mat: MeshStandardMaterial, dim = 1) => {
      if (!mesh) return;
      mesh.count = Math.floor(total * p);
      mesh.visible = k > 0.02 && mesh.count > 0;
      mat.opacity = ease(mat.opacity, on ? k * dim : k * 0.07, 6, dt);
    };
    set(supplyRef.current, supply.length, showSupply, mats.supply, zones ? 0.5 : 1);
    set(returnRef.current, ret.length, showReturn, mats.ret, zones ? 0.5 : 1);
    set(terminalRef.current, design.terminals.length, showSupply && !zones, mats.terminal);
    set(waterRef.current, design.water.length, mode === "hvac" && (view === "water" || zones), mats.water);
    if (riserRef.current) {
      riserRef.current.count = Math.floor(design.risers.length * p);
      riserRef.current.visible = k > 0.02 && riserRef.current.count > 0;
    }
    if (ahuRef.current) {
      ahuRef.current.visible = k > 0.02 && (progress.current > 0.01 || zones);
      mats.ahu.opacity = k;
    }
    mats.supply.emissiveIntensity = 0.08 + 0.22 * live.night;
    mats.ret.emissiveIntensity = 0.08 + 0.2 * live.night;
    mats.supply.depthWrite = mats.supply.opacity > 0.9;
    mats.ret.depthWrite = mats.ret.opacity > 0.9;
    if (air.current) {
      const on = k * smooth(0.85, 1, progress.current) * (showSupply && !zones ? 1 : 0);
      air.current.visible = on > 0.02;
      airMat.uniforms.opacity.value = on * 0.9;
      airMat.uniforms.time.value = live.time;
      airMat.uniforms.size.value = state.size.height / 900;
    }
  });

  return (
    <>
      <instancedMesh ref={supplyRef} args={[box, mats.supply, supply.length]} visible={false} renderOrder={6} />
      <instancedMesh ref={returnRef} args={[box, mats.ret, ret.length]} visible={false} renderOrder={6} />
      <instancedMesh ref={waterRef} args={[box, mats.water, design.water.length]} visible={false} frustumCulled={false} />
      <instancedMesh ref={terminalRef} args={[box, mats.terminal, design.terminals.length]} visible={false} frustumCulled={false} />
      <instancedMesh ref={riserRef} args={[box, mats.ret, design.risers.length]} visible={false} frustumCulled={false} />
      <instancedMesh ref={ahuRef} args={[box, mats.ahu, design.ahus.length]} visible={false} frustumCulled={false} castShadow />
      <points ref={air} geometry={airGeo} material={airMat} visible={false} frustumCulled={false} renderOrder={10} />
    </>
  );
}
