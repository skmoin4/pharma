#!/usr/bin/env node
/**
 * Pharma campus (architectural IFC from Revit) -> assets for the explorer.
 *
 *   node --max-old-space-size=12000 tools/ifc/pharma.mjs [path/to/model.ifc] [--fresh]
 *
 * The IFC is the client's project data: it stays outside this folder (default ../HVAX_ARC_R0.ifc)
 * and is never committed. Only geometry, generic labels and numbers leave it.
 *
 * Writes:
 *   public/models/pharma/site.glb    the campus: roads, hardstand, other buildings, pipe rack
 *   public/models/pharma/plant.glb   the production block, one node per part (shell, partition,
 *                                    caps, glass, structure, mezz, ceiling, roof ...) so the app
 *                                    can lift the roof and cut the walls
 *   public/models/pharma/props.glb   one simplified mesh per repeated family (cars, doors, chillers)
 *   public/models/pharma/props.json  where each family is placed (instance matrices), trees, racks
 *   public/models/pharma/rooms.json  rooms of the production block, derived from its walls
 *                                    (the model has no room objects): area, label point, floor
 *                                    rectangles, height, and the doors that join them
 *   lib/pharmaModel.ts               generated: frame, plant rectangle, buildings, counts
 *
 * Site frame: metres, Y up, plinth finish of the production block at y = 0, the block's long
 * side along X and its entrances towards +Z. The block is centred on the origin.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Document, NodeIO } from "@gltf-transform/core";
import { EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { creaseNormals, ROOT } from "./geom.mjs";
import { loadParse } from "./parse.mjs";

const args = process.argv.slice(2);
const fresh = args.includes("--fresh");
const SRC = path.resolve(args.find((a) => !a.startsWith("--")) ?? path.join(ROOT, "../HVAX_ARC_R0.ifc"));
const OUT = path.join(ROOT, "public/models/pharma");
const DEBUG = path.join(ROOT, "tools/ifc/out");
mkdirSync(OUT, { recursive: true });

await MeshoptSimplifier.ready;
await MeshoptEncoder.ready;
const { geoms, elements } = await loadParse(SRC, fresh);

/* ------------------------------------------------------------------ */
/* Matrices (column-major 4x4, as web-ifc gives them)                 */
/* ------------------------------------------------------------------ */

function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}

function invert(m) {
  const [a00, a01, a02, a03, a10, a11, a12, a13, a20, a21, a22, a23, a30, a31, a32, a33] = m;
  const b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  const d = 1 / det;
  return [
    (a11 * b11 - a12 * b10 + a13 * b09) * d, (a02 * b10 - a01 * b11 - a03 * b09) * d,
    (a31 * b05 - a32 * b04 + a33 * b03) * d, (a22 * b04 - a21 * b05 - a23 * b03) * d,
    (a12 * b08 - a10 * b11 - a13 * b07) * d, (a00 * b11 - a02 * b08 + a03 * b07) * d,
    (a32 * b02 - a30 * b05 - a33 * b01) * d, (a20 * b05 - a22 * b02 + a23 * b01) * d,
    (a10 * b10 - a11 * b08 + a13 * b06) * d, (a01 * b08 - a00 * b10 - a03 * b06) * d,
    (a30 * b04 - a31 * b02 + a33 * b00) * d, (a21 * b02 - a20 * b04 - a23 * b00) * d,
    (a11 * b07 - a10 * b09 - a12 * b06) * d, (a00 * b09 - a01 * b07 + a02 * b06) * d,
    (a31 * b01 - a30 * b03 - a32 * b00) * d, (a20 * b03 - a21 * b01 + a22 * b00) * d,
  ];
}

const det3 = (m) =>
  m[0] * (m[5] * m[10] - m[9] * m[6]) - m[4] * (m[1] * m[10] - m[9] * m[2]) + m[8] * (m[1] * m[6] - m[5] * m[2]);

/* ------------------------------------------------------------------ */
/* Frame                                                              */
/* ------------------------------------------------------------------ */

const isWall = (e) => e.type === "IFCWALL" || e.type === "IFCWALLSTANDARDCASE";
const family = (e) => e.name.replace(/:\d+(:\d+)?$/, "");

