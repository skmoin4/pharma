"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, DoubleSide, type InstancedMesh, MeshBasicMaterial, Object3D, RingGeometry } from "three";
import { MODEL } from "@/lib/pharmaModel";
import { PANEL, type Derived } from "@/lib/derived";
import type { Plant } from "@/lib/program";
import { ease, scene as live } from "@/lib/sceneState";
import { useApp, type ToolId } from "@/lib/store";

const o = new Object3D();

/** How many of a rank-sorted list the tool's sweep has reached. */
function reached(ranks: Float32Array): number {
  const at = live.tool * 1.12;
  let lo = 0;
  let hi = ranks.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (ranks[mid] <= at) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * What three of the tools leave in the model: wall panel joints at the panel module, coving
 * along every room edge, and a swing symbol on every real door. Each sweeps across the plan.
 */
export function ToolsLayer({ plant, derived }: { plant: Plant; derived: Derived }) {
  const mode = useApp((s) => s.mode);
  const tool = useApp((s) => s.tool);
  const panels = useRef<InstancedMesh>(null);
  const coving = useRef<InstancedMesh>(null);
  const swings = useRef<InstancedMesh>(null);
  const level = useRef<Record<string, number>>({ panels: 0, coving: 0, doors: 0 });

  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const arc = useMemo(() => new RingGeometry(0.93, 1, 20, 1, 0, Math.PI / 2).rotateX(-Math.PI / 2), []);
  const mats = useMemo(
    () => ({
      panels: new MeshBasicMaterial({ color: new Color("#6FE3FF").multiplyScalar(1.5), transparent: true, opacity: 0 }),
      coving: new MeshBasicMaterial({ color: new Color("#5FE3B0").multiplyScalar(1.7), transparent: true, opacity: 0 }),
      doors: new MeshBasicMaterial({ transparent: true, opacity: 0, side: DoubleSide, depthTest: false }),
    }),
    [],
  );

  // Edges in sweep order, so drawing the first n is the sweep.
  const edges = useMemo(() => [...derived.edges].sort((a, b) => derived.rank[a.room] - derived.rank[b.room]), [derived]);
  const joints = useMemo(() => {
    const out: { x: number; z: number; rank: number }[] = [];
    for (const e of edges) {
      const n = Math.max(1, Math.round(e.len / PANEL));
      for (let k = 1; k < n; k++) {
        const f = k / n;
        out.push({ x: e.x0 + (e.x1 - e.x0) * f + e.nx * 0.03, z: e.z0 + (e.z1 - e.z0) * f + e.nz * 0.03, rank: derived.rank[e.room] });
      }
    }
    return out;
  }, [edges, derived]);
  const doors = useMemo(() => {
    const rankOf = (i: number) => (i >= 0 ? derived.rank[i] : 0.5);
    const out: { x: number; z: number; r: number; turn: number; color: string; rank: number }[] = [];
    for (const d of plant.doors) {
      if (d.cls === "door-roller") continue;
      // Proposed doors keep the amber of everything that is not in the model.
      const color = d.proposed ? "#FFB547" : d.cls === "door-clean" ? "#6FE3FF" : "#C9D6DE";
      const rank = rankOf(d.a >= 0 ? d.a : d.b);
      const half = d.w / 2;
      if (d.alongX) {
        if (d.double) {
          out.push({ x: d.x - half, z: d.z, r: half, turn: 0, color, rank });
          out.push({ x: d.x + half, z: d.z, r: half, turn: Math.PI / 2, color, rank });
        } else out.push({ x: d.x - half, z: d.z, r: d.w, turn: 0, color, rank });
      } else if (d.double) {
        out.push({ x: d.x, z: d.z - half, r: half, turn: -Math.PI / 2, color, rank });
        out.push({ x: d.x, z: d.z + half, r: half, turn: 0, color, rank });
      } else out.push({ x: d.x, z: d.z - half, r: d.w, turn: -Math.PI / 2, color, rank });
    }
    return out.sort((a, b) => a.rank - b.rank);
  }, [plant, derived]);

  const ranks = useMemo(
    () => ({
      panels: Float32Array.from(joints, (j) => j.rank),
      coving: Float32Array.from(edges, (e) => derived.rank[e.room]),
      doors: Float32Array.from(doors, (d) => d.rank),
    }),
    [joints, edges, doors, derived],
  );

  useLayoutEffect(() => {
    const p = panels.current;
    if (p) {
      joints.forEach((j, i) => {
        // Each joint stands a little proud of the cut walls, so the module reads from above.
        const h = MODEL.cut + 0.3;
        o.position.set(j.x, h / 2, j.z);
        o.rotation.set(0, 0, 0);
        o.scale.set(0.075, h, 0.075);
        o.updateMatrix();
        p.setMatrixAt(i, o.matrix);
      });
      p.instanceMatrix.needsUpdate = true;
    }
    const c = coving.current;
    if (c) {
      edges.forEach((e, i) => {
        o.position.set((e.x0 + e.x1) / 2 + e.nx * 0.07, 0.1, (e.z0 + e.z1) / 2 + e.nz * 0.07);
        o.rotation.set(0, 0, 0);
        o.scale.set(e.nx === 0 ? e.len : 0.13, 0.13, e.nx === 0 ? 0.13 : e.len);
        o.updateMatrix();
        c.setMatrixAt(i, o.matrix);
      });
      c.instanceMatrix.needsUpdate = true;
    }
    const s = swings.current;
    if (s) {
      const color = new Color();
      doors.forEach((d, i) => {
        o.position.set(d.x, 0.14, d.z);
        o.rotation.set(0, d.turn, 0);
        o.scale.set(d.r, 1, d.r);
        o.updateMatrix();
        s.setMatrixAt(i, o.matrix);
        s.setColorAt(i, color.set(d.color).multiplyScalar(1.6));
      });
      s.instanceMatrix.needsUpdate = true;
      if (s.instanceColor) s.instanceColor.needsUpdate = true;
    }
  }, [joints, edges, doors]);

  useFrame((_, dt) => {
    const on = (id: ToolId) => (mode === "tools" && tool === id ? 1 : 0);
    const lv = level.current;
    const each: [ToolId, InstancedMesh | null, MeshBasicMaterial, Float32Array][] = [
      ["panels", panels.current, mats.panels, ranks.panels],
      ["coving", coving.current, mats.coving, ranks.coving],
      ["doors", swings.current, mats.doors, ranks.doors],
    ];
    for (const [id, mesh, mat, rank] of each) {
      lv[id] = ease(lv[id], on(id), 5, dt);
      const k = lv[id] * live.open;
      if (!mesh) continue;
      mesh.count = on(id) ? reached(rank) : mesh.count;
      mesh.visible = k > 0.02 && mesh.count > 0;
      mat.opacity = k;
    }
  });

  return (
    <>
      <instancedMesh ref={panels} args={[box, mats.panels, joints.length]} visible={false} frustumCulled={false} />
      <instancedMesh ref={coving} args={[box, mats.coving, edges.length]} visible={false} frustumCulled={false} />
      <instancedMesh ref={swings} args={[arc, mats.doors, doors.length]} visible={false} frustumCulled={false} renderOrder={8} />
    </>
  );
}
