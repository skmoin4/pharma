"use client";

import { Suspense, useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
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

/**
 * Something for metal and glass to reflect: a soft sky made of a few light panels, drawn once
 * into a small cube map (no file to download, so it works offline). Dimmer at night.
 */
function Reflections() {
  useFrame(({ scene }) => {
    scene.environmentIntensity = 0.5 - 0.3 * live.night + 0.25 * live.inside;
  });
  return (
    <Environment resolution={64} frames={1}>
      <color attach="background" args={["#6f8ba3"]} />
      <Lightformer form="rect" intensity={3} color="#ffffff" position={[0, 10, 0]} rotation-x={Math.PI / 2} scale={[20, 20, 1]} />
      <Lightformer form="rect" intensity={1.6} color="#cfe6ff" position={[10, 3, 4]} rotation-y={-Math.PI / 2} scale={[20, 6, 1]} />
      <Lightformer form="rect" intensity={1.1} color="#ffe9cf" position={[-10, 2, -4]} rotation-y={Math.PI / 2} scale={[20, 5, 1]} />
      <Lightformer form="rect" intensity={0.35} color="#34485a" position={[0, -6, 0]} rotation-x={-Math.PI / 2} scale={[30, 30, 1]} />
    </Environment>
  );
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
      <Reflections />
      <Suspense fallback={null}>
        <SiteModel />
        <PlantModel />
        <Props />
        <Layers />
        <Ready />
      </Suspense>
      <Rig />
      <EffectComposer multisampling={lite ? 0 : 4}>
        {/* Contact shading where walls meet floors and machines stand: the plan gains depth. */}
        {lite ? <></> : <N8AO aoRadius={2.4} intensity={2.6} distanceFalloff={0.7} quality="medium" halfRes />}
        <Bloom mipmapBlur intensity={0.55} luminanceThreshold={1.05} luminanceSmoothing={0.2} radius={0.7} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette eskil={false} offset={0.22} darkness={0.62} />
      </EffectComposer>
    </>
  );
}
