"use client";

import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { Color, DoubleSide, FrontSide, type Material, type Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D } from "three";
import { MODEL } from "@/lib/pharmaModel";
import { cutPlane, ease, scene as live, smooth } from "@/lib/sceneState";
import { OPEN_MODES, useApp } from "@/lib/store";

export const SITE_URL = "/models/pharma/site.glb";
export const PLANT_URL = "/models/pharma/plant.glb";

interface Look {
  color: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  opacity?: number;
  shadow?: "cast" | "receive" | "both" | "none";
  double?: boolean;
}

/** Materials of the campus, by node of site.glb. */
const SITE_LOOK: Record<string, Look> = {
  base: { color: "#1b242b", roughness: 1, shadow: "receive" },
  roads: { color: "#2a333a", roughness: 0.95, shadow: "receive" },
  hardstand: { color: "#3a444c", roughness: 0.95, shadow: "receive" },
  parking: { color: "#30393f", roughness: 0.95, shadow: "receive" },
  footpath: { color: "#8b8676", roughness: 1, shadow: "receive" },
  slabs: { color: "#8f9aa2", roughness: 0.9, shadow: "both" },
  plinth: { color: "#9aa5ad", roughness: 0.9, shadow: "both" },
  walls: { color: "#e3e9ed", roughness: 0.85, shadow: "both", double: true },
  roof: { color: "#6a8094", roughness: 0.55, metalness: 0.3, shadow: "both", double: true },
  stairs: { color: "#9ba7b0", roughness: 0.8, shadow: "cast" },
  structure: { color: "#8794a0", roughness: 0.55, metalness: 0.5, shadow: "cast" },
  pipes: { color: "#1ba3e0", roughness: 0.4, metalness: 0.3, emissive: "#0a4f74", shadow: "cast" },
  misc: { color: "#c9d1d6", roughness: 0.85, shadow: "both" },
};

/** Materials of the production block, by node of plant.glb. */
const PLANT_LOOK: Record<string, Look> = {
  plinth: { color: "#a9b3ba", roughness: 0.9, shadow: "both" },
  shell: { color: "#e6ebee", roughness: 0.85, shadow: "both", double: true },
  partition: { color: "#f7f9fb", roughness: 0.6, shadow: "both", double: true },
  glass: { color: "#8fd0f2", roughness: 0.08, metalness: 0.2, opacity: 0.38, emissive: "#ffd9a0", shadow: "none", double: true },
  frames: { color: "#b3bec6", roughness: 0.5, metalness: 0.6, shadow: "none" },
  structure: { color: "#8794a0", roughness: 0.55, metalness: 0.5, shadow: "cast" },
  mezz: { color: "#99a5ad", roughness: 0.9, shadow: "both" },
  ceiling: { color: "#eef2f4", roughness: 0.9, shadow: "none", double: true },
  roof: { color: "#62798e", roughness: 0.55, metalness: 0.3, shadow: "both", double: true },
  stairs: { color: "#9ba7b0", roughness: 0.8, shadow: "cast" },
  pipes: { color: "#1ba3e0", roughness: 0.4, metalness: 0.3, emissive: "#0a4f74", shadow: "none" },
  misc: { color: "#c9d1d6", roughness: 0.85, shadow: "both" },
};

/** Parts of the block that the cut plane slices as it opens. */
const CUT_PARTS = new Set(["shell", "partition", "glass", "frames", "structure", "stairs", "misc", "pipes"]);
/** Parts that fade away as it opens. */
const FADE_PARTS = new Set(["roof", "mezz", "ceiling"]);

function makeMaterial(look: Look, cut: boolean, fade: boolean): MeshStandardMaterial {
  const m = new MeshStandardMaterial({
    color: look.color,
    roughness: look.roughness ?? 0.8,
    metalness: look.metalness ?? 0,
    side: look.double ? DoubleSide : FrontSide,
  });
  if (look.emissive) {
    m.emissive = new Color(look.emissive);
    m.emissiveIntensity = 0;
  }
  if (look.opacity !== undefined) {
    m.transparent = true;
    m.opacity = look.opacity;
    m.depthWrite = false;
  }
  if (fade) m.transparent = true;
  if (cut) m.clippingPlanes = [cutPlane];
  return m;
}

function dress(root: Object3D, looks: Record<string, Look>, plant: boolean): Map<string, Mesh> {
  const parts = new Map<string, Mesh>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const look = looks[mesh.name] ?? looks.misc;
    if (mesh.name === "caps") {
      mesh.material = new MeshBasicMaterial({ color: "#081620", transparent: true, opacity: 0 });
      mesh.visible = false;
    } else {
      mesh.material = makeMaterial(look, plant && CUT_PARTS.has(mesh.name), plant && FADE_PARTS.has(mesh.name));
      mesh.castShadow = look.shadow === "cast" || look.shadow === "both";
      mesh.receiveShadow = look.shadow === "receive" || look.shadow === "both";
    }
    mesh.userData.baseY = mesh.position.y;
    parts.set(mesh.name, mesh);
  });
  return parts;
}

