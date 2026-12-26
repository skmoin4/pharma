/**
 * Everything computed once from the loaded rooms: routes, the HVAC layout, room edges, and the
 * figures the tools report. Cached per plant.
 */
import { designHvac, type HvacDesign } from "./hvac";
import type { Plant } from "./program";
import { buildRoutes, type BuiltRoute } from "./routes";

/** A straight piece of a room's boundary (a wall face), with the normal pointing into the room. */
export interface Edge {
  room: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  nx: number;
  nz: number;
  len: number;
}

export interface Derived {
  routes: BuiltRoute[];
  hvac: HvacDesign;
  edges: Edge[];
  /** Room indices left to right: the order tools sweep the plan in. */
  rank: Float32Array;
  figures: {
    perimeter: number;
    /** Wall panel faces at a 1.2 m module. */
    panels: number;
    singleDoors: number;
    doubleDoors: number;
    shutters: number;
    cleanDoors: number;
  };
}

/** Wall panel module, m. */
export const PANEL = 1.2;

/** Boundary of a set of rectangles: the pieces of rectangle sides not shared with another rectangle. */
function boundary(rects: number[], horizontal: boolean): [number, number, number, boolean][] {
  // For horizontal lines: key = j, spans along i. `low` = the room lies on the +j side.
  const lines = new Map<number, { a: number; b: number; low: boolean }[]>();
  for (let n = 0; n < rects.length; n += 4) {
    const [i0, j0, i1, j1] = [rects[n], rects[n + 1], rects[n + 2], rects[n + 3]];
    const add = (key: number, a: number, b: number, low: boolean) => {
      let list = lines.get(key);
      if (!list) lines.set(key, (list = []));
      list.push({ a, b, low });
    };
    if (horizontal) {
      add(j0, i0, i1, true);
      add(j1, i0, i1, false);
    } else {
      add(i0, j0, j1, true);
      add(i1, j0, j1, false);
    }
  }
  const out: [number, number, number, boolean][] = [];
  for (const [key, spans] of lines) {
    const cuts = [...new Set(spans.flatMap((s) => [s.a, s.b]))].sort((x, y) => x - y);
    let start = -1;
    let side = false;
    const flush = (end: number) => {
      if (start >= 0) out.push([key, start, end, side]);
      start = -1;
    };
    for (let k = 0; k < cuts.length - 1; k++) {
      const mid = (cuts[k] + cuts[k + 1]) / 2;
      const low = spans.some((s) => s.low && s.a < mid && s.b > mid);
      const high = spans.some((s) => !s.low && s.a < mid && s.b > mid);
      if (low === high) {
        flush(cuts[k]);
        continue;
      }
      if (start >= 0 && side !== low) flush(cuts[k]);
      if (start < 0) {
        start = cuts[k];
        side = low;
      }
    }
    flush(cuts[cuts.length - 1]);
  }
  return out;
}

function roomEdges(plant: Plant): Edge[] {
  const edges: Edge[] = [];
  const [ox, oz] = plant.origin;
  const res = plant.res;
  for (const r of plant.rooms) {
    for (const [j, a, b, low] of boundary(r.rects, true)) {
      const len = (b - a) * res;
      if (len < 0.15) continue;
      edges.push({ room: r.i, x0: ox + a * res, z0: oz + j * res, x1: ox + b * res, z1: oz + j * res, nx: 0, nz: low ? 1 : -1, len });
    }
    for (const [i, a, b, low] of boundary(r.rects, false)) {
      const len = (b - a) * res;
      if (len < 0.15) continue;
      edges.push({ room: r.i, x0: ox + i * res, z0: oz + a * res, x1: ox + i * res, z1: oz + b * res, nx: low ? 1 : -1, nz: 0, len });
    }
  }
  return edges;
}

let cache: { plant: Plant; derived: Derived } | null = null;

export function derive(plant: Plant): Derived {
  if (cache?.plant === plant) return cache.derived;
  const edges = roomEdges(plant);
  const order = plant.rooms.map((r) => r.i).sort((a, b) => plant.rooms[a].x - plant.rooms[b].x);
  const rank = new Float32Array(plant.rooms.length);
  order.forEach((room, k) => (rank[room] = k / Math.max(1, order.length - 1)));
  // Figures are about the model's own doors.
  const doors = plant.doors.filter((d) => !d.proposed);
  const derived: Derived = {
    routes: buildRoutes(plant),
    hvac: designHvac(plant),
    edges,
    rank,
    figures: {
      perimeter: Math.round(edges.reduce((n, e) => n + e.len, 0)),
      panels: edges.reduce((n, e) => n + Math.max(1, Math.round(e.len / PANEL)), 0),
      singleDoors: doors.filter((d) => d.cls !== "door-roller" && !d.double).length,
      doubleDoors: doors.filter((d) => d.cls !== "door-roller" && d.double).length,
      shutters: doors.filter((d) => d.cls === "door-roller").length,
      cleanDoors: doors.filter((d) => d.cls === "door-clean").length,
    },
  };
  cache = { plant, derived };
  return derived;
}
