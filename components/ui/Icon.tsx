import type { Mode } from "@/lib/store";

const PATHS: Record<Mode | "play" | "close" | "sun" | "moon" | "arrow" | "check" | "back", string> = {
  overview: "M3 20h18M5 20V10l5-3v13M10 20V4l9 4v12M14 11h2M14 15h2",
  cleanrooms: "M3 4h18v16H3zM3 11h8M11 4v16M11 15h10M16 15v5",
  pressure: "M4 19h4v-5H4zM10 19h4V9h-4zM16 19h4V4h-4z",
  flows: "M4 18c4 0 3-10 8-10s4 6 8 6M17 11l3 3-3 3",
  hvac: "M12 12c0-5 6-5 6-1s-6 1-6 1zM12 12c5 0 5 6 1 6s-1-6-1-6zM12 12c0 5-6 5-6 1s6-1 6-1zM12 12c-5 0-5-6-1-6s1 6 1 6z",
  tools: "M14 6l4 4-9 9H5v-4zM13 7l4 4M4 4l4 4",
  utilities: "M13 3L5 13h6l-1 8 8-10h-6z",
  play: "M7 5l12 7-12 7z",
  close: "M6 6l12 12M18 6L6 18",
  sun: "M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2",
  moon: "M20 14a8 8 0 01-10-10 8 8 0 1010 10z",
  arrow: "M5 12h14M13 6l6 6-6 6",
  back: "M19 12H5M11 6l-6 6 6 6",
  check: "M5 12l5 5 9-10",
};

export function Icon({ name, className = "size-5" }: { name: keyof typeof PATHS; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}