/** The campus: roads, hardstand, the other buildings, the pipe rack. */
export function SiteModel() {
  const gltf = useGLTF(SITE_URL, false, true);
  const parts = useMemo(() => dress(gltf.scene, SITE_LOOK, false), [gltf.scene]);

  useFrame(() => {
    const pipes = parts.get("pipes")?.material as MeshStandardMaterial | undefined;
    if (pipes) pipes.emissiveIntensity = 0.6 + 1.6 * live.night;
  });

  return <primitive object={gltf.scene} />;
}

/** The production block: opens (roof off, walls cut at door height) in the room modes. */
export function PlantModel() {
  const gltf = useGLTF(PLANT_URL, false, true);
  const parts = useMemo(() => dress(gltf.scene, PLANT_LOOK, true), [gltf.scene]);
  const mode = useApp((s) => s.mode);
  const intro = useApp((s) => s.intro);
  const inside = useApp((s) => s.inside);
  const target = OPEN_MODES.has(mode) ? 1 : 0;

  useEffect(
    () => () => {
      for (const mesh of parts.values()) (mesh.material as Material).dispose();
    },
    [parts],
  );

  useFrame((_, dt) => {
    live.open = ease(live.open, target, 2.2, dt);
    live.build = ease(live.build, intro === "done" ? 1 : 0.86, intro === "done" ? 3 : 0.55, dt);
    const o = live.open;
    // During the intro the block rises out of the ground; opened, it is cut above the doors.
    const closed = (MODEL.ridge + 2) * smooth(0, 0.86, live.build) + 0.05;
    // Standing in a room, its walls rise again to just above its ceiling.
    live.inside = ease(live.inside, inside ? 1 : 0, 2.6, dt);
    const cut = MODEL.cut + (live.insideH + 0.45 - MODEL.cut) * smooth(0, 1, live.inside);
    cutPlane.constant = closed + (cut - closed) * smooth(0.2, 0.92, o);

    for (const name of FADE_PARTS) {
      const mesh = parts.get(name);
      if (!mesh) continue;
      const k = name === "roof" ? smooth(0.05, 0.55, o) : smooth(0.2, 0.7, o);
      const m = mesh.material as MeshStandardMaterial;
      m.opacity = (1 - k) * smooth(name === "roof" ? 0.72 : 0.3, name === "roof" ? 0.86 : 0.5, live.build);
      m.depthWrite = m.opacity > 0.98;
      mesh.visible = m.opacity > 0.01;
      mesh.position.y = (mesh.userData.baseY as number) + (name === "roof" ? k * 46 : 0);
    }
    const caps = parts.get("caps");
    if (caps) {
      const k = smooth(0.75, 1, o) * (1 - smooth(0, 0.5, live.inside));
      caps.visible = k > 0.01;
      (caps.material as MeshBasicMaterial).opacity = k;
      caps.position.y = (caps.userData.baseY as number) + cutPlane.constant - 0.004;
    }
    // Curtain wall: lit from inside at night while the block is closed.
    const glass = parts.get("glass")?.material as MeshStandardMaterial | undefined;
    if (glass) glass.emissiveIntensity = live.night * (1 - o) * 1.15;
    const pipes = parts.get("pipes")?.material as MeshStandardMaterial | undefined;
    if (pipes) pipes.emissiveIntensity = 0.6 + 1.6 * live.night;
  });

  return (
    <>
      <primitive object={gltf.scene} />
      <EavesBand />
    </>
  );
}

/** A thin band of Morph blue around the block's eaves: it marks the building the page is about. */
function EavesBand() {
  const material = useMemo(() => new MeshBasicMaterial({ color: new Color("#1ba3e0").multiplyScalar(2.4), transparent: true }), []);
  const [x0, z0, x1, z1] = MODEL.plant;
  const y = MODEL.eaves + 0.25;
  const t = 0.22;
  useFrame(() => {
    material.opacity = (0.25 + 0.75 * live.night) * (1 - smooth(0.02, 0.4, live.open)) * smooth(0.8, 0.95, live.build);
    material.visible = material.opacity > 0.01;
  });
  return (
    <group position-y={y}>
      <mesh material={material} position={[(x0 + x1) / 2, 0, z1]} scale={[x1 - x0 + t, t, t]}>
        <boxGeometry />
      </mesh>
      <mesh material={material} position={[(x0 + x1) / 2, 0, z0]} scale={[x1 - x0 + t, t, t]}>
        <boxGeometry />
      </mesh>
      <mesh material={material} position={[x0, 0, (z0 + z1) / 2]} scale={[t, t, z1 - z0 + t]}>
        <boxGeometry />
      </mesh>
      <mesh material={material} position={[x1, 0, (z0 + z1) / 2]} scale={[t, t, z1 - z0 + t]}>
        <boxGeometry />
      </mesh>
    </group>
  );
}

useGLTF.preload(SITE_URL, false, true);
useGLTF.preload(PLANT_URL, false, true);
