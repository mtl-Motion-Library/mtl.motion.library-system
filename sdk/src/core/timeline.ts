/** Timeline helpers. Durations are in seconds; FPS is always explicit. */
export interface Timeline {
  duration_seconds: number;
  fps: number;
}

/** Number of frames in a timeline. Rounds to the nearest whole frame. */
export function frameCount(timeline: Timeline): number {
  if (!(timeline.duration_seconds > 0) || !(timeline.fps > 0)) {
    throw new RangeError("duration_seconds and fps must be positive");
  }
  return Math.max(1, Math.round(timeline.duration_seconds * timeline.fps));
}

/** Time in seconds at the start of frame `index` (0-based). */
export function frameTime(timeline: Timeline, index: number): number {
  return index / timeline.fps;
}
