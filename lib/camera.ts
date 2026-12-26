/** Camera views. Metres, the production block centred on the origin, entrances towards +Z. */
import type { Room } from "./program";
import type { Mode, UtilityId } from "./store";

export type Vec3 = [number, number, number];

export interface View {
  position: Vec3;
  target: Vec3;
}

export const FOV = 30;
/** Field of view standing inside a room. */
export const INSIDE_FOV = 68;

/** Where the opening fly-in starts. */
export const INTRO_START: View = { position: [520, 360, 640], target: [-30, 0, 0] };

const VIEWS: Record<Mode, View> = {
  overview: { position: [215, 150, 300], target: [-25, 0, 6] },
  cleanrooms: { position: [-16, 176, 118], target: [-16, 0, 4] },
  pressure: { position: [52, 104, 128], target: [2, 0, 2] },
  flows: { position: [-46, 152, 120], target: [-14, 0, 8] },
  hvac: { position: [-92, 108, 132], target: [-8, 2, 2] },
  tools: { position: [40, 126, 126], target: [-10, 0, 4] },
  utilities: { position: [226, 62, 96], target: [132, 3, 6] },
};

/** Portrait screens need the camera further back so the block still fits. */
export function distanceFactor(aspect: number): number {
  if (aspect < 0.6) return 2.5;
  if (aspect < 0.8) return 2;
  if (aspect < 1) return 1.6;
  if (aspect < 1.35) return 1.25;
  return 1;
}

function pushBack(view: View, k: number): View {
  const [px, py, pz] = view.position;
  const [tx, ty, tz] = view.target;
  return { position: [tx + (px - tx) * k, ty + (py - ty) * k, tz + (pz - tz) * k], target: view.target };
}

/** On portrait screens the panel covers the lower part: the block moves up to stay in view. */
function lift(view: View, aspect: number): View {
  if (aspect >= 1) return view;
  const dz = 0.13 * Math.hypot(view.position[0] - view.target[0], view.position[1] - view.target[1], view.position[2] - view.target[2]);
  return { position: [view.position[0], view.position[1], view.position[2] + dz], target: [view.target[0], view.target[1], view.target[2] + dz] };
}

export const modeView = (mode: Mode, aspect: number): View => lift(pushBack(VIEWS[mode], distanceFactor(aspect)), aspect);

export const introStart = (aspect: number): View => pushBack(INTRO_START, distanceFactor(aspect));

/** Looking down into one room, from the entrance side. */
export function roomView(room: Room, aspect: number): View {
  const span = Math.max(room.bbox[2] - room.bbox[0], (room.bbox[3] - room.bbox[1]) * 1.5, 9);
  const d = span * 1.55 * Math.min(1.7, distanceFactor(aspect)) + 16;
  const cx = (room.bbox[0] + room.bbox[2]) / 2;
  const cz = (room.bbox[1] + room.bbox[3]) / 2;
  return lift({ position: [cx + d * 0.12, d * 0.82, cz + d * 0.62], target: [cx, 0.5, cz] }, aspect);
}

const UTILITY: Record<UtilityId, View> = {
  chillers: { position: [168, 22, 12], target: [139, 2, -20] },
  towers: { position: [172, 34, 8], target: [134, 6, -24] },
  generators: { position: [156, 22, 62], target: [121, 2, 28] },
  transformers: { position: [172, 16, 52], target: [141, 1.5, 25] },
  pumps: { position: [300, 30, -30], target: [258, 1, -78] },
  piperack: { position: [150, 46, -30], target: [78, 6, -62] },
};

export const utilityView = (id: UtilityId, aspect: number): View => pushBack(UTILITY[id], Math.min(1.8, distanceFactor(aspect)));
