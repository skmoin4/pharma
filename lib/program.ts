/**
 * The production block's programme: what each room is, its cleanroom grade and its design basis.
 *
 * The rooms themselves (outline, area, height, doors) are REAL: they are derived from the walls
 * and doors of the project's IFC by tools/ifc/pharma.mjs. The model carries no room names or
 * grades, so the names, grades and design values below are an ILLUSTRATIVE zoning laid over the
 * real plan. Every derived figure (air volume, terminal count, pressure step) is computed from
 * them, never typed in.
 */
// TODO(client): replace ASSIGN with the project's room schedule (room number, name, grade, AHU).
import type { RawDoor, RawLink, RawRoom, RoomsFile } from "./data";

export type Grade = "A" | "B" | "C" | "D" | "CNC" | "NC";
export const GRADES: readonly Grade[] = ["A", "B", "C", "D", "CNC", "NC"];

export type Zone = "osd" | "sterile" | "packing" | "lab" | "warehouse" | "admin" | "services";
export const ZONES: readonly Zone[] = ["osd", "sterile", "packing", "lab", "warehouse", "admin", "services"];

/** What happens in a room (drives the illustrative equipment and the routes). */
export type Fn =
  | "warehouse"
  | "store"
  | "corridor"
  | "airlock"
  | "change"
  | "sampling"
  | "dispensing"
  | "granulation"
  | "blending"
  | "compression"
  | "coating"
  | "capsule"
  | "wash"
  | "compounding"
  | "filling"
  | "capping"
  | "packing"
  | "lab"
  | "dispatch"
  | "office"
  | "amenity"
  | "canteen"
  | "utility";

export const GRADE_INFO: Record<Grade, { label: string; iso: string; color: string; acph: number; pa: number }> = {
  A: { label: "Grade A", iso: "ISO 5", color: "#C9A2FF", acph: 0, pa: 45 },
  B: { label: "Grade B", iso: "ISO 5 at rest · ISO 7 in operation", color: "#6FE3FF", acph: 60, pa: 45 },
  C: { label: "Grade C", iso: "ISO 7 at rest · ISO 8 in operation", color: "#5FE3B0", acph: 40, pa: 30 },
  D: { label: "Grade D", iso: "ISO 8 at rest", color: "#FFB547", acph: 20, pa: 15 },
  CNC: { label: "Controlled", iso: "Controlled, not classified", color: "#7FA3BD", acph: 12, pa: 5 },
  NC: { label: "General", iso: "Unclassified", color: "#52687A", acph: 6, pa: 0 },
};

export const ZONE_INFO: Record<Zone, { label: string; ahu: string; color: string }> = {
  osd: { label: "Oral solid dosage", ahu: "AHU-OSD", color: "#FFB547" },
  sterile: { label: "Sterile injectables", ahu: "AHU-STR", color: "#6FE3FF" },
  packing: { label: "Packing", ahu: "AHU-PKG", color: "#5FE3B0" },
  lab: { label: "Quality control", ahu: "AHU-QC", color: "#C9A2FF" },
  warehouse: { label: "Warehouse", ahu: "AHU-WH", color: "#7FA3BD" },
  admin: { label: "Offices and amenities", ahu: "AHU-ADM", color: "#F58FB1" },
  services: { label: "Circulation and services", ahu: "AHU-GEN", color: "#9FB3C1" },
};

type Spec = readonly [name: string, grade: Grade, fn: Fn, zone: Zone, pa?: number];

