/** Floor colour of every room for what is on screen (mode, filter, tool). */
import { Color } from "three";
import type { Derived } from "./derived";
import { terminalMargin } from "./hvac";
import { GRADE_INFO, ZONE_INFO, type Plant, type Room } from "./program";
import type { HvacView, Mode, RouteId, ToolId } from "./store";

export interface PaintState {
  mode: Mode;
  grade: string | null;
  check: string | null;
  route: RouteId;
  hvacView: HvacView;
  tool: ToolId;
}

export const NEUTRAL = new Color("#2b3a46");
const DIM = new Color("#1b2832");
const PASS = new Color("#5FE3B0");
const REVIEW = new Color("#FFB547");
const FLAG = new Color("#FF6B6B");

/** Pressure scale, Pa -> colour (deep blue at 0, warm at the top of the cascade). */
const PRESSURE: [number, Color][] = [
  [0, new Color("#263b4d")],
  [5, new Color("#2f6c94")],
  [15, new Color("#1BA3E0")],
  [25, new Color("#5FE3B0")],
  [30, new Color("#FFD166")],
  [45, new Color("#FF7A59")],
];

export function pressureColor(pa: number, out: Color): Color {
  for (let i = 0; i < PRESSURE.length - 1; i++) {
    const [a, ca] = PRESSURE[i];
    const [b, cb] = PRESSURE[i + 1];
    if (pa <= b) return out.copy(ca).lerp(cb, Math.max(0, (pa - a) / (b - a)));
  }
  return out.copy(PRESSURE[PRESSURE.length - 1][1]);
}

export const PRESSURE_STEPS = PRESSURE.map(([pa, c]) => ({ pa, color: `#${c.getHexString()}` }));

const gradeColor = new Map(Object.entries(GRADE_INFO).map(([k, v]) => [k, new Color(v.color)]));
const zoneColor = new Map(Object.entries(ZONE_INFO).map(([k, v]) => [k, new Color(v.color)]));

/** Rooms a model check points at, by check id. */
function flagged(plant: Plant, check: string | null): Set<number> | null {
  if (!check) return null;
  const c = plant.checks.find((x) => x.id === check);
  return c && c.rooms.length ? new Set(c.rooms) : null;
}

/** Rooms that need a second look before an airflow sign-off. */
export function needsReview(plant: Plant): Set<number> {
  const out = new Set<number>();
  for (const c of plant.checks) if (c.id === "steps" || c.id === "ceilings") for (const r of c.rooms) out.add(r);
  for (const r of plant.rooms) if (terminalMargin(r) < 1) out.add(r.i);
  return out;
}

/**
 * Writes each room's colour into `out` (r, g, b per room) and whether it waits for the tool's
 * sweep into `sweep` (1 = revealed as the tool runs).
 */
export function paintRooms(plant: Plant, derived: Derived, s: PaintState, out: Float32Array, sweep: Uint8Array): void {
  const flags = flagged(plant, s.check);
  const onRoute = s.mode === "flows" ? new Set(derived.routes.find((r) => r.id === s.route)?.rooms ?? []) : null;
  const review = s.mode === "tools" && s.tool === "airflow" ? needsReview(plant) : null;
  const c = new Color();
  const set = (r: Room, color: Color, k = 1) => {
    c.copy(DIM).lerp(color, k);
    out[r.i * 3] = c.r;
    out[r.i * 3 + 1] = c.g;
    out[r.i * 3 + 2] = c.b;
  };
  sweep.fill(0);
  for (const r of plant.rooms) {
    const grade = gradeColor.get(r.grade) ?? NEUTRAL;
    switch (s.mode) {
      case "cleanrooms":
        if (flags) set(r, flags.has(r.i) ? FLAG : grade, flags.has(r.i) ? 1 : 0.16);
        else set(r, grade, s.grade && s.grade !== r.grade ? 0.12 : 0.92);
        break;
      case "pressure":
        set(r, pressureColor(r.pa, c.clone()), 0.95);
        break;
      case "flows":
        set(r, grade, onRoute?.has(r.i) ? 0.62 : 0.2);
        break;
      case "hvac":
        if (s.hvacView === "zones") set(r, zoneColor.get(r.zone) ?? NEUTRAL, 0.9);
        else set(r, zoneColor.get(r.zone) ?? NEUTRAL, 0.26);
        break;
      case "tools":
        if (s.tool === "spaces") {
          set(r, grade, 0.8);
          sweep[r.i] = 1;
        } else if (s.tool === "zoning") {
          set(r, zoneColor.get(r.zone) ?? NEUTRAL, 0.9);
          sweep[r.i] = 1;
        } else if (s.tool === "airflow") {
          set(r, review?.has(r.i) ? REVIEW : PASS, 0.85);
          sweep[r.i] = 1;
        } else set(r, grade, 0.24);
        break;
      default:
        set(r, grade, 0.5);
    }
  }
}
