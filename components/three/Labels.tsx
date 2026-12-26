"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3 } from "three";
import { useData } from "@/lib/data";
import { derive } from "@/lib/derived";
import { pressureColor } from "@/lib/paint";
import { MODEL } from "@/lib/pharmaModel";
import { GRADE_INFO, roomTag, ZONE_INFO } from "@/lib/program";
import { JOURNEY } from "@/lib/routes";
import { scene as live, smooth } from "@/lib/sceneState";
import { useApp, type UtilityId } from "@/lib/store";
import { labels as copy, utilities as utilityCopy } from "@/lib/content";
import { Color } from "three";
import { pressureHeight } from "./PressureLayer";
import { UTILITY_OF } from "./Props";
import { sweepAt } from "./RoomsLayer";

interface Item {
  key: string;
  x: number;
  y: number;
  z: number;
  text: string;
  sub?: string;
  color?: string;
  kind: "room" | "pin" | "tag" | "stop" | "unit" | "value";
  /** Hidden when the camera is further than this from its target, m. */
  far?: number;
  /** Appears as the tool's sweep reaches it (0..1 across the plan). */
  rank?: number;
  /** Needs the block open (1) or closed (0) to show. */
  open?: 0 | 1;
  onClick?: () => void;
}

const v = new Vector3();

/** What the overlay shows and its elements, shared with the projector inside the canvas. */
const bus: { items: Item[]; nodes: (HTMLElement | null)[] } = { items: [], nodes: [] };

/** Thresholds by room size: big rooms are always named, small ones as the camera comes close. */
const farOf = (area: number): number => (area >= 90 ? Infinity : area >= 38 ? 190 : area >= 16 ? 105 : 62);

/**
 * Labels over the scene, as HTML: room names, pressures, route stops, unit names, pins.
 * Rendered in the page (not in the canvas); LabelProjector moves them every frame.
 */
