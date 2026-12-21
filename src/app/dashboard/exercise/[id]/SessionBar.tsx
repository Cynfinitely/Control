"use client";

import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import Icon from "@/components/Icon";
import { formatBudget, type TimeBudget } from "@/lib/exercise/rotation";
import { finishWorkout } from "../rotation-actions";

/**
 * Time budget and the Finish control. Finishing is allowed at any point —
 * after one round is fine — and completes the linked plan block once.
 */
export default function SessionBar({
  workoutId,
  finished,
  rounds,
  budget,
  hasBlock,
}: {
  workoutId: string;
  finished: boolean;
  rounds: number;
  budget: TimeBudget | null;
  hasBlock: boolean;
}) {
  return (
    <section
      aria-label="Session"
      className="card mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="min-w-0 text-sm">
        {budget && (
          <p className="flex items-center gap-1.5">
            <Icon name="clock" className="h-4 w-4 text-muted" />
            {formatBudget(budget)}
          </p>
        )}
        <p className="text-muted">
          {rounds === 0
            ? "No full round yet."
            : `${rounds} round${rounds === 1 ? "" : "s"} done — you can finish any time.`}
        </p>
      </div>
      {finished ? (
        <span className="badge-success self-start sm:self-center">
          <Icon name="check" className="h-3.5 w-3.5" />
          Finished
        </span>
      ) : (
        <ActionForm action={finishWorkout} className="shrink-0">
          <input type="hidden" name="workoutId" value={workoutId} />
          <SubmitButton
            className="btn-primary touch-target"
            pendingLabel="Finishing…"
          >
            <Icon name="flag" className="h-4 w-4" />
            {rounds <= 1 ? "Finish workout" : "Finish"}
            {hasBlock ? " & complete block" : ""}
          </SubmitButton>
        </ActionForm>
      )}
    </section>
  );
}