/** Room number (R###) -> name, grade, function, AHU zone, and a pressure when it is not the grade's. */
const ASSIGN: Record<number, Spec> = {
  // Warehouse wing
  82: ["Raw and packing material warehouse", "NC", "warehouse", "warehouse"],
  186: ["Quarantine store", "NC", "warehouse", "warehouse"],
  194: ["Approved material store", "NC", "warehouse", "warehouse"],
  200: ["Warehouse corridor", "NC", "corridor", "warehouse"],
  196: ["Warehouse office", "NC", "office", "warehouse"],
  185: ["Flammable store", "NC", "store", "warehouse"],
  165: ["Cold room 2 to 8 °C", "NC", "store", "warehouse"],
  152: ["Controlled substances store", "NC", "store", "warehouse"],
  124: ["Battery charging", "NC", "utility", "warehouse"],
  119: ["Pallet store", "NC", "store", "warehouse"],
  113: ["Rejected material store", "NC", "store", "warehouse"],
  // Receiving
  36: ["Goods receipt office", "NC", "office", "warehouse"],
  1: ["Receiving bay", "NC", "dispatch", "warehouse"],
  53: ["Receiving corridor", "NC", "corridor", "warehouse"],
  37: ["Incoming quarantine", "CNC", "store", "warehouse"],
  2: ["Pallet wash", "CNC", "wash", "warehouse"],
  3: ["De-cartoning", "CNC", "store", "warehouse"],
  4: ["Incoming weighing", "CNC", "sampling", "warehouse"],
  26: ["Raw material sampling", "D", "sampling", "osd"],
  27: ["Sample store", "CNC", "store", "lab"],
  54: ["Material airlock", "CNC", "airlock", "osd"],
  52: ["Receiving airlock 2", "CNC", "airlock", "warehouse"],
  25: ["Receiving airlock 1", "CNC", "airlock", "warehouse"],
  // Material entry to the core
  175: ["Sampling booth", "D", "sampling", "osd"],
  157: ["Material airlock", "D", "airlock", "osd"],
  153: ["De-dusting", "CNC", "airlock", "osd"],
  138: ["Dispensing booth 1", "D", "dispensing", "osd"],
  125: ["Dispensing booth 2", "D", "dispensing", "osd"],
  117: ["Dispensing booth 3", "D", "dispensing", "osd"],
  107: ["Dispensed material staging", "D", "store", "osd"],
  // Oral solid dosage
  83: ["Packed goods hold", "CNC", "store", "packing"],
  126: ["Granulation suite", "D", "granulation", "osd"],
  176: ["Compression hall", "D", "compression", "osd"],
  187: ["Coating suite", "D", "coating", "osd"],
  181: ["Coating solution preparation", "D", "compounding", "osd"],
  166: ["In-process control laboratory", "D", "lab", "osd"],
  158: ["Capsule filling", "D", "capsule", "osd"],
  139: ["Punch and die store", "D", "store", "osd"],
  120: ["Blending room", "D", "blending", "osd"],
  102: ["Primary packing", "D", "packing", "packing"],
  84: ["Equipment wash", "D", "wash", "osd"],
  85: ["Clean equipment store", "D", "store", "osd"],
  69: ["Cleaning store", "CNC", "store", "osd"],
  70: ["In-process sample store", "D", "store", "osd"],
  154: ["Clean corridor, solid dosage", "D", "corridor", "osd", 25],
  // Sterile injectables
  77: ["Clean corridor, injectables", "D", "corridor", "sterile", 25],
  118: ["Aseptic filling room", "B", "filling", "sterile"],
  101: ["Solution compounding", "C", "compounding", "sterile"],
  115: ["Capping and sealing", "C", "capping", "sterile"],
  110: ["Garment washing and sterilisation", "D", "wash", "sterile"],
  112: ["Material airlock, filling", "C", "airlock", "sterile"],
  109: ["Material airlock, compounding", "D", "airlock", "sterile"],
  127: ["Personnel airlock 1, filling", "C", "airlock", "sterile"],
  121: ["Personnel airlock 2, filling", "C", "airlock", "sterile"],
  114: ["Material pass-through, filling", "C", "airlock", "sterile"],
  111: ["Exit airlock, filling", "C", "airlock", "sterile"],
  108: ["Personnel airlock, compounding", "D", "airlock", "sterile"],
  103: ["Material airlock 2, compounding", "D", "airlock", "sterile"],
  94: ["Exit airlock, compounding", "D", "airlock", "sterile"],
  88: ["Waste airlock", "D", "airlock", "sterile"],
  95: ["Sterile garment store", "C", "store", "sterile"],
  96: ["Garment pass-through", "D", "airlock", "sterile"],
  150: ["Change corridor", "D", "corridor", "sterile"],
  140: ["Primary change, men", "D", "change", "sterile"],
  144: ["Primary change, women", "D", "change", "sterile"],
  143: ["Hand wash", "D", "change", "sterile"],
  141: ["Secondary change 1", "C", "change", "sterile"],
  142: ["Secondary change 2", "C", "change", "sterile"],
  145: ["Cross-over bench", "C", "change", "sterile"],
  146: ["Garment store 1", "D", "store", "sterile"],
  147: ["Garment store 2", "D", "store", "sterile"],
  128: ["Sterile gowning", "C", "change", "sterile"],
  131: ["Air shower 1", "C", "airlock", "sterile"],
  132: ["Air shower 2", "C", "airlock", "sterile"],
  133: ["Final gowning", "B", "change", "sterile"],
  129: ["Airlock lobby", "C", "airlock", "sterile"],
  134: ["De-gowning", "D", "change", "sterile"],
  122: ["Used garment hold", "D", "store", "sterile"],
  89: ["Gowning lobby", "D", "change", "sterile"],
  90: ["Gowning, stage 1", "D", "change", "sterile"],
  91: ["Gowning, stage 2", "C", "change", "sterile"],
  86: ["Hand wash", "D", "change", "sterile"],
  87: ["Shoe change", "D", "change", "sterile"],
  72: ["Change room, men", "D", "change", "sterile"],
  73: ["Change room, women", "D", "change", "sterile"],
  74: ["Garment issue", "D", "store", "sterile"],
  71: ["Entry airlock", "CNC", "airlock", "sterile"],
  75: ["Exit airlock", "CNC", "airlock", "sterile"],
  76: ["Used garments", "CNC", "store", "sterile"],
  // Quality control
  191: ["Quality control laboratory", "CNC", "lab", "lab"],
  198: ["Microbiology laboratory", "D", "lab", "lab"],
  197: ["Balance room", "CNC", "lab", "lab"],
  195: ["Instrument room", "CNC", "lab", "lab"],
  188: ["Stability chambers", "CNC", "lab", "lab"],
  182: ["Wet chemistry", "CNC", "lab", "lab"],
  183: ["Sample receipt", "CNC", "store", "lab"],
  177: ["Laboratory corridor", "CNC", "corridor", "lab"],
  189: ["Sterility test room", "B", "lab", "lab"],
  190: ["Incubator room", "D", "lab", "lab"],
  178: ["Media preparation", "D", "lab", "lab"],
  179: ["Retained samples", "CNC", "store", "lab"],
  167: ["Reagent store", "CNC", "store", "lab"],
  168: ["Chromatography room", "CNC", "lab", "lab"],
  172: ["Gas chromatography", "CNC", "lab", "lab"],
  173: ["Glass wash", "CNC", "wash", "lab"],
  169: ["Autoclave room", "D", "wash", "lab"],
  170: ["Laminar flow room", "C", "lab", "lab"],
  171: ["Culture room", "D", "lab", "lab"],
  159: ["Decontamination", "D", "wash", "lab"],
  160: ["Environmental monitoring", "D", "lab", "lab"],
  155: ["Documentation cell", "CNC", "office", "lab"],
  161: ["Laboratory change", "D", "change", "lab"],
  162: ["Laboratory airlock", "C", "airlock", "lab"],
  // Packing and finished goods
  151: ["Secondary packing hall", "CNC", "packing", "packing"],
  163: ["Coding and serialisation", "CNC", "packing", "packing"],
  148: ["Packing material staging", "CNC", "store", "packing"],
  135: ["Carton and shipper store", "CNC", "store", "packing"],
  164: ["Packing corridor", "CNC", "corridor", "packing"],
  174: ["Printed material store", "CNC", "store", "packing"],
  156: ["Leaflet store", "CNC", "store", "packing"],
  149: ["Engineering workshop", "NC", "utility", "services"],
  136: ["Spare parts store", "NC", "store", "services"],
  137: ["Tool crib", "NC", "store", "services"],
  130: ["Service passage", "NC", "corridor", "services"],
  193: ["Finished goods warehouse", "NC", "warehouse", "warehouse"],
  201: ["Finished goods cold store", "NC", "store", "warehouse"],
  199: ["Finished goods quarantine", "NC", "store", "warehouse"],
  192: ["Rejected goods", "NC", "store", "warehouse"],
  184: ["Returned goods", "NC", "store", "warehouse"],
  180: ["Label control room", "CNC", "store", "packing"],
  116: ["Dispatch bay", "NC", "dispatch", "warehouse"],
  123: ["Dispatch office", "NC", "office", "warehouse"],
  105: ["Security", "NC", "office", "admin"],
  106: ["Driver waiting", "NC", "amenity", "admin"],
  // Circulation
  104: ["Peripheral corridor", "CNC", "corridor", "services"],
  // Offices and amenities
  92: ["Production office", "NC", "office", "admin"],
  93: ["Quality assurance office", "NC", "office", "admin"],
  97: ["Records room", "NC", "store", "admin"],
  98: ["Plant head", "NC", "office", "admin"],
  99: ["Training room", "NC", "office", "admin"],
  100: ["Meeting room", "NC", "office", "admin"],
  81: ["Server room", "NC", "utility", "services"],
  78: ["Change room, men", "CNC", "change", "admin"],
  79: ["Shoe change and cross-over", "CNC", "change", "admin"],
  80: ["Change room, women", "CNC", "change", "admin"],
  67: ["Garment issue and laundry", "CNC", "store", "admin"],
  65: ["Visitor gowning", "CNC", "change", "admin"],
  66: ["Hand wash", "CNC", "change", "admin"],
  51: ["Entrance corridor", "NC", "corridor", "admin"],
  68: ["Canteen", "NC", "canteen", "admin"],
  20: ["Reception", "NC", "office", "admin"],
  21: ["Entrance lobby", "NC", "corridor", "admin"],
  22: ["Visitor lounge", "NC", "amenity", "admin"],
  23: ["Pantry", "NC", "amenity", "admin"],
  7: ["First aid room", "NC", "amenity", "admin"],
  11: ["Documentation", "NC", "office", "admin"],
  12: ["Regulatory affairs", "NC", "office", "admin"],
  13: ["Quality assurance records", "NC", "office", "admin"],
  14: ["Purchase office", "NC", "office", "admin"],
  15: ["Accounts", "NC", "office", "admin"],
  48: ["Washroom, men", "NC", "amenity", "admin"],
  49: ["Washroom, women", "NC", "amenity", "admin"],
  38: ["Lockers, men", "NC", "amenity", "admin"],
  39: ["Lockers, women", "NC", "amenity", "admin"],
  57: ["Amenity corridor", "NC", "corridor", "admin"],
  // Building services
  // Staff entry: the only door chain from outdoors to the peripheral corridor
  34: ["Service entrance", "NC", "change", "admin"],
  63: ["Service change room", "CNC", "change", "admin"],
  62: ["Hand wash and airlock", "CNC", "airlock", "admin"],
  33: ["Staff lockers", "NC", "amenity", "admin"],
  16: ["UPS room", "NC", "utility", "services"],
  17: ["Battery room", "NC", "utility", "services"],
  18: ["Data room", "NC", "utility", "services"],
  64: ["Service corridor", "NC", "corridor", "services"],
};

