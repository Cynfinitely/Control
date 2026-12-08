"use client";

import { useId, useRef, useState } from "react";
import clsx from "clsx";
import FormField from "@/components/FormField";
import NumberStepper from "@/components/NumberStepper";
import { toDateInputValue } from "@/lib/date";

/**
 * Today / Yesterday / pick-a-date chips. Posts `name` as YYYY-MM-DD. The
 * choice survives form resets on purpose, so logging several things for
 * yesterday doesn't need re-picking.
 */
export function DateChips({
  todayValue,
  name = "date",
  defaultValue,
}: {
  todayValue: string;
  name?: string;
  defaultValue?: string;
}) {
  const labelId = useId();
  const yesterdayValue = toDateInputValue(
    new Date(new Date(`${todayValue}T12:00:00`).getTime() - 86_400_000)
  );
  const [value, setValue] = useState(defaultValue ?? todayValue);
  const [picking, setPicking] = useState(
    value !== todayValue && value !== yesterdayValue
  );
  const chip = (active: boolean) =>
    clsx("chip", active ? "chip-active" : "chip-idle");

  return (
    <div>
      <span id={labelId} className="label">
        Date
      </span>
      <input type="hidden" name={name} value={value} />
      <div
        role="group"
        aria-labelledby={labelId}
        className="flex flex-wrap items-center gap-1.5"
      >
        <button
          type="button"
          aria-pressed={!picking && value === todayValue}
          className={chip(!picking && value === todayValue)}
          onClick={() => {
            setPicking(false);
            setValue(todayValue);
          }}
        >
          Today
        </button>
        <button
          type="button"
          aria-pressed={!picking && value === yesterdayValue}
          className={chip(!picking && value === yesterdayValue)}
          onClick={() => {
            setPicking(false);
            setValue(yesterdayValue);
          }}
        >
          Yesterday
        </button>
        {picking ? (
          <input
            type="date"
            aria-label="Pick a date"
            className="input min-h-[36px] w-auto py-1"
            value={value}
            max={todayValue}
            onChange={e => e.target.value && setValue(e.target.value)}
          />
        ) : (
          <button
            type="button"
            aria-pressed={false}
            className={chip(false)}
            onClick={() => setPicking(true)}
          >
            Other day…
          </button>
        )}
      </div>
    </div>
  );
}

/** Stepper plus one-tap preset chips that fill it. */
export function QuickNumberField({
  label,
  name,
  presets,
  step,
  unit,
  decimal,
  placeholder,
  defaultValue,
  className,
}: {
  label: React.ReactNode;
  name: string;
  presets: readonly number[];
  step: number;
  unit?: string;
  decimal?: boolean;
  placeholder?: string;
  defaultValue?: string;
  className?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);

  function fill(n: number) {
    const input = wrap.current?.querySelector<HTMLInputElement>(
      `input[name="${name}"]`
    );
    if (input) {
      input.value = String(n);
      input.focus();
    }
  }

  return (
    <FormField label={label} className={className}>
      {(id, aria) => (
        <div ref={wrap} className="space-y-1.5">
          <NumberStepper
            {...aria}
            id={id}
            name={name}
            label={typeof label === "string" ? label : name}
            step={step}
            unit={unit}
            decimal={decimal}
            placeholder={placeholder}
            defaultValue={defaultValue}
          />
          <div className="flex flex-wrap gap-1">
            {presets.map(p => (
              <button
                key={p}
                type="button"
                className="chip chip-idle min-h-[32px] px-2.5 text-xs"
                onClick={() => fill(p)}
              >
                {p}
                {unit ? ` ${unit}` : ""}
              </button>
            ))}
          </div>
        </div>
      )}
    </FormField>
  );
}

export function NotesField({ className }: { className?: string }) {
  return (
    <FormField
      label={
        <>
          Notes <span className="font-normal text-muted">(optional)</span>
        </>
      }
      className={className}
    >
      {(_id, aria) => (
        <input {...aria} name="notes" maxLength={500} className="input" />
      )}
    </FormField>
  );
}
