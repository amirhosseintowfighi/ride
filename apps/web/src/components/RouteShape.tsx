import { svgPath } from '@ride/shared';

/** The road itself as a drawing, north up, like the turns on a sign. */
export function RouteShape({
  line,
  className,
}: {
  line: readonly (readonly [number, number])[];
  className?: string;
}) {
  const step = Math.ceil(line.length / 300);
  const some = line.filter((_, i) => i % step === 0 || i === line.length - 1);
  const shrink = Math.cos(((some[0]?.[1] ?? 0) * Math.PI) / 180);
  return (
    <svg viewBox="-6 -6 112 112" aria-hidden className={className}>
      <path
        d={svgPath(
          some.map((p) => p[0] * shrink),
          some.map((p) => p[1]),
          100,
          100,
          true,
        )}
        fill="none"
        stroke="currentColor"
        strokeWidth={6}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}
