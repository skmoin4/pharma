"use client";

import { useEffect } from "react";
import { Canvas } from "@react-three/fiber";
import { ACESFilmicToneMapping, PCFSoftShadowMap } from "three";
import { FOV } from "@/lib/camera";
import { useApp } from "@/lib/store";
import { World } from "./World";

function webglAvailable(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2"));
  } catch {
    return false;
  }
}

/** The one WebGL canvas, behind the interface. */
export default function Stage() {
  const webgl = useApp((s) => s.webgl);
  const setWebgl = useApp((s) => s.setWebgl);
  useEffect(() => {
    setWebgl(webglAvailable() ? "ok" : "unsupported");
  }, [setWebgl]);
  if (webgl !== "ok") return null;
  // Phones and small tablets: lower pixel ratio, smaller shadow map, no multisampling.
  const lite = window.innerWidth < 768;
  return (
    <Canvas
      className="!fixed inset-0"
      shadows={{ type: PCFSoftShadowMap }}
      dpr={lite ? [1, 1.5] : [1, 1.75]}
      camera={{ fov: FOV, near: 2, far: 6000, position: [520, 360, 640] }}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      onCreated={({ gl, scene }) => {
        if (process.env.NODE_ENV !== "production") Object.assign(window, { __three: scene });
        gl.localClippingEnabled = true;
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
      }}
    >
      <World lite={lite} />
    </Canvas>
  );
}
