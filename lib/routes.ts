/**
 * Routes through the production block: people, material, product and waste. Every route follows
 * REAL doors of the model: the walkable paths inside each room come from tools/ifc/pharma.mjs
 * (door to door, clear of the walls) and are chained here with a shortest-path search.
 * Which rooms a route visits is part of the illustrative zoning (lib/program.ts).
 */
import type { Plant } from "./program";
import type { RouteId } from "./store";

const CIRCULATION: ReadonlySet<string> = new Set(["corridor", "airlock", "change"]);

/** A stop: a room number, or "out:<room>" for that room's door to outdoors. */
type Stop = number | `out:${number}`;

export interface RouteSpec {
  id: RouteId;
  label: string;
  color: string;
  /** Rooms the route visits, in order. */
  stops: Stop[];
  /** One line on what the route shows. */
  note: string;
}

export const ROUTES: readonly RouteSpec[] = [
  {
    id: "people",
    label: "People",
    color: "#6FE3FF",
    stops: ["out:21", 21, 51, 79, 78, 104, 154, 120],
    note: "Entrance lobby, shoe change and change room, then the clean corridor into a process room.",
  },
  {
    id: "material",
    label: "Material",
    color: "#FFB547",
    stops: ["out:1", 1, 25, 52, 82, 138, 126],
    note: "Receiving bay through two airlocks to the warehouse, then dispensing and on to granulation.",
  },
  {
    id: "product",
    label: "Product",
    color: "#5FE3B0",
    stops: [138, 126, 120, 176, 187, 102, 151, 193, 116],
    note: "From dispensed powder to a packed, released batch.",
  },
  {
    id: "waste",
    label: "Waste",
    color: "#FF6B6B",
    stops: [176, "out:104"],
    note: "Out through the peripheral corridor, never back through a process room.",
  },
];

export interface JourneyStep {
  room: number;
  title: string;
  body: string;
}

/** The product's journey, room by room (the "Product" route). */
export const JOURNEY: readonly JourneyStep[] = [
  { room: 138, title: "Dispensing", body: "Each raw material is weighed for the batch under a downflow booth, so powder never reaches the operator." },
  { room: 126, title: "Granulation", body: "Powders are mixed, wetted, granulated and dried into free-flowing granules." },
  { room: 120, title: "Blending", body: "Granules are blended with lubricant in a closed bin, ready for the press." },
  { room: 176, title: "Compression", body: "Rotary presses turn the blend into tablets, checked for weight and hardness as they run." },
  { room: 187, title: "Coating", body: "Tablets tumble in a perforated pan while the coat is sprayed on and dried." },
  { room: 102, title: "Primary packing", body: "Tablets are sealed into blisters: the last room where the product is open to the air." },
  { room: 151, title: "Secondary packing", body: "Blisters go into cartons with a leaflet, then into shippers, each coded and checked." },
  { room: 193, title: "Finished goods warehouse", body: "Packed batches wait on the racks for quality release." },
  { room: 116, title: "Dispatch", body: "Released stock leaves through the dispatch bay." },
];

export interface BuiltRoute {
  id: RouteId;
  color: string;
  /** x, z pairs. */
  points: number[];
  /** Metres along the route at each point. */
  at: number[];
  length: number;
  /** Rooms the route passes through, in order. */
  rooms: number[];
  /** Distance along the route at which each stop room is reached (label point), by room index. */
  marks: { room: number; at: number }[];
  /** Hops between stops that no chain of doors joins. */
  gaps: number;
  /** Doors the route goes through that are proposed, not modelled. */
  proposed: number;
}

