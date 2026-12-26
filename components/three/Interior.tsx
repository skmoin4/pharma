"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, BufferAttribute, BufferGeometry, DoubleSide, type InstancedMesh, MeshStandardMaterial, Object3D, type PointLight } from "three";
import type { Derived } from "@/lib/derived";
import type { Plant } from "@/lib/program";
import { scene as live } from "@/lib/sceneState";
import { useApp } from "@/lib/store";

/**
 * Standing inside the picked room: its ceiling closes over it, with the terminal filters of the
 * HVAC layout set into it and lit, and a soft light fills the room.
 */
export function Interior({ plant, derived }: { plant: Plant; derived: Derived }) {
  const index = useApp((s) => s.room);
  const inside = useApp((s) => s.inside);
  const room = index !== null && inside ? plant.rooms[index] : null;
  const filters = useRef<InstancedMesh>(null);
  const light = useRef<PointLight>(null);

  const ceiling = useMemo(() => {
    if (!room) return null;
    const [ox, oz] = plant.origin;
    const res = plant.res;
    const pos: number[] = [];
    const idx: number[] = [];
    for (let n = 0; n < room.rects.length; n += 4) {
      const b = pos.length / 3;
      // A little over the walls, so no gap shows at the wall heads.
      const x0 = ox + room.rects[n] * res - 0.3;
      const z0 = oz + room.rects[n + 1] * res - 0.3;
      const x1 = ox + room.rects[n + 2] * res + 0.3;
      const z1 = oz + room.rects[n + 3] * res + 0.3;
      pos.push(x0, 0, z0, x1, 0, z0, x1, 0, z1, x0, 0, z1);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }, [room, plant]);
  useEffect(() => () => ceiling?.dispose(), [ceiling]);

  const terminals = useMemo(() => (room ? derived.hvac.terminals.filter((t) => t.room === room.i) : []), [room, derived]);
  const box = useMemo(() => new BoxGeometry(1, 1, 1), []);
  const mats = useMemo(
    () => ({
      ceiling: new MeshStandardMaterial({ color: "#f3f6f8", roughness: 0.9, side: DoubleSide, emissive: "#ffffff", emissiveIntensity: 0.06, transparent: true, opacity: 0 }),
      filter: new MeshStandardMaterial({ color: "#ffffff", emissive: "#d9f1ff", emissiveIntensity: 1.5, transparent: true, opacity: 0 }),
    }),
    [],
  );

  useLayoutEffect(() => {
    const m = filters.current;
    if (!m || !room) return;
    const o = new Object3D();
    terminals.forEach((t, i) => {
      o.position.set(t.x, room.h - 0.02, t.z);
      o.scale.set(t.hepa ? 1.22 : 0.6, 0.05, 0.61);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
  }, [terminals, room]);

  useFrame(() => {
    const k = live.inside;
    mats.ceiling.opacity = k;
    mats.filter.opacity = k;
    // A big hall needs more light than an airlock, but far less than in proportion.
    if (light.current) light.current.intensity = k * (2.2 + Math.sqrt(room?.area ?? 0) * 0.32);
  });

  if (!room || !ceiling) return null;
  return (
    <>
      {/* It also keeps the sun and the moon out. */}
      <mesh geometry={ceiling} material={mats.ceiling} position-y={room.h} castShadow />
      {terminals.length > 0 && <instancedMesh key={room.i} ref={filters} args={[box, mats.filter, terminals.length]} frustumCulled={false} />}
      <pointLight ref={light} position={[room.x, Math.max(1.8, room.h - 0.5), room.z]} color="#eef6ff" intensity={0} decay={0.6} />
    </>
  );
}
