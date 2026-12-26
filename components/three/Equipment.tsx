"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  type InstancedMesh,
  MeshStandardMaterial,
  Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Fn, Plant } from "@/lib/program";
import { ease, scene as live } from "@/lib/sceneState";
import { useApp } from "@/lib/store";

/**
 * Process equipment, drawn from primitives. The model has none, so this is an ILLUSTRATIVE set
 * placed by what each room is (lib/program.ts), sized to fit the real room. The page says so.
 */

const STEEL = "#c6d0d8";
const DARK = "#3a4954";
const BLUE = "#2f7fb8";
const GLASS = "#8fd3f4";
const WARM = "#f0c27a";

type Part =
  | ["box", number, number, number, number, number, number, string]
  | ["cyl", number, number, number, number, number, number, string]
  | ["cone", number, number, number, number, number, string]
  | ["drum", number, number, number, number, number, string];

interface Kit {
  /** Footprint: along the room's long side, across it. */
  w: number;
  d: number;
  /** Floor area one unit stands for, and the most units in a room. */
  per: number;
  max: number;
  parts: Part[];
}

const KITS: Partial<Record<Fn, Kit>> = {
  dispensing: {
    w: 3.4, d: 2.4, per: 40, max: 1,
    parts: [
      ["box", 3.2, 2.2, 0.25, 0, 1.1, -1.0, STEEL],
      ["box", 3.2, 0.22, 2.0, 0, 2.1, 0, GLASS],
      ["box", 1.2, 0.85, 0.8, -0.6, 0.42, 0.1, STEEL],
      ["box", 0.6, 0.12, 0.6, -0.6, 0.9, 0.1, DARK],
      ["cyl", 0.32, 0.32, 0.9, 0.9, 0.45, 0.3, BLUE],
    ],
  },
  sampling: {
    w: 2.6, d: 2.2, per: 30, max: 1,
    parts: [
      ["box", 2.4, 2.2, 0.25, 0, 1.1, -0.9, STEEL],
      ["box", 2.4, 0.22, 1.8, 0, 2.1, 0, GLASS],
      ["box", 1.4, 0.85, 0.7, 0, 0.42, 0.1, STEEL],
    ],
  },
  granulation: {
    w: 5.6, d: 3.4, per: 190, max: 4,
    parts: [
      ["box", 5.2, 0.18, 3.0, 0, 0.09, 0, DARK],
      ["cyl", 1.0, 1.0, 1.9, -1.4, 1.2, 0, STEEL],
      ["cone", 1.0, 0.7, -1.4, 2.5, 0, STEEL],
      ["cyl", 0.22, 0.22, 0.5, -1.4, 3.0, 0, BLUE],
      ["cyl", 0.8, 0.62, 0.9, 1.3, 0.75, 0.2, STEEL],
      ["box", 1.1, 1.3, 0.9, 1.3, 0.65, -0.95, BLUE],
      ["box", 0.5, 1.5, 0.3, 2.3, 0.75, 1.0, DARK],
    ],
  },
  blending: {
    w: 3.6, d: 2.6, per: 70, max: 2,
    parts: [
      ["box", 0.3, 2.2, 0.5, -1.5, 1.1, 0, BLUE],
      ["box", 0.3, 2.2, 0.5, 1.5, 1.1, 0, BLUE],
      ["box", 1.6, 1.3, 1.5, 0, 1.45, 0, STEEL],
      ["cyl", 0.78, 0.2, 0.7, 0, 0.45, 0, STEEL],
      ["box", 0.8, 1.0, 0.5, 2.0, 0.5, 1.0, DARK],
    ],
  },
  compression: {
    w: 2.6, d: 2.2, per: 80, max: 6,
    parts: [
      ["box", 1.5, 0.95, 1.5, 0, 0.47, 0, STEEL],
      ["cyl", 0.68, 0.68, 0.75, 0, 1.32, 0, GLASS],
      ["box", 1.5, 0.16, 1.5, 0, 1.78, 0, STEEL],
      ["cone", 0.42, 0.6, 0.25, 2.16, 0, BLUE],
      ["box", 0.5, 1.5, 0.35, 1.1, 0.75, 0.6, DARK],
    ],
  },
  coating: {
    w: 4.2, d: 3.0, per: 65, max: 2,
    parts: [
      ["box", 2.6, 2.1, 2.2, -0.4, 1.05, 0, STEEL],
      ["drum", 0.82, 0.3, -0.4, 1.15, 1.15, DARK],
      ["box", 0.9, 1.7, 1.0, 1.5, 0.85, -0.4, BLUE],
      ["cyl", 0.3, 0.3, 0.6, -0.4, 2.4, -0.4, STEEL],
    ],
  },
  capsule: {
    w: 2.8, d: 2.2, per: 60, max: 3,
    parts: [
      ["box", 1.7, 1.0, 1.3, 0, 0.5, 0, STEEL],
      ["cyl", 0.6, 0.6, 0.55, 0, 1.28, 0, GLASS],
      ["cone", 0.38, 0.55, 0, 1.9, 0, BLUE],
      ["box", 0.45, 1.45, 0.3, 1.15, 0.72, 0.5, DARK],
    ],
  },
  packing: {
    w: 8.4, d: 2.4, per: 85, max: 3,
    parts: [
      ["box", 7.8, 0.95, 1.1, 0, 0.47, 0, STEEL],
      ["box", 1.3, 0.85, 1.1, -2.6, 1.37, 0, GLASS],
      ["box", 1.3, 0.7, 1.1, -0.6, 1.3, 0, BLUE],
      ["box", 1.6, 0.6, 1.1, 1.6, 1.25, 0, GLASS],
      ["drum", 0.42, 0.25, -3.6, 1.55, 0, WARM],
      ["box", 0.9, 1.3, 0.9, 3.9, 0.65, 0.2, WARM],
    ],
  },
  wash: {
    w: 2.8, d: 2.2, per: 45, max: 2,
    parts: [
      ["box", 2.2, 2.0, 1.6, 0, 1.0, 0, STEEL],
      ["box", 1.3, 1.3, 0.08, 0, 1.05, 0.84, DARK],
      ["box", 0.4, 0.6, 0.3, 1.0, 1.5, 0.84, BLUE],
    ],
  },
  compounding: {
    w: 4.6, d: 2.6, per: 70, max: 2,
    parts: [
      ["box", 4.2, 0.2, 2.2, 0, 0.5, 0, DARK],
      ["cyl", 0.75, 0.75, 1.5, -1.1, 1.35, 0, STEEL],
      ["cyl", 0.6, 0.6, 1.2, 1.1, 1.2, 0, STEEL],
      ["cyl", 0.12, 0.12, 0.6, -1.1, 2.4, 0, BLUE],
      ["cyl", 0.1, 0.1, 0.5, 1.1, 2.05, 0, BLUE],
    ],
  },
  filling: {
    w: 7.2, d: 2.6, per: 110, max: 1,
    parts: [
      ["box", 6.4, 0.95, 1.1, 0, 0.47, 0, STEEL],
      ["box", 6.8, 0.22, 1.9, 0, 2.15, 0, "#c9a2ff"],
      ["box", 0.08, 1.2, 1.9, -3.4, 1.5, 0, GLASS],
      ["box", 0.08, 1.2, 1.9, 3.4, 1.5, 0, GLASS],
      ["cyl", 0.45, 0.45, 0.5, -1.6, 1.2, 0, GLASS],
      ["cyl", 0.45, 0.45, 0.5, 0.6, 1.2, 0, GLASS],
      ["box", 0.9, 0.55, 0.9, 2.4, 1.22, 0, BLUE],
    ],
  },
  capping: {
    w: 4.0, d: 2.0, per: 50, max: 1,
    parts: [
      ["box", 3.4, 0.95, 1.0, 0, 0.47, 0, STEEL],
      ["cyl", 0.42, 0.42, 0.6, -0.6, 1.25, 0, GLASS],
      ["box", 0.8, 0.5, 0.8, 0.9, 1.2, 0, BLUE],
    ],
  },
  lab: {
    w: 3.8, d: 1.6, per: 28, max: 4,
    parts: [
      ["box", 3.4, 0.9, 0.8, 0, 0.45, 0, STEEL],
      ["box", 3.4, 0.05, 0.85, 0, 0.92, 0, DARK],
      ["box", 0.6, 0.5, 0.5, -1.0, 1.2, 0, "#e9eef2"],
      ["box", 0.45, 0.35, 0.45, 0.2, 1.12, 0, BLUE],
      ["box", 0.7, 0.6, 0.5, 1.1, 1.25, 0, "#e9eef2"],
    ],
  },
  dispatch: {
    w: 4.4, d: 1.6, per: 70, max: 5,
    parts: [
      ["box", 1.2, 0.14, 1.0, -1.5, 0.07, 0, "#8a6a45"],
      ["box", 1.1, 1.1, 0.9, -1.5, 0.7, 0, WARM],
      ["box", 1.2, 0.14, 1.0, 0, 0.07, 0, "#8a6a45"],
      ["box", 1.1, 0.8, 0.9, 0, 0.55, 0, "#d8b98a"],
      ["box", 1.2, 0.14, 1.0, 1.5, 0.07, 0, "#8a6a45"],
      ["box", 1.1, 1.3, 0.9, 1.5, 0.8, 0, WARM],
    ],
  },
  store: {
    w: 2.8, d: 1.4, per: 26, max: 3,
    parts: [
      ["box", 1.0, 1.1, 1.0, -0.7, 0.75, 0, STEEL],
      ["box", 1.1, 0.2, 1.1, -0.7, 0.1, 0, DARK],
      ["box", 1.0, 1.1, 1.0, 0.7, 0.75, 0, STEEL],
      ["box", 1.1, 0.2, 1.1, 0.7, 0.1, 0, DARK],
    ],
  },
  utility: {
    w: 3.2, d: 1.0, per: 22, max: 3,
    parts: [
      ["box", 2.8, 2.0, 0.6, 0, 1.0, 0, "#aab6bf"],
      ["box", 0.04, 1.9, 0.62, -0.47, 1.0, 0, DARK],
      ["box", 0.04, 1.9, 0.62, 0.47, 1.0, 0, DARK],
    ],
  },
};