export function LabelsOverlay() {
  const plant = useData((s) => s.plant);
  const derived = useMemo(() => (plant ? derive(plant) : null), [plant]);
  const mode = useApp((s) => s.mode);
  const room = useApp((s) => s.room);
  const route = useApp((s) => s.route);
  const journey = useApp((s) => s.journey);
  const step = useApp((s) => s.step);
  const tool = useApp((s) => s.tool);
  const hvacView = useApp((s) => s.hvacView);
  const grade = useApp((s) => s.grade);
  const utility = useApp((s) => s.utility);
  const intro = useApp((s) => s.intro);
  const inside = useApp((s) => s.inside);
  const props = useData((s) => s.props);

  const items = useMemo<Item[]>(() => {
    const out: Item[] = [];
    // Standing in a room: nothing floats in front of the view.
    if (!plant || !derived || inside) return out;
    const s = useApp.getState();
    if (mode === "overview") {
      out.push(
        { key: "pin-plant", kind: "pin", x: 0, y: MODEL.ridge + 4, z: 4, text: copy.pins.plant, sub: copy.pins.plantSub, open: 0, onClick: () => s.setMode("cleanrooms") },
        { key: "pin-yard", kind: "pin", x: 132, y: 15, z: 4, text: copy.pins.yard, sub: copy.pins.yardSub, open: 0, onClick: () => s.setMode("utilities") },
      );
    }
    if (mode === "cleanrooms") {
      for (const r of plant.rooms) {
        if (grade && r.grade !== grade && r.i !== room) continue;
        out.push({
          key: `room-${r.i}`,
          kind: "room",
          x: r.x,
          y: 0.4,
          z: r.z,
          text: r.name,
          sub: GRADE_INFO[r.grade].label,
          color: GRADE_INFO[r.grade].color,
          far: r.i === room ? Infinity : farOf(r.area),
          open: 1,
        });
      }
    }
    if (mode === "pressure") {
      const c = new Color();
      for (const r of plant.rooms) {
        out.push({
          key: `pa-${r.i}`,
          kind: "value",
          x: r.x,
          y: pressureHeight(r.pa) + 0.3,
          z: r.z,
          text: `${r.pa > 0 ? "+" : ""}${r.pa} Pa`,
          color: `#${pressureColor(r.pa, c).offsetHSL(0, 0, 0.18).getHexString()}`,
          far: r.i === room ? Infinity : farOf(r.area * 1.6),
          open: 1,
        });
      }
    }
    if (mode === "flows") {
      const built = derived.routes.find((r) => r.id === route);
      if (journey) {
        const j = JOURNEY[step];
        const r = plant.rooms.find((x) => x.no === j?.room);
        if (r) out.push({ key: `step-${step}`, kind: "stop", x: r.x, y: 1.6, z: r.z, text: j.title, sub: `${step + 1} / ${JOURNEY.length}`, open: 1 });
      } else if (built) {
        const seen = new Set<number>();
        built.marks.forEach((m, i) => {
          if (seen.has(m.room)) return;
          seen.add(m.room);
          const r = plant.rooms[m.room];
          out.push({ key: `stop-${route}-${i}`, kind: "stop", x: r.x, y: 1.4, z: r.z, text: r.name, sub: String(seen.size), color: built.color, open: 1 });
        });
      }
    }
    if (mode === "hvac" || (mode === "tools" && (tool === "zoning" || tool === "diagram"))) {
      for (const a of derived.hvac.ahus) {
        out.push({
          key: `ahu-${a.name}`,
          kind: "unit",
          x: a.x,
          y: a.y + 3.6,
          z: a.z - 3.2,
          text: a.name,
          sub: `${Math.round(a.flow / 100) / 10}k m³/h`,
          color: ZONE_INFO[a.zone].color,
          open: 1,
          rank: mode === "tools" && tool === "zoning" ? 0.5 : undefined,
        });
      }
      void hvacView;
    }
    if (mode === "tools" && tool === "spaces") {
      for (const r of plant.rooms) {
        out.push({ key: `tag-${r.i}`, kind: "tag", x: r.x, y: 0.4, z: r.z, text: roomTag(r), far: farOf(r.area * 1.4), rank: derived.rank[r.i], open: 1 });
      }
    }
    if (mode === "utilities" && props) {
      const groups = new Map<UtilityId, { n: number; x: number; y: number; z: number }>();
      for (const k of props.kinds) {
        const id = UTILITY_OF[k.label];
        if (!id) continue;
        const g = groups.get(id) ?? { n: 0, x: 0, y: 0, z: 0 };
        for (let i = 0; i < k.count; i++) {
          g.n++;
          g.x += k.matrices[i * 16 + 12];
          g.y = Math.max(g.y, k.matrices[i * 16 + 13]);
          g.z += k.matrices[i * 16 + 14];
        }
        groups.set(id, g);
      }
      for (const [id, g] of groups) {
        out.push({
          key: `util-${id}`,
          kind: "pin",
          x: g.x / g.n,
          y: g.y + 5,
          z: g.z / g.n,
          text: utilityCopy.items[id].name,
          sub: `${g.n} in the model`,
          color: id === utility ? "#6FE3FF" : undefined,
          onClick: () => s.setUtility(id),
        });
      }
      out.push({ key: "util-piperack", kind: "pin", x: 78, y: 12, z: -62, text: utilityCopy.items.piperack.name, sub: utilityCopy.items.piperack.short, color: utility === "piperack" ? "#6FE3FF" : undefined, onClick: () => s.setUtility("piperack") });
    }
    return out;
  }, [mode, plant, derived, room, route, journey, step, tool, hvacView, grade, utility, props, inside]);

  useEffect(() => {
    bus.items = items;
    bus.nodes.length = items.length;
  }, [items]);

  if (intro !== "done") return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {items.map((it, i) => {
        const style = { visibility: "hidden" as const, "--tone": it.color } as React.CSSProperties;
        const body = (
          <>
            {it.kind === "stop" && it.sub && <span className="label-step">{it.sub}</span>}
            <span className="label-text">{it.text}</span>
            {it.kind !== "stop" && it.sub && <span className="label-sub">{it.sub}</span>}
          </>
        );
        return it.onClick ? (
          <button
            key={it.key}
            ref={(el) => {
              bus.nodes[i] = el;
            }}
            type="button"
            className="label"
            data-kind={it.kind}
            style={style}
            onClick={it.onClick}
          >
            {body}
          </button>
        ) : (
          <div
            key={it.key}
            ref={(el) => {
              bus.nodes[i] = el;
            }}
            className="label"
            data-kind={it.kind}
            style={style}
            aria-hidden
          >
            {body}
          </div>
        );
      })}
    </div>
  );
}

/** Inside the canvas: projects every label to the screen, each frame. */
export function LabelProjector() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useFrame(() => {
    const w = size.width;
    const h = size.height;
    const narrow = w < 640;
    for (let i = 0; i < bus.items.length; i++) {
      const el = bus.nodes[i];
      if (!el) continue;
      const it = bus.items[i];
      v.set(it.x, it.y, it.z).project(camera);
      let a = 1;
      if (v.z > 1 || v.x < -1.1 || v.x > 1.1 || v.y < -1.1 || v.y > 1.1) a = 0;
      if (it.far !== undefined) {
        // Narrow screens hold far fewer names: thin them out sooner.
        const far = narrow ? Math.min(it.far, 260) * 0.42 : it.far;
        if (far !== Infinity) a *= 1 - smooth(far * 0.9, far, live.distance);
      }
      if (it.open === 1) a *= smooth(0.7, 0.98, live.open);
      else if (it.open === 0) a *= 1 - smooth(0.02, 0.3, live.open);
      if (it.rank !== undefined) a *= sweepAt(it.rank);
      if (a < 0.02) {
        if (el.style.visibility !== "hidden") el.style.visibility = "hidden";
        continue;
      }
      el.style.visibility = "visible";
      el.style.opacity = a.toFixed(2);
      el.style.transform = `translate3d(${((v.x * 0.5 + 0.5) * w).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * h).toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
  });

  return null;
}