/** World (IFC, Y up) positions of an element, all parts. */
function worldPoints(e, each) {
  for (const p of e.parts) {
    const g = geoms.get(p.g);
    const m = p.m;
    for (let i = 0; i < g.pos.length; i += 3) {
      const x = g.pos[i], y = g.pos[i + 1], z = g.pos[i + 2];
      each(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
    }
  }
}

/** The walls' dominant direction (degrees, -45..45): the campus grid is turned against the axes. */
function gridAngle() {
  const bins = new Float64Array(900);
  for (const e of elements) {
    if (!isWall(e)) continue;
    // PCA of the wall's plan points gives its direction and length.
    let n = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
    worldPoints(e, (x, _y, z) => {
      n++; sx += x; sz += z; sxx += x * x; szz += z * z; sxz += x * z;
    });
    if (n < 3) continue;
    const cxx = sxx / n - (sx / n) ** 2;
    const czz = szz / n - (sz / n) ** 2;
    const cxz = sxz / n - (sx / n) * (sz / n);
    let a = (0.5 * Math.atan2(2 * cxz, cxx - czz) * 180) / Math.PI;
    const len = Math.sqrt(Math.max(cxx, czz) * 12);
    a = ((((a + 45) % 90) + 90) % 90) - 45;
    bins[Math.min(899, Math.floor((a + 45) * 10))] += len;
  }
  let best = 0;
  for (let i = 1; i < 900; i++) if (bins[i] > bins[best]) best = i;
  let w = 0, s = 0;
  for (let i = Math.max(0, best - 8); i <= Math.min(899, best + 8); i++) {
    w += bins[i];
    s += bins[i] * (i / 10 - 45 + 0.05);
  }
  return s / w;
}

const ANGLE = gridAngle();
const cosA = Math.cos((ANGLE * Math.PI) / 180);
const sinA = Math.sin((ANGLE * Math.PI) / 180);
/** Rotation that turns the grid onto the axes (about Y), then the offset is set below. */
const S = [cosA, 0, -sinA, 0, 0, 1, 0, 0, sinA, 0, cosA, 0, 0, 0, 0, 1];

function siteBox(e) {
  const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  worldPoints(e, (x, y, z) => {
    const X = S[0] * x + S[8] * z + S[12];
    const Y = y + S[13];
    const Z = S[2] * x + S[10] * z + S[14];
    if (X < b[0]) b[0] = X; if (Y < b[1]) b[1] = Y; if (Z < b[2]) b[2] = Z;
    if (X > b[3]) b[3] = X; if (Y > b[4]) b[4] = Y; if (Z > b[5]) b[5] = Z;
  });
  return b;
}

// The production block stands on its own plinth ("Casework 2" in the model): centre and floor level.
const plinth = elements.find((e) => family(e) === "Casework 2:Casework 2");
if (!plinth) throw new Error("production block plinth not found");
{
  const b = siteBox(plinth);
  S[12] = -(b[0] + b[3]) / 2;
  S[13] = -b[4];
  S[14] = -(b[2] + b[5]) / 2;
}
for (const e of elements) e.b = siteBox(e);
const PB = plinth.b;
/** The production block in plan: x0, z0, x1, z1. */
const PLANT = [PB[0], PB[2], PB[3], PB[5]];
const inPlant = (e, pad = 0.8) => {
  const cx = (e.b[0] + e.b[3]) / 2;
  const cz = (e.b[2] + e.b[5]) / 2;
  return cx > PLANT[0] - pad && cx < PLANT[2] + pad && cz > PLANT[1] - pad && cz < PLANT[3] + pad;
};
console.log(`grid angle ${ANGLE.toFixed(2)} deg, plant ${PLANT.map((v) => v.toFixed(1)).join(" ")}`);

/* ------------------------------------------------------------------ */
/* Mesh building                                                      */
/* ------------------------------------------------------------------ */

const creased = new Map();
const creaseOf = (gid) => {
  let c = creased.get(gid);
  if (!c) creased.set(gid, (c = creaseNormals(geoms.get(gid))));
  return c;
};

class Builder {
  constructor(withColor = false) {
    this.pos = [];
    this.nor = [];
    this.col = withColor ? [] : null;
    this.idx = [];
  }
  get count() {
    return this.pos.length / 3;
  }
  /** Add a mesh {pos, nor, idx} through matrix m (column-major), flipping the winding when mirrored. */
  add(mesh, m, color) {
    const base = this.count;
    const flip = det3(m) < 0;
    const { pos, nor, idx } = mesh;
    for (let i = 0; i < pos.length; i += 3) {
      const x = pos[i], y = pos[i + 1], z = pos[i + 2];
      this.pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      const nx = nor[i], ny = nor[i + 1], nz = nor[i + 2];
      const a = m[0] * nx + m[4] * ny + m[8] * nz;
      const b = m[1] * nx + m[5] * ny + m[9] * nz;
      const c = m[2] * nx + m[6] * ny + m[10] * nz;
      const l = Math.hypot(a, b, c) * (flip ? -1 : 1);
      // Degenerate faces have no normal: a zero vector turns into NaN in the shader.
      if (Math.abs(l) < 1e-6) this.nor.push(0, 1, 0);
      else this.nor.push(a / l, b / l, c / l);
      if (this.col) this.col.push(color[0], color[1], color[2]);
    }
    for (let i = 0; i < idx.length; i += 3) {
      if (flip) this.idx.push(base + idx[i], base + idx[i + 2], base + idx[i + 1]);
      else this.idx.push(base + idx[i], base + idx[i + 1], base + idx[i + 2]);
    }
  }
  addElement(e) {
    for (const p of e.parts) this.add(creaseOf(p.g), mul(S, p.m), p.c);
  }
}

/** sRGB (0..1) to linear, for glTF vertex colours. Glass is darkened instead of blended. */
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const tint = (c) => {
  const k = c[3] < 0.7 ? 0.28 : 1;
  return [lin(c[0]) * k, lin(c[1]) * k, lin(c[2]) * k];
};

async function writeGlb(file, nodes) {
  const doc = new Document();
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  const buffer = doc.createBuffer();
  const scene = doc.createScene("scene");
  let tris = 0;
  for (const [name, b] of nodes) {
    if (b.idx.length === 0) continue;
    const prim = doc
      .createPrimitive()
      .setAttribute("POSITION", doc.createAccessor().setType("VEC3").setArray(new Float32Array(b.pos)).setBuffer(buffer))
      .setAttribute("NORMAL", doc.createAccessor().setType("VEC3").setArray(new Float32Array(b.nor)).setBuffer(buffer))
      .setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(b.idx)).setBuffer(buffer));
    if (b.col) prim.setAttribute("COLOR_0", doc.createAccessor().setType("VEC3").setArray(new Float32Array(b.col)).setBuffer(buffer));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)));
    tris += b.idx.length / 3;
  }
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium", quantizePosition: 16, quantizeNormal: 8, quantizeColor: 8 }));
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
  const bytes = await io.writeBinary(doc);
  writeFileSync(path.join(OUT, file), bytes);
  console.log(`${file.padEnd(12)} ${String(tris).padStart(8)} tris  ${(bytes.length / 1024).toFixed(0)} KB  [${[...nodes].filter(([, b]) => b.idx.length).map(([n, b]) => `${n} ${b.idx.length / 3}`).join(", ")}]`);
}

/* ------------------------------------------------------------------ */
/* What each element is                                               */
/* ------------------------------------------------------------------ */

/** Walls of the production block are cut at this height (m above the plinth) when it opens. */
const CUT = 1.2;

const PROP_TYPES = new Set(["IFCBUILDINGELEMENTPROXY", "IFCFURNISHINGELEMENT", "IFCDOOR", "IFCWINDOW"]);

/**
 * Repeated families: a class (what the app does with them), a generic label (no maker names)
 * and a triangle budget for the simplified mesh. First match wins.
 */
const PROP_RULES = [
  [/DECKING Rack/i, "rack", "Pallet racking", 0],
  [/Malus|Bush/i, "tree", "Tree", 0],
  [/White Car|Blue Car/i, "vehicle", "Car", 1300],
  [/^Bus/i, "vehicle", "Staff bus", 2600],
  [/Truck|Trailer/i, "vehicle", "Truck", 2600],
  [/Tadano/i, "vehicle", "Mobile crane", 4000],
  [/Cooling_Tower/i, "utility", "Cooling tower", 2400],
  [/Chiller/i, "utility", "Water-cooled screw chiller", 3200],
  [/Generator_Set/i, "utility", "Diesel generator set", 2600],
  [/Transformer/i, "utility", "Power transformer", 2600],
  [/Pumps|KDN/i, "utility", "Pump set", 1500],
  [/Locker/i, "fitout", "Lockers", 220],
  [/Table 088|Table 034/i, "fitout", "Table", 260],
  [/highbackchair/i, "fitout", "Chair", 420],
  [/Sofa/i, "fitout", "Sofa", 500],
  [/Reception_Desk/i, "fitout", "Reception desk", 500],
  [/^Top:/i, "fitout", "Table", 240],
  [/Street Light/i, "site", "Street light", 160],
  [/Covered_Parking/i, "site", "Covered parking", 700],
  [/Dortek|CR Double/i, "door-clean", "Cleanroom door", 200],
  [/Roll|Grille/i, "door-roller", "Rolling shutter", 160],
  [/Chainlink_Gate/i, "site", "Gate", 300],
  [/Aluprof|Single-Flush|Swedoor|^Door1/i, null, null, 0], // resolved below by type
];