function build(kit: Kit): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const p of kit.parts) {
    let g: BufferGeometry;
    let color: string;
    if (p[0] === "box") {
      g = new BoxGeometry(p[1], p[2], p[3]).translate(p[4], p[5], p[6]);
      color = p[7];
    } else if (p[0] === "cyl") {
      g = new CylinderGeometry(p[1], p[2], p[3], 20).translate(p[4], p[5], p[6]);
      color = p[7];
    } else if (p[0] === "cone") {
      g = new ConeGeometry(p[1], p[2], 20).translate(p[3], p[4], p[5]);
      color = p[6];
    } else {
      // A drum on its side, axis across the unit.
      g = new CylinderGeometry(p[1], p[1], p[2], 20).rotateX(Math.PI / 2).translate(p[3], p[4], p[5]);
      color = p[6];
    }
    g = g.toNonIndexed();
    const c = new Color(color);
    const n = g.getAttribute("position").count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    g.setAttribute("color", new Float32BufferAttribute(a, 3));
    parts.push(g);
  }
  const merged = mergeGeometries(parts);
  merged.computeVertexNormals();
  return merged;
}

interface Placement {
  x: number;
  z: number;
  turn: number;
}

/** Where a kit's units stand in each room: in a row along the room's long side, clear of the walls. */
function place(plant: Plant, fn: Fn, kit: Kit): Placement[] {
  const out: Placement[] = [];
  for (const r of plant.rooms) {
    if (r.fn !== fn || r.area < kit.w * kit.d * 1.7) continue;
    const w = r.bbox[2] - r.bbox[0];
    const d = r.bbox[3] - r.bbox[1];
    const alongX = w >= d;
    const units = Math.max(1, Math.min(kit.max, Math.round(r.area / kit.per)));
    const rows = units > 3 ? 2 : 1;
    const perRow = Math.ceil(units / rows);
    const pitch = kit.w + 2.2;
    const rowPitch = kit.d + 3.2;
    const fits = (x: number, z: number) => {
      const hx = (alongX ? kit.w : kit.d) / 2 + 0.5;
      const hz = (alongX ? kit.d : kit.w) / 2 + 0.5;
      for (const [sx, sz] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]]) if (plant.roomAt(x + sx * hx, z + sz * hz) !== r.i) return false;
      return true;
    };
    let placed = 0;
    for (let row = 0; row < rows && placed < units; row++)
      for (let k = 0; k < perRow && placed < units; k++) {
        const a = (k - (perRow - 1) / 2) * pitch;
        const b = (row - (rows - 1) / 2) * rowPitch;
        const x = r.x + (alongX ? a : b);
        const z = r.z + (alongX ? b : a);
        if (!fits(x, z)) continue;
        out.push({ x, z, turn: alongX ? 0 : Math.PI / 2 });
        placed++;
      }
  }
  return out;
}

