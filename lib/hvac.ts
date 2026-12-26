/**
 * Cleanroom HVAC laid out over the real rooms: air handling units on the service floor, supply
 * headers and branches, terminal filters in every ceiling, low-level returns.
 *
 * The model is architecture only (no ducts, no air handling units), so this layout is GENERATED
 * here from the rooms and their design basis (lib/program.ts). Every quantity the page shows
 * (terminals, duct length, air volume) is counted from this layout.
 */
import { MODEL } from "./pharmaModel";
import { TERMINAL_FLOW, ZONES, ZONE_INFO, type Plant, type Room, type Zone } from "./program";

export interface Duct {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  /** Width and height of the section, m. */
  w: number;
  h: number;
  kind: "supply" | "return";
  zone: Zone;
  /** 0..1: when it appears as the design run advances. */
  order: number;
}

export interface Terminal {
  x: number;
  y: number;
  z: number;
  room: number;
  /** Terminal HEPA filter (classified rooms) or a diffuser. */
  hepa: boolean;
  order: number;
}

export interface Ahu {
  zone: Zone;
  name: string;
  x: number;
  y: number;
  z: number;
  /** Supply air, m³/h. */
  flow: number;
  rooms: number;
  order: number;
}

export interface Riser {
  x: number;
  z: number;
  top: number;
  room: number;
  order: number;
}

export interface HvacDesign {
  ducts: Duct[];
  /** Chilled water flow and return, from the yard side to each unit. */
  water: Duct[];
  terminals: Terminal[];
  ahus: Ahu[];
  risers: Riser[];
  totals: {
    ahus: number;
    hepa: number;
    diffusers: number;
    risers: number;
    supplyLength: number;
    returnLength: number;
    /** m³/h. */
    flow: number;
    cfm: number;
    waterLength: number;
    /** Cooling for the supply air, tons of refrigeration (sample rule, see COOLING_CFM_PER_TON). */
    coolingTons: number;
  };
}

/** Service floor level (the mezzanine slab), or just above the cut when the model has none. */
const DECK = MODEL.mezz ?? 4;
const Y_SUPPLY = DECK + 1.25;
const Y_RETURN = DECK + 2.15;
/** Sample rule for the cooling a cleanroom air side needs: one ton of refrigeration per this many cfm. */
export const COOLING_CFM_PER_TON = 400;
/** Largest air handling unit, m³/h. */
const AHU_MAX = 60000;

/** Section of a duct for an air volume (m³/h) at a velocity (m/s): 2:1, within sheet-metal sizes. */
function section(flow: number, velocity: number): [number, number] {
  const area = flow / 3600 / velocity;
  const h = Math.min(1.1, Math.max(0.2, Math.sqrt(area / 2)));
  const w = Math.min(1.8, Math.max(0.25, area / h));
  return [Math.round(w * 20) / 20, Math.round(h * 20) / 20];
}

/** Ceiling points for a room's terminals: an even grid, kept inside the room and off its walls. */
function terminalPoints(room: Room, plant: Plant): [number, number][] {
  const n = room.terminals;
  const [x0, z0, x1, z1] = room.bbox;
  const inside = (x: number, z: number, m: number) =>
    plant.roomAt(x, z) === room.i &&
    plant.roomAt(x - m, z) === room.i &&
    plant.roomAt(x + m, z) === room.i &&
    plant.roomAt(x, z - m) === room.i &&
    plant.roomAt(x, z + m) === room.i;
  let best: [number, number][] = [];
  for (let attempt = 0; attempt < 6; attempt++) {
    const step = Math.sqrt(room.area / n) * (1 - attempt * 0.11);
    const margin = Math.min(0.7, step * 0.3);
    const nx = Math.max(1, Math.round((x1 - x0) / step));
    const nz = Math.max(1, Math.round((z1 - z0) / step));
    const pts: [number, number][] = [];
    for (let j = 0; j < nz; j++)
      for (let i = 0; i < nx; i++) {
        const x = x0 + ((i + 0.5) * (x1 - x0)) / nx;
        const z = z0 + ((j + 0.5) * (z1 - z0)) / nz;
        if (inside(x, z, margin)) pts.push([x, z]);
      }
    if (pts.length > best.length) best = pts;
    if (pts.length >= n) break;
  }
  if (best.length === 0) return [[room.x, room.z]];
  if (best.length <= n) return best;
  // More candidates than terminals: keep them evenly spread.
  const out: [number, number][] = [];
  for (let k = 0; k < n; k++) out.push(best[Math.floor(((k + 0.5) * best.length) / n)]);
  return out;
}

