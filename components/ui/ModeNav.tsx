"use client";

import { nav } from "@/lib/content";
import { MODES, useApp } from "@/lib/store";
import { Icon } from "./Icon";

/** The explorer's tabs, along the bottom. */
export function ModeNav() {
  const mode = useApp((s) => s.mode);
  const setMode = useApp((s) => s.setMode);
  return (
    <nav aria-label={nav.label} className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex justify-center px-2 pb-3 sm:pb-5">
      <ul className="glass pointer-events-auto flex max-w-full gap-0.5 overflow-x-auto rounded-2xl p-1 sm:gap-1 sm:rounded-full sm:p-1.5">
        {MODES.map((m) => (
          <li key={m} className="shrink-0">
            <button
              type="button"
              aria-current={mode === m ? "page" : undefined}
              onClick={() => setMode(m)}
              className="nav-tab flex min-h-14 min-w-[2.95rem] flex-col items-center justify-center gap-1 rounded-xl px-1 font-mono text-[8.5px] tracking-[0.04em] text-white/65 uppercase transition-colors hover:text-white sm:min-h-12 sm:flex-row sm:gap-2 sm:rounded-full sm:px-4 sm:text-[11px] sm:tracking-[0.1em]"
            >
              <Icon name={m} className="size-5 sm:size-[18px]" />
              <span className="sm:hidden">{nav.tabs[m].short}</span>
              <span className="hidden sm:inline">{nav.tabs[m].name}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
