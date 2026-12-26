"use client";

import { useEffect, useState } from "react";
import { controls } from "@/lib/content";
import { useApp } from "@/lib/store";

/** Camera back to the tab's view, and full screen. */
export function ViewControls() {
  const resetView = useApp((s) => s.resetView);
  const kiosk = useApp((s) => s.kiosk);
  // The room sheet takes this corner.
  const hidden = useApp((s) => s.room !== null);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  if (hidden) return null;
  return (
    <div className="pointer-events-auto absolute right-4 bottom-24 z-20 hidden flex-col gap-2 md:flex lg:right-8" data-tour-keep>
      <button type="button" onClick={resetView} title={controls.reset} aria-label={controls.reset} className="glass grid size-12 place-items-center rounded-full text-white/80 transition-colors hover:text-cyan-300">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
          <path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4h4" />
        </svg>
      </button>
      {!kiosk && (
        <button
          type="button"
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen?.();
          }}
          title={full ? controls.exitFull : controls.full}
          aria-label={full ? controls.exitFull : controls.full}
          className="glass grid size-12 place-items-center rounded-full text-white/80 transition-colors hover:text-cyan-300"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="size-5" aria-hidden>
            <path d={full ? "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" : "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"} />
          </svg>
        </button>
      )}
    </div>
  );
}
