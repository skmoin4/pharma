"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import { type ThreeEvent, useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  FrontSide,
  IcosahedronGeometry,
  type InstancedMesh,
  Matrix4,
  type Mesh,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { useData, type PropKind } from "@/lib/data";
import { cutPlane, scene as live } from "@/lib/sceneState";
import { useApp, type UtilityId } from "@/lib/store";

export const PROPS_URL = "/models/pharma/props.glb";

/** Families the cut plane slices with the block's walls (they stand in them). */
const CUT_CLASSES = new Set(["door", "door-clean", "door-roller", "window", "louvre"]);

export const UTILITY_OF: Record<string, UtilityId> = {
  "Water-cooled screw chiller": "chillers",
  "Cooling tower": "towers",
  "Diesel generator set": "generators",
  "Power transformer": "transformers",
  "Pump set": "pumps",
};

const tmp = new Matrix4();

function Instances({
  geometry,
  material,
  matrices,
  local,
  shadow,
  onPick,
}: {
  geometry: BufferGeometry;
  material: MeshStandardMaterial;
  matrices: number[];
  /** The mesh's own transform inside the file (it undoes the quantisation). */
  local: Matrix4;
  shadow: boolean;
  onPick?: () => void;
}) {
  const ref = useRef<InstancedMesh>(null);
  const count = matrices.length / 16;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    for (let i = 0; i < count; i++) {
      tmp.fromArray(matrices, i * 16).multiply(local);
      mesh.setMatrixAt(i, tmp);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices, local, count]);
  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, count]}
      castShadow={shadow}
      receiveShadow={shadow}
      onClick={
        onPick
          ? (e: ThreeEvent<MouseEvent>) => {
              if (e.delta > 6) return;
              e.stopPropagation();
              onPick();
            }
          : undefined
      }
      onPointerOver={onPick ? () => (document.body.style.cursor = "pointer") : undefined}
      onPointerOut={onPick ? () => (document.body.style.cursor = "") : undefined}
    />
  );
}

/** One simplified mesh per repeated family of the model, placed where the model places it. */
function Families({ kinds }: { kinds: PropKind[] }) {
  const gltf = useGLTF(PROPS_URL, false, true);
  const setUtility = useApp((s) => s.setUtility);
  const setMode = useApp((s) => s.setMode);

  const items = useMemo(() => {
    const out: {
      key: string;
      geometry: BufferGeometry;
      material: MeshStandardMaterial;
      matrices: number[];
      local: Matrix4;
      shadow: boolean;
      utility?: UtilityId;
    }[] = [];
    const lit: MeshStandardMaterial[] = [];
    for (const kind of kinds) {
      const mesh = gltf.scene.getObjectByName(kind.id) as Mesh | undefined;
      if (!mesh) continue;
      mesh.updateMatrix();
      const local = mesh.matrix.clone();
      for (const inPlant of [0, 1]) {
        const matrices: number[] = [];
        for (let i = 0; i < kind.count; i++) {
          if (kind.plant[i] !== inPlant) continue;
          for (let k = 0; k < 16; k++) matrices.push(kind.matrices[i * 16 + k]);
        }
        if (matrices.length === 0) continue;
        const cut = inPlant === 1 && CUT_CLASSES.has(kind.cls);
        const material = new MeshStandardMaterial({
          vertexColors: true,
          roughness: kind.cls === "vehicle" ? 0.35 : 0.7,
          metalness: kind.cls === "vehicle" || kind.cls === "utility" ? 0.25 : 0.05,
          side: kind.mirrored ? DoubleSide : FrontSide,
        });
        // Cleanroom doors read as doors against white panels.
        if (kind.cls === "door-clean") material.color = new Color("#7fb6d6");
        if (cut) material.clippingPlanes = [cutPlane];
        // Windows are lit from inside at night.
        if (kind.cls === "window") {
          material.emissive = new Color("#ffcf87");
          material.emissiveIntensity = 0;
          lit.push(material);
        }
        out.push({
          key: `${kind.id}-${inPlant}`,
          geometry: mesh.geometry,
          material,
          matrices,
          local,
          shadow: kind.cls !== "window" && kind.cls !== "louvre",
          utility: UTILITY_OF[kind.label],
        });
      }
    }
    return { out, lit };
  }, [gltf.scene, kinds]);

  useFrame(() => {
    for (const m of items.lit) m.emissiveIntensity = 1.5 * live.night * (1 - live.open);
  });

  return (
    <>
      {items.out.map((it) => (
        <Instances
          key={it.key}
          geometry={it.geometry}
          material={it.material}
          matrices={it.matrices}
          local={it.local}
          shadow={it.shadow}
          onPick={
            it.utility
              ? () => {
                  if (useApp.getState().mode !== "utilities") setMode("utilities");
                  setUtility(it.utility ?? null);
                }
              : undefined
          }
        />
      ))}
    </>
  );
}

