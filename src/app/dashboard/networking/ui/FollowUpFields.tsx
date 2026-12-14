"use client";

import { useId } from "react";
import clsx from "clsx";
import { addDays, toDateInputValue } from "@/lib/date";
import { FOLLOW_UP_OPTIONS } from "@/lib/networking-forms";

export type FollowUpDraft = {
  note: string;
  /** YYYY-MM-DD, or "" for "no date". */
  date: string;
};

export function followUpDateIn(days: number): string {
  return toDateInputValue(addDays(new Date(), days));
}

/** Note + when for a follow-up. Used in the log composer and on its own. */
export default function FollowUpFields({
  value,
  onChange,
  notePlaceholder = "Send the article, intro to Sam…",
  autoFocus = false,
}: {
  value: FollowUpDraft;
  onChange: (next: FollowUpDraft) => void;
  notePlaceholder?: string;
  autoFocus?: boolean;
}) {
  const uid = useId();
  return (
    <div className="space-y-3">
      <div>
        <label className="label" htmlFor={`${uid}-note`}>
          What to follow up on
        </label>
        <input
          id={`${uid}-note`}
          className="input"
          maxLength={300}
          placeholder={notePlaceholder}
          value={value.note}
          onChange={e => onChange({ ...value, note: e.target.value })}
          {...(autoFocus ? { "data-autofocus": true } : {})}
        />
      </div>
      <fieldset>
        <legend className="label">When</legend>
        <div className="flex flex-wrap items-center gap-2">
          {FOLLOW_UP_OPTIONS.map(opt => {
            const date = followUpDateIn(opt.days);
            const active = value.date === date;
            return (
              <button
                key={opt.days}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...value, date })}
                className={clsx("chip", active ? "chip-active" : "chip-idle")}
              >
                {opt.label}
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={value.date === ""}
            onClick={() => onChange({ ...value, date: "" })}
            className={clsx(
              "chip",
              value.date === "" ? "chip-active" : "chip-idle"
            )}
          >
            No date
          </button>
          <label htmlFor={`${uid}-date`} className="sr-only">
            Follow-up date
          </label>
          <input
            id={`${uid}-date`}
            type="date"
            className="input w-full sm:w-auto"
            value={value.date}
            min={toDateInputValue(new Date())}
            onChange={e => onChange({ ...value, date: e.target.value })}
          />
        </div>
      </fieldset>
    </div>
  );
}
