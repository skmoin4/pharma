/**
 * Values the 3D scene eases every frame (never React state). Components read and write
 * this one object inside useFrame.
 */
import { Plane, Vector3 } from "three";
import { MODEL } from "./pharmaModel";

export const scene = {
  /** 0 = the block is closed, 1 = roof off and walls cut. */
  open: 0,
  /** 0 = daylight, 1 = night. */
  night: 1,
  /** Opening build-up, 0..1 (1 = everything in place). */
  build: 0,
  /** 0 = looking at the plan, 1 = standing inside the picked room. */
  inside: 0,
  /** Clear height of the room being stood in, m. */
  insideH: 2.55,
  /** HVAC design run, 0..1. */
  hvac: 0,
  /** The tool on stage, 0..1. */
  tool: 0,
  /** Seconds since the scene started. */
  time: 0,
  /** Camera distance to its target, m (labels thin out with it). */
  distance: 300,
};

/** Everything of the production block above this plane is cut away as it opens. */
export const cutPlane = new Plane(new Vector3(0, -1, 0), MODEL.ridge + 2);

export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Frame-rate independent easing towards a target. */
export const ease = (from: number, to: number, rate: number, dt: number): number =>
  from + (to - from) * (1 - Math.exp(-rate * dt));
