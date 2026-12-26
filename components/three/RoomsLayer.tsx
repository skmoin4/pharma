"use client";

import { useEffect, useMemo, useRef } from "react";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LineBasicMaterial,
  type LineSegments,
  type Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
} from "three";
import type { Derived } from "@/lib/derived";
import { NEUTRAL, paintRooms } from "@/lib/paint";
import type { Plant } from "@/lib/program";
import { ease, scene as live, smooth } from "@/lib/sceneState";
import { OPEN_MODES, useApp } from "@/lib/store";

const FLOOR_Y = 0.03;

/** How far the tool's sweep has reached a room (0 = not yet, 1 = done). */
export const sweepAt = (rank: number): number => smooth(0, 1, (live.tool * 1.12 - rank) * 9);

/**
 * The floor of every room, tinted for what is on screen. Also the hit area: hovering and
 * clicking a floor selects its room.
 */
export function RoomsLayer({ plant, derived }: { plant: Plant; derived: Derived }) {
  const mode = useApp((s) => s.mode);
  const grade = useApp((s) => s.grade);
  const check = useApp((s) => s.check);
  const route = useApp((s) => s.route);
  const hvacView = useApp((s) => s.hvacView);
  const tool = useApp((s) => s.tool);
  const room = useApp((s) => s.room);
  const journey = useApp((s) => s.journey);
  const inside = useApp((s) => s.inside);
  const open = OPEN_MODES.has(mode);
  const mesh = useRef<Mesh>(null);
  const outline = useRef<LineSegments>(null);
  const fill = useRef<Mesh>(null);

  const { geometry, vertexRoom } = useMemo(() => {
    const [ox, oz] = plant.origin;
    const res = plant.res;
    const quads = plant.rooms.reduce((n, r) => n + r.rects.length / 4, 0);
    const pos = new Float32Array(quads * 12);
    const col = new Float32Array(quads * 12);
    const nor = new Float32Array(quads * 12);
    const idx = new Uint32Array(quads * 6);
    const vertexRoom = new Uint16Array(quads * 4);
    let q = 0;
    for (const r of plant.rooms) {
      for (let n = 0; n < r.rects.length; n += 4) {
        const x0 = ox + r.rects[n] * res;
        const z0 = oz + r.rects[n + 1] * res;
        const x1 = ox + r.rects[n + 2] * res;
        const z1 = oz + r.rects[n + 3] * res;
        pos.set([x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1], q * 12);
        for (let k = 0; k < 4; k++) {
          nor[q * 12 + k * 3 + 1] = 1;
          vertexRoom[q * 4 + k] = r.i;
        }
        idx.set([q * 4, q * 4 + 2, q * 4 + 1, q * 4, q * 4 + 3, q * 4 + 2], q * 6);
        q++;
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(pos, 3));
    geometry.setAttribute("normal", new BufferAttribute(nor, 3));
    geometry.setAttribute("color", new BufferAttribute(col, 3));
    geometry.setIndex(new BufferAttribute(idx, 1));
    geometry.computeBoundingSphere();
    return { geometry, vertexRoom };
  }, [plant]);

  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, transparent: true });
    m.userData.glow = { value: 0.3 };
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uGlow = m.userData.glow;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uGlow;")
        // The tint glows a little by itself, so the plan reads at night as well as by day.
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * uGlow;");
    };
    return m;
  }, []);

  // Target colour per room, repainted when what is on screen changes.
  const paint = useMemo(() => {
    const n = plant.rooms.length;
    return { to: new Float32Array(n * 3), now: new Float32Array(n * 3), sweep: new Uint8Array(n), started: false };
  }, [plant]);
  useEffect(() => {
    paintRooms(plant, derived, { mode, grade, check, route, hvacView, tool }, paint.to, paint.sweep);
  }, [plant, derived, paint, mode, grade, check, route, hvacView, tool]);

  // Outline and wash of the selected room.
  const picked = useMemo(() => {
    if (room === null) return null;
    const r = plant.rooms[room];
    const [ox, oz] = plant.origin;
    const res = plant.res;
    const line: number[] = [];
    for (const e of derived.edges) if (e.room === room) line.push(e.x0, 0, e.z0, e.x1, 0, e.z1);
    const lines = new BufferGeometry();
    lines.setAttribute("position", new BufferAttribute(new Float32Array(line), 3));
    const pos: number[] = [];
    const idx: number[] = [];
    for (let n = 0; n < r.rects.length; n += 4) {
      const b = pos.length / 3;
      const x0 = ox + r.rects[n] * res;
      const z0 = oz + r.rects[n + 1] * res;
      const x1 = ox + r.rects[n + 2] * res;
      const z1 = oz + r.rects[n + 3] * res;
      pos.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1);
      idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
    const wash = new BufferGeometry();
    wash.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    wash.setIndex(idx);
    return { lines, wash };
  }, [room, plant, derived]);
  useEffect(
    () => () => {
      picked?.lines.dispose();
      picked?.wash.dispose();
    },
    [picked],
  );
  const lineMat = useMemo(() => new LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.95, depthTest: false }), []);
  const washMat = useMemo(() => new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.16, depthWrite: false }), []);

  const white = useMemo(() => new Color("#ffffff"), []);
  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const o = live.open;
    m.visible = o > 0.02;
    if (!m.visible) return;
    material.opacity = smooth(0.25, 0.85, o);
    (material.userData.glow as { value: number }).value = (0.16 + 0.3 * live.night) * (1 - 0.85 * live.inside);
    const { to, now, sweep } = paint;
    const hover = useApp.getState().hover;
    const k = paint.started ? 1 - Math.exp(-7 * dt) : 1;
    paint.started = true;
    const n = plant.rooms.length;
    for (let i = 0; i < n; i++) {
      let r = to[i * 3];
      let g = to[i * 3 + 1];
      let b = to[i * 3 + 2];
      if (sweep[i]) {
        const s = sweepAt(derived.rank[i]);
        r = NEUTRAL.r + (r - NEUTRAL.r) * s;
        g = NEUTRAL.g + (g - NEUTRAL.g) * s;
        b = NEUTRAL.b + (b - NEUTRAL.b) * s;
      }
      if (i === hover) {
        r += (white.r - r) * 0.22;
        g += (white.g - g) * 0.22;
        b += (white.b - b) * 0.22;
      }
      now[i * 3] += (r - now[i * 3]) * k;
      now[i * 3 + 1] += (g - now[i * 3 + 1]) * k;
      now[i * 3 + 2] += (b - now[i * 3 + 2]) * k;
    }
    const attr = geometry.getAttribute("color") as BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let v = 0; v < vertexRoom.length; v++) {
      const i = vertexRoom[v] * 3;
      arr[v * 3] = now[i];
      arr[v * 3 + 1] = now[i + 1];
      arr[v * 3 + 2] = now[i + 2];
    }
    attr.needsUpdate = true;
    if (outline.current) lineMat.opacity = ease(lineMat.opacity, 0.95, 6, dt);
  });

  const at = (e: ThreeEvent<PointerEvent | MouseEvent>) => plant.roomAt(e.point.x, e.point.z);
  const interactive = open && !journey && !inside;

  return (
    <>
      <mesh
        ref={mesh}
        geometry={geometry}
        material={material}
        position-y={FLOOR_Y}
        receiveShadow
        visible={false}
        raycast={interactive ? undefined : () => null}
        onPointerMove={(e) => {
          const i = at(e);
          useApp.getState().setHover(i >= 0 ? i : null);
          document.body.style.cursor = i >= 0 ? "pointer" : "";
        }}
        onPointerOut={() => {
          useApp.getState().setHover(null);
          document.body.style.cursor = "";
        }}
        onClick={(e) => {
          if (e.delta > 6) return;
          const i = at(e);
          if (i < 0) return;
          e.stopPropagation();
          const s = useApp.getState();
          s.pickRoom(s.room === i ? null : i);
        }}
      />
      {picked && open && !inside && (
        <>
          <mesh ref={fill} geometry={picked.wash} material={washMat} position-y={FLOOR_Y + 0.03} renderOrder={3} />
          <lineSegments ref={outline} geometry={picked.lines} material={lineMat} position-y={FLOOR_Y + 0.06} renderOrder={4} />
        </>
      )}
    </>
  );
}
