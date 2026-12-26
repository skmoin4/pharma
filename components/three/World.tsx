"use client";

import { Suspense, useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Bloom, EffectComposer, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { useData } from "@/lib/data";
import { scene as live } from "@/lib/sceneState";
import { useApp } from "@/lib/store";
import { Atmosphere } from "./Atmosphere";
import { PlantModel, SiteModel } from "./Model";
import { Props } from "./Props";
import { Rig } from "./Rig";
import { Layers } from "./Layers";

/** Mounted once the models have loaded: a few frames later the loader lifts. */
function Ready() {
  const frames = useRef(0);
  const data = useData((s) => s.plant !== null && s.props !== null);
  useFrame(() => {
    if (!data || frames.current > 6) return;
    frames.current++;
    if (frames.current === 6) useApp.getState().setReady();
  });
  return null;
}

function Clock() {
  useFrame((_, dt) => {
    live.time += Math.min(dt, 0.1);
  });
  return null;
}

export function World({ lite }: { lite: boolean }) {
  const load = useData((s) => s.load);
  useEffect(() => load(), [load]);
  return (
    <>
      <Clock />
      <Atmosphere shadowSize={lite ? 2048 : 4096} />
      <Suspense fallback={null}>
        <SiteModel />
        <PlantModel />
        <Props />
        <Layers />
        <Ready />
      </Suspense>
      <Rig />
      <EffectComposer multisampling={lite ? 0 : 4}>
        <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1.05} luminanceSmoothing={0.2} radius={0.7} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette eskil={false} offset={0.22} darkness={0.62} />
      </EffectComposer>
    </>
  );
}
