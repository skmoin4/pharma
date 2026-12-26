"use client";

import { useEffect } from "react";
import { useApp } from "@/lib/store";

/** Left alone for this long, the stand returns to the start and plays the tour. */
const IDLE_MS = 70_000;

/** Exhibition stand: the tour is the attract loop; any touch hands over, idleness takes it back. */
export function useKiosk(kiosk: boolean) {
  const setKiosk = useApp((s) => s.setKiosk);
  const ready = useApp((s) => s.ready && s.intro === "done");
  useEffect(() => {
    setKiosk(kiosk);
    return () => setKiosk(false);
  }, [kiosk, setKiosk]);

  useEffect(() => {
    if (!kiosk || !ready) return;
    let timer = 0;
    const attract = () => {
      const s = useApp.getState();
      s.reset();
      s.setTour(0);
    };
    const arm = (ms: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(attract, ms);
    };
    const onInput = () => arm(IDLE_MS);
    // First attract shortly after the stand boots.
    arm(9000);
    window.addEventListener("pointerdown", onInput);
    window.addEventListener("keydown", onInput);
    window.addEventListener("wheel", onInput, { passive: true });
    const noMenu = (e: Event) => e.preventDefault();
    window.addEventListener("contextmenu", noMenu);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", onInput);
      window.removeEventListener("keydown", onInput);
      window.removeEventListener("wheel", onInput);
      window.removeEventListener("contextmenu", noMenu);
    };
  }, [kiosk, ready]);
}
