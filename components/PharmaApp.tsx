"use client";

import { useEffect } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { hint, intro as introCopy, loading as loadingCopy, site, stills, unsupported as unsupportedCopy } from "@/lib/content";
import { useData } from "@/lib/data";
import { JOURNEY } from "@/lib/routes";
import { scene } from "@/lib/sceneState";
import { MODES, useApp, type Mode } from "@/lib/store";
import { LabelsOverlay } from "./three/Labels";
import { HoverTip } from "./ui/HoverTip";
import { useKiosk } from "./ui/Kiosk";
import { ModeNav } from "./ui/ModeNav";
import { ModePanel } from "./ui/Panels";
import { RoomSheet } from "./ui/RoomSheet";
import { TopBar } from "./ui/TopBar";
import { ViewControls } from "./ui/ViewControls";
import { TourCaption, useTourDriver } from "./ui/Tour";

const Stage = dynamic(() => import("./three/Stage"), { ssr: false });

/**
 * The pharma plant explorer: a full-screen 3D stage with the interface over it.
 * `kiosk` runs it on the exhibition stand (/kiosk): touch only, attract loop, idle reset.
 */
export function PharmaApp({ kiosk = false }: { kiosk?: boolean }) {
  const mode = useApp((s) => s.mode);
  const ready = useApp((s) => s.ready);
  const webgl = useApp((s) => s.webgl);
  const introDone = useApp((s) => s.intro === "done");
  const touched = useApp((s) => s.touched);
  const touring = useApp((s) => s.tour !== null);
  const inside = useApp((s) => s.inside);
  const error = useData((s) => s.error);
  useTourDriver();
  useKiosk(kiosk);

  useEffect(() => {
    // Dev handle for screenshots and debugging.
    if (process.env.NODE_ENV !== "production") Object.assign(window, { __app: useApp, __data: useData, __scene: scene });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useApp.getState();
      if (s.tour !== null) {
        s.setTour(null);
        return;
      }
      if (s.journey) {
        if (e.key === "ArrowRight" && s.step < JOURNEY.length - 1) s.setStep(s.step + 1);
        else if (e.key === "ArrowLeft" && s.step > 0) s.setStep(s.step - 1);
        else if (e.key === "Escape") s.setJourney(false);
        return;
      }
      // 1 to 7 switch tabs (not while typing in the search box).
      const typing = e.target instanceof HTMLInputElement;
      const tab = MODES[Number(e.key) - 1];
      if (tab && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        s.setMode(tab);
        return;
      }
      if (e.key !== "Escape") return;
      if (s.inside) s.setInside(false);
      else if (s.room !== null) s.pickRoom(null);
      else if (s.utility !== null) s.setUtility(null);
      else if (s.grade !== null) s.setGrade(null);
      else if (s.check !== null) s.setCheck(null);
      else if (s.mode !== "overview") s.setMode("overview");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The tab is in the address (#hvac), so a link opens straight on it.
  useEffect(() => {
    const fromHash = window.location.hash.slice(1) as Mode;
    if (!kiosk && MODES.includes(fromHash) && fromHash !== "overview") {
      const s = useApp.getState();
      s.endIntro();
      s.setMode(fromHash);
    }
  }, [kiosk]);
  useEffect(() => {
    if (kiosk || !introDone) return;
    window.history.replaceState(null, "", mode === "overview" ? window.location.pathname : "#" + mode);
  }, [mode, kiosk, introDone]);

  const unsupported = webgl === "unsupported";
  const booting = !unsupported && !ready && !error;
  const fine = typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches && !kiosk;

  return (
    <main
      className="app fixed inset-0 overflow-hidden text-white"
      data-mode={mode}
      data-kiosk={kiosk || undefined}
      data-intro={introDone ? "done" : "play"}
      data-touring={touring || undefined}
      onPointerDownCapture={(e) => {
        // A touch anywhere but the tour's own controls hands control back.
        const s = useApp.getState();
        if (s.tour !== null && !(e.target instanceof Element && e.target.closest("[data-tour-keep]"))) s.setTour(null);
      }}
    >
      <Stage />
      {/* No WebGL: a still of the campus takes the model's place. */}
      {unsupported && (
        <div aria-hidden className="absolute inset-0">
          <Image src={stills.landscape} alt="" fill sizes="100vw" className="object-cover portrait:hidden" />
          <Image src={stills.portrait} alt="" fill sizes="100vw" className="object-cover landscape:hidden" />
        </div>
      )}
      <div className="scrim pointer-events-none absolute inset-0" aria-hidden />
      <LabelsOverlay />

      <TopBar />
      {!unsupported && (
        <div className="ui">
          <ModePanel />
          <RoomSheet />
          <ViewControls />
        </div>
      )}

      {ready && !introDone && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[18%] z-20 flex justify-center px-6 text-center">
          <div className="caption">
            <p className="font-display text-2xl leading-tight font-semibold tracking-tight sm:text-4xl">{introCopy.line}</p>
            <p className="mt-2 font-mono text-[11px] tracking-[0.14em] text-cyan-300 uppercase sm:text-xs">{introCopy.sub}</p>
          </div>
        </div>
      )}
      {ready && introDone && (inside || !touched) && !touring && (
        <p aria-hidden className="hint pointer-events-none absolute bottom-24 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/10 bg-ink-900/60 px-4 py-2 font-mono text-[10px] tracking-[0.12em] whitespace-nowrap text-steel-300 uppercase backdrop-blur-md sm:bottom-28 sm:text-[11px]">
          {inside ? hint.inside : fine ? hint.mouse : hint.touch}
        </p>
      )}

      {!kiosk && !inside && <HoverTip />}
      <TourCaption />
      {!unsupported && <ModeNav />}

      {(unsupported || error) && (
        <div role="alert" className="glass absolute top-1/2 left-1/2 z-40 w-[min(92vw,28rem)] -translate-x-1/2 -translate-y-1/2 rounded-2xl p-6 text-center">
          <p className="font-display text-lg font-semibold">{unsupportedCopy.title}</p>
          <p className="mt-2 text-sm text-steel-300">{error ?? unsupportedCopy.body}</p>
        </div>
      )}

      {/* Loader: covers the stage until the scene has drawn its first frames. */}
      <div aria-hidden={!booting} data-done={!booting} className="boot fixed inset-0 z-50 grid place-items-center bg-ink-950 px-8 text-center">
        <div className="flex flex-col items-center gap-6" role={booting ? "status" : undefined}>
          <Image src={site.logo.src} alt="" width={site.logo.width} height={site.logo.height} priority className="h-12 w-auto" />
          <span aria-hidden className="boot-bar" />
          <span className="font-mono text-xs tracking-[0.18em] text-steel-300 uppercase">{loadingCopy}</span>
        </div>
      </div>
    </main>
  );
}