function propRule(e) {
  const f = family(e);
  for (const [rx, cls, label, cap] of PROP_RULES) {
    if (!rx.test(f)) continue;
    if (cls) return { cls, label, cap };
    break;
  }
  if (e.type === "IFCDOOR") return { cls: "door", label: "Steel door", cap: 200 };
  if (e.type === "IFCWINDOW") return /Louver/i.test(f) ? { cls: "louvre", label: "Louvre", cap: 140 } : { cls: "window", label: "Window", cap: 90 };
  return null;
}

/** Node of plant.glb / site.glb an element is merged into, or null (a prop, or left out). */
function mergedNode(e, plant) {
  const f = family(e);
  const t = e.type;
  if (isWall(e)) {
    if (!plant) return "walls";
    // Tall walls are the envelope and the block's own masonry; the rest are cleanroom partitions.
    return e.b[4] > 4.6 ? "shell" : "partition";
  }
  switch (t) {
    case "IFCSLAB":
      if (/Stair/i.test(f)) return "stairs";
      if (/Roof/i.test(f)) return "roof";
      if (/MEZ/i.test(f)) return "mezz";
      // The two campus-wide slabs: sub-base and the road layer.
      if (e.b[3] - e.b[0] > 300) return e.b[4] > -0.3 ? "roads" : "base";
      return plant ? "plinth" : "slabs";
    case "IFCROOF":
      return "roof";
    case "IFCCOVERING":
      return plant ? "ceiling" : null;
    case "IFCCOLUMN":
    case "IFCBEAM":
      return "structure";
    case "IFCMEMBER":
      return /Mullion/i.test(f) ? "frames" : /Stair/i.test(f) ? "stairs" : "structure";
    case "IFCPLATE":
      return "glass";
    case "IFCSTAIR":
    case "IFCSTAIRFLIGHT":
      return "stairs";
    case "IFCRAILING":
      return /Jet-Gate/i.test(f) ? null : "stairs";
    case "IFCFLOWSEGMENT":
    case "IFCFLOWFITTING":
      return "pipes";
    case "IFCFURNISHINGELEMENT":
      if (/^Casework 1/.test(f)) return "hardstand";
      if (/^Casework/.test(f)) return "plinth";
      return null;
    case "IFCBUILDINGELEMENTPROXY":
      if (/^Generic Models 6/.test(f)) return "roads";
      if (/^parking slot/.test(f)) return "parking";
      if (/^foot path/.test(f)) return "footpath";
      if (/^Generic Models|^Canopy/.test(f)) return "misc";
      if (/Chainlink_Fence/.test(f)) return "fence";
      return null;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Merge                                                              */
/* ------------------------------------------------------------------ */

const plantNodes = new Map();
const siteNodes = new Map();
const node = (map, name) => {
  let b = map.get(name);
  if (!b) map.set(name, (b = new Builder(false)));
  return b;
};

const propGroups = new Map(); // family -> elements
const plantWalls = [];
const plantBarriers = []; // curtain wall panels and frames, for the room raster
const plantDoors = [];
const ceilings = [];
let mezz = null;
const buildings = []; // other roofs on the campus
let left = 0;

for (const e of elements) {
  if (e.parts.length === 0) continue;
  const plant = inPlant(e);
  const name = mergedNode(e, plant);
  if (name) {
    if (name === "fence") {
      // Chain-link is far too fine to draw: keep its posts' silhouette only.
      continue;
    }
    node(plant && !["roads", "base", "hardstand", "parking", "footpath"].includes(name) ? plantNodes : siteNodes, name).addElement(e);
    if (plant && isWall(e)) plantWalls.push(e);
    if (plant && (name === "glass" || name === "frames")) plantBarriers.push(e);
    if (plant && name === "ceiling") ceilings.push(e);
    if (plant && name === "mezz") mezz = e;
    if (!plant && e.type === "IFCROOF") buildings.push(e);
    continue;
  }
  if (PROP_TYPES.has(e.type) || /Jet-Gate/i.test(e.name)) {
    const rule = /Jet-Gate/i.test(e.name) ? { cls: "site", label: "Folding gate", cap: 500 } : propRule(e);
    if (rule) {
      const key = family(e);
      let g = propGroups.get(key);
      if (!g) propGroups.set(key, (g = { key, ...rule, items: [] }));
      g.items.push(e);
      if (plant && e.type === "IFCDOOR") plantDoors.push({ e, cls: rule.cls });
      continue;
    }
  }
  left++;
}
console.log(`left out ${left} elements`);

/* ------------------------------------------------------------------ */
/* Wall caps: the walls' footprint, drawn at the cut height           */
/* ------------------------------------------------------------------ */

/** Site-frame triangles of an element: calls each(ax, ay, az, bx, by, bz, cx, cy, cz). */
function siteTriangles(e, each) {
  for (const p of e.parts) {
    const g = geoms.get(p.g);
    const m = mul(S, p.m);
    const P = new Float64Array(g.pos.length);
    for (let i = 0; i < g.pos.length; i += 3) {
      const x = g.pos[i], y = g.pos[i + 1], z = g.pos[i + 2];
      P[i] = m[0] * x + m[4] * y + m[8] * z + m[12];
      P[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13];
      P[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    for (let t = 0; t < g.idx.length; t += 3) {
      const a = g.idx[t] * 3, b = g.idx[t + 1] * 3, c = g.idx[t + 2] * 3;
      each(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], P[c], P[c + 1], P[c + 2]);
    }
  }
}

/** Ear clipping of a simple polygon (x, z pairs). Returns triangle index triples. */
function triangulate(poly) {
  const n = poly.length / 2;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += poly[i * 2] * poly[j * 2 + 1] - poly[j * 2] * poly[i * 2 + 1];
  }
  const ccw = area > 0;
  const idx = Array.from({ length: n }, (_, i) => i);
  const out = [];
  const cross = (a, b, c) => (poly[b * 2] - poly[a * 2]) * (poly[c * 2 + 1] - poly[a * 2 + 1]) - (poly[b * 2 + 1] - poly[a * 2 + 1]) * (poly[c * 2] - poly[a * 2]);
  let guard = n * n + 8;
  while (idx.length > 3 && guard-- > 0) {
    let cut = false;
    for (let k = 0; k < idx.length; k++) {
      const a = idx[(k + idx.length - 1) % idx.length], b = idx[k], c = idx[(k + 1) % idx.length];
      const turn = cross(a, b, c);
      if (ccw ? turn <= 1e-12 : turn >= -1e-12) continue;
      let clear = true;
      for (const p of idx) {
        if (p === a || p === b || p === c) continue;
        const d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p);
        if (ccw ? d1 > 0 && d2 > 0 && d3 > 0 : d1 < 0 && d2 < 0 && d3 < 0) {
          clear = false;
          break;
        }
      }
      if (!clear) continue;
      out.push(a, b, c);
      idx.splice(k, 1);
      cut = true;
      break;
    }
    if (!cut) idx.splice(0, 1); // a sliver: drop a vertex and carry on
  }
  if (idx.length === 3) out.push(idx[0], idx[1], idx[2]);
  return { tris: out, ccw };
}

{
  // The true section of every wall at the cut height: door and window openings stay open.
  const caps = node(plantNodes, "caps");
  const key = (x, z) => `${Math.round(x * 2000)},${Math.round(z * 2000)}`;
  for (const e of plantWalls) {
    if (e.b[4] <= CUT + 0.02 || e.b[1] >= CUT) continue;
    const points = new Map(); // key -> [x, z]
    const next = new Map(); // key -> keys it joins
    const link = (a, b) => {
      if (a === b) return;
      if (!next.has(a)) next.set(a, []);
      if (!next.has(b)) next.set(b, []);
      next.get(a).push(b);
      next.get(b).push(a);
    };
    siteTriangles(e, (ax, ay, az, bx, by, bz, cx, cy, cz) => {
      const v = [[ax, ay, az], [bx, by, bz], [cx, cy, cz]];
      const hit = [];
      for (let k = 0; k < 3; k++) {
        let p = v[k], q = v[(k + 1) % 3];
        // Always from the lower end up, so both triangles on an edge find the same point.
        if (p[1] > q[1]) [p, q] = [q, p];
        if (!(p[1] < CUT && q[1] >= CUT)) continue;
        const t = (CUT - p[1]) / (q[1] - p[1]);
        hit.push([p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t]);
      }
      if (hit.length !== 2) return;
      const ka = key(hit[0][0], hit[0][1]);
      const kb = key(hit[1][0], hit[1][1]);
      points.set(ka, hit[0]);
      points.set(kb, hit[1]);
      link(ka, kb);
    });
    const used = new Set();
    for (const start of points.keys()) {
      if (used.has(start)) continue;
      const loop = [];
      let cur = start;
      let prev = null;
      while (cur && !used.has(cur)) {
        used.add(cur);
        loop.push(cur);
        const nx = (next.get(cur) ?? []).find((k) => k !== prev && !used.has(k));
        prev = cur;
        cur = nx;
      }
      if (loop.length < 3) continue;
      // Drop points on a straight run (the wall's faces are split into many triangles).
      const poly = [];
      for (let i = 0; i < loop.length; i++) {
        const a = points.get(loop[(i + loop.length - 1) % loop.length]);
        const b = points.get(loop[i]);
        const c = points.get(loop[(i + 1) % loop.length]);
        const turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
        if (Math.abs(turn) > 1e-7) poly.push(b[0], b[1]);
      }
      if (poly.length < 6) continue;
      const { tris, ccw } = triangulate(poly);
      const base = caps.count;
      for (let i = 0; i < poly.length; i += 2) {
        caps.pos.push(poly[i], 0, poly[i + 1]);
        caps.nor.push(0, 1, 0);
      }
      // Counter-clockwise in (x, z) faces down in a Y-up frame: flip so the caps face up.
      for (let i = 0; i < tris.length; i += 3) {
        if (ccw) caps.idx.push(base + tris[i], base + tris[i + 2], base + tris[i + 1]);
        else caps.idx.push(base + tris[i], base + tris[i + 1], base + tris[i + 2]);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Rooms: flood fill between the walls                                */
/* ------------------------------------------------------------------ */

const RES = 0.05;
const PAD = 1.5;
const RX0 = PLANT[0] - PAD;
const RZ0 = PLANT[1] - PAD;
const GW = Math.ceil((PLANT[2] - PLANT[0] + PAD * 2) / RES);
const GH = Math.ceil((PLANT[3] - PLANT[1] + PAD * 2) / RES);
const WALL = -1;
const grid = new Int32Array(GW * GH);

function fillTriangle(ax, az, bx, bz, cx, cz) {
  const area = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
  if (Math.abs(area) < 1e-6) return;
  const sgn = area > 0 ? 1 : -1;
  const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - RX0) / RES) - 1);
  const i1 = Math.min(GW - 1, Math.ceil((Math.max(ax, bx, cx) - RX0) / RES) + 1);
  const j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - RZ0) / RES) - 1);
  const j1 = Math.min(GH - 1, Math.ceil((Math.max(az, bz, cz) - RZ0) / RES) + 1);
  const edges = [
    [ax, az, bx, bz],
    [bx, bz, cx, cz],
    [cx, cz, ax, az],
  ].map(([x0, z0, x1, z1]) => {
    const l = Math.hypot(x1 - x0, z1 - z0) || 1;
    return [x0, z0, ((x1 - x0) / l) * sgn, ((z1 - z0) / l) * sgn];
  });
  const tol = RES * 0.72;
  for (let j = j0; j <= j1; j++) {
    const z = RZ0 + (j + 0.5) * RES;
    for (let i = i0; i <= i1; i++) {
      const x = RX0 + (i + 0.5) * RES;
      let inside = true;
      for (const [x0, z0, dx, dz] of edges) {
        if (dx * (z - z0) - dz * (x - x0) < -tol) {
          inside = false;
          break;
        }
      }
      if (inside) grid[j * GW + i] = WALL;
    }
  }
}

