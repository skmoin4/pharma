"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cleanrooms, flows, hvac, overview, pressure, tools, utilities } from "@/lib/content";
import { useData } from "@/lib/data";
import { derive, type Derived } from "@/lib/derived";
import { needsReview, PRESSURE_STEPS } from "@/lib/paint";
import { MODEL } from "@/lib/pharmaModel";
import { fmt, GRADE_INFO, GRADES, roomTag, ZONE_INFO, ZONES, type Plant } from "@/lib/program";
import { scene, smooth } from "@/lib/sceneState";
import { JOURNEY, ROUTES } from "@/lib/routes";
import { useApp, type HvacView, type ToolId, type UtilityId } from "@/lib/store";
import { UTILITY_OF } from "../three/Props";
import { Icon } from "./Icon";

/* ------------------------------------------------------------------ */
/* Pieces                                                             */
/* ------------------------------------------------------------------ */

function Head({ kicker, title, body }: { kicker?: string; title: string; body: string }) {
  return (
    <>
      {kicker && <p className="font-mono text-[10px] tracking-[0.16em] text-cyan-300 uppercase">{kicker}</p>}
      <h2 className="mt-1 font-display text-xl leading-tight font-semibold tracking-tight sm:text-2xl">{title}</h2>
      <p className="mt-2 text-[13px] leading-relaxed text-steel-300 sm:text-sm">{body}</p>
    </>
  );
}

/** A figure that counts up with a run (the HVAC layout, or the tool on stage) as it advances on screen. */
function Count({ value, of }: { value: number; of: "hvac" | "tool" }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // The run starts a moment after the button, so keep following it for a while.
    const follow = window.setInterval(() => {
      if (ref.current) ref.current.textContent = fmt(value * smooth(0, 1, scene[of]));
    }, 50);
    const stop = window.setTimeout(() => {
      window.clearInterval(follow);
      if (ref.current) ref.current.textContent = fmt(value);
    }, 12000);
    return () => {
      window.clearInterval(follow);
      window.clearTimeout(stop);
    };
  }, [value, of]);
  return <span ref={ref}>{fmt(value)}</span>;
}

function Stats({ items }: { items: { value: ReactNode; label: string; tone?: string }[] }) {
  return (
    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-white/8 pt-4">
      {items.map((s) => (
        <div key={s.label}>
          <dd className="font-display text-2xl leading-none font-semibold tabular-nums" style={{ color: s.tone }}>
            {s.value}
          </dd>
          <dt className="mt-1.5 font-mono text-[10px] tracking-[0.1em] text-steel-300 uppercase">{s.label}</dt>
        </div>
      ))}
    </dl>
  );
}

function Note({ children }: { children: ReactNode }) {
  return <p className="mt-4 border-t border-white/8 pt-3 text-[11px] leading-relaxed text-white/50">{children}</p>;
}

function Primary({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="cta mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-5 font-display text-sm font-semibold text-ink-950 disabled:opacity-60"
    >
      {children}
    </button>
  );
}

function Segments<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; name: string; tone?: string }[]; onChange: (id: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="mt-4 flex gap-1 rounded-full border border-white/8 bg-white/4 p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-2 font-mono text-[10px] tracking-[0.08em] text-white/65 uppercase transition-colors aria-pressed:bg-white/14 aria-pressed:text-white"
        >
          {o.tone && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: o.tone }} />}
          {o.name}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Panels                                                             */
/* ------------------------------------------------------------------ */

