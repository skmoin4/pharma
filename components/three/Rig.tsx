"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { CameraControls } from "@react-three/drei";
import type CameraControlsImpl from "camera-controls";
import { Box3, Vector3 } from "three";
import { introStart, modeView, roomView, utilityView, type View } from "@/lib/camera";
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
    // The product journey looks into its step's room; otherwise the picked room.
    const stepRoom = mode === "flows" && journey && plant ? plant.rooms.find((x) => x.no === JOURNEY[step]?.room) : undefined;
    const r = stepRoom ?? (room !== null && plant ? plant.rooms[room] : null);
    if (r) go(roomView(r, aspect), true);
    else if (mode === "utilities" && utility) go(utilityView(utility, aspect), true);
    else go(modeView(mode, aspect), true);
  }, [mode, room, utility, journey, step, intro, aspect, plant, view]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const touch = () => useApp.getState().touch();
    c.addEventListener("controlstart", touch);
    return () => c.removeEventListener("controlstart", touch);
  }, []);

  useFrame(() => {
    if (controls.current) live.distance = controls.current.distance;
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
