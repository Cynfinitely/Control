import { prisma } from "@/lib/db";
import { addDays, formatDate, toDateInputValue } from "@/lib/date";
import {
  bmi,
  bmiCategory,
  changeTone,
  etaToGoal,
  formatSigned,
  goalProgress,
  movingAverage,
  trendPerWeek,
  weightAt,
  type WeightPoint,
} from "@/lib/exercise/body";
import { shortDate, uniqueLabels } from "@/lib/exercise/format";
import CollapsibleSection from "@/components/CollapsibleSection";
import EmptyState from "@/components/EmptyState";
import SegmentedControl from "@/components/SegmentedControl";
import StatCard, { type StatDelta } from "@/components/StatCard";
import MetricChart from "../charts/MetricChart";
import { BodySettingsButton, WeighInForm } from "../body/BodyForms";
import { WeightEntryRow } from "../body/EntryRows";
import MeasurementsSection from "./MeasurementsSection";

const RANGES = [
  { value: "1m", label: "1M", days: 31 },
  { value: "3m", label: "3M", days: 92 },
  { value: "6m", label: "6M", days: 183 },
  { value: "1y", label: "1Y", days: 366 },
  { value: "all", label: "All", days: null },
] as const;
type RangeValue = (typeof RANGES)[number]["value"];

const MAX_ROWS = 3000;
const TREND_MIN_DAYS = 10;

function bodyHref(params: Record<string, string | undefined>) {
  const p = new URLSearchParams({ tab: "body" });
  for (const [k, v] of Object.entries(params)) if (v) p.set(k, v);
  return `/dashboard/exercise?${p}`;
}

function weightDelta(
  current: number,
  before: WeightPoint | null,
  goal: number | null,
  label: string
): StatDelta | undefined {
  if (!before) return undefined;
  const diff = current - before.weightKg;
  const tone = changeTone(diff, current, goal);
  return {
    text: formatSigned(diff, "kg"),
    direction: Math.abs(diff) < 0.05 ? "same" : diff > 0 ? "up" : "down",
    tone,
    title: `Change over ${label}`,
  };
}

