/**
 * Parse stage of the pharma converter: reads the IFC once with web-ifc and caches what the
 * bake stage needs (tools/ifc/out/parse.v8, gitignored):
 *
 *   geoms     unique geometries (welded, heavy ones simplified), local coordinates, metres
 *   elements  type, name, storey and the placed geometries (matrix, colour) of every element
 *
 * Repeated families (racks, cars, doors) share their geometry, so each is kept once.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import v8 from "node:v8";
import * as WebIFC from "web-ifc";
import { MeshoptSimplifier } from "meshoptimizer";
import { ROOT, weld } from "./geom.mjs";

const CACHE_DIR = path.join(ROOT, "tools/ifc/out");
/** Bump when this stage changes what it keeps. */
const PARSE_VERSION = 1;

/** Geometries above this many triangles are simplified straight away (they are furniture-like). */
const HEAVY = 6000;

function simplifyHeavy(mesh) {
  const tris = mesh.idx.length / 3;
  if (tris <= HEAVY) return mesh;
  // Size of the piece decides the error: 0.4 % of its diagonal, at least 2 mm.
  let lo = [Infinity, Infinity, Infinity];
  let hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < mesh.pos.length; i += 3)
    for (let k = 0; k < 3; k++) {
      if (mesh.pos[i + k] < lo[k]) lo[k] = mesh.pos[i + k];
      if (mesh.pos[i + k] > hi[k]) hi[k] = mesh.pos[i + k];
    }
  const diag = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const tol = Math.max(0.002, diag * 0.004);
  let [idx] = MeshoptSimplifier.simplify(mesh.idx, mesh.pos, 3, HEAVY * 3, tol, ["ErrorAbsolute", "Prune"]);
  if (idx.length / 3 > HEAVY * 1.5) {
    [idx] = MeshoptSimplifier.simplify(idx, mesh.pos, 3, HEAVY * 3, tol * 6, ["ErrorAbsolute", "Prune"]);
  }
  if (idx.length === 0) return mesh;
  // Compact.
  const remap = new Int32Array(mesh.pos.length / 3).fill(-1);
  const out = [];
  const tri = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) {
    let r = remap[idx[i]];
    if (r < 0) {
      r = remap[idx[i]] = out.length / 3;
      out.push(mesh.pos[idx[i] * 3], mesh.pos[idx[i] * 3 + 1], mesh.pos[idx[i] * 3 + 2]);
    }
    tri[i] = r;
  }
  return { pos: new Float32Array(out), idx: tri };
}

export async function loadParse(file, fresh) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cache = path.join(CACHE_DIR, "parse.v8");
  const stamp = `${PARSE_VERSION}:${statSync(file).size}:${statSync(file).mtimeMs}`;
  if (!fresh && existsSync(cache)) {
    const data = v8.deserialize(readFileSync(cache));
    if (data.stamp === stamp) return data;
  }
  await MeshoptSimplifier.ready;
  const api = new WebIFC.IfcAPI();
  await api.Init();
  console.time("open");
  const model = api.OpenModel(new Uint8Array(readFileSync(file)), { COORDINATE_TO_ORIGIN: false });
  console.timeEnd("open");

  const storeyOf = new Map();
  const storeyName = new Map();
  for (const id of api.GetLineIDsWithType(model, WebIFC.IFCBUILDINGSTOREY)) {
    storeyName.set(id, api.GetLine(model, id).Name?.value ?? "");
  }
  for (const id of api.GetLineIDsWithType(model, WebIFC.IFCRELCONTAINEDINSPATIALSTRUCTURE)) {
    const rel = api.GetLine(model, id);
    for (const e of rel.RelatedElements) storeyOf.set(e.value, rel.RelatingStructure.value);
  }
  const parentOf = new Map();
  for (const id of api.GetLineIDsWithType(model, WebIFC.IFCRELAGGREGATES)) {
    const rel = api.GetLine(model, id);
    for (const e of rel.RelatedObjects) parentOf.set(e.value, rel.RelatingObject.value);
  }
  const resolveStorey = (id) => {
    for (let cur = id, n = 0; cur && n < 8; cur = parentOf.get(cur), n++) {
      if (storeyOf.has(cur)) return storeyName.get(storeyOf.get(cur)) ?? "";
    }
    return "";
  };

  const geoms = new Map();
  const elements = [];
  let raw = 0;
  let kept = 0;
  console.time("meshes");
  api.StreamAllMeshes(model, (mesh) => {
    const id = mesh.expressID;
    const type = api.GetNameFromTypeCode(api.GetLineType(model, id)).toUpperCase();
    let name = "";
    try {
      name = api.GetLine(model, id).Name?.value ?? "";
    } catch {
      /* a few lines do not parse; the name is not essential */
    }
    const parts = [];
    const placed = mesh.geometries;
    for (let g = 0; g < placed.size(); g++) {
      const pg = placed.get(g);
      const gid = pg.geometryExpressID;
      if (!geoms.has(gid)) {
        const geom = api.GetGeometry(model, gid);
        const v = api.GetVertexArray(geom.GetVertexData(), geom.GetVertexDataSize());
        const idx = api.GetIndexArray(geom.GetIndexData(), geom.GetIndexDataSize());
        const pos = new Float32Array(v.length / 2);
        for (let i = 0, o = 0; i < v.length; i += 6, o += 3) {
          pos[o] = v[i];
          pos[o + 1] = v[i + 1];
          pos[o + 2] = v[i + 2];
        }
        raw += idx.length / 3;
        const welded = simplifyHeavy(weld(pos, new Uint32Array(idx)));
        kept += welded.idx.length / 3;
        geoms.set(gid, welded);
        geom.delete();
      }
      const c = pg.color;
      parts.push({ g: gid, m: Array.from(pg.flatTransformation), c: [c.x, c.y, c.z, c.w] });
    }
    elements.push({ id, type, name, storey: resolveStorey(id), parts });
  });
  console.timeEnd("meshes");
  api.CloseModel(model);
  console.log(`elements ${elements.length}, geometries ${geoms.size}, triangles ${raw} -> ${kept}`);
  const data = { stamp, geoms, elements };
  writeFileSync(cache, v8.serialize(data));
  return data;
}
