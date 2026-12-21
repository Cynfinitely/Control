import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import SubmitIconButton from "@/components/SubmitIconButton";
import Icon from "@/components/Icon";
import {
  goalProgress,
  latestWatchHours,
  type SnapshotLite,
} from "@/lib/youtube";
import { deleteSnapshot, saveSnapshot, setSubscriberGoal } from "./actions";

type Snapshot = SnapshotLite & { id: string };

/** Subscriber goal, manual snapshots and the latest watch hours per window. */
export default function ChannelPanel({
  snapshots,
  goal,
  todayKey,
}: {
  snapshots: Snapshot[];
  goal: number | null;
  todayKey: string;
}) {
  const latest = snapshots.at(-1) ?? null;
  const progress = goalProgress(latest?.subscribers ?? null, goal);
  const watch = latestWatchHours(snapshots);

  return (
    <section aria-labelledby="channel-title" className="space-y-3">
      <h2 id="channel-title" className="section-title">
        Channel
      </h2>
      <div className="card space-y-3">
        <div>
          <p className="text-2xl font-semibold tabular-nums">
            {latest ? latest.subscribers.toLocaleString("en-GB") : "—"}
            <span className="ml-1 text-sm font-normal text-muted">
              subscribers{latest && ` · ${latest.dateKey}`}
            </span>
          </p>
          {progress && goal && (
            <div className="mt-2">
              <div
                className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-700"
                role="progressbar"
                aria-valuenow={progress.pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progress to subscriber goal"
              >
                <div
                  className="h-full bg-brand-600"
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-muted">
                {progress.pct}% of {goal.toLocaleString("en-GB")} ·{" "}
                {progress.remaining.toLocaleString("en-GB")} to go
              </p>
            </div>
          )}
        </div>
        {watch.length > 0 && (
          <ul className="text-sm">
            {watch.map(w => (
              <li key={`${w.windowDays}`}>
                {w.watchHours.toLocaleString("en-GB")} watch hours
                <span className="text-muted">
                  {" "}
                  · last {w.windowDays ?? "?"} days, as of {w.dateKey}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="hint">
          Watch hours are rolling totals, so different snapshots are never added
          together.
        </p>

        <ActionForm action={setSubscriberGoal} className="flex gap-2">
          <input
            name="goal"
            type="number"
            min={1}
            inputMode="numeric"
            className="input"
            defaultValue={goal ?? ""}
            placeholder="Subscriber goal"
            aria-label="Subscriber goal"
          />
          <SubmitButton className="btn-ghost">Set goal</SubmitButton>
        </ActionForm>
      </div>

      <ActionForm
        action={saveSnapshot}
        resetOnSuccess
        className="card grid grid-cols-2 gap-2"
      >
        <p className="col-span-2 text-sm font-medium">Add a snapshot</p>
        <div>
          <label className="label" htmlFor="snap-date">
            Measured on
          </label>
          <input
            id="snap-date"
            name="dateKey"
            type="date"
            className="input"
            defaultValue={todayKey}
            max={todayKey}
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="snap-subs">
            Subscribers
          </label>
          <input
            id="snap-subs"
            name="subscribers"
            type="number"
            min={0}
            inputMode="numeric"
            className="input"
            required
          />
        </div>
        <div>
          <label className="label" htmlFor="snap-hours">
            Watch hours
          </label>
          <input
            id="snap-hours"
            name="watchHours"
            inputMode="decimal"
            className="input"
            placeholder="Optional"
          />
        </div>
        <div>
          <label className="label" htmlFor="snap-window">
            Window (days)
          </label>
          <input
            id="snap-window"
            name="windowDays"
            type="number"
            min={1}
            inputMode="numeric"
            className="input"
            placeholder="e.g. 28 or 365"
          />
        </div>
        <SubmitButton className="btn-primary col-span-2">
          Save snapshot
        </SubmitButton>
      </ActionForm>

      {snapshots.length > 0 && (
        <ul className="card divide-y divide-slate-100 text-sm dark:divide-slate-700">
          {[...snapshots]
            .reverse()
            .slice(0, 12)
            .map(s => (
              <li
                key={s.id}
                className="flex items-center justify-between gap-2 py-1.5"
              >
                <span className="tabular-nums">
                  {s.dateKey} · {s.subscribers.toLocaleString("en-GB")}
                  {s.watchHours != null && (
                    <span className="text-muted">
                      {" "}
                      · {s.watchHours} h / {s.windowDays} d
                    </span>
                  )}
                </span>
                <ActionForm
                  action={deleteSnapshot}
                  confirm={{ title: `Delete the ${s.dateKey} snapshot?` }}
                >
                  <input type="hidden" name="id" value={s.id} />
                  <SubmitIconButton
                    className="btn-icon-danger"
                    aria-label={`Delete snapshot ${s.dateKey}`}
                    icon={<Icon name="trash" className="h-4 w-4" />}
                  />
                </ActionForm>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}
