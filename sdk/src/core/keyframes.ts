import { ease, type EasingName } from "./easing.js";

export interface Keyframe {
  /** Time in seconds from the start of the motion. */
  time: number;
  value: number;
  /** Easing used for the segment that ends at this keyframe. Defaults to linear. */
  easing?: EasingName;
}

/** Throws if keyframes are empty or not strictly increasing in time. */
export function assertKeyframes(keyframes: readonly Keyframe[]): void {
  if (keyframes.length === 0) throw new RangeError("a track needs at least one keyframe");
  for (let i = 1; i < keyframes.length; i++) {
    if (!(keyframes[i]!.time > keyframes[i - 1]!.time)) {
      throw new RangeError(`keyframe times must strictly increase (index ${i})`);
    }
  }
}

/** Value of a keyframe track at time t. Holds the first/last value outside the keyed range. */
export function sampleTrack(keyframes: readonly Keyframe[], t: number): number {
  assertKeyframes(keyframes);
  const first = keyframes[0]!;
  const last = keyframes[keyframes.length - 1]!;
  if (t <= first.time) return first.value;
  if (t >= last.time) return last.value;
  for (let i = 1; i < keyframes.length; i++) {
    const b = keyframes[i]!;
    if (t <= b.time) {
      const a = keyframes[i - 1]!;
      const progress = (t - a.time) / (b.time - a.time);
      return a.value + (b.value - a.value) * ease(b.easing ?? "linear", progress);
    }
  }
  return last.value;
}
