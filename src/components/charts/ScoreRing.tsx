import clsx from "clsx";
import { scoreBand, SCORE_BAND_LABEL } from "@/lib/reports/score";

type Props = {
  score: number | null;
  size?: number;
  /** Ring thickness in px. */
  stroke?: number;
  label?: string;
  className?: string;
};

const BAND_STROKE = {
  strong: "stroke-green-500",
  steady: "stroke-brand-500",
  low: "stroke-amber-500",
} as const;

/** 0–100 score as a ring with the number in the middle. */
export default function ScoreRing({
  score,
  size = 112,
  stroke = 10,
  label = "Score",
  className,
}: Props) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const band = score === null ? null : scoreBand(score);
  return (
    <div
      className={clsx("relative shrink-0", className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={
        score === null
          ? `${label}: not enough data`
          : `${label}: ${score} out of 100, ${SCORE_BAND_LABEL[band!]}`
      }
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-slate-100 dark:stroke-slate-700"
        />
        {score !== null && score > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${(score / 100) * c} ${c}`}
            className={clsx("transition-all", BAND_STROKE[band!])}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className={clsx(
            "font-semibold tracking-tight text-slate-900 dark:text-slate-100",
            size >= 96 ? "text-3xl" : "text-sm"
          )}
        >
          {score ?? "–"}
        </span>
        {size >= 96 && band && (
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {SCORE_BAND_LABEL[band]}
          </span>
        )}
      </div>
    </div>
  );
}
