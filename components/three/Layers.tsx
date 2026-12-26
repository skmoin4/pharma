"use client";

import { useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useData } from "@/lib/data";
import { derive } from "@/lib/derived";
import { scene as live } from "@/lib/sceneState";
import { useApp } from "@/lib/store";
import { Equipment } from "./Equipment";
import { FlowLayer } from "./FlowLayer";
import { HvacLayer } from "./HvacLayer";
import { Interior } from "./Interior";
import { LabelProjector } from "./Labels";
import { PressureLayer } from "./PressureLayer";
import { ProposedDoors } from "./ProposedDoors";
import { RoomsLayer } from "./RoomsLayer";
import { ToolsLayer } from "./ToolsLayer";

/** The tool on stage sweeps across the plan in about three seconds once it is run. */
function ToolClock() {
  useFrame((_, dt) => {
    const s = useApp.getState();
    const run = s.mode === "tools" && Boolean(s.toolRun[s.tool]);
    live.tool = run ? Math.min(1, live.tool + dt / 3.4) : 0;
  });
  return null;
}

/** The layers drawn over the opened block (rooms, pressure, flows, HVAC, tools). */
export function Layers() {
  const plant = useData((s) => s.plant);
  const derived = useMemo(() => (plant ? derive(plant) : null), [plant]);
  if (!plant || !derived) return null;
  return (
    <>
      <ToolClock />
      <RoomsLayer plant={plant} derived={derived} />
      <Equipment plant={plant} />
      <ProposedDoors plant={plant} />
      <Interior plant={plant} derived={derived} />
      <PressureLayer plant={plant} derived={derived} />
      <FlowLayer derived={derived} />
      <HvacLayer derived={derived} />
      <ToolsLayer plant={plant} derived={derived} />
      <LabelProjector />
    </>
  );
}
