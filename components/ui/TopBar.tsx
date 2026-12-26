"use client";

import Image from "next/image";
import { header, site } from "@/lib/content";
import { useApp } from "@/lib/store";
import { Icon } from "./Icon";

/** Brand, project and where the model comes from; lighting and the tour on the right. */
export function TopBar() {
  const night = useApp((s) => s.night);
  const setNight = useApp((s) => s.setNight);
  const tour = useApp((s) => s.tour !== null);
  const setTour = useApp((s) => s.setTour);
  const webgl = useApp((s) => s.webgl);
  const kiosk = useApp((s) => s.kiosk);
  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-start justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5 lg:px-8">
      <div className="pointer-events-auto min-w-0">
        <Image src={site.logo.src} alt={site.logo.alt} width={site.logo.width} height={site.logo.height} priority className="h-7 w-auto sm:h-9" />
        <p className="mt-3 hidden font-mono text-[11px] tracking-[0.18em] text-cyan-300 uppercase sm:block">{header.eyebrow}</p>
        {/* The one h1: visible from tablets up, read by screen readers everywhere. */}
        <h1 className="sr-only font-display text-2xl leading-tight font-semibold tracking-tight sm:not-sr-only sm:mt-1 sm:block lg:text-3xl">
          {header.project}
        </h1>
        <p className="mt-1 hidden font-mono text-[11px] tracking-[0.06em] text-white/70 lg:block">{header.meta}</p>
        <p
          title={header.source.detail}
          className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/35 bg-ink-950/75 px-2.5 py-1 font-mono text-[9px] tracking-[0.08em] whitespace-nowrap text-cyan-300 uppercase backdrop-blur-sm sm:text-[10px] sm:tracking-[0.12em]"
        >
          <span aria-hidden className="size-1.5 rounded-full bg-cyan-300" />
          {header.source.label}
          <span className="sr-only">: {header.source.detail}</span>
        </p>
      </div>
      {webgl !== "unsupported" && (
        <div className="pointer-events-auto flex items-center gap-2" data-tour-keep>
          <div role="group" aria-label={header.timeLabel} className="glass flex rounded-full p-1">
            {([false, true] as const).map((n) => (
              <button
                key={String(n)}
                type="button"
                aria-pressed={night === n}
                onClick={() => setNight(n)}
                className="flex min-h-10 items-center gap-1.5 rounded-full px-3 font-mono text-[11px] tracking-[0.1em] text-white/70 uppercase transition-colors aria-pressed:bg-white/12 aria-pressed:text-white"
              >
                <Icon name={n ? "moon" : "sun"} className="size-4" />
                <span className="hidden sm:inline">{n ? header.night : header.day}</span>
              </button>
            ))}
          </div>
          {!kiosk && (
            <button
              type="button"
              onClick={() => setTour(tour ? null : 0)}
              className="glass flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-full px-3.5 sm:px-4 font-mono text-[11px] tracking-[0.1em] text-white uppercase transition-colors hover:border-cyan-300/50"
            >
              <Icon name={tour ? "close" : "play"} className="size-4 text-cyan-300" />
              <span className="sr-only sm:not-sr-only">{tour ? header.stopTour : header.tour}</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
}