/** Node ids: door d -> d, room r's label point -> doors + r. */
export function buildRoutes(plant: Plant): BuiltRoute[] {
  const nd = plant.doors.length;
  const nodeOfRoom = (r: number) => nd + r;
  const edges = new Map<number, { to: number; len: number; pts: number[]; room: number }[]>();
  const addEdge = (a: number, b: number, len: number, pts: number[], room: number) => {
    let list = edges.get(a);
    if (!list) edges.set(a, (list = []));
    list.push({ to: b, len, pts, room });
  };
  for (const l of plant.links) {
    const a = l.a < 0 ? nodeOfRoom(l.r) : l.a;
    const b = l.b < 0 ? nodeOfRoom(l.r) : l.b;
    addEdge(a, b, l.len, l.pts, l.r);
    const rev: number[] = [];
    for (let i = l.pts.length - 2; i >= 0; i -= 2) rev.push(l.pts[i], l.pts[i + 1]);
    addEdge(b, a, l.len, rev, l.r);
  }

  const roomIndex = (no: number) => plant.rooms.findIndex((r) => r.no === no);
  const nodeOf = (stop: Stop): number => {
    if (typeof stop === "number") return nodeOfRoom(roomIndex(stop));
    const room = roomIndex(Number(stop.slice(4)));
    const door = plant.doors.find((d) => (d.a === room && d.b === -2) || (d.b === room && d.a === -2));
    return door ? door.i : nodeOfRoom(room);
  };

  /** Dijkstra between two nodes: the chain of edges, or null. */
  const path = (from: number, to: number) => {
    const dist = new Map<number, number>([[from, 0]]);
    const prev = new Map<number, { node: number; edge: { to: number; len: number; pts: number[]; room: number } }>();
    const open = new Set<number>([from]);
    while (open.size) {
      let cur = -1;
      let best = Infinity;
      for (const n of open) {
        const d = dist.get(n) ?? Infinity;
        if (d < best) {
          best = d;
          cur = n;
        }
      }
      open.delete(cur);
      if (cur === to) break;
      for (const e of edges.get(cur) ?? []) {
        // Label points are places to stop at, not to walk through.
        if (e.to >= nd && e.to !== to) continue;
        // Walking straight through a process room costs extra: routes keep to corridors and airlocks.
        const transit = cur < nd && e.to < nd && !CIRCULATION.has(plant.rooms[e.room].fn);
        const d = best + e.len + 1.2 + (transit ? 60 : 0);
        if (d < (dist.get(e.to) ?? Infinity)) {
          dist.set(e.to, d);
          prev.set(e.to, { node: cur, edge: e });
          open.add(e.to);
        }
      }
    }
    if (!prev.has(to)) return null;
    const chain: { to: number; len: number; pts: number[]; room: number }[] = [];
    for (let n = to; n !== from; ) {
      const p = prev.get(n);
      if (!p) return null;
      chain.push(p.edge);
      n = p.node;
    }
    return chain.reverse();
  };

  return ROUTES.map((spec) => {
    const points: number[] = [];
    const at: number[] = [];
    const rooms: number[] = [];
    const marks: { room: number; at: number }[] = [];
    let length = 0;
    let gaps = 0;
    const through = new Set<number>();
    const push = (x: number, z: number) => {
      const n = points.length;
      if (n >= 2) {
        const d = Math.hypot(x - points[n - 2], z - points[n - 1]);
        if (d < 0.02) return;
        length += d;
      }
      points.push(x, z);
      at.push(length);
    };
    for (let i = 0; i < spec.stops.length - 1; i++) {
      const a = nodeOf(spec.stops[i]);
      const b = nodeOf(spec.stops[i + 1]);
      const chain = path(a, b);
      if (i === 0 && typeof spec.stops[0] === "number") marks.push({ room: roomIndex(spec.stops[0]), at: 0 });
      if (!chain) {
        gaps++;
        continue;
      }
      for (const e of chain) {
        if (e.to < nd && plant.doors[e.to].proposed) through.add(e.to);
        if (rooms[rooms.length - 1] !== e.room) rooms.push(e.room);
        for (let k = 0; k < e.pts.length; k += 2) push(e.pts[k], e.pts[k + 1]);
      }
      const stop = spec.stops[i + 1];
      if (typeof stop === "number") marks.push({ room: roomIndex(stop), at: length });
    }
    return { id: spec.id, color: spec.color, points, at, length, rooms, marks, gaps, proposed: through.size };
  });
}

/** Point on a route at a distance along it: writes x, z into out. */
export function pointAt(route: BuiltRoute, d: number, out: [number, number]): [number, number] {
  const { at, points } = route;
  if (at.length === 0) return out;
  const t = Math.max(0, Math.min(route.length, d));
  let lo = 0;
  let hi = at.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (at[mid] <= t) lo = mid;
    else hi = mid;
  }
  const span = at[hi] - at[lo] || 1;
  const f = (t - at[lo]) / span;
  out[0] = points[lo * 2] + (points[hi * 2] - points[lo * 2]) * f;
  out[1] = points[lo * 2 + 1] + (points[hi * 2 + 1] - points[lo * 2 + 1]) * f;
  return out;
}
