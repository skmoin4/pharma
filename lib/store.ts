/**
 * App state (React side). Per-frame values that the 3D scene eases towards live in
 * lib/sceneState.ts, so nothing here changes every frame.
 */
import { create } from "zustand";

export type Mode = "overview" | "cleanrooms" | "pressure" | "flows" | "hvac" | "tools" | "utilities";

export const MODES: readonly Mode[] = ["overview", "cleanrooms", "pressure", "flows", "hvac", "tools", "utilities"];

/** Modes that open the production block (roof off, walls cut). */
export const OPEN_MODES: ReadonlySet<Mode> = new Set(["cleanrooms", "pressure", "flows", "hvac", "tools"]);

export type RouteId = "people" | "material" | "product" | "waste";
export type ToolId = "spaces" | "zoning" | "airflow" | "diagram" | "panels" | "coving" | "doors";
export type UtilityId = "chillers" | "towers" | "generators" | "transformers" | "pumps" | "piperack";
export type HvacView = "zones" | "supply" | "return" | "water";

export type WebglState = "pending" | "ok" | "unsupported";

interface AppState {
  mode: Mode;
  /** Selected room (index), hovered room. */
  room: number | null;
  hover: number | null;
  /** Standing inside the picked room, at eye height. */
  inside: boolean;
  /** Night look (the brand's) or daylight. */
  night: boolean;
  /** Scene has drawn its first frames. */
  ready: boolean;
  webgl: WebglState;
  /** The opening fly-in. */
  intro: "play" | "done";
  /** The visitor has moved the camera or picked something. */
  touched: boolean;
  /** Flows: the route shown, and the step of the product journey. */
  route: RouteId;
  step: number;
  /** The product journey is being stepped through, room by room. */
  journey: boolean;
  /** HVAC: what is drawn, and whether the design has been run. */
  hvacView: HvacView;
  hvacRun: boolean;
  /** Tools: the tool on stage and whether it has run. */
  tool: ToolId;
  toolRun: Partial<Record<ToolId, boolean>>;
  /** Cleanrooms: grade filter (null = all), and the model check on show. */
  grade: string | null;
  check: string | null;
  utility: UtilityId | null;
  /** Guided tour step, null when off. */
  tour: number | null;
  /** Exhibition stand. */
  kiosk: boolean;
  /** Element that takes orbit drags and room clicks. */
  region: HTMLElement | null;
  /** Bumped to send the camera back to the tab's view. */
  view: number;

  setMode: (mode: Mode) => void;
  pickRoom: (room: number | null) => void;
  setHover: (room: number | null) => void;
  setInside: (inside: boolean) => void;
  setNight: (night: boolean) => void;
  setReady: () => void;
  setWebgl: (webgl: WebglState) => void;
  endIntro: () => void;
  touch: () => void;
  setRoute: (route: RouteId) => void;
  setStep: (step: number) => void;
  setJourney: (journey: boolean) => void;
  setHvacView: (view: HvacView) => void;
  runHvac: (run: boolean) => void;
  setTool: (tool: ToolId) => void;
  runTool: (tool: ToolId, run: boolean) => void;
  setGrade: (grade: string | null) => void;
  setCheck: (check: string | null) => void;
  setUtility: (utility: UtilityId | null) => void;
  setTour: (tour: number | null) => void;
  setKiosk: (kiosk: boolean) => void;
  setRegion: (el: HTMLElement | null) => void;
  resetView: () => void;
  reset: () => void;
}

export const useApp = create<AppState>((set) => ({
  mode: "overview",
  room: null,
  hover: null,
  inside: false,
  night: true,
  ready: false,
  webgl: "pending",
  intro: "play",
  touched: false,
  route: "people",
  step: 0,
  journey: false,
  hvacView: "supply",
  hvacRun: false,
  tool: "spaces",
  toolRun: {},
  grade: null,
  check: null,
  utility: null,
  tour: null,
  kiosk: false,
  region: null,
  view: 0,

  setMode: (mode) => set({ intro: "done", mode, room: null, hover: null, inside: false, check: null, utility: null, journey: false, touched: true }),
  pickRoom: (room) => set({ intro: "done", room, inside: false, touched: true }),
  setInside: (inside) => set({ inside, hover: null }),
  setHover: (hover) => set((s) => (s.hover === hover ? s : { hover })),
  setNight: (night) => set({ night }),
  setReady: () => set({ ready: true }),
  setWebgl: (webgl) => set({ webgl }),
  endIntro: () => set({ intro: "done" }),
  touch: () => set((s) => (s.touched ? s : { touched: true })),
  setRoute: (route) => set({ route, step: 0, room: null, journey: false }),
  setStep: (step) => set({ step }),
  setJourney: (journey) => set({ journey, step: 0, room: null }),
  setHvacView: (hvacView) => set({ hvacView }),
  runHvac: (hvacRun) => set({ hvacRun }),
  setTool: (tool) => set({ tool, room: null }),
  runTool: (tool, run) => set((s) => ({ toolRun: { ...s.toolRun, [tool]: run } })),
  setGrade: (grade) => set({ grade, check: null }),
  setCheck: (check) => set({ check, grade: null }),
  setUtility: (utility) => set({ utility, touched: true }),
  setTour: (tour) => set({ tour }),
  setKiosk: (kiosk) => set({ kiosk }),
  setRegion: (region) => set({ region }),
  resetView: () => set((s) => ({ view: s.view + 1, room: null, inside: false, utility: null })),
  reset: () =>
    set({
      mode: "overview",
      room: null,
      hover: null,
      inside: false,
      route: "people",
      step: 0,
      journey: false,
      hvacView: "supply",
      hvacRun: false,
      tool: "spaces",
      toolRun: {},
      grade: null,
      check: null,
      utility: null,
      tour: null,
      touched: false,
    }),
}));