function KitInstances({ geometry, material, placements }: { geometry: BufferGeometry; material: MeshStandardMaterial; placements: Placement[] }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new Object3D();
    placements.forEach((p, i) => {
      o.position.set(p.x, 0.04, p.z);
      o.rotation.set(0, p.turn, 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [placements]);
  return <instancedMesh ref={ref} args={[geometry, material, placements.length]} castShadow receiveShadow />;
}

export function Equipment({ plant }: { plant: Plant }) {
  const mode = useApp((s) => s.mode);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.35, transparent: true, opacity: 0 }), []);
  const sets = useMemo(
    () =>
      (Object.entries(KITS) as [Fn, Kit][])
        .map(([fn, kit]) => ({ fn, geometry: build(kit), placements: place(plant, fn, kit) }))
        .filter((s) => s.placements.length > 0),
    [plant],
  );
  const level = useRef(0);
  const shown = mode === "cleanrooms" || mode === "flows" || mode === "tools";
  useFrame((_, dt) => {
    level.current = ease(level.current, shown ? 1 : 0.0, 4, dt);
    material.opacity = level.current * live.open;
    material.visible = material.opacity > 0.02;
    material.depthWrite = material.opacity > 0.9;
  });
  return (
    <>
      {sets.map((s) => (
        <KitInstances key={s.fn} geometry={s.geometry} material={material} placements={s.placements} />
      ))}
    </>
  );
}

/** Units placed, for the note on the page. */
export const equipmentKinds = Object.keys(KITS).length;