for (const e of [...plantWalls, ...plantBarriers]) {
  siteTriangles(e, (ax, _ay, az, bx, _by, bz, cx, _cy, cz) => fillTriangle(ax, az, bx, bz, cx, cz));
}
// Doors close their openings (most already are, under the lintel).
for (const { e } of plantDoors) {
  const b = e.b;
  const thin = Math.min(b[3] - b[0], b[5] - b[2]) < 0.6;
  if (!thin) continue;
  fillTriangle(b[0], b[2], b[3], b[2], b[3], b[5]);
  fillTriangle(b[0], b[2], b[3], b[5], b[0], b[5]);
}

function flood(seed, label) {
  const stack = [seed];
  grid[seed] = label;
  let n = 0;
  while (stack.length) {
    const c = stack.pop();
    n++;
    const i = c % GW;
    if (i > 0 && grid[c - 1] === 0) { grid[c - 1] = label; stack.push(c - 1); }
    if (i < GW - 1 && grid[c + 1] === 0) { grid[c + 1] = label; stack.push(c + 1); }
    if (c >= GW && grid[c - GW] === 0) { grid[c - GW] = label; stack.push(c - GW); }
    if (c < GW * (GH - 1) && grid[c + GW] === 0) { grid[c + GW] = label; stack.push(c + GW); }
  }
  return n;
}
const OUTSIDE = 1;
for (let i = 0; i < GW; i++) {
  if (grid[i] === 0) flood(i, OUTSIDE);
  if (grid[(GH - 1) * GW + i] === 0) flood((GH - 1) * GW + i, OUTSIDE);
}
for (let j = 0; j < GH; j++) {
  if (grid[j * GW] === 0) flood(j * GW, OUTSIDE);
  if (grid[j * GW + GW - 1] === 0) flood(j * GW + GW - 1, OUTSIDE);
}
let nextLabel = 2;
const raw = [];
for (let c = 0; c < GW * GH; c++) {
  if (grid[c] !== 0) continue;
  const label = nextLabel++;
  const cells = flood(c, label);
  raw.push({ label, cells });
}
// Distance to the nearest wall (chamfer), for label points and room widths.
const dist = new Float32Array(GW * GH);
{
  const BIG = 1e6;
  for (let c = 0; c < GW * GH; c++) dist[c] = grid[c] >= 2 ? BIG : 0;
  const D1 = 1, D2 = Math.SQRT2;
  for (let j = 1; j < GH - 1; j++)
    for (let i = 1; i < GW - 1; i++) {
      const c = j * GW + i;
      if (dist[c] === 0) continue;
      dist[c] = Math.min(dist[c], dist[c - 1] + D1, dist[c - GW] + D1, dist[c - GW - 1] + D2, dist[c - GW + 1] + D2);
    }
  for (let j = GH - 2; j > 0; j--)
    for (let i = GW - 2; i > 0; i--) {
      const c = j * GW + i;
      if (dist[c] === 0) continue;
      dist[c] = Math.min(dist[c], dist[c + 1] + D1, dist[c + GW] + D1, dist[c + GW + 1] + D2, dist[c + GW - 1] + D2);
    }
}