/** Pallet racking: the model's rack is far too fine to draw 300 times, so it is rebuilt from its size. */
function Racks({ kind }: { kind: PropKind }) {
  const geometry = useMemo(() => {
    const [x0, y0, z0, x1, y1, z1] = kind.box;
    const parts: BufferGeometry[] = [];
    const paint = (g: BufferGeometry, hex: string) => {
      const c = new Color(hex);
      const n = g.getAttribute("position").count;
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(a, i * 3);
      g.setAttribute("color", new Float32BufferAttribute(a, 3));
      return g;
    };
    const box = (sx: number, sy: number, sz: number, cx: number, cy: number, cz: number, hex: string) => {
      const g = new BoxGeometry(sx, sy, sz).toNonIndexed();
      g.translate(cx, cy, cz);
      parts.push(paint(g, hex));
    };
    const w = x1 - x0;
    const d = y1 - y0;
    const h = z1 - z0;
    const post = 70;
    // Uprights (the family is drawn in millimetres, Z up).
    for (const x of [x0 + post / 2, x1 - post / 2])
      for (const y of [y0 + post / 2, y1 - post / 2]) box(post, post, h, x, y, z0 + h / 2, "#2d5f9a");
    const levels = [0.07, 0.36, 0.65, 0.94];
    const cartons = ["#b58a5c", "#a67c52", "#c29a6b", "#8e9aa3", "#3f7fb5"];
    levels.forEach((f, li) => {
      const z = z0 + h * f;
      box(w, d, 40, x0 + w / 2, y0 + d / 2, z, "#c9ced2");
      box(w, 50, 90, x0 + w / 2, y0 + 25, z - 55, "#e08a2c");
      box(w, 50, 90, x0 + w / 2, y1 - 25, z - 55, "#e08a2c");
      if (li === levels.length - 1) return;
      // Cartons on the shelf, deterministic so every bay looks stocked but not identical in rhythm.
      const n = 3;
      for (let i = 0; i < n; i++) {
        const cw = (w / n) * (0.62 + 0.1 * ((i + li) % 3));
        const ch = h * (0.13 + 0.035 * ((i * 2 + li) % 3));
        box(cw, d * 0.78, ch, x0 + (w / n) * (i + 0.5), y0 + d / 2, z + 20 + ch / 2, cartons[(i + li * 2) % cartons.length]);
      }
    });
    const g = mergeGeometries(parts);
    g.computeVertexNormals();
    return g;
  }, [kind.box]);
  const material = useMemo(() => new MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), []);
  const local = useMemo(() => new Matrix4(), []);
  return <Instances geometry={geometry} material={material} matrices={kind.matrices} local={local} shadow />;
}