export default async function BodyTab({
  userId,
  todayValue,
  range: rawRange,
  site,
}: {
  userId: string;
  todayValue: string;
  range?: string;
  site?: string;
}) {
  const range: RangeValue = RANGES.some(r => r.value === rawRange)
    ? (rawRange as RangeValue)
    : "3m";
  const [weights, measurements, profile] = await Promise.all([
    prisma.bodyWeightLog.findMany({
      where: { userId },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      select: { id: true, weightKg: true, bodyFatPct: true, date: true },
      take: MAX_ROWS,
    }),
    prisma.bodyMeasurement.findMany({
      where: { userId },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
      select: { id: true, label: true, valueCm: true, date: true },
      take: MAX_ROWS,
    }),
    prisma.bodyProfile.findUnique({ where: { userId } }),
  ]);

  const now = new Date();
  const goal = profile?.goalWeightKg ?? null;
  const avg = movingAverage(weights);
  const latest = weights[weights.length - 1] ?? null;
  const current = avg[avg.length - 1]?.weightKg ?? null;
  // Trend over the last 30 days, or all history if that is too thin; never
  // from less than TREND_MIN_DAYS of data.
  const recent = weights.filter(w => w.date >= addDays(now, -30));
  const perWeek =
    trendPerWeek(recent, TREND_MIN_DAYS) ??
    trendPerWeek(weights, TREND_MIN_DAYS);
  const lastFat = [...weights].reverse().find(w => w.bodyFatPct != null);

  // Goal progress is measured from the weight when the goal was last saved.
  const goalStart =
    goal != null && profile
      ? (weightAt(weights, 0, profile.updatedAt) ?? weights[0] ?? null)
      : null;
  const eta =
    goal != null && current != null
      ? etaToGoal(current, goal, perWeek, now)
      : null;
  const bmiValue = current != null ? bmi(current, profile?.heightCm) : null;

  const rangeDays = RANGES.find(r => r.value === range)?.days ?? null;
  const from = rangeDays ? addDays(now, -rangeDays) : null;
  const inRange = (d: Date) => !from || d >= from;
  const rows = weights
    .map((w, i) => ({ w, a: avg[i] }))
    .filter(r => inRange(r.w.date));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          Weight is smoothed with a 7-day average so daily swings don&apos;t
          hide the trend.
        </p>
        <BodySettingsButton
          heightCm={profile?.heightCm ?? null}
          goalWeightKg={goal}
          goalDateValue={toDateInputValue(profile?.goalDate)}
        />
      </div>

      <section
        aria-label="Body summary"
        className="grid grid-cols-2 gap-3 @2xl:grid-cols-4"
      >
        <StatCard
          label="Weight"
          icon="scale"
          value={current != null ? `${current.toFixed(1)} kg` : "—"}
          hint={
            latest
              ? `Latest ${latest.weightKg} kg · ${shortDate(latest.date)}`
              : "No weigh-ins yet"
          }
          delta={
            current != null
              ? weightDelta(current, weightAt(avg, 30, now), goal, "30 days")
              : undefined
          }
          trend={avg.slice(-30).map(p => p.weightKg)}
        />
        <StatCard
          label="Goal"
          icon="target"
          value={
            goal == null
              ? "—"
              : current == null
                ? `${goal} kg`
                : Math.abs(goal - current) < 0.05
                  ? "Reached"
                  : `${Math.abs(goal - current).toFixed(1)} kg to go`
          }
          hint={
            goal == null
              ? "Set a goal weight"
              : eta
                ? `On pace for ${formatDate(eta)}`
                : perWeek != null && current != null
                  ? `Goal ${goal} kg · trend is heading away`
                  : `Goal ${goal} kg · ETA after ${TREND_MIN_DAYS} days of weigh-ins`
          }
          progress={
            goal != null && goalStart && current != null
              ? goalProgress(goalStart.weightKg, current, goal)
              : undefined
          }
        />
        <StatCard
          label="BMI"
          icon="heart"
          value={bmiValue ?? "—"}
          status={bmiValue != null ? bmiCategory(bmiValue) : undefined}
          tone={
            bmiValue == null
              ? "default"
              : bmiCategory(bmiValue) === "Healthy"
                ? "good"
                : "warn"
          }
          hint={profile?.heightCm ? undefined : "Add your height"}
        />
        <StatCard
          label="Body fat"
          icon="droplet"
          value={lastFat?.bodyFatPct != null ? `${lastFat.bodyFatPct}%` : "—"}
          hint={lastFat ? shortDate(lastFat.date) : "Optional, with a weigh-in"}
          trend={weights
            .filter(w => w.bodyFatPct != null)
            .slice(-20)
            .map(w => w.bodyFatPct)}
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section
          className="card lg:col-span-2"
          aria-labelledby="weight-chart-title"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="weight-chart-title" className="section-title">
              Weight trend
            </h2>
            <SegmentedControl
              aria-label="Chart range"
              size="sm"
              value={range}
              options={RANGES.map(r => ({
                value: r.value,
                label: r.label,
                href: bodyHref({ range: r.value, site }),
              }))}
            />
          </div>
          {rows.length === 0 ? (
            <EmptyState
              variant="inline"
              icon="scale"
              headingLevel="h3"
              title={
                weights.length
                  ? "No weigh-ins in this range"
                  : "No weigh-ins yet"
              }
              description="Log a weigh-in and your trend will show here."
            />
          ) : (
            <>
              <MetricChart
                title="Body weight"
                subtitle={
                  perWeek != null
                    ? `Trend ${formatSigned(perWeek, "kg")} per week`
                    : undefined
                }
                format="kg"
                target={goal}
                rows={rows.map(r => ({
                  label: shortDate(r.w.date),
                  raw: r.w.weightKg,
                  avg: r.a.weightKg,
                }))}
                series={[
                  { key: "raw", name: "Weigh-in", kind: "dots", color: 1 },
                  { key: "avg", name: "7-day average", kind: "line", color: 0 },
                ]}
                table={{
                  head: ["Date", "Weigh-in", "7-day avg"],
                  rows: uniqueLabels(
                    [...rows].reverse().map(r => formatDate(r.w.date))
                  ).map((label, i, all) => {
                    const r = rows[all.length - 1 - i];
                    return [label, `${r.w.weightKg} kg`, `${r.a.weightKg} kg`];
                  }),
                }}
              />
              <dl className="mt-4 grid grid-cols-3 gap-2">
                {[7, 30, 90].map(days => {
                  const before = weightAt(avg, days, now);
                  const diff =
                    before && current != null
                      ? current - before.weightKg
                      : null;
                  const tone =
                    diff == null ? "neutral" : changeTone(diff, current!, goal);
                  return (
                    <div key={days} className="tile">
                      <dt className="text-xs text-muted">{days} days</dt>
                      <dd
                        className={
                          tone === "good"
                            ? "font-semibold tabular-nums text-green-700 dark:text-green-400"
                            : tone === "bad"
                              ? "font-semibold tabular-nums text-red-700 dark:text-red-400"
                              : "font-semibold tabular-nums text-slate-800 dark:text-slate-100"
                        }
                      >
                        {diff == null ? "—" : formatSigned(diff, "kg")}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </>
          )}
        </section>

        <section className="card" aria-labelledby="weigh-in-title">
          <h2 id="weigh-in-title" className="section-title mb-3">
            Weigh in
          </h2>
          <WeighInForm
            key={latest?.id ?? "none"}
            todayValue={todayValue}
            lastWeight={latest?.weightKg ?? null}
            lastFat={lastFat?.bodyFatPct ?? null}
          />
          {weights.length > 0 && (
            <CollapsibleSection
              title="Recent weigh-ins"
              count={weights.length}
              className="mt-4"
            >
              <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {[...weights]
                  .reverse()
                  .slice(0, 20)
                  .map(w => (
                    <WeightEntryRow
                      key={w.id}
                      id={w.id}
                      dateLabel={shortDate(w.date)}
                      dateValue={toDateInputValue(w.date)}
                      weightKg={w.weightKg}
                      bodyFatPct={w.bodyFatPct}
                    />
                  ))}
              </ul>
            </CollapsibleSection>
          )}
        </section>
      </div>

      <MeasurementsSection
        rows={measurements}
        todayValue={todayValue}
        site={site}
        siteHref={key =>
          bodyHref({ range: range === "3m" ? undefined : range, site: key })
        }
      />
    </div>
  );
}