const stats = new Map(raw.map((r) => [r.label, { ...r, i0: GW, j0: GH, i1: 0, j1: 0, best: -1, bestD: 0 }]));
for (let j = 0; j < GH; j++)
  for (let i = 0; i < GW; i++) {
    const c = j * GW + i;
    const s = stats.get(grid[c]);
    if (!s) continue;
    if (i < s.i0) s.i0 = i;
    if (i > s.i1) s.i1 = i;
    if (j < s.j0) s.j0 = j;
    if (j > s.j1) s.j1 = j;
    if (dist[c] > s.bestD) {
      s.bestD = dist[c];
      s.best = c;
    }
  }

const inTriangles = (tris, x, z) => {
  for (let i = 0; i < tris.length; i += 6) {
    const d1 = (tris[i + 2] - tris[i]) * (z - tris[i + 1]) - (tris[i + 3] - tris[i + 1]) * (x - tris[i]);
    const d2 = (tris[i + 4] - tris[i + 2]) * (z - tris[i + 3]) - (tris[i + 5] - tris[i + 3]) * (x - tris[i + 2]);
    const d3 = (tris[i] - tris[i + 4]) * (z - tris[i + 5]) - (tris[i + 1] - tris[i + 5]) * (x - tris[i + 4]);
    if ((d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0)) return true;
  }
  return false;
};
const planOf = (e) => {
  const t = [];
  siteTriangles(e, (ax, _a, az, bx, _b, bz, cx, _c, cz) => {
    if (Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) > 1e-6) t.push(ax, az, bx, bz, cx, cz);
  });
  return t;
};
const ceilingPlans = ceilings.map((e) => ({ y: e.b[1], tris: planOf(e) }));
const mezzPlan = mezz ? { y: mezz.b[1], tris: planOf(mezz) } : null;
const plantRoof = elements.find((e) => e.type === "IFCROOF" && inPlant(e));
const EAVES = plantRoof ? plantRoof.b[1] : 10.5;

const MIN_AREA = 1.4;
const rooms = [];
for (const s of stats.values()) {
  const area = s.cells * RES * RES;
  if (area < MIN_AREA || s.bestD * RES < 0.28) {
    s.drop = true;
    continue;
  }
  const lx = RX0 + ((s.best % GW) + 0.5) * RES;
  const lz = RZ0 + (Math.floor(s.best / GW) + 0.5) * RES;
  // Clear height: a ceiling over the room, else the mezzanine's soffit, else the eaves.
  let h = EAVES;
  let ceiled = false;
  const hit = ceilingPlans.find((c) => inTriangles(c.tris, lx, lz));
  if (hit) {
    h = hit.y;
    ceiled = true;
  } else if (mezzPlan && inTriangles(mezzPlan.tris, lx, lz)) h = mezzPlan.y;
  // Greedy rectangles of the room's cells (floor mesh, hit area, hover highlight).
  const rects = [];
  const w = s.i1 - s.i0 + 1;
  const hgt = s.j1 - s.j0 + 1;
  const used = new Uint8Array(w * hgt);
  for (let j = 0; j < hgt; j++)
    for (let i = 0; i < w; i++) {
      if (used[j * w + i] || grid[(j + s.j0) * GW + i + s.i0] !== s.label) continue;
      let i2 = i;
      while (i2 + 1 < w && !used[j * w + i2 + 1] && grid[(j + s.j0) * GW + i2 + 1 + s.i0] === s.label) i2++;
      let j2 = j;
      outer: while (j2 + 1 < hgt) {
        for (let k = i; k <= i2; k++) if (used[(j2 + 1) * w + k] || grid[(j2 + 1 + s.j0) * GW + k + s.i0] !== s.label) break outer;
        j2++;
      }
      for (let jj = j; jj <= j2; jj++) used.fill(1, jj * w + i, jj * w + i2 + 1);
      rects.push(i + s.i0, j + s.j0, i2 + s.i0 + 1, j2 + s.j0 + 1);
    }
  rooms.push({
    label: s.label,
    area,
    x: lx,
    z: lz,
    width: s.bestD * RES * 2,
    bbox: [RX0 + s.i0 * RES, RZ0 + s.j0 * RES, RX0 + (s.i1 + 1) * RES, RZ0 + (s.j1 + 1) * RES],
    h,
    ceiled,
    rects,
  });
}
// Stable ids: front to back, left to right.
rooms.sort((a, b) => Math.round((b.z - a.z) / 4) || a.x - b.x);
const idOf = new Map();
rooms.forEach((r, i) => {
  r.id = `R${String(i + 1).padStart(3, "0")}`;
  idOf.set(r.label, i);
});

/** Room index at a point (searching a little around it), or -1 (outside / wall). */
function roomAt(x, z) {
  const i = Math.floor((x - RX0) / RES);
  const j = Math.floor((z - RZ0) / RES);
  for (let r = 0; r <= 4; r++)
    for (let dj = -r; dj <= r; dj++)
      for (let di = -r; di <= r; di++) {
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= GW || b >= GH) continue;
        const l = grid[b * GW + a];
        if (l === OUTSIDE) return -2;
        if (idOf.has(l)) return idOf.get(l);
      }
  return -1;
}

const doors = [];
for (const { e, cls } of plantDoors) {
  const b = e.b;
  const dx = b[3] - b[0];
  const dz = b[5] - b[2];
  const alongX = dx >= dz;
  const cx = (b[0] + b[3]) / 2;
  const cz = (b[2] + b[5]) / 2;
  const off = Math.min(dx, dz) / 2 + 0.35;
  const a = alongX ? roomAt(cx, cz - off) : roomAt(cx - off, cz);
  const c = alongX ? roomAt(cx, cz + off) : roomAt(cx + off, cz);
  doors.push({ x: +cx.toFixed(2), z: +cz.toFixed(2), w: +Math.max(dx, dz).toFixed(2), h: +(b[4] - Math.max(0, b[1])).toFixed(2), alongX, a, b: c, cls });
}

