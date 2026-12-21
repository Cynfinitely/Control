"use client";

import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import type { Reflection } from "@/lib/review-summary";
import { saveReflection, setReviewPrompt } from "./actions";

type Field = { id: keyof Reflection & string; label: string };

/** Private reflection plus the single adjustment to carry into next week. */
export function ReviewReflection({
  weekKey,
  fields,
  reflection,
  nextAdjustment,
}: {
  weekKey: string;
  fields: readonly Field[];
  reflection: Reflection;
  nextAdjustment: string;
}) {
  return (
    <ActionForm action={saveReflection} className="space-y-3">
      <input type="hidden" name="weekKey" value={weekKey} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {fields.map(f => (
          <div key={f.id}>
            <label className="label" htmlFor={`refl-${f.id}`}>
              {f.label}
            </label>
            <textarea
              id={`refl-${f.id}`}
              name={f.id}
              rows={2}
              maxLength={2000}
              className="input"
              defaultValue={reflection[f.id] ?? ""}
              placeholder="Optional"
            />
          </div>
        ))}
      </div>
      <div>
        <label className="label" htmlFor="refl-next">
          One adjustment for next week
        </label>
        <input
          id="refl-next"
          name="nextAdjustment"
          maxLength={280}
          className="input"
          defaultValue={nextAdjustment}
          placeholder="e.g. Walk after lunch on workdays"
        />
      </div>
      <p className="hint">
        Private: this stays in Control and is never sent anywhere.
      </p>
      <SubmitButton className="btn-ghost btn-sm min-h-[36px]">
        Save reflection
      </SubmitButton>
    </ActionForm>
  );
}

/** Opt-in Sunday prompt that links to the review. */
export function ReviewPromptSetting({ time }: { time: string | null }) {
  return (
    <ActionForm
      action={setReviewPrompt}
      className="flex flex-wrap items-end gap-2"
    >
      <input type="hidden" name="enabled" value={time ? "false" : "true"} />
      {!time && (
        <div>
          <label className="label" htmlFor="prompt-time">
            Sunday reminder at
          </label>
          <input
            id="prompt-time"
            name="time"
            type="time"
            defaultValue="20:30"
            className="input"
          />
        </div>
      )}
      <SubmitButton className="btn-ghost btn-sm min-h-[40px]">
        {time ? `Turn off Sunday reminder (${time})` : "Turn on"}
      </SubmitButton>
    </ActionForm>
  );
}
