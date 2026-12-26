"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { BoxGeometry, Color, type Group, type InstancedMesh, MeshBasicMaterial, Object3D } from "three";
import type { Plant } from "@/lib/program";
import { cutPlane, scene as live } from "@/lib/sceneState";

/** Colour of everything proposed rather than modelled. */
export const PROPOSED_COLOR = "#FFB547";

/**
 * Doors the model does not have, proposed so that every room can be reached. Each stands in
 * the wall it would be cut into, in amber, so it is never mistaken for a modelled door.
 */
export function ProposedDoors({ plant }: { plant: Plant }) {
  const group = useRef<Group>(null);
  const mesh = useRef<InstancedMesh>(null);
  const doors = useMemo(() => plant.doors.filter((d) => d.proposed), [plant]);
  const geometry = useMemo(() => new BoxGeometry(1, 1, 1).translate(0, 0.5, 0), []);
  const material = useMemo(() => new MeshBasicMaterial({ color: new Color(PROPOSED_COLOR).multiplyScalar(1.5), transparent: true, opacity: 0 }), []);

  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new Object3D();
    doors.forEach((d, i) => {
      const t = (d.t ?? 0.1) + 0.1;
      o.position.set(d.x, 0, d.z);
      o.scale.set(d.alongX ? d.w : t, 1, d.alongX ? t : d.w);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [doors]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.visible = live.open > 0.5;
    // As tall as the cut walls, and no taller than a door.
    g.scale.y = Math.min(cutPlane.constant + 0.02, 2.1);
    material.opacity = Math.max(0, live.open * 2 - 1);
  });

  if (doors.length === 0) return null;
  return (
    <group ref={group} visible={false}>
      <instancedMesh ref={mesh} args={[geometry, material, doors.length]} />
    </group>
  );
}