export interface Room extends RawRoom {
  /** Index in the plant's room list. */
  i: number;
  /** Room number, e.g. 126 for R126. */
  no: number;
  name: string;
  grade: Grade;
  fn: Fn;
  zone: Zone;
  /** Room volume, m³. */
  volume: number;
  /** Design room pressure against outdoors, Pa. */
  pa: number;
  /** Design air changes per hour. */
  acph: number;
  /** Supply air, m³/h (volume x air changes). */
  supply: number;
  /** Terminal filters (classified rooms) or diffusers. */
  terminals: number;
  /** Design temperature and relative humidity, as text. */
  temp: string;
  rh: string;
  /** Doors of this room (indices into Plant.doors), the model's and the proposed ones. */
  doors: number[];
  /** The model has no ceiling here: one is assumed at the height of the modelled ceilings. */
  ceilingProposed: boolean;
  /** True when the name comes from ASSIGN (else from the zone's default). */
  named: boolean;
}

export interface Door extends RawDoor {
  i: number;
  double: boolean;
}

export interface ModelCheck {
  id: string;
  label: string;
  detail: string;
  rooms: number[];
}

export interface Plant {
  res: number;
  origin: [number, number];
  rooms: Room[];
  doors: Door[];
  links: RawLink[];
  /** Room index at a point, -1 outside. */
  roomAt: (x: number, z: number) => number;
  totals: {
    area: number;
    classified: number;
    classifiedArea: number;
    supply: number;
    terminals: number;
    byGrade: Record<Grade, { rooms: number; area: number }>;
    byZone: Record<Zone, { rooms: number; area: number; supply: number }>;
  };
  /** Doors proposed where the model has none. */
  proposedDoors: number;
  checks: ModelCheck[];
}