/* ------------------------------------------------------------------ */
/* Proposed doors: the model leaves many rooms without one            */
/* ------------------------------------------------------------------ */

/**
 * The model is an early revision: many rooms are closed on every side. So that every room can
 * be reached, a door is PROPOSED in a wall the room shares with a room that already connects to
 * the rest (a corridor for preference). Proposed doors are marked as such everywhere: they are
 * a suggestion to the modelling team, never passed off as part of the model.
 */
{
  const MAX_WALL = 16; // cells: walls up to 0.8 m thick
  const MIN_RUN = 1.2; // metres of shared wall a door needs
  const roomOf = (c) => (idOf.has(grid[c]) ? idOf.get(grid[c]) : -1);
  /** Shared wall runs: rooms a and b face each other across a wall. */
  const shared = [];
  const scan = (alongX) => {
    // alongX: the wall runs along X, so the two rooms are apart in Z (a on the -Z side).
    const outer = alongX ? GW : GH;
    const inner = alongX ? GH : GW;
    const at = (o, i) => (alongX ? i * GW + o : o * GW + i);
    const open = new Map(); // key -> { a, b, w0, w1, start, last }
    const close = (run) => {
      const len = (run.last - run.start + 1) * RES;
      if (len >= MIN_RUN) shared.push({ ...run, len, alongX });
    };
    for (let o = 0; o < outer; o++) {
      const seen = new Set();
      for (let i = 0; i < inner - 1; i++) {
        const a = roomOf(at(o, i));
        if (a < 0 || grid[at(o, i + 1)] !== WALL) continue;
        let k = 1;
        while (k <= MAX_WALL && i + k < inner && grid[at(o, i + k)] === WALL) k++;
        if (k > MAX_WALL || i + k >= inner) continue;
        const b = roomOf(at(o, i + k));
        if (b < 0 || b === a) continue;
        const key = `${a}|${b}|${i + 1}|${i + k - 1}`;
        seen.add(key);
        const run = open.get(key);
        if (run && run.last === o - 1) run.last = o;
        else {
          if (run) close(run);
          open.set(key, { a, b, w0: i + 1, w1: i + k - 1, start: o, last: o });
        }
      }
      for (const [key, run] of open) {
        if (!seen.has(key) && run.last < o) {
          close(run);
          open.delete(key);
        }
      }
    }
    for (const run of open.values()) close(run);
  };
  scan(true);
  scan(false);

  // Rooms already joined by the model's doors.
  const parent = rooms.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const joined = new Set();
  for (const d of doors) {
    if (d.a >= 0 && d.b >= 0) {
      parent[find(d.a)] = find(d.b);
      joined.add(`${Math.min(d.a, d.b)}|${Math.max(d.a, d.b)}`);
    }
  }
  // The part of the plan everything else must reach: the largest joined group.
  const size = new Map();
  rooms.forEach((_, i) => size.set(find(i), (size.get(find(i)) ?? 0) + 1));
  let main = [...size].sort((x, y) => y[1] - x[1])[0][0];
  // Long, narrow rooms are corridors: the best place for a room to open onto.
  const corridor = rooms.map((r) => r.area / (r.width * r.width) > 7 && r.area > 18);
  const score = (run, inside) => (corridor[inside] ? 100 : 0) + Math.min(run.len, 6) - (run.w1 - run.w0 + 1) * RES * 2;
  let added = 0;
  for (;;) {
    let best = null;
    let bestScore = -Infinity;
    for (const run of shared) {
      const fa = find(run.a) === find(main);
      const fb = find(run.b) === find(main);
      if (fa === fb) continue;
      if (joined.has(`${Math.min(run.a, run.b)}|${Math.max(run.a, run.b)}`)) continue;
      const sc = score(run, fa ? run.a : run.b);
      if (sc > bestScore) {
        bestScore = sc;
        best = run;
      }
    }
    if (!best) break;
    const mid = (best.start + best.last + 1) / 2;
    const wall = (best.w0 + best.w1 + 1) / 2;
    const wide = best.len >= 3.4 && rooms[best.a].area > 30 && rooms[best.b].area > 30;
    doors.push({
      x: +(RX0 + (best.alongX ? mid : wall) * RES).toFixed(2),
      z: +(RZ0 + (best.alongX ? wall : mid) * RES).toFixed(2),
      w: wide ? 1.5 : 0.95,
      h: 2.1,
      alongX: best.alongX,
      a: best.a,
      b: best.b,
      cls: "door-clean",
      proposed: true,
      t: +((best.w1 - best.w0 + 1) * RES).toFixed(2),
    });
    joined.add(`${Math.min(best.a, best.b)}|${Math.max(best.a, best.b)}`);
    parent[find(best.a)] = find(best.b);
    main = find(main);
    added++;
  }
  const groups = new Set(rooms.map((_, i) => find(i))).size;
  console.log(`proposed doors ${added}; room groups left unjoined ${groups - 1}`);
}

/* ------------------------------------------------------------------ */
/* Navigation: walkable paths inside each room, door to door          */
/* ------------------------------------------------------------------ */

/**
 * For every room: the shortest walkable path between each pair of its doors, and from each door
 * to the room's label point. The app chains them into routes (people, material, product).
 * Runs on a 0.1 m grid, keeping clear of the walls where the room allows it.
 */
