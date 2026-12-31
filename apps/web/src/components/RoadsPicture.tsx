const [W, MARGIN, POINTS] = [600, 24, 200];

/** Real roads where they lie, north up, a dot at the end: one route, or all of ours as a small map. */
export function RoadsPicture({
  lines,
  className,
}: {
  lines: readonly (readonly (readonly [number, number])[])[];
  className?: string;
}) {
  const all = lines.flat();
  if (!all.length) return null;
  const lats = all.map((p) => p[1]);
  const [south, north] = [Math.min(...lats), Math.max(...lats)];
  const shrink = Math.cos((((south + north) / 2) * Math.PI) / 180);
  const lons = all.map((p) => p[0]);
  const [west, east] = [Math.min(...lons), Math.max(...lons)];
  const scale = (W - 2 * MARGIN) / Math.max((east - west) * shrink, 0.01);
  const height = Math.round((north - south) * scale + 2 * MARGIN);
  const x = (lon: number) => (MARGIN + (lon - west) * shrink * scale).toFixed(1);
  const y = (lat: number) => (MARGIN + (north - lat) * scale).toFixed(1);
  return (
    <svg
      viewBox={`0 0 ${W} ${height}`}
      aria-hidden
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`overflow-visible ${className ?? ''}`}
    >
      {lines.map((line, i) => {
        const step = Math.ceil(line.length / POINTS);
        const some = line.filter((_, j) => j % step === 0 || j === line.length - 1);
        const end = some.at(-1);
        return (
          <g key={i}>
            <path
              d={some.map((p, j) => `${j ? 'L' : 'M'}${x(p[0])} ${y(p[1])}`).join('')}
              stroke="var(--ui-accent)"
              strokeWidth={2.5}
              vectorEffect="non-scaling-stroke"
            />
            {end && (
              <path
                d={`M${x(end[0])} ${y(end[1])}h0`}
                stroke="var(--ui-ink)"
                strokeWidth={7}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}
