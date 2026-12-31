import { formatNumberFa } from '@ride/shared';

const [W, H] = [600, 160];

/** Height over distance. The road starts on the right, like the text around it. */
export function ElevationChart({
  distM,
  elevationM,
  marksM = [],
}: {
  distM: number[];
  elevationM: number[];
  /** where to stop for fuel */
  marksM?: number[];
}) {
  const total = distM.at(-1) || 1;
  const min = Math.min(...elevationM);
  const max = Math.max(...elevationM);
  // a flat road stays a flat line in the middle instead of blown-up noise
  const span = Math.max(max - min, 100);
  const line = distM
    .map((d, i) => {
      const y = H - 8 - ((elevationM[i]! - min + (span - (max - min)) / 2) / span) * (H - 16);
      return `${i ? 'L' : 'M'}${(W - (d / total) * W).toFixed(1)} ${y.toFixed(1)}`;
    })
    .join('');
  const range = `از ${formatNumberFa(Math.round(min))} تا ${formatNumberFa(Math.round(max))} متر`;
  return (
    <figure data-testid="elevation-chart">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`نیمرخ ارتفاع، ${range}`}
        className="h-36 w-full"
      >
        <path d={`${line}L0 ${H}L${W} ${H}Z`} className="fill-line" />
        <path
          d={line}
          className="fill-none stroke-accent"
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
        />
        {marksM.map((m) => (
          <path
            key={m}
            d={`M${(W - (m / total) * W).toFixed(1)} 0V${H}`}
            className="stroke-ink"
            strokeWidth={2}
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <figcaption className="flex justify-between text-caption text-muted">
        <span>شروع</span>
        <span>{range}</span>
        <span>پایان</span>
      </figcaption>
    </figure>
  );
}