const links = [];
{
  const NW = GW >> 1;
  const NH = GH >> 1;
  const N = 2 * RES;
  const labelAt = (i, j) => grid[j * 2 * GW + i * 2];
  const clearAt = (i, j) => dist[j * 2 * GW + i * 2] * RES;
  const cellOf = (x, z) => [Math.floor((x - RX0) / N), Math.floor((z - RZ0) / N)];
  const snap = (x, z, label) => {
    const [ci, cj] = cellOf(x, z);
    let best = null;
    let bd = Infinity;
    for (let dj = -9; dj <= 9; dj++)
      for (let di = -9; di <= 9; di++) {
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= NW || j >= NH || labelAt(i, j) !== label) continue;
        const d = di * di + dj * dj - Math.min(clearAt(i, j), 0.4) * 20;
        if (d < bd) {
          bd = d;
          best = j * NW + i;
        }
      }
    return best;
  };
  const cost = new Float64Array(NW * NH);
  const from = new Int32Array(NW * NH);
  const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

  rooms.forEach((room, ri) => {
    const nodes = [{ ref: -1, cell: snap(room.x, room.z, room.label) }];
    doors.forEach((d, di) => {
      if (d.a !== ri && d.b !== ri) return;
      const side = d.a === ri ? -1 : 1;
      const off = 0.55;
      const cell = d.alongX ? snap(d.x, d.z + side * off, room.label) : snap(d.x + side * off, d.z, room.label);
      if (cell !== null) nodes.push({ ref: di, cell });
    });
    if (nodes.length < 2 || nodes[0].cell === null) return;
    const s = stats.get(room.label);
    const i0 = s.i0 >> 1, i1 = (s.i1 >> 1) + 1, j0 = s.j0 >> 1, j1 = (s.j1 >> 1) + 1;
    const sight = (a, b) => {
      const ax = a % NW, az = Math.floor(a / NW), bx = b % NW, bz = Math.floor(b / NW);
      const n = Math.ceil(Math.hypot(bx - ax, bz - az) * 2);
      for (let k = 1; k < n; k++) {
        const i = Math.round(ax + ((bx - ax) * k) / n), j = Math.round(az + ((bz - az) * k) / n);
        if (labelAt(i, j) !== room.label || clearAt(i, j) < 0.22) return false;
      }
      return true;
    };
    for (let a = 0; a < nodes.length - 1; a++) {
      // Dijkstra over the room's cells from node a.
      for (let j = j0; j <= j1; j++) cost.fill(Infinity, j * NW + i0, j * NW + i1 + 1);
      const heap = [[0, nodes[a].cell]];
      cost[nodes[a].cell] = 0;
      from[nodes[a].cell] = -1;
      while (heap.length) {
        // Small binary heap on [cost, cell].
        const top = heap[0];
        const last = heap.pop();
        if (heap.length) {
          heap[0] = last;
          let p = 0;
          for (;;) {
            const l = p * 2 + 1, r = l + 1;
            let m = p;
            if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
            if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
            if (m === p) break;
            [heap[p], heap[m]] = [heap[m], heap[p]];
            p = m;
          }
        }
        const [c0, c] = top;
        if (c0 > cost[c]) continue;
        const ci = c % NW, cj = Math.floor(c / NW);
        for (const [di, dj, w] of STEPS) {
          const i = ci + di, j = cj + dj;
          if (i < i0 || j < j0 || i > i1 || j > j1 || labelAt(i, j) !== room.label) continue;
          const cl = clearAt(i, j);
          const nc = c0 + w * (cl < 0.3 ? 4 : cl < 0.6 ? 1.7 : 1);
          const n = j * NW + i;
          if (nc < cost[n] - 1e-9) {
            cost[n] = nc;
            from[n] = c;
            heap.push([nc, n]);
            let q = heap.length - 1;
            while (q > 0) {
              const par = (q - 1) >> 1;
              if (heap[par][0] <= heap[q][0]) break;
              [heap[par], heap[q]] = [heap[q], heap[par]];
              q = par;
            }
          }
        }
      }
      for (let b = a + 1; b < nodes.length; b++) {
        if (!Number.isFinite(cost[nodes[b].cell])) continue;
        const cells = [];
        for (let c = nodes[b].cell; c !== -1; c = from[c]) cells.push(c);
        cells.reverse();
        // String pulling: skip to the farthest cell still in sight.
        const keep = [cells[0]];
        let at = 0;
        while (at < cells.length - 1) {
          let far = at + 1;
          for (let k = cells.length - 1; k > at + 1; k--) {
            if (sight(cells[at], cells[k])) {
              far = k;
              break;
            }
          }
          keep.push(cells[far]);
          at = far;
        }
        const pts = [];
        let len = 0;
        keep.forEach((c, k) => {
          const x = RX0 + ((c % NW) + 0.5) * N, z = RZ0 + (Math.floor(c / NW) + 0.5) * N;
          if (k) len += Math.hypot(x - pts[pts.length - 2], z - pts[pts.length - 1]);
          pts.push(+x.toFixed(2), +z.toFixed(2));
        });
        links.push({ r: ri, a: nodes[a].ref, b: nodes[b].ref, len: +len.toFixed(1), pts });
      }
    }
  });
  console.log(`navigation links ${links.length}`);
}

/* ------------------------------------------------------------------ */
/* Props                                                              */
/* ------------------------------------------------------------------ */

function simplifyColored(pos, col, idx, cap, diag) {
  const flags = ["ErrorAbsolute", "Prune"];
  let out = idx;
  const tol = Math.max(0.003, diag * 0.006);
  for (const k of [1, 4, 16, 64]) {
    if (out.length / 3 <= cap) break;
    const [r] = MeshoptSimplifier.simplify(out, pos, 3, cap * 3, tol * k, flags);
    if (r.length >= 3) out = r;
  }
  if (out.length / 3 > cap * 1.6 && MeshoptSimplifier.simplifySloppy) {
    try {
      const [r] = MeshoptSimplifier.simplifySloppy(out, pos, 3, null, cap * 3, diag * 0.2);
      if (r.length >= 30) out = r;
    } catch {
      /* keep the error-bounded result */
    }
  }
  const remap = new Int32Array(pos.length / 3).fill(-1);
  const P = [];
  const C = [];
  const I = new Uint32Array(out.length);
  for (let i = 0; i < out.length; i++) {
    let r = remap[out[i]];
    if (r < 0) {
      r = remap[out[i]] = P.length / 3;
      P.push(pos[out[i] * 3], pos[out[i] * 3 + 1], pos[out[i] * 3 + 2]);
      C.push(col[out[i] * 3], col[out[i] * 3 + 1], col[out[i] * 3 + 2]);
    }
    I[i] = r;
  }
  return { pos: new Float32Array(P), col: new Float32Array(C), idx: I };
}