function OverviewPanel({ plant }: { plant: Plant }) {
  const setMode = useApp((s) => s.setMode);
  return (
    <>
      <Head title={overview.title} body={overview.body} />
      <Stats
        items={[
          { value: fmt(plant.rooms.length), label: overview.stats.rooms },
          { value: fmt(plant.totals.area), label: overview.stats.area },
          { value: fmt(MODEL.doors), label: overview.stats.doors },
          { value: fmt(MODEL.racks), label: overview.stats.racks },
        ]}
      />
      <Primary onClick={() => setMode("cleanrooms")}>
        {overview.cta}
        <Icon name="arrow" className="size-4" />
      </Primary>
      <details className="group mt-4 border-t border-white/8 pt-3">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between font-mono text-[11px] tracking-[0.1em] text-white/80 uppercase">
          {overview.about.title}
          <span aria-hidden className="text-cyan-300 transition-transform group-open:rotate-45">
            +
          </span>
        </summary>
        <ul className="mt-2 space-y-3">
          {overview.about.groups.map((g) => (
            <li key={g.tag}>
              <p className="flex items-center gap-2 font-mono text-[10px] tracking-[0.1em] uppercase" style={{ color: g.tone }}>
                <span aria-hidden className="size-1.5 rounded-full" style={{ background: g.tone }} />
                {g.tag}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-steel-300">{g.text}</p>
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

function CleanroomsPanel({ plant }: { plant: Plant }) {
  const grade = useApp((s) => s.grade);
  const check = useApp((s) => s.check);
  const setGrade = useApp((s) => s.setGrade);
  const setCheck = useApp((s) => s.setCheck);
  const pickRoom = useApp((s) => s.pickRoom);
  const [query, setQuery] = useState("");
  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return plant.rooms.filter((r) => r.name.toLowerCase().includes(q) || roomTag(r).toLowerCase().includes(q)).slice(0, 6);
  }, [plant, query]);
  return (
    <>
      <Head title={cleanrooms.title} body={cleanrooms.body} />
      <div className="mt-4">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={cleanrooms.search.label}
          placeholder={cleanrooms.search.placeholder}
          className="min-h-11 w-full rounded-full border border-white/12 bg-white/5 px-4 text-[13px] text-white placeholder:text-white/40 focus:border-cyan-300/60 focus:outline-none"
        />
        {query.trim().length >= 2 && (
          <ul className="mt-2 space-y-0.5">
            {hits.length === 0 && <li className="px-2.5 py-2 text-[12px] text-white/50">{cleanrooms.search.none}</li>}
            {hits.map((r) => (
              <li key={r.i}>
                <button type="button" onClick={() => pickRoom(r.i)} className="row flex min-h-10 w-full items-center gap-2.5 rounded-xl px-2.5 text-left">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-[4px]" style={{ background: GRADE_INFO[r.grade].color }} />
                  <span className="min-w-0 flex-1 truncate text-[13px]">{r.name}</span>
                  <span className="font-mono text-[10px] text-white/50">{roomTag(r)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <ul className="mt-4 space-y-1 border-t border-white/8 pt-3" aria-label={cleanrooms.legend}>
        {GRADES.filter((g) => plant.totals.byGrade[g].rooms > 0).map((g) => {
          const info = GRADE_INFO[g];
          const t = plant.totals.byGrade[g];
          return (
            <li key={g}>
              <button
                type="button"
                aria-pressed={grade === g}
                onClick={() => setGrade(grade === g ? null : g)}
                className="row flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 text-left"
              >
                <span aria-hidden className="size-3.5 shrink-0 rounded-[5px]" style={{ background: info.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{info.label}</span>
                  <span className="block truncate text-[11px] text-white/50">{info.iso}</span>
                </span>
                <span className="text-right font-mono text-[11px] text-steel-300 tabular-nums">
                  {t.rooms} {cleanrooms.rooms}
                  <span className="block text-white/45">{fmt(t.area)} m²</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 border-t border-white/8 pt-3">
        <p className="font-mono text-[10px] tracking-[0.14em] text-amber-400 uppercase">{cleanrooms.checks.title}</p>
        <p className="mt-1 text-[12px] text-white/55">{cleanrooms.checks.body}</p>
        <ul className="mt-2 space-y-1">
          {plant.checks.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={check === c.id}
                disabled={c.rooms.length === 0 && c.id !== "spaces"}
                onClick={() => setCheck(check === c.id ? null : c.id)}
                className="row flex min-h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left disabled:opacity-45"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px]">{c.label}</span>
                  {check === c.id && <span className="mt-0.5 block text-[11px] leading-snug text-white/55">{c.detail}</span>}
                </span>
                <span className="font-mono text-xs text-amber-400 tabular-nums">{c.id === "spaces" ? plant.rooms.length : c.rooms.length || "0"}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      {plant.proposedDoors > 0 && (
        <p className="mt-4 flex items-start gap-2.5 border-t border-white/8 pt-3 text-[12px] leading-snug text-white/75">
          <span aria-hidden className="mt-0.5 h-3.5 w-1.5 shrink-0 rounded-sm bg-amber-400" />
          <span>
            <span className="font-semibold text-amber-400 tabular-nums">{plant.proposedDoors}</span> {cleanrooms.proposed.body}
          </span>
        </p>
      )}
      <Note>{cleanrooms.note}</Note>
    </>
  );
}

function PressurePanel({ plant }: { plant: Plant }) {
  const stats = useMemo(() => {
    let stepped = 0;
    let largest = 0;
    let steep = 0;
    for (const d of plant.doors) {
      if (d.a < 0 || d.b < 0) continue;
      const step = Math.abs(plant.rooms[d.a].pa - plant.rooms[d.b].pa);
      if (step > 0) stepped++;
      if (step > 20) steep++;
      largest = Math.max(largest, step);
    }
    return { stepped, largest, steep };
  }, [plant]);
  return (
    <>
      <Head title={pressure.title} body={pressure.body} />
      <div className="mt-4 border-t border-white/8 pt-3">
        <p className="font-mono text-[10px] tracking-[0.12em] text-steel-300 uppercase">{pressure.scale}</p>
        <div
          aria-hidden
          className="mt-2 h-3 rounded-full"
          style={{ background: `linear-gradient(90deg, ${PRESSURE_STEPS.map((s) => `${s.color} ${(s.pa / 45) * 100}%`).join(", ")})` }}
        />
        <div className="relative mt-1.5 h-4 font-mono text-[10px] text-white/60">
          {PRESSURE_STEPS.map((s) => (
            <span key={s.pa} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${(s.pa / 45) * 100}%` }}>
              {s.pa}
            </span>
          ))}
        </div>
        <p className="mt-1 text-right font-mono text-[10px] text-white/45">Pa</p>
      </div>
      <Stats
        items={[
          { value: String(stats.stepped), label: pressure.stats.doors },
          { value: `${stats.largest} Pa`, label: pressure.stats.largest },
          { value: String(stats.steep), label: pressure.stats.steep, tone: stats.steep ? "#FF6B6B" : undefined },
        ]}
      />
      <Note>{pressure.note}</Note>
    </>
  );
}

function FlowsPanel({ plant, derived }: { plant: Plant; derived: Derived }) {
  const route = useApp((s) => s.route);
  const setRoute = useApp((s) => s.setRoute);
  const journey = useApp((s) => s.journey);
  const setJourney = useApp((s) => s.setJourney);
  const step = useApp((s) => s.step);
  const setStep = useApp((s) => s.setStep);
  const spec = ROUTES.find((r) => r.id === route) ?? ROUTES[0];
  const built = derived.routes.find((r) => r.id === route);

  if (journey) {
    const j = JOURNEY[step];
    const room = plant.rooms.find((r) => r.no === j.room);
    return (
      <>
        <p className="font-mono text-[10px] tracking-[0.16em] uppercase" style={{ color: spec.color }}>
          {flows.journey.title} · {step + 1} / {JOURNEY.length}
        </p>
        <h2 className="mt-1 font-display text-2xl leading-tight font-semibold tracking-tight">{j.title}</h2>
        <p className="mt-2 text-sm leading-relaxed text-steel-300">{j.body}</p>
        {room && (
          <p className="mt-3 font-mono text-[11px] text-white/55">
            {room.name} · {fmt(room.area)} m² · {GRADE_INFO[room.grade].label}
          </p>
        )}
        <div className="mt-3 flex gap-1" aria-hidden>
          {JOURNEY.map((s, i) => (
            <span key={s.room} className="h-1 flex-1 rounded-full" style={{ background: i <= step ? spec.color : "rgba(255,255,255,0.12)" }} />
          ))}
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className="ghost flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full px-4 text-sm disabled:opacity-40">
            <Icon name="back" className="size-4" />
            {flows.journey.prev}
          </button>
          {step < JOURNEY.length - 1 ? (
            <button type="button" onClick={() => setStep(step + 1)} className="cta flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full px-4 font-display text-sm font-semibold text-ink-950">
              {flows.journey.next}
              <Icon name="arrow" className="size-4" />
            </button>
          ) : (
            <button type="button" onClick={() => setJourney(false)} className="cta flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full px-4 font-display text-sm font-semibold text-ink-950">
              {flows.journey.exit}
            </button>
          )}
        </div>
        {step < JOURNEY.length - 1 && (
          <button type="button" onClick={() => setJourney(false)} className="mt-2 min-h-10 w-full font-mono text-[11px] tracking-[0.1em] text-white/55 uppercase hover:text-white">
            {flows.journey.exit}
          </button>
        )}
      </>
    );
  }

  return (
    <>
      <Head title={flows.title} body={flows.body} />
      <Segments label={flows.title} value={route} onChange={setRoute} options={ROUTES.map((r) => ({ id: r.id, name: flows.routes[r.id], tone: r.color }))} />
      <p className="mt-3 text-[13px] leading-relaxed text-white/80">{spec.note}</p>
      {built && (
        <Stats
          items={[
            { value: fmt(built.length), label: flows.stats.length, tone: spec.color },
            { value: String(Math.max(0, built.rooms.length - 1)), label: flows.stats.doors },
          ]}
        />
      )}
      {built && built.gaps > 0 && <p className="mt-3 text-[12px] text-amber-400">{flows.gap}</p>}
      {built && built.proposed > 0 && (
        <p className="mt-3 text-[12px] text-amber-400">
          {built.proposed} {flows.proposed}
        </p>
      )}
      {route === "product" && (
        <Primary onClick={() => setJourney(true)}>
          <Icon name="play" className="size-4" />
          {flows.journey.start}
        </Primary>
      )}
      <Note>{flows.note}</Note>
    </>
  );
}

function HvacPanel({ plant, derived }: { plant: Plant; derived: Derived }) {
  const run = useApp((s) => s.hvacRun);
  const runHvac = useApp((s) => s.runHvac);
  const view = useApp((s) => s.hvacView);
  const setView = useApp((s) => s.setHvacView);
  const t = derived.hvac.totals;
  const top = Math.max(...ZONES.map((z) => plant.totals.byZone[z].supply));
  return (
    <>
      <Head title={hvac.title} body={hvac.body} />
      <Primary
        onClick={() => {
          if (run) {
            // Rewind, then run again on the next frame.
            runHvac(false);
            window.setTimeout(() => runHvac(true), 450);
          } else runHvac(true);
        }}
      >
        <Icon name="play" className="size-4" />
        {run ? hvac.rerun : hvac.run}
      </Primary>
      {run && (
        <>
          <Segments<HvacView>
            label={hvac.title}
            value={view}
            onChange={setView}
            options={[
              { id: "zones", name: hvac.views.zones },
              { id: "supply", name: hvac.views.supply, tone: "#1BA3E0" },
              { id: "return", name: hvac.views.return, tone: "#FF9F6B" },
              { id: "water", name: hvac.views.water, tone: "#6FE3FF" },
            ]}
          />
          <Stats
            items={[
              { value: String(t.ahus), label: hvac.stats.ahus },
              { value: <Count value={t.hepa} of="hvac" />, label: hvac.stats.hepa, tone: "#6FE3FF" },
              { value: <Count value={t.supplyLength} of="hvac" />, label: hvac.stats.supply, tone: "#1BA3E0" },
              { value: <Count value={t.returnLength} of="hvac" />, label: hvac.stats.ret, tone: "#FF9F6B" },
              { value: <Count value={t.flow} of="hvac" />, label: hvac.stats.flow },
              { value: <Count value={t.cfm} of="hvac" />, label: hvac.stats.cfm },
              { value: <Count value={t.waterLength} of="hvac" />, label: hvac.stats.water, tone: "#6FE3FF" },
              { value: <Count value={t.coolingTons} of="hvac" />, label: hvac.stats.tons },
            ]}
          />
        </>
      )}
      <div className="mt-4 border-t border-white/8 pt-3">
        <p className="font-mono text-[10px] tracking-[0.12em] text-steel-300 uppercase">{hvac.zones}</p>
        <ul className="mt-2 space-y-2">
          {ZONES.filter((z) => plant.totals.byZone[z].rooms > 0).map((z) => {
            const zt = plant.totals.byZone[z];
            return (
              <li key={z}>
                <p className="flex justify-between gap-3 text-[12px]">
                  <span className="truncate">{ZONE_INFO[z].label}</span>
                  <span className="shrink-0 font-mono text-[11px] text-steel-300 tabular-nums">{fmt(zt.supply)} m³/h</span>
                </p>
                <span className="mt-1 block h-1 rounded-full bg-white/8">
                  <span className="block h-full rounded-full" style={{ width: `${(zt.supply / top) * 100}%`, background: ZONE_INFO[z].color }} />
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <Note>{hvac.note}</Note>
    </>
  );
}

const TOOL_ORDER: readonly ToolId[] = ["spaces", "zoning", "airflow", "diagram", "panels", "coving", "doors"];

function ToolsPanel({ plant, derived }: { plant: Plant; derived: Derived }) {
  const tool = useApp((s) => s.tool);
  const setTool = useApp((s) => s.setTool);
  const done = useApp((s) => s.toolRun);
  const runTool = useApp((s) => s.runTool);
  const figures = useMemo(() => {
    const review = needsReview(plant).size;
    const zones = ZONES.filter((z) => plant.totals.byZone[z].rooms > 0).length;
    const t = derived.hvac.totals;
    const f = derived.figures;
    const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, k: string) => values[k] ?? "");
    const out: Record<ToolId, { figure: number; text: string }> = {
      spaces: { figure: plant.rooms.length, text: tools.items.spaces.result },
      zoning: { figure: zones, text: fill(tools.items.zoning.result, { ahus: String(t.ahus) }) },
      airflow: { figure: plant.rooms.length - review, text: fill(tools.items.airflow.result, { review: String(review) }) },
      diagram: { figure: t.hepa + t.diffusers, text: fill(tools.items.diagram.result, { length: fmt(t.supplyLength + t.returnLength) }) },
      panels: { figure: f.panels, text: tools.items.panels.result },
      coving: { figure: f.perimeter, text: tools.items.coving.result },
      doors: { figure: f.singleDoors, text: fill(tools.items.doors.result, { double: fmt(f.doubleDoors) }) },
    };
    return out;
  }, [plant, derived]);
  return (
    <>
      <Head kicker={tools.packageName} title={tools.title} body={tools.body} />
      <ul className="mt-4 space-y-1 border-t border-white/8 pt-3">
        {TOOL_ORDER.map((id) => {
          const item = tools.items[id];
          const open = tool === id;
          return (
            <li key={id}>
              <button type="button" aria-expanded={open} onClick={() => setTool(id)} className="row flex min-h-11 w-full items-center gap-3 rounded-xl px-2.5 text-left" aria-pressed={open}>
                <span className={`grid size-5 shrink-0 place-items-center rounded-full border ${done[id] ? "border-mint-400 bg-mint-400 text-ink-950" : "border-white/25 text-transparent"}`}>
                  <Icon name="check" className="size-3" />
                </span>
                <span className="flex-1 text-sm font-medium">{item.name}</span>
              </button>
              {open && (
                <div className="px-2.5 pb-2">
                  <p className="text-[12px] leading-relaxed text-steel-300">{item.does}</p>
                  {done[id] && (
                    <p className="mt-3 flex items-baseline gap-2">
                      <span className="font-display text-2xl leading-none font-semibold text-cyan-300 tabular-nums">
                        <Count key={id} value={figures[id].figure} of="tool" />
                      </span>
                      <span className="text-[12px] text-white/75">{figures[id].text}</span>
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (done[id]) {
                        runTool(id, false);
                        window.setTimeout(() => runTool(id, true), 200);
                      } else runTool(id, true);
                    }}
                    className="cta mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-4 font-display text-[13px] font-semibold text-ink-950"
                  >
                    <Icon name="play" className="size-3.5" />
                    {done[id] ? tools.rerun : item.run}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Note>{tools.note}</Note>
    </>
  );
}

const UTILITY_ORDER: readonly UtilityId[] = ["chillers", "towers", "generators", "transformers", "pumps", "piperack"];

function UtilitiesPanel() {
  const utility = useApp((s) => s.utility);
  const setUtility = useApp((s) => s.setUtility);
  const props = useData((s) => s.props);
  const counts = useMemo(() => {
    const out: Partial<Record<UtilityId, number>> = {};
    for (const k of props?.kinds ?? []) {
      const id = UTILITY_OF[k.label];
      if (id) out[id] = (out[id] ?? 0) + k.count;
    }
    return out;
  }, [props]);
  return (
    <>
      <Head title={utilities.title} body={utilities.body} />
      <ul className="mt-4 space-y-1 border-t border-white/8 pt-3">
        {UTILITY_ORDER.map((id) => {
          const item = utilities.items[id];
          const open = utility === id;
          return (
            <li key={id}>
              <button type="button" aria-pressed={open} onClick={() => setUtility(open ? null : id)} className="row flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{item.name}</span>
                  <span className="block text-[11px] leading-snug text-white/55">{open ? item.body : item.short}</span>
                </span>
                {counts[id] !== undefined && <span className="font-display text-xl font-semibold text-cyan-300 tabular-nums">{counts[id]}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <Note>{utilities.note}</Note>
    </>
  );
}

/** The panel of the tab on screen. */
export function ModePanel() {
  const mode = useApp((s) => s.mode);
  const plant = useData((s) => s.plant);
  const hasRoom = useApp((s) => s.room !== null);
  const inside = useApp((s) => s.inside);
  const derived = useMemo(() => (plant ? derive(plant) : null), [plant]);
  if (!plant || !derived) return null;
  return (
    <aside className="panel glass" data-mode={mode} data-behind={hasRoom || undefined} data-inside={inside || undefined} aria-live="polite">
      <div key={mode} className="panel-body">
        {mode === "overview" && <OverviewPanel plant={plant} />}
        {mode === "cleanrooms" && <CleanroomsPanel plant={plant} />}
        {mode === "pressure" && <PressurePanel plant={plant} />}
        {mode === "flows" && <FlowsPanel plant={plant} derived={derived} />}
        {mode === "hvac" && <HvacPanel plant={plant} derived={derived} />}
        {mode === "tools" && <ToolsPanel plant={plant} derived={derived} />}
        {mode === "utilities" && <UtilitiesPanel />}
      </div>
    </aside>
  );
}
