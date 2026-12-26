/**
 * The converted model's data files (public/models/pharma, written by tools/ifc/pharma.mjs):
 * rooms and doors of the production block, and where each repeated family stands.
 */
import { create } from "zustand";
import { buildPlant, type Plant } from "./program";

export interface RawRoom {
  id: string;
  /** Floor area, m². */
  area: number;
  /** Label point (the room's widest spot). */
  x: number;
  z: number;
  /** Width of the room at its label point, m. */
  width: number;
  bbox: [number, number, number, number];
  /** Clear height, m. */
  h: number;
  ceiled: boolean;
  /** Floor rectangles in cells: i0, j0, i1, j1 per rectangle. */
  rects: number[];
}

export interface RawDoor {
  x: number;
  z: number;
  w: number;
  h: number;
  alongX: boolean;
  /** Room index either side (-2 outdoors, -1 unknown). */
  a: number;
  b: number;
  cls: "door-clean" | "door" | "door-roller";
  /** Not in the model: proposed so the room can be reached (see tools/ifc/pharma.mjs). */
  proposed?: boolean;
  /** Thickness of the wall a proposed door stands in, m. */
  t?: number;
}

export interface RawLink {
  r: number;
  /** Door index, or -1 for the room's label point. */
  a: number;
  b: number;
  len: number;
  pts: number[];
}

export interface RoomsFile {
  res: number;
  origin: [number, number];
  rooms: RawRoom[];
  doors: RawDoor[];
  links: RawLink[];
}

export type PropClass =
  | "rack"
  | "vehicle"
  | "utility"
  | "fitout"
  | "site"
  | "door-clean"
  | "door-roller"
  | "door"
  | "window"
  | "louvre";

export interface PropKind {
  id: string;
  cls: PropClass;
  label: string;
  count: number;
  /** Local bounding box: x0, y0, z0, x1, y1, z1. */
  box: number[];
  mirrored: boolean;
  /** 16 numbers per instance, column-major. */
  matrices: number[];
  /** 1 when the instance stands in the production block. */
  plant: number[];
  tris?: number;
}

export interface PropsFile {
  kinds: PropKind[];
  /** x, z, height (0 = shrub) per tree. */
  trees: number[];
}

interface DataState {
  plant: Plant | null;
  props: PropsFile | null;
  error: string | null;
  load: () => void;
}

const BASE = "/models/pharma";
let started = false;

export const useData = create<DataState>((set) => ({
  plant: null,
  props: null,
  error: null,
  load: () => {
    if (started) return;
    started = true;
    Promise.all([
      fetch(`${BASE}/rooms.json`).then((r) => r.json() as Promise<RoomsFile>),
      fetch(`${BASE}/props.json`).then((r) => r.json() as Promise<PropsFile>),
    ])
      .then(([rooms, props]) => set({ plant: buildPlant(rooms), props }))
      .catch((e: unknown) => set({ error: e instanceof Error ? e.message : "Could not load the model data" }));
  },
}));