const propNodes = new Map();
const kinds = [];
const trees = [];
for (const g of propGroups.values()) {
  if (g.cls === "tree") {
    for (const e of g.items) {
      const bush = /Bush/i.test(e.name);
      trees.push(+((e.b[0] + e.b[3]) / 2).toFixed(2), +((e.b[2] + e.b[5]) / 2).toFixed(2), bush ? 0 : +(e.b[4] - e.b[1]).toFixed(1));
    }
    continue;
  }
  // Instances with the same geometry list share one mesh.
  const bySig = new Map();
  for (const e of g.items) {
    const sig = e.parts.map((p) => p.g).join(",");
    let s = bySig.get(sig);
    if (!s) bySig.set(sig, (s = []));
    s.push(e);
  }
  let v = 0;
  for (const items of bySig.values()) {
    const rep = items[0];
    const inv = invert(rep.parts[0].m);
    // The family in the frame of its first part.
    const P = [];
    const C = [];
    const I = [];
    for (const p of rep.parts) {
      const geom = geoms.get(p.g);
      const m = mul(inv, p.m);
      const flip = det3(m) < 0;
      const base = P.length / 3;
      const c = tint(p.c);
      for (let i = 0; i < geom.pos.length; i += 3) {
        const x = geom.pos[i], y = geom.pos[i + 1], z = geom.pos[i + 2];
        P.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        C.push(c[0], c[1], c[2]);
      }
      for (let i = 0; i < geom.idx.length; i += 3) {
        if (flip) I.push(base + geom.idx[i], base + geom.idx[i + 2], base + geom.idx[i + 1]);
        else I.push(base + geom.idx[i], base + geom.idx[i + 1], base + geom.idx[i + 2]);
      }
    }
    const pos = new Float32Array(P);
    let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < pos.length; i += 3)
      for (let k = 0; k < 3; k++) {
        if (pos[i + k] < lo[k]) lo[k] = pos[i + k];
        if (pos[i + k] > hi[k]) hi[k] = pos[i + k];
      }
    const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    const id = `k${kinds.length}`;
    let mirrored = false;
    const matrices = [];
    const where = [];
    for (const e of items) {
      const m = mul(S, e.parts[0].m);
      if (det3(m) < 0) mirrored = true;
      for (const x of m) matrices.push(+x.toFixed(4));
      where.push(inPlant(e) ? 1 : 0);
    }
    const kind = { id, cls: g.cls, label: g.label, count: items.length, box: [...lo, ...hi].map((x) => +x.toFixed(3)), mirrored, matrices, plant: where };
    if (g.cls !== "rack") {
      const s = simplifyColored(pos, new Float32Array(C), new Uint32Array(I), g.cap, diag);
      const b = new Builder(true);
      // Crease normals per colour would split vertices; plain face-weighted normals do for props.
      const cn = creaseNormals({ pos: s.pos, idx: s.idx });
      // creaseNormals re-indexes: carry colours through the nearest source vertex.
      const key = (x, y, z) => `${x},${y},${z}`;
      const colOf = new Map();
      for (let i = 0; i < s.pos.length; i += 3) colOf.set(key(s.pos[i], s.pos[i + 1], s.pos[i + 2]), [s.col[i], s.col[i + 1], s.col[i + 2]]);
      for (let i = 0; i < cn.pos.length; i += 3) {
        b.pos.push(cn.pos[i], cn.pos[i + 1], cn.pos[i + 2]);
        if (Math.hypot(cn.nor[i], cn.nor[i + 1], cn.nor[i + 2]) < 1e-6) b.nor.push(0, 0, 1);
        else b.nor.push(cn.nor[i], cn.nor[i + 1], cn.nor[i + 2]);
        const c = colOf.get(key(cn.pos[i], cn.pos[i + 1], cn.pos[i + 2])) ?? [0.5, 0.5, 0.5];
        b.col.push(c[0], c[1], c[2]);
      }
      for (const i of cn.idx) b.idx.push(i);
      propNodes.set(id, b);
      kind.tris = b.idx.length / 3;
    }
    kinds.push(kind);
    v++;
  }
  console.log(`  ${g.label.padEnd(28)} ${String(g.items.length).padStart(4)} placed, ${v} mesh${v > 1 ? "es" : ""}`);
}

/* ------------------------------------------------------------------ */
/* Write                                                              */
/* ------------------------------------------------------------------ */

await writeGlb("site.glb", siteNodes);
await writeGlb("plant.glb", plantNodes);
await writeGlb("props.glb", propNodes);

const r2 = (v) => +v.toFixed(2);
writeFileSync(path.join(OUT, "props.json"), JSON.stringify({ kinds, trees }));
writeFileSync(
  path.join(OUT, "rooms.json"),
  JSON.stringify({
    res: RES,
    origin: [r2(RX0), r2(RZ0)],
    rooms: rooms.map((r) => ({
      id: r.id,
      area: +r.area.toFixed(1),
      x: r2(r.x),
      z: r2(r.z),
      width: r2(r.width),
      bbox: r.bbox.map(r2),
      h: r2(r.h),
      ceiled: r.ceiled,
      rects: r.rects,
    })),
    doors,
    links,
  }),
);

const others = buildings
  .map((e) => ({ x0: r2(e.b[0]), z0: r2(e.b[2]), x1: r2(e.b[3]), z1: r2(e.b[5]), eaves: r2(e.b[1]), ridge: r2(e.b[4]) }))
  .sort((a, b) => (b.x1 - b.x0) * (b.z1 - b.z0) - (a.x1 - a.x0) * (a.z1 - a.z0));
const all = [Infinity, Infinity, -Infinity, -Infinity];
for (const e of elements) {
  if (e.parts.length === 0 || !Number.isFinite(e.b[0])) continue;
  all[0] = Math.min(all[0], e.b[0]);
  all[1] = Math.min(all[1], e.b[2]);
  all[2] = Math.max(all[2], e.b[3]);
  all[3] = Math.max(all[3], e.b[5]);
}
const count = (cls) => kinds.filter((k) => k.cls === cls).reduce((n, k) => n + k.count, 0);
const model = {
  plant: PLANT.map(r2),
  site: all.map(r2),
  cut: CUT,
  eaves: r2(EAVES),
  ridge: r2(plantRoof ? plantRoof.b[4] : EAVES + 6),
  mezz: mezz ? r2(mezz.b[4]) : null,
  mezzRect: mezz ? [r2(mezz.b[0]), r2(mezz.b[2]), r2(mezz.b[3]), r2(mezz.b[5])] : null,
  rooms: rooms.length,
  floorArea: Math.round(rooms.reduce((n, r) => n + r.area, 0)),
  doors: doors.filter((d) => !d.proposed).length,
  cleanroomDoors: doors.filter((d) => d.cls === "door-clean" && !d.proposed).length,
  proposedDoors: doors.filter((d) => d.proposed).length,
  racks: count("rack"),
  buildings: others,
};
writeFileSync(
  path.join(ROOT, "lib/pharmaModel.ts"),
  `/**
 * Generated by tools/ifc/pharma.mjs from the project's architectural IFC. Do not edit by hand.
 * Metres, Y up, the production block's plinth finish at y = 0, the block centred on the origin.
 */
export const MODEL = ${JSON.stringify(model, null, 2)} as const;
`,
);

// Debug raster for tools/ifc/rooms.py (labels at 0.1 m).
{
  const w = GW >> 1;
  const h = GH >> 1;
  const out = new Int16Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const l = grid[j * 2 * GW + i * 2];
      out[j * w + i] = l === WALL ? -1 : l === OUTSIDE ? -2 : idOf.has(l) ? idOf.get(l) : -3;
    }
  writeFileSync(path.join(DEBUG, "labels.bin"), Buffer.from(out.buffer));
  writeFileSync(
    path.join(DEBUG, "labels.json"),
    JSON.stringify({
      w,
      h,
      res: RES * 2,
      origin: [RX0, RZ0],
      rooms: rooms.map((r) => ({ id: r.id, x: r.x, z: r.z, area: r.area, width: r.width, h: r.h, ceiled: r.ceiled })),
      doors,
      props: kinds.filter((k) => k.plant.some(Boolean)).map((k) => ({ label: k.label, cls: k.cls, at: k.matrices.filter((_, i) => i % 16 === 12 || i % 16 === 14) })),
    }),
  );
}
console.log(`rooms ${rooms.length}, floor ${model.floorArea} m2, doors ${doors.length} (${doors.filter((d) => d.a >= 0 && d.b >= 0).length} join two rooms)`);
