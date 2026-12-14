"use client";

import { useId, useState } from "react";
import clsx from "clsx";
import {
  DEFAULT_RHYTHM_DAYS,
  RHYTHM_PRESETS,
  rhythmDays,
} from "@/lib/networking-rhythm";
import { MAX_RHYTHM_DAYS } from "@/lib/networking-forms";

/** Form value for a stored cadence: null keeps the default (30 days). */
export function rhythmValue(cadence: number | null | undefined): string {
  return String(rhythmDays(cadence));
}

/**
 * How often to be in touch: preset chips plus a custom number of days.
 * `value` is days as a string ("0" = no rhythm).
 */
export default function RhythmPicker({
  value,
  onChange,
  name,
  label = "Stay in touch",
  hideLabel = false,
}: {
  value: string;
  onChange: (days: string) => void;
  /** Submit the value with a form under this name. */
  name?: string;
  label?: string;
  hideLabel?: boolean;
}) {
  const uid = useId();
  const isPreset = RHYTHM_PRESETS.some(p => String(p.days) === value);
  const [custom, setCustom] = useState(!isPreset);
  const [draft, setDraft] = useState(isPreset ? "" : value);

  // Commit on blur / Enter, so typing "14" doesn't save "1" first.
  function commit() {
    const n = Math.round(Number(draft));
    if (n >= 1 && n <= MAX_RHYTHM_DAYS && String(n) !== value) {
      onChange(String(n));
    }
  }

  return (
    <fieldset>
      <legend className={hideLabel ? "sr-only" : "label"}>{label}</legend>
      {name && <input type="hidden" name={name} value={value} />}
      <div className="flex flex-wrap gap-2">
        {RHYTHM_PRESETS.map(p => {
          const active = !custom && String(p.days) === value;
          return (
            <button
              key={p.days}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setCustom(false);
                onChange(String(p.days));
              }}
              className={clsx("chip", active ? "chip-active" : "chip-idle")}
            >
              {p.label}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={custom}
          onClick={() => setCustom(true)}
          className={clsx("chip", custom ? "chip-active" : "chip-idle")}
        >
          Custom
        </button>
      </div>
      {custom && (
        <div className="mt-2 flex items-center gap-2">
          <label htmlFor={`${uid}-days`} className="text-sm text-muted">
            Every
          </label>
          <input
            id={`${uid}-days`}
            type="number"
            inputMode="numeric"
            min={1}
            max={MAX_RHYTHM_DAYS}
            className="input w-24"
            value={draft}
            placeholder={String(DEFAULT_RHYTHM_DAYS)}
            onChange={e => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={e => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              }
            }}
          />
          <span className="text-sm text-muted">days</span>
        </div>
      )}
    </fieldset>
  );
}
