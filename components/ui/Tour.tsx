"use client";

import { useEffect } from "react";
import { kiosk as kioskCopy, tour as steps } from "@/lib/content";
import { useApp } from "@/lib/store";

/** What each step of the tour puts on screen (captions: lib/content.ts `tour`). */
const SETUP: (() => void)[] = [
  () => useApp.getState().setMode("overview"),
  () => useApp.getState().setMode("cleanrooms"),
  () => useApp.getState().setMode("pressure"),
  () => {
    const s = useApp.getState();
    s.setMode("flows");
    s.setRoute("people");
  },
  () => {
    const s = useApp.getState();
    s.setMode("flows");
    s.setRoute("product");
  },
  () => {
    const s = useApp.getState();
    s.setMode("hvac");
    s.setHvacView("supply");
    s.runHvac(false);
    window.setTimeout(() => useApp.getState().runHvac(true), 900);
  },
  () => {
    const s = useApp.getState();
    s.setMode("tools");
    s.setTool("zoning");
    s.runTool("zoning", false);
    window.setTimeout(() => useApp.getState().runTool("zoning", true), 1200);
  },
  () => {
    const s = useApp.getState();
    s.setMode("utilities");
    s.setUtility("chillers");
  },
];

/** Runs the guided tour: sets each step up, holds it, moves on, and loops. */
export function useTourDriver() {
  const step = useApp((s) => s.tour);
  useEffect(() => {
    if (step === null) return;
    SETUP[step]?.();
    const timer = window.setTimeout(() => {
      const s = useApp.getState();
      if (s.tour === step) s.setTour((step + 1) % steps.length);
    }, steps[step].hold * 1000);
    return () => window.clearTimeout(timer);
  }, [step]);
}

export function TourCaption() {
  const step = useApp((s) => s.tour);
  const kiosk = useApp((s) => s.kiosk);
  if (step === null) return null;
  return (
    <div className="tour-caption pointer-events-none absolute inset-x-0 bottom-24 z-30 flex justify-center px-4 sm:bottom-28" role="status">
      <div key={step} className="caption glass max-w-[min(92vw,44rem)] rounded-2xl px-5 py-4 text-center">
        <p className="font-mono text-[10px] tracking-[0.16em] text-cyan-300 uppercase">
          {step + 1} / {steps.length}
          {kiosk && <span className="ml-3 text-white/60">{kioskCopy.attract}</span>}
        </p>
        <p className="mt-1 font-display text-lg leading-snug font-medium sm:text-xl">{steps[step].caption}</p>
      </div>
    </div>
  );
}