export function designHvac(plant: Plant): HvacDesign {
  const ducts: Duct[] = [];
  const terminals: Terminal[] = [];
  const ahus: Ahu[] = [];
  const risers: Riser[] = [];
  let supplyLength = 0;
  let returnLength = 0;
  let longest = 1;

  const duct = (kind: Duct["kind"], zone: Zone, a: [number, number, number], b: [number, number, number], flow: number, velocity: number, dist: number) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (len < 0.05) return;
    const [w, h] = section(flow, velocity);
    ducts.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], w, h, kind, zone, order: dist });
    if (kind === "supply") supplyLength += len;
    else returnLength += len;
    if (dist > longest) longest = dist;
  };

  for (const zone of ZONES) {
    const rooms = plant.rooms.filter((r) => r.zone === zone).sort((a, b) => a.x - b.x);
    if (rooms.length === 0) continue;
    const total = rooms.reduce((n, r) => n + r.supply, 0);
    const units = Math.max(1, Math.ceil(total / AHU_MAX));
    // Split the zone's rooms, left to right, into one group per unit with about equal air.
    const groups: Room[][] = Array.from({ length: units }, () => []);
    let acc = 0;
    for (const r of rooms) {
      const g = Math.min(units - 1, Math.floor((acc + r.supply / 2) / (total / units)));
      groups[g].push(r);
      acc += r.supply;
    }
    groups.forEach((group, gi) => {
      if (group.length === 0) return;
      const flow = group.reduce((n, r) => n + r.supply, 0);
      // The header runs along X over the middle of its rooms.
      const zs = group.map((r) => r.z).sort((a, b) => a - b);
      const hz = Math.round(zs[zs.length >> 1] * 2) / 2;
      const xs = group.map((r) => r.x);
      const hx0 = Math.min(...xs);
      const hx1 = Math.max(...xs);
      const ax = (hx0 + hx1) / 2;
      const name = `${ZONE_INFO[zone].ahu}-${String(gi + 1).padStart(2, "0")}`;
      ahus.push({ zone, name, x: ax, y: DECK, z: hz, flow, rooms: group.length, order: 0 });

      // Header pieces between take-offs, sized by the air still to deliver beyond each one.
      for (const side of [-1, 1]) {
        const branch = group.filter((r) => (side < 0 ? r.x < ax : r.x >= ax)).sort((a, b) => side * (a.x - b.x));
        let remaining = branch.reduce((n, r) => n + r.supply, 0);
        let x = ax;
        for (const r of branch) {
          duct("supply", zone, [x, Y_SUPPLY, hz], [r.x, Y_SUPPLY, hz], remaining, 8, Math.abs(x - ax));
          duct("return", zone, [x, Y_RETURN, hz + 1.3], [r.x, Y_RETURN, hz + 1.3], remaining * 0.85, 7, Math.abs(x - ax));
          x = r.x;
          remaining -= r.supply;
        }
      }

      for (const r of group) {
        const classified = r.grade !== "NC" && r.grade !== "CNC";
        const along = Math.abs(r.x - ax);
        // Branch from the header to the room, then a run from terminal to terminal.
        const pts = terminalPoints(r, plant);
        const ceiling = Math.min(r.h, r.h > 6 ? 6.2 : r.h);
        // Nearest-neighbour chain from where the branch arrives.
        const chain: [number, number][] = [];
        const todo = [...pts];
        let cx = r.x;
        let cz = hz;
        while (todo.length) {
          let bi = 0;
          let bd = Infinity;
          todo.forEach((p, i) => {
            const d = Math.abs(p[0] - cx) + Math.abs(p[1] - cz);
            if (d < bd) {
              bd = d;
              bi = i;
            }
          });
          const [p] = todo.splice(bi, 1);
          chain.push(p);
          [cx, cz] = p;
        }
        let px = r.x;
        let pz = hz;
        let dist = along;
        let left = r.supply;
        const per = r.supply / chain.length;
        const yRun = Math.max(ceiling + 0.75, Math.min(Y_SUPPLY, ceiling + 1.6));
        // Down from the header level to the room's run.
        if (yRun < Y_SUPPLY - 0.05) duct("supply", zone, [px, Y_SUPPLY, pz], [px, yRun, pz], left, 6, dist);
        for (const [tx, tz] of chain) {
          // Dog-leg: along Z first, then X.
          if (Math.abs(tz - pz) > 0.05) {
            duct("supply", zone, [px, yRun, pz], [px, yRun, tz], left, 6, dist);
            dist += Math.abs(tz - pz);
          }
          if (Math.abs(tx - px) > 0.05) {
            duct("supply", zone, [px, yRun, tz], [tx, yRun, tz], left, 6, dist);
            dist += Math.abs(tx - px);
          }
          duct("supply", zone, [tx, yRun, tz], [tx, ceiling + 0.2, tz], per, 4, dist);
          terminals.push({ x: tx, y: ceiling, z: tz, room: r.i, hepa: classified, order: dist });
          px = tx;
          pz = tz;
          left -= per;
        }
        // Low-level returns in classified rooms: risers in the corners, up to the return header.
        if (classified) {
          const want = Math.max(1, Math.min(4, Math.round(r.terminals / 3)));
          const [x0, z0, x1, z1] = r.bbox;
          const corners: [number, number][] = [
            [x0 + 0.45, z0 + 0.45],
            [x1 - 0.45, z1 - 0.45],
            [x1 - 0.45, z0 + 0.45],
            [x0 + 0.45, z1 - 0.45],
          ];
          let placed = 0;
          for (const [rx, rz] of corners) {
            if (placed >= want || plant.roomAt(rx, rz) !== r.i) continue;
            placed++;
            const d = along + Math.abs(rz - hz);
            risers.push({ x: rx, z: rz, top: Y_RETURN, room: r.i, order: d });
            duct("return", zone, [rx, Y_RETURN, rz], [rx, Y_RETURN, hz + 1.3], (r.supply * 0.85) / want, 6, d);
            if (Math.abs(rx - r.x) > 0.3) duct("return", zone, [rx, Y_RETURN, hz + 1.3], [r.x, Y_RETURN, hz + 1.3], (r.supply * 0.85) / want, 6, d);
          }
        }
      }
    });
  }

  for (const d of ducts) d.order /= longest;
  for (const t of terminals) t.order = Math.min(1, t.order / longest);
  for (const r of risers) r.order = Math.min(1, r.order / longest);
  ducts.sort((a, b) => a.order - b.order);
  terminals.sort((a, b) => a.order - b.order);

  // Chilled water: a flow and return pair along the block's north side, in from the yard (east),
  // with a branch to every unit.
  const water: Duct[] = [];
  let waterLength = 0;
  if (ahus.length) {
    const zt = MODEL.plant[1] + 2.4;
    const y = DECK + 0.45;
    const east = MODEL.plant[2] - 1.2;
    const west = Math.min(...ahus.map((a) => a.x));
    const span = Math.max(1, east - west);
    ([["supply", 0], ["return", 0.5]] as const).forEach(([kind, off]) => {
      const pipe = (a: [number, number, number], b: [number, number, number], size: number, order: number) => {
        water.push({ ax: a[0], ay: a[1], az: a[2], bx: b[0], by: b[1], bz: b[2], w: size, h: size, kind, zone: "services", order });
        waterLength += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      };
      const stops = [...new Set(ahus.map((a) => a.x))].sort((p, q) => q - p);
      let x = east;
      for (const sx of stops) {
        pipe([x, y, zt + off], [sx, y, zt + off], 0.42, (east - x) / span);
        x = sx;
      }
      for (const a of ahus) pipe([a.x + off, y, zt + off], [a.x + off, y, a.z - 3.2], 0.26, (east - a.x) / span);
    });
    water.sort((a, b) => a.order - b.order);
  }

  const hepa = terminals.filter((t) => t.hepa).length;
  const flow = plant.totals.supply;
  return {
    ducts,
    water,
    terminals,
    ahus,
    risers,
    totals: {
      ahus: ahus.length,
      hepa,
      diffusers: terminals.length - hepa,
      risers: risers.length,
      supplyLength: Math.round(supplyLength),
      returnLength: Math.round(returnLength),
      flow,
      cfm: Math.round((flow * 0.5886) / 100) * 100,
      waterLength: Math.round(waterLength),
      coolingTons: Math.round((flow * 0.5886) / COOLING_CFM_PER_TON / 10) * 10,
    },
  };
}

/** Rated air of a room's terminals against what the room needs, as a ratio (1 = exactly enough). */
export function terminalMargin(room: Room): number {
  const classified = room.grade !== "NC" && room.grade !== "CNC";
  const per = classified ? TERMINAL_FLOW.hepa : room.h > 6 ? TERMINAL_FLOW.grille : TERMINAL_FLOW.diffuser;
  return (room.terminals * per) / Math.max(1, room.supply);
}
