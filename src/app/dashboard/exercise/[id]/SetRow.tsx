"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import Icon from "@/components/Icon";
import NumberStepper from "@/components/NumberStepper";
import SubmitButton from "@/components/SubmitButton";
import SubmitIconButton from "@/components/SubmitIconButton";
import { PR_LABELS, estimate1RM, type PrKind } from "@/lib/exercise/strength";
import { deleteSet, updateSet } from "../actions";

export type SetData = {
  id: string;
  reps: number | null;
  weightKg: number | null;
  durationSec: number | null;
  side?: string | null;
};

export function formatSetLine(s: SetData): string {
  const parts: string[] = [];
  if (s.reps != null && s.weightKg != null) {
    parts.push(`${s.reps} × ${s.weightKg} kg`);
  } else if (s.reps != null) {
    parts.push(`${s.reps} reps`);
  } else if (s.weightKg != null) {
    parts.push(`${s.weightKg} kg`);
  }
  if (s.durationSec != null) parts.push(`${s.durationSec} s`);
  if (s.side === "left") parts.push("left");
  if (s.side === "right") parts.push("right");
  return parts.join(" · ") || "—";
}

/** One logged set: read-only line with edit/delete, or an inline editor. */
export default function SetRow({
  set,
  index,
  exerciseName,
  workoutId,
  prs,
  showTime,
}: {
  set: SetData;
  index: number;
  exerciseName: string;
  workoutId: string;
  prs: readonly PrKind[];
  showTime: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const e1rm = estimate1RM(set.weightKg, set.reps);
  const label = `set ${index + 1} of ${exerciseName}`;

  if (editing) {
    return (
      <li className="py-2">
        <ActionForm
          action={updateSet}
          onSuccess={() => setEditing(false)}
          className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-end"
        >
          <input type="hidden" name="id" value={set.id} />
          <input type="hidden" name="workoutId" value={workoutId} />
          <input type="hidden" name="side" value={set.side ?? ""} />
          <NumberStepper
            name="reps"
            label={`Reps for ${label}`}
            defaultValue={set.reps ?? ""}
            className="sm:w-36"
          />
          <NumberStepper
            name="weightKg"
            label={`Weight for ${label}`}
            defaultValue={set.weightKg ?? ""}
            step={2.5}
            decimal
            unit="kg"
            className="sm:w-40"
          />
          {showTime || set.durationSec != null ? (
            <NumberStepper
              name="durationSec"
              label={`Time for ${label}`}
              defaultValue={set.durationSec ?? ""}
              step={5}
              unit="s"
              className="col-span-2 sm:w-36"
            />
          ) : (
            <input type="hidden" name="durationSec" value="" />
          )}
          <div className="col-span-2 flex gap-2">
            <SubmitButton className="btn-primary touch-target flex-1 sm:flex-none">
              Save
            </SubmitButton>
            <button
              type="button"
              className="btn-ghost touch-target flex-1 sm:flex-none"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </ActionForm>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 py-1">
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold tabular-nums text-slate-600 dark:bg-slate-700 dark:text-slate-300">
        {index + 1}
      </span>
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="flex min-h-[40px] min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 rounded-md text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-700/40"
        aria-label={`Edit ${label}: ${formatSetLine(set)}`}
      >
        <span className="font-medium tabular-nums text-slate-800 dark:text-slate-100">
          {formatSetLine(set)}
        </span>
        {e1rm && (
          <span className="text-xs text-muted tabular-nums">
            e1RM {e1rm} kg
          </span>
        )}
        {prs.map(kind => (
          <span key={kind} className="badge-warning">
            <Icon name="trophy" className="h-3.5 w-3.5" />
            {PR_LABELS[kind]}
          </span>
        ))}
      </button>
      <button
        type="button"
        className="btn-icon"
        aria-label={`Edit ${label}`}
        onClick={() => setEditing(true)}
      >
        <Icon name="pencil" className="h-4 w-4" />
      </button>
      <ActionForm
        action={deleteSet}
        className="inline-block"
        confirm={{ title: `Delete ${label}?` }}
      >
        <input type="hidden" name="id" value={set.id} />
        <input type="hidden" name="workoutId" value={workoutId} />
        <SubmitIconButton
          className="btn-icon-danger"
          aria-label={`Delete ${label}`}
          icon={<Icon name="trash" className="h-4 w-4" />}
        />
      </ActionForm>
    </li>
  );
}
