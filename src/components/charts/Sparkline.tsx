type Props = {
  values: readonly (number | null)[];
  /** Accessible summary, e.g. "Completed per day". Decorative when omitted. */
  label?: string;
  className?: string;
};

const W = 96;
const H = 28;
const PAD = 3;

/**
 * Tiny trend line for stat tiles. Gaps (null) break the line; the last point
 * gets an end dot. Server-renderable SVG, no chart library.
 */
export default function Sparkline({ values, label, className }: Props) {
  const known = values.filter((v): v is number => v !== null);
  if (values.length < 2 || known.length < 2) return null;
  const min = Math.min(...known);
  const max = Math.max(...known);
  const span = max - min || 1;
  const x = (i: number) => PAD + (i / (values.length - 1)) * (W - PAD * 2);
  const y = (v: number) => H - PAD - ((v - min) / span) * (H - PAD * 2);

  const segments: string[] = [];
  let current = "";
  values.forEach((v, i) => {
    if (v === null) {
      if (current) segments.push(current);
      current = "";
      return;
    }
    current += `${current ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
  });
  if (current) segments.push(current);

  let lastIndex = values.length - 1;
  while (lastIndex > 0 && values[lastIndex] === null) lastIndex--;
  const last = values[lastIndex];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {segments.map(d => (
        <path
          key={d}
          d={d}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
      {last !== null && (
        <circle cx={x(lastIndex)} cy={y(last)} r={2.5} fill="currentColor" />
      )}
    </svg>
  );
}
