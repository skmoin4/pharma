"use client";

import { sheet } from "@/lib/content";
import { useData } from "@/lib/data";
import { MODEL } from "@/lib/pharmaModel";
import { fmt, GRADE_INFO, roomTag, ZONE_INFO } from "@/lib/program";
import { useApp } from "@/lib/store";
import { Icon } from "./Icon";

function Row({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1.5">
      <dt className="shrink-0 text-[12px] text-white/55">{label}</dt>
      <dd className="text-right text-[13px] font-medium tabular-nums">
        {value}
        {sub && <span className="block text-[11px] font-normal text-white/45">{sub}</span>}
      </dd>
    </div>
  );
}

/** Data sheet of the picked room: what is measured in the model, then its design basis. */
export function RoomSheet() {
  const index = useApp((s) => s.room);
  const pickRoom = useApp((s) => s.pickRoom);
  const journey = useApp((s) => s.journey);
  const inside = useApp((s) => s.inside);
  const setInside = useApp((s) => s.setInside);
  const plant = useData((s) => s.plant);
  if (index === null || !plant || journey) return null;
  const r = plant.rooms[index];
  const grade = GRADE_INFO[r.grade];
  const height = r.ceiled ? sheet.ceiling.yes : r.ceilingProposed ? sheet.ceiling.proposed : r.h >= MODEL.eaves - 0.5 ? sheet.ceiling.eaves : sheet.ceiling.no;
  const proposed = r.doors.filter((di) => plant.doors[di].proposed).length;
  const modelled = r.doors.length - proposed;
  const opens = [
    ...new Set(
      r.doors.map((di) => {
        const d = plant.doors[di];
        const other = d.a === r.i ? d.b : d.a;
        return other >= 0 ? plant.rooms[other].name : sheet.outdoors;
      }),
    ),
  ];
  const classified = r.grade !== "NC" && r.grade !== "CNC";
  return (
    <aside className="sheet glass" aria-label={r.name}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[11px] tracking-[0.14em] uppercase" style={{ color: grade.color }}>
            {roomTag(r)} · {grade.label}
          </p>
          <h2 className="mt-1 font-display text-xl leading-tight font-semibold tracking-tight">{r.name}</h2>
          <p className="mt-0.5 text-[11px] text-white/50">{grade.iso}</p>
        </div>
        <button type="button" onClick={() => pickRoom(null)} aria-label={sheet.close} className="ghost grid size-11 shrink-0 place-items-center rounded-full">
          <Icon name="close" className="size-4" />
        </button>
      </div>

      <button
        type="button"
        onClick={() => setInside(!inside)}
        className={`${inside ? "ghost" : "cta text-ink-950"} mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 font-display text-sm font-semibold`}
      >
        <Icon name={inside ? "back" : "arrow"} className="size-4" />
        {inside ? sheet.leave : sheet.enter}
      </button>

      <p className="mt-4 flex items-center gap-2 font-mono text-[10px] tracking-[0.12em] text-mint-400 uppercase">
        <span aria-hidden className="size-1.5 rounded-full bg-mint-400" />
        {sheet.real}
      </p>
      <dl className="mt-1 divide-y divide-white/6">
        <Row label={sheet.rows.area} value={`${r.area.toFixed(1)} m²`} />
        <Row label={sheet.rows.height} value={`${r.h.toFixed(2)} m`} sub={height} />
        <Row label={sheet.rows.volume} value={`${fmt(r.volume)} m³`} />
        <Row label={sheet.rows.doors} value={modelled ? `${modelled} ${sheet.modelled}` : sheet.noDoor} sub={proposed ? `+ ${proposed} ${sheet.proposedDoors}` : undefined} />
        {opens.length > 0 && (
          <div className="py-1.5">
            <dt className="text-[12px] text-white/55">{sheet.rows.opens}</dt>
            <dd className="mt-1 text-[12px] leading-snug text-white/85">{opens.join(" · ")}</dd>
          </div>
        )}
      </dl>

      <p className="mt-4 flex items-center gap-2 font-mono text-[10px] tracking-[0.12em] text-amber-400 uppercase">
        <span aria-hidden className="size-1.5 rounded-full bg-amber-400" />
        {sheet.basis}
      </p>
      <dl className="mt-1 divide-y divide-white/6">
        <Row label={sheet.rows.pressure} value={`${r.pa > 0 ? "+" : ""}${r.pa} Pa`} />
        <Row label={sheet.rows.acph} value={r.grade === "A" ? "Unidirectional" : `${r.acph} per hour`} />
        <Row label={sheet.rows.supply} value={`${fmt(r.supply)} m³/h`} sub={`${fmt(r.supply * 0.5886)} cfm`} />
        <Row label={sheet.rows.terminals} value={`${r.terminals} ${classified ? "terminal filters" : "diffusers"}`} />
        <Row label={sheet.rows.temp} value={r.temp} />
        <Row label={sheet.rows.rh} value={r.rh} />
        <Row label={sheet.rows.zone} value={ZONE_INFO[r.zone].label} sub={ZONE_INFO[r.zone].ahu} />
      </dl>
      {!r.named && <p className="mt-3 text-[11px] leading-snug text-white/45">{sheet.unnamed}</p>}
    </aside>
  );
}
