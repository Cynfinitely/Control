"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import FormField from "@/components/FormField";
import Icon from "@/components/Icon";
import NumberStepper from "@/components/NumberStepper";
import SubmitButton from "@/components/SubmitButton";
import SubmitIconButton from "@/components/SubmitIconButton";
import type { SetPrefill, SetProgress } from "@/lib/exercise/session";
import type { PrKind } from "@/lib/exercise/strength";
import { addSet, deleteExercise } from "../actions";
import SetRow, { formatSetLine, type SetData } from "./SetRow";

export type ExerciseCardData = {
  id: string;
  name: string;
  plan: string | null;
  progress: SetProgress | null;
  sets: SetData[];
  prefill: SetPrefill;
  /** "3 × 8 @ 60 kg" from the previous session of this exercise. */
  lastTime: { summary: string; date: string } | null;
  prs: Record<string, PrKind[]>;
  /** Reps or seconds are per side; sets are logged left and right. */
  perSide: boolean;
  /** A timed target was planned, so the time field starts open. */
  timed: boolean;
};

export default function ExerciseCard({
  ex,
  workoutId,
}: {
  ex: ExerciseCardData;
  workoutId: string;
}) {
  const hasTime = ex.timed || ex.sets.some(s => s.durationSec != null);
  const [showTime, setShowTime] = useState(hasTime);
  const last = ex.sets[ex.sets.length - 1];
  const next = ex.sets.length + 1;

  return (
    <section className="card" aria-labelledby={`ex-title-${ex.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id={`ex-title-${ex.id}`}
            className="break-words text-base font-semibold text-slate-800 dark:text-slate-100"
          >
            {ex.name}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            {ex.plan && <span>Planned {ex.plan}</span>}
            {ex.progress && (
              <span
                className={
                  ex.progress.complete ? "badge-success" : "badge-muted"
                }
              >
                {ex.progress.complete && (
                  <Icon name="check" className="h-3.5 w-3.5" />
                )}
                {ex.progress.label}
              </span>
            )}
            {ex.lastTime && (
              <span title={`Previous session: ${ex.lastTime.date}`}>
                <Icon name="clock" className="mr-1 inline h-3.5 w-3.5" />
                Last time {ex.lastTime.summary}
              </span>
            )}
          </div>
        </div>
        <ActionForm
          action={deleteExercise}
          confirm={{
            title: `Remove “${ex.name}”?`,
            message:
              ex.sets.length > 0
                ? `Its ${ex.sets.length === 1 ? "set" : `${ex.sets.length} sets`} will be deleted too.`
                : "This can't be undone.",
            confirmLabel: "Remove",
          }}
        >
          <input type="hidden" name="id" value={ex.id} />
          <input type="hidden" name="workoutId" value={workoutId} />
          <SubmitIconButton
            className="btn-icon-danger"
            aria-label={`Remove ${ex.name}`}
            icon={<Icon name="trash" className="h-4 w-4" />}
          />
        </ActionForm>
      </div>

      {ex.sets.length > 0 && (
        <ol
          aria-label={`Sets for ${ex.name}`}
          className="mt-3 divide-y divide-slate-100 dark:divide-slate-700"
        >
          {ex.sets.map((s, i) => (
            <SetRow
              key={s.id}
              set={s}
              index={i}
              exerciseName={ex.name}
              workoutId={workoutId}
              prs={ex.prs[s.id] ?? []}
              showTime={showTime}
            />
          ))}
        </ol>
      )}

      <div className="mt-3 border-t border-slate-100 pt-3 dark:border-slate-700">
        {/* Keyed by the last set so the prefill refreshes after an add or edit. */}
        <ActionForm
          key={`${ex.sets.length}:${last?.reps}:${last?.weightKg}:${last?.durationSec}:${last?.side}`}
          action={addSet}
          className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end"
        >
          <input type="hidden" name="workoutExerciseId" value={ex.id} />
          <input type="hidden" name="workoutId" value={workoutId} />
          {ex.perSide && (
            <fieldset className="col-span-2 sm:w-auto">
              <legend className="label">Side</legend>
              <div className="flex gap-2">
                {(["left", "right"] as const).map(side => (
                  <label
                    key={side}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-md border border-slate-200 px-3 text-sm dark:border-slate-700"
                  >
                    <input
                      type="radio"
                      name="side"
                      value={side}
                      defaultChecked={ex.prefill.side === side}
                      className="h-4 w-4"
                    />
                    {side === "left" ? "Left" : "Right"}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <FormField label="Reps" className="sm:w-36">
            {(id, aria) => (
              <NumberStepper
                {...aria}
                id={id}
                name="reps"
                label={`Reps for set ${next}`}
                defaultValue={ex.prefill.reps}
              />
            )}
          </FormField>
          <FormField label="Weight" className="sm:w-40">
            {(id, aria) => (
              <NumberStepper
                {...aria}
                id={id}
                name="weightKg"
                label={`Weight for set ${next}`}
                defaultValue={ex.prefill.weightKg}
                step={2.5}
                decimal
                unit="kg"
              />
            )}
          </FormField>
          {showTime && (
            <FormField
              label="Time"
              className="col-span-2 sm:col-span-1 sm:w-36"
            >
              {(id, aria) => (
                <NumberStepper
                  {...aria}
                  id={id}
                  name="durationSec"
                  label={`Time for set ${next}`}
                  defaultValue={ex.prefill.durationSec}
                  step={5}
                  unit="s"
                />
              )}
            </FormField>
          )}
          <SubmitButton
            className="btn-primary touch-target col-span-2 sm:col-span-1"
            aria-label={`Add set ${next} to ${ex.name}`}
          >
            <Icon name="plus" className="h-4 w-4" />
            Add set {next}
          </SubmitButton>
        </ActionForm>

        <div className="mt-2 flex flex-wrap items-center gap-2">
          {last && (
            <ActionForm action={addSet} successMessage={false}>
              <input type="hidden" name="workoutExerciseId" value={ex.id} />
              <input type="hidden" name="workoutId" value={workoutId} />
              <input type="hidden" name="reps" value={last.reps ?? ""} />
              <input
                type="hidden"
                name="weightKg"
                value={last.weightKg ?? ""}
              />
              <input
                type="hidden"
                name="durationSec"
                value={last.durationSec ?? ""}
              />
              {ex.perSide && (
                <input
                  type="hidden"
                  name="side"
                  value={last.side === "left" ? "right" : "left"}
                />
              )}
              <SubmitButton
                className="chip chip-idle"
                aria-label={`Repeat last set of ${ex.name}: ${formatSetLine(last)}`}
              >
                <Icon name="repeat" className="h-3.5 w-3.5" />
                Repeat {formatSetLine(last)}
              </SubmitButton>
            </ActionForm>
          )}
          {!showTime && (
            <button
              type="button"
              className="chip chip-idle"
              onClick={() => setShowTime(true)}
            >
              <Icon name="clock" className="h-3.5 w-3.5" />
              Add time
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
