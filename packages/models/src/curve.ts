/** Piecewise-linear curve: points with rising x; flat outside them. */
export type Curve = readonly (readonly [x: number, y: number])[];

export function onCurve(curve: Curve, x: number): number {
  if (x <= curve[0]![0]) return curve[0]![1];
  for (let i = 1; i < curve.length; i++) {
    const [x1, y1] = curve[i]!;
    if (x > x1) continue;
    const [x0, y0] = curve[i - 1]!;
    return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return curve.at(-1)![1];
}
