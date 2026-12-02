/** Compares dotted numeric versions ("0.47.0", "v0.3"). Pre-release/build suffixes are ignored. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) =>
    v.replace(/^v/i, "").split(/[-+]/)[0]!.split(".").map((p) => Number.parseInt(p, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}

export function isVersionInRange(version: string, min: string, max?: string): boolean {
  return compareVersions(version, min) >= 0 && (max === undefined || compareVersions(version, max) <= 0);
}
