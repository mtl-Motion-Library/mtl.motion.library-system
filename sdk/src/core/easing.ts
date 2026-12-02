/** Easing functions map normalized progress t ∈ [0, 1] to eased progress. */
export const EASINGS = {
  linear: (t: number) => t,
  easeInQuad: (t: number) => t * t,
  easeOutQuad: (t: number) => 1 - (1 - t) * (1 - t),
  easeInOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
  easeInCubic: (t: number) => t * t * t,
  easeOutCubic: (t: number) => 1 - (1 - t) ** 3,
  easeInOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  easeInOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
} as const satisfies Record<string, (t: number) => number>;

export type EasingName = keyof typeof EASINGS;

export function isEasingName(value: unknown): value is EasingName {
  return typeof value === "string" && Object.hasOwn(EASINGS, value);
}

export function ease(name: EasingName, t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return EASINGS[name](clamped);
}