/** Rated air per terminal, m³/h: a 610 x 1220 terminal filter, a 600 x 600 diffuser, a duct grille. */
export const TERMINAL_FLOW = { hepa: 1000, diffuser: 800, grille: 2400 } as const;

/** Rooms nobody named: a sensible default from where they stand and how big they are. */
function fallback(r: RawRoom): Spec {
  const south = r.z > 26;
  const east = r.x > 53;
  const west = r.x < -39;
  if (west) return [r.area < 12 ? "Store" : "Warehouse bay", "NC", "store", "warehouse"];
  if (south) return [r.area < 7 ? "Washroom" : r.area < 16 ? "Store" : "Office", "NC", r.area < 16 ? "amenity" : "office", "admin"];
  if (east) return [r.area < 12 ? "Store" : "Packing support", "CNC", "store", "packing"];
  if (r.z < -12 && r.x > 28) return [r.area < 8 ? "Laboratory store" : "Laboratory room", "CNC", "lab", "lab"];
  return [r.area < 9 ? "Airlock" : "Process support", "D", r.area < 9 ? "airlock" : "store", "osd"];
}

const designTemp = (fn: Fn, grade: Grade, name: string): [string, string] => {
  if (/Cold|cold/.test(name)) return ["2 to 8 °C", "Not controlled"];
  if (fn === "warehouse" || fn === "dispatch") return ["Below 25 °C", "Below 60 %"];
  if (fn === "capsule" || fn === "compression" || fn === "blending" || fn === "dispensing") return ["22 ± 2 °C", "45 ± 5 %"];
  if (grade === "A" || grade === "B" || grade === "C") return ["20 ± 2 °C", "45 ± 5 %"];
  if (grade === "D" || grade === "CNC") return ["22 ± 2 °C", "50 ± 5 %"];
  return ["24 ± 2 °C", "Comfort"];
};

