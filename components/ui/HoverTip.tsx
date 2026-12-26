"use client";

import { useEffect, useRef } from "react";
import { useData } from "@/lib/data";
import { fmt, GRADE_INFO, roomTag, ZONE_INFO } from "@/lib/program";
import { useApp } from "@/lib/store";

/** A small card that follows the mouse over a room: its name, grade and the figure the tab is about. */
export function HoverTip() {
  const hover = useApp((s) => s.hover);
  const mode = useApp((s) => s.mode);
  const picked = useApp((s) => s.room);
  const plant = useData((s) => s.plant);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const move = (e: PointerEvent) => {
      const el = box.current;
      if (!el || e.pointerType !== "mouse") return;
      // Keep the card on screen: flip to the left of the pointer near the right edge.
      const flip = e.clientX > window.innerWidth - 280;
      el.style.transform = `translate3d(${e.clientX + (flip ? -18 : 18)}px, ${e.clientY + 18}px, 0) translateX(${flip ? "-100%" : "0"})`;
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);

  const r = hover !== null && plant && hover !== picked ? plant.rooms[hover] : null;
  const grade = r ? GRADE_INFO[r.grade] : null;
  let figure = "";
  if (r) {
    if (mode === "pressure") figure = `${r.pa > 0 ? "+" : ""}${r.pa} Pa`;
    else if (mode === "hvac") figure = `${fmt(r.supply)} m³/h · ${ZONE_INFO[r.zone].ahu}`;
    else figure = `${r.area.toFixed(1)} m²`;
  }
  return (
    <div ref={box} className="tip pointer-events-none fixed top-0 left-0 z-40 hidden [@media(pointer:fine)]:block" data-on={r ? "" : undefined} aria-hidden>
      {r && grade && (
        <div className="glass rounded-xl px-3 py-2">
          <p className="font-mono text-[10px] tracking-[0.12em] uppercase" style={{ color: grade.color }}>
            {roomTag(r)} · {grade.label}
          </p>
          <p className="mt-0.5 text-[13px] font-semibold">{r.name}</p>
          <p className="mt-0.5 font-mono text-[11px] text-steel-300">{figure}</p>
        </div>
      )}
    </div>
  );
}