/** Trees and shrubs stand where the model has them; the model's own trees are render assets, too heavy to draw. */
function Trees({ trees }: { trees: number[] }) {
  const trunk = useRef<InstancedMesh>(null);
  const crown = useRef<InstancedMesh>(null);
  const count = trees.length / 3;
  const geo = useMemo(
    () => ({
      trunk: new CylinderGeometry(0.12, 0.2, 1, 6).translate(0, 0.5, 0),
      crown: new IcosahedronGeometry(1, 1),
    }),
    [],
  );
  const mat = useMemo(
    () => ({
      trunk: new MeshStandardMaterial({ color: "#5b4636", roughness: 1 }),
      crown: new MeshStandardMaterial({ color: "#3d7a56", roughness: 0.95, flatShading: true }),
    }),
    [],
  );
  useLayoutEffect(() => {
    const o = new Object3D();
    const tint = new Color();
    for (let i = 0; i < count; i++) {
      const x = trees[i * 3];
      const z = trees[i * 3 + 1];
      const h = trees[i * 3 + 2];
      // A steady pseudo-random per tree, from where it stands.
      const r = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1;
      const height = h > 0 ? 5.2 + r * 2.6 : 1.1;
      const trunkH = h > 0 ? height * 0.42 : 0.2;
      o.position.set(x, -0.5, z);
      o.rotation.set(0, r * 6.28, 0);
      o.scale.set(1, trunkH, 1);
      o.updateMatrix();
      trunk.current?.setMatrixAt(i, o.matrix);
      const rad = h > 0 ? height * 0.34 : 0.75;
      o.position.set(x, -0.5 + trunkH + rad * 0.72, z);
      o.scale.set(rad, rad * (h > 0 ? 1.12 : 0.8), rad);
      o.updateMatrix();
      crown.current?.setMatrixAt(i, o.matrix);
      crown.current?.setColorAt(i, tint.setHSL(0.37 + r * 0.05, 0.36, 0.3 + r * 0.1));
    }
    for (const m of [trunk.current, crown.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [trees, count]);
  return (
    <>
      <instancedMesh ref={trunk} args={[geo.trunk, mat.trunk, count]} castShadow />
      <instancedMesh ref={crown} args={[geo.crown, mat.crown, count]} castShadow />
    </>
  );
}

/** A warm lamp at the head of every street light, lit at night. */
function Lamps({ kinds }: { kinds: PropKind[] }) {
  const ref = useRef<InstancedMesh>(null);
  const heads = useMemo(() => {
    const out: number[] = [];
    const m = new Matrix4();
    const v = new Vector3();
    for (const k of kinds) {
      if (k.label !== "Street light") continue;
      for (let i = 0; i < k.count; i++) {
        m.fromArray(k.matrices, i * 16);
        // Top of the family's own box (it is drawn Z up).
        v.set((k.box[0] + k.box[3]) / 2, (k.box[1] + k.box[4]) / 2, k.box[5]).applyMatrix4(m);
        out.push(v.x, v.y, v.z);
      }
    }
    return out;
  }, [kinds]);
  const geo = useMemo(() => new IcosahedronGeometry(0.42, 1), []);
  const mat = useMemo(() => new MeshStandardMaterial({ color: "#2a2f33", emissive: "#ffd9a0", emissiveIntensity: 0 }), []);
  useLayoutEffect(() => {
    const o = new Object3D();
    for (let i = 0; i < heads.length / 3; i++) {
      o.position.set(heads[i * 3], heads[i * 3 + 1], heads[i * 3 + 2]);
      o.updateMatrix();
      ref.current?.setMatrixAt(i, o.matrix);
    }
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [heads]);
  useFrame(() => {
    mat.emissiveIntensity = 5 * live.night;
  });
  if (heads.length === 0) return null;
  return <instancedMesh ref={ref} args={[geo, mat, heads.length / 3]} frustumCulled={false} />;
}

export function Props() {
  const props = useData((s) => s.props);
  const kinds = props?.kinds;
  const families = useMemo(() => kinds?.filter((k) => k.cls !== "rack") ?? [], [kinds]);
  const rack = useMemo(() => kinds?.find((k) => k.cls === "rack"), [kinds]);
  if (!props) return null;
  return (
    <>
      <Families kinds={families} />
      <Lamps kinds={families} />
      {rack && <Racks kind={rack} />}
      <Trees trees={props.trees} />
    </>
  );
}

useGLTF.preload(PROPS_URL, false, true);