export function buildPlant(file: RoomsFile): Plant {
  // Height of the ceilings the model does have: classified rooms without one are given the same.
  const heights = new Map<number, number>();
  for (const r of file.rooms) if (r.ceiled) heights.set(r.h, (heights.get(r.h) ?? 0) + 1);
  const typical = [...heights].sort((a, b) => b[1] - a[1])[0]?.[0];
  const rooms: Room[] = file.rooms.map((raw, i) => {
    const no = Number(raw.id.slice(1));
    const spec = ASSIGN[no] ?? fallback(raw);
    const [name, grade, fn, zone, paOverride] = spec;
    const info = GRADE_INFO[grade];
    // Warehouses breathe slowly and over their whole height; everything else by its grade.
    const acph = fn === "warehouse" || fn === "dispatch" ? 4 : grade === "A" ? 240 : info.acph;
    const ceilingProposed = typical !== undefined && !raw.ceiled && grade !== "NC" && grade !== "CNC";
    const h = ceilingProposed ? typical : raw.h;
    const volume = raw.area * h;
    const supply = Math.round((volume * acph) / 50) * 50;
    const classified = grade !== "NC" && grade !== "CNC";
    const per = classified ? TERMINAL_FLOW.hepa : h > 6 ? TERMINAL_FLOW.grille : TERMINAL_FLOW.diffuser;
    const terminals = Math.max(1, Math.min(72, Math.ceil(supply / per)));
    const [temp, rh] = designTemp(fn, grade, name);
    return {
      ...raw,
      h,
      ceilingProposed,
      i,
      no,
      name,
      grade,
      fn,
      zone,
      volume,
      pa: paOverride ?? info.pa,
      acph,
      supply,
      terminals,
      temp,
      rh,
      doors: [],
      named: no in ASSIGN,
    };
  });

  const doors: Door[] = file.doors.map((d, i) => ({ ...d, i, double: d.w > 1.25 }));
  for (const d of doors) {
    if (d.a >= 0) rooms[d.a].doors.push(d.i);
    if (d.b >= 0 && d.b !== d.a) rooms[d.b].doors.push(d.i);
  }

  // Airlocks and change rooms sit halfway between the rooms they join.
  const neighbours = (r: Room) =>
    r.doors.map((di) => {
      const d = doors[di];
      const other = d.a === r.i ? d.b : d.a;
      return other >= 0 ? rooms[other] : null;
    });
  for (const r of rooms) {
    if (r.fn !== "airlock" && r.fn !== "change") continue;
    if (r.no in ASSIGN && ASSIGN[r.no][4] !== undefined) continue;
    const ps = neighbours(r)
      .filter((n): n is Room => n !== null && n.fn !== "airlock" && n.fn !== "change")
      .map((n) => n.pa);
    if (ps.length < 2) continue;
    r.pa = Math.round((Math.max(...ps) + Math.min(...ps)) / 2 / 5) * 5;
  }

  // Point lookup: a 0.25 m grid of room indices built from the floor rectangles.
  const CELL = 0.25;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (const r of rooms) {
    x1 = Math.max(x1, r.bbox[2]);
    z1 = Math.max(z1, r.bbox[3]);
  }
  const [ox, oz] = file.origin;
  const gw = Math.ceil((x1 - ox) / CELL) + 1;
  const gh = Math.ceil((z1 - oz) / CELL) + 1;
  const grid = new Int16Array(gw * gh).fill(-1);
  const k = file.res / CELL;
  for (const r of rooms) {
    for (let n = 0; n < r.rects.length; n += 4) {
      const i0 = Math.floor(r.rects[n] * k + 0.5);
      const j0 = Math.floor(r.rects[n + 1] * k + 0.5);
      const i1 = Math.ceil(r.rects[n + 2] * k - 0.5);
      const j1 = Math.ceil(r.rects[n + 3] * k - 0.5);
      for (let j = j0; j < Math.max(j1, j0 + 1); j++) for (let i = i0; i < Math.max(i1, i0 + 1); i++) grid[j * gw + i] = r.i;
    }
  }
  const roomAt = (x: number, z: number) => {
    const i = Math.floor((x - ox) / CELL);
    const j = Math.floor((z - oz) / CELL);
    return i < 0 || j < 0 || i >= gw || j >= gh ? -1 : grid[j * gw + i];
  };

  const byGrade = Object.fromEntries(GRADES.map((g) => [g, { rooms: 0, area: 0 }])) as Plant["totals"]["byGrade"];
  const byZone = Object.fromEntries(ZONES.map((z) => [z, { rooms: 0, area: 0, supply: 0 }])) as Plant["totals"]["byZone"];
  let area = 0;
  let supply = 0;
  let terminals = 0;
  let classified = 0;
  let classifiedArea = 0;
  for (const r of rooms) {
    area += r.area;
    supply += r.supply;
    terminals += r.terminals;
    byGrade[r.grade].rooms++;
    byGrade[r.grade].area += r.area;
    byZone[r.zone].rooms++;
    byZone[r.zone].area += r.area;
    byZone[r.zone].supply += r.supply;
    if (r.grade !== "NC" && r.grade !== "CNC") {
      classified++;
      classifiedArea += r.area;
    }
  }

  // What the model itself still needs before a real design run (found, not assumed).
  const isClassified = (r: Room) => r.grade !== "NC" && r.grade !== "CNC";
  const proposed = doors.filter((d) => d.proposed).length;
  const noDoor = rooms.filter((r) => r.doors.every((di) => doors[di].proposed));
  const noCeiling = rooms.filter((r) => r.ceilingProposed);
  const steep = new Set<number>();
  for (const d of doors) {
    if (d.a < 0 || d.b < 0 || d.proposed) continue;
    if (Math.abs(rooms[d.a].pa - rooms[d.b].pa) > 20) {
      steep.add(d.a);
      steep.add(d.b);
    }
  }
  const outdoors = rooms.filter((r) => isClassified(r) && r.doors.some((di) => doors[di].a === -2 || doors[di].b === -2));
  const checks: ModelCheck[] = [
    {
      id: "spaces",
      label: "No room objects in the model",
      detail: `The IFC has no rooms or spaces. ${rooms.length} rooms were rebuilt from its walls and doors.`,
      rooms: [],
    },
    {
      id: "doors",
      label: "Rooms without a modelled door",
      detail: `Closed on every side in the model. ${proposed} doors are proposed (amber) so that every room can be reached.`,
      rooms: noDoor.map((r) => r.i),
    },
    {
      id: "ceilings",
      label: "Classified rooms without a ceiling",
      detail: `A ceiling is assumed at ${typical?.toFixed(2) ?? "?"} m, the height of the ceilings the model does have.`,
      rooms: noCeiling.map((r) => r.i),
    },
    {
      id: "steps",
      label: "Pressure step above 20 Pa at a door",
      detail: "A single door carries the step. Check for an airlock.",
      rooms: [...steep],
    },
    {
      id: "outdoors",
      label: "Classified rooms opening outdoors",
      detail: "A door leads straight outside.",
      rooms: outdoors.map((r) => r.i),
    },
  ];

  return {
    res: file.res,
    origin: file.origin,
    rooms,
    doors,
    links: file.links,
    roomAt,
    totals: { area, classified, classifiedArea, supply, terminals, byGrade, byZone },
    proposedDoors: proposed,
    checks,
  };
}

export const roomByNo = (plant: Plant, no: number): Room | undefined => plant.rooms.find((r) => r.no === no);

/** "R126" for a room. */
export const roomTag = (r: Room): string => `R${String(r.no).padStart(3, "0")}`;

export const fmt = (n: number): string => Math.round(n).toLocaleString("en-US");
