"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CameraControls } from "@react-three/drei";
import type CameraControlsImpl from "camera-controls";
import { Box3, type PerspectiveCamera, Vector3 } from "three";
import { FOV, INSIDE_FOV, introStart, modeView, roomView, utilityView, type View } from "@/lib/camera";
import { useData } from "@/lib/data";
import { MODEL } from "@/lib/pharmaModel";
import { JOURNEY } from "@/lib/routes";
import { scene as live } from "@/lib/sceneState";
import { useApp } from "@/lib/store";

const BOUNDS = new Box3(new Vector3(MODEL.site[0], -2, MODEL.site[1]), new Vector3(MODEL.site[2], 30, MODEL.site[3]));

/** Orbit camera: eases to the view of each mode, room or utility; the visitor can always take over. */
export function Rig() {
  const controls = useRef<CameraControlsImpl>(null);
  const size = useThree((s) => s.size);
  const aspect = size.width / Math.max(1, size.height);
  const mode = useApp((s) => s.mode);
  const room = useApp((s) => s.room);
  const utility = useApp((s) => s.utility);
  const journey = useApp((s) => s.journey);
  const view = useApp((s) => s.view);
  const inside = useApp((s) => s.inside);
  const step = useApp((s) => s.step);
  const ready = useApp((s) => s.ready);
  const intro = useApp((s) => s.intro);
  const plant = useData((s) => s.plant);
  const placed = useRef(false);

  const go = (view: View, animate: boolean) => {
    const c = controls.current;
    if (!c) return;
    void c.setLookAt(...view.position, ...view.target, animate);
  };

  // Before anything shows: far out, looking at the campus.
  useEffect(() => {
    const c = controls.current;
    if (!c || placed.current) return;
    placed.current = true;
    c.setBoundary(BOUNDS);
    go(introStart(aspect), false);
  }, [aspect]);

  // The fly-in starts when the scene has drawn, and ends on its own or at the first touch.
  useEffect(() => {
    const c = controls.current;
    if (!c || !ready || intro !== "play") return;
    // Reduced motion: no fly-in, straight to the campus view.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      go(modeView("overview", aspect), false);
      useApp.getState().endIntro();
      return;
    }
    c.smoothTime = 1.9;
    go(modeView("overview", aspect), true);
    const done = () => useApp.getState().endIntro();
    const timer = window.setTimeout(done, 5200);
    c.addEventListener("controlstart", done);
    return () => {
      window.clearTimeout(timer);
      c.removeEventListener("controlstart", done);
    };
    // The aspect only matters when the fly-in starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, intro]);

  useEffect(() => {
    const c = controls.current;
    if (!c || intro !== "done") return;
    c.smoothTime = 0.85;
    const cam = c.camera as PerspectiveCamera;
    const picked = room !== null && plant ? plant.rooms[room] : null;
    if (inside && picked && plant) {
      // Eye height, a few metres back from the room's widest spot, looking across it. Dragging
      // then turns the head: the camera orbits a point just in front of it.
      live.insideH = picked.h;
      cam.near = 0.12;
      cam.updateProjectionMatrix();
      c.minDistance = 0.08;
      c.minPolarAngle = 0.55;
      c.maxPolarAngle = 2.45;
      c.dollySpeed = 0;
      c.truckSpeed = 0;
      // Stand to one side of the room's middle (its machines stand along the long axis there)
      // and look back across it. Try each side, nearer and nearer, until the spot is in the room.
      const w = picked.bbox[2] - picked.bbox[0];
      const d = picked.bbox[3] - picked.bbox[1];
      const alongX = w >= d;
      const reach = Math.min(5.5, (alongX ? d : w) * 0.36);
      let ex = picked.x;
      let ez = picked.z;
      let dx = alongX ? 1 : 0;
      let dz = alongX ? 0 : -1;
      // Best of all: just inside one of the room's doors, looking in (a modelled door first).
      const ways = [...picked.doors].sort((p, q) => Number(Boolean(plant.doors[p].proposed)) - Number(Boolean(plant.doors[q].proposed)));
      let found = false;
      for (const di of ways) {
        const door = plant.doors[di];
        const side = door.a === picked.i ? -1 : 1;
        const x = door.x + (door.alongX ? 0 : side * 1.7);
        const z = door.z + (door.alongX ? side * 1.7 : 0);
        const l = Math.hypot(picked.x - x, picked.z - z);
        if (l < 2.5 || plant.roomAt(x, z) !== picked.i) continue;
        ex = x;
        ez = z;
        dx = (picked.x - x) / l;
        dz = (picked.z - z) / l;
        found = true;
        break;
      }
      search: for (const f of found ? [] : [1, 0.7, 0.45]) {
        for (const side of [1, -1]) {
          const x = picked.x + (alongX ? -1.5 : side * reach * f);
          const z = picked.z + (alongX ? side * reach * f : 1.5);
          if (plant.roomAt(x, z) !== picked.i || plant.roomAt(x + 0.5, z) !== picked.i || plant.roomAt(x - 0.5, z) !== picked.i) continue;
          ex = x;
          ez = z;
          const l = Math.hypot(picked.x - x, picked.z - z) || 1;
          dx = (picked.x - x) / l;
          dz = (picked.z - z) / l;
          break search;
        }
      }
      void c.setLookAt(ex, 1.62, ez, ex + dx * 0.1, 1.6, ez + dz * 0.1, true);
      return;
    }
    if (c.minDistance < 1) {
      c.minDistance = 14;
      c.minPolarAngle = 0.08;
      c.maxPolarAngle = 1.44;
      c.dollySpeed = 1;
      c.truckSpeed = 2;
      cam.near = 2;
      cam.updateProjectionMatrix();
    }
    // The product journey looks into its step's room; otherwise the picked room.
    const stepRoom = mode === "flows" && journey && plant ? plant.rooms.find((x) => x.no === JOURNEY[step]?.room) : undefined;
    const r = stepRoom ?? (room !== null && plant ? plant.rooms[room] : null);
    if (r) go(roomView(r, aspect), true);
    else if (mode === "utilities" && utility) go(utilityView(utility, aspect), true);
    else go(modeView(mode, aspect), true);
  }, [mode, room, utility, journey, step, intro, aspect, plant, view, inside]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const touch = () => useApp.getState().touch();
    c.addEventListener("controlstart", touch);
    return () => c.removeEventListener("controlstart", touch);
  }, []);

  useFrame(() => {
    const c = controls.current;
    if (!c) return;
    live.distance = c.distance;
    // From the plan's long lens to a wide one for standing in a room.
    const cam = c.camera as PerspectiveCamera;
    const fov = FOV + (INSIDE_FOV - FOV) * live.inside;
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  });

  return (
    <CameraControls
      ref={controls}
      makeDefault
      minPolarAngle={0.08}
      maxPolarAngle={1.44}
      minDistance={14}
      maxDistance={1100}
      draggingSmoothTime={0.12}
      dollyToCursor
    />
  );
}
