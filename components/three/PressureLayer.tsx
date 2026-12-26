"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  type Group,
  type InstancedMesh,
  MeshBasicMaterial,
  Object3D,
  Shape,
  ShapeGeometry,
} from "three";
import type { Derived } from "@/lib/derived";
import { pressureColor } from "@/lib/paint";
import type { Plant } from "@/lib/program";
import { ease, scene as live } from "@/lib/sceneState";
import { useApp } from "@/lib/store";

/** Height of a room's pressure block, m: the cascade reads as a stepped landscape. */
export const pressureHeight = (pa: number): number => 0.35 + (pa / 45) * 2.9;

/**
 * Pressure cascade: every room rises to a height set by its design pressure, and an arrow
 * crosses each real door from the higher room to the lower one (the way the air leaks).
 */
export function PressureLayer({ plant, derived }: { plant: Plant; derived: Derived }) {
  const active = useApp((s) => s.mode === "pressure");
  const group = useRef<Group>(null);
  const arrows = useRef<InstancedMesh>(null);
  const level = useRef(0);

  // Lids (the room's outline at its pressure height) and skirts (down to the floor).
  const blocks = useMemo(() => {
    const [ox, oz] = plant.origin;
    const res = plant.res;
    const pos: number[] = [];
    const col: number[] = [];
    const idx: number[] = [];
    const c = new Color();
    for (const r of plant.rooms) {
      const h = pressureHeight(r.pa);
      pressureColor(r.pa, c);
      for (let n = 0; n < r.rects.length; n += 4) {
        const b = pos.length / 3;
        const x0 = ox + r.rects[n] * res;
        const z0 = oz + r.rects[n + 1] * res;
        const x1 = ox + r.rects[n + 2] * res;
        const z1 = oz + r.rects[n + 3] * res;
        pos.push(x0, h, z0, x1, h, z0, x1, h, z1, x0, h, z1);
        for (let k = 0; k < 4; k++) col.push(c.r * 0.6, c.g * 0.6, c.b * 0.6);
        idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
      }
    }
    for (const e of derived.edges) {
      const r = plant.rooms[e.room];
      const h = pressureHeight(r.pa);
      pressureColor(r.pa, c);
      const b = pos.length / 3;
      // Pulled a hair into the room so two neighbours' skirts do not fight.
      const dx = e.nx * 0.04;
      const dz = e.nz * 0.04;
      pos.push(e.x0 + dx, 0, e.z0 + dz, e.x1 + dx, 0, e.z1 + dz, e.x1 + dx, h, e.z1 + dz, e.x0 + dx, h, e.z0 + dz);
      col.push(c.r * 0.1, c.g * 0.1, c.b * 0.1, c.r * 0.1, c.g * 0.1, c.b * 0.1, c.r, c.g, c.b, c.r, c.g, c.b);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute("color", new BufferAttribute(new Float32Array(col), 3));
    g.setIndex(idx);
    return g;
  }, [plant, derived]);

  const material = useMemo(
    () => new MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: DoubleSide, depthWrite: false, blending: AdditiveBlending }),
    [],
  );

  // One arrow per door with a pressure step, pointing downhill.
  const steps = useMemo(
    () =>
      plant.doors
        .filter((d) => d.a >= 0 && d.b >= 0 && plant.rooms[d.a].pa !== plant.rooms[d.b].pa)
        .map((d) => {
          const hi = plant.rooms[d.a].pa > plant.rooms[d.b].pa ? d.a : d.b;
          // Side a is towards -z (alongX) or -x.
          const sign = hi === d.a ? 1 : -1;
          return { door: d, sign, step: Math.abs(plant.rooms[d.a].pa - plant.rooms[d.b].pa) };
        }),
    [plant],
  );
  const arrowGeo = useMemo(() => {
    const s = new Shape();
    s.moveTo(0, 0.75);
    s.lineTo(0.5, 0.05);
    s.lineTo(0.18, 0.05);
    s.lineTo(0.18, -0.75);
    s.lineTo(-0.18, -0.75);
    s.lineTo(-0.18, 0.05);
    s.lineTo(-0.5, 0.05);
    s.closePath();
    // Flat on the floor, pointing along +Z.
    return new ShapeGeometry(s).rotateX(Math.PI / 2);
  }, []);
  const arrowMat = useMemo(() => new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthTest: false, side: DoubleSide }), []);
  useLayoutEffect(() => {
    const mesh = arrows.current;
    if (!mesh) return;
    const c = new Color();
    steps.forEach((s, i) => mesh.setColorAt(i, c.set(s.step > 20 ? "#FF6B6B" : "#ffffff")));
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [steps]);

  const o = useMemo(() => new Object3D(), []);
  useFrame((_, dt) => {
    level.current = ease(level.current, active ? 1 : 0, 3, dt);
    const k = level.current * live.open * (1 - live.inside);
    if (group.current) {
      group.current.visible = k > 0.01;
      group.current.scale.y = Math.max(0.001, k);
    }
    material.opacity = 0.42 * k;
    arrowMat.opacity = k;
    const mesh = arrows.current;
    if (!mesh || k <= 0.01) return;
    steps.forEach((s, i) => {
      const d = s.door;
      // Each arrow slides through its door, over and over.
      const t = ((live.time * 0.55 + i * 0.37) % 1) - 0.5;
      const along = t * 1.5 * s.sign;
      o.position.set(d.x + (d.alongX ? 0 : along), 0.2, d.z + (d.alongX ? along : 0));
      o.rotation.set(0, d.alongX ? (s.sign > 0 ? 0 : Math.PI) : s.sign > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      const size = (0.75 + Math.min(1, s.step / 30) * 0.5) * (1 - Math.abs(t) * 0.9);
      o.scale.setScalar(size);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <>
      <group ref={group} visible={false}>
        <mesh geometry={blocks} material={material} renderOrder={5} />
      </group>
      <instancedMesh ref={arrows} args={[arrowGeo, arrowMat, steps.length]} frustumCulled={false} renderOrder={8} visible={active} />
    </>
  );
}
