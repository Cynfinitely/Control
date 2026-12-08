"use client";

import { useRef } from "react";
import clsx from "clsx";
import Icon from "@/components/Icon";

type Props = {
  name: string;
  /** Accessible name for the input; the buttons reuse it. */
  label: string;
  defaultValue?: string | number;
  step?: number;
  min?: number;
  max?: number;
  /** Allow decimals (weight, distance). Integers otherwise. */
  decimal?: boolean;
  placeholder?: string;
  /** Unit shown inside the field, e.g. "kg". */
  unit?: string;
  id?: string;
  required?: boolean;
  className?: string;
  inputClassName?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

function decimalsOf(step: number): number {
  const s = String(step);
  return s.includes(".") ? s.split(".")[1].length : 0;
}

/**
 * Number field with − / + buttons for thumb-friendly entry. Uncontrolled, so
 * it posts with a server-action form and clears on form.reset(). Arrow keys
 * step as well; typing is still allowed.
 */
export default function NumberStepper({
  name,
  label,
  defaultValue,
  step = 1,
  min = 0,
  max,
  decimal = false,
  placeholder,
  unit,
  id,
  required,
  className,
  inputClassName,
  ...aria
}: Props) {
  const ref = useRef<HTMLInputElement>(null);

  function bump(direction: 1 | -1) {
    const input = ref.current;
    if (!input) return;
    const current = Number(input.value.replace(",", "."));
    const base = input.value.trim() === "" || isNaN(current) ? null : current;
    let next =
      base === null
        ? direction > 0
          ? Math.max(min, step)
          : min
        : base + direction * step;
    next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    const digits = Math.max(decimalsOf(step), decimalsOf(base ?? 0));
    input.value = String(Number(next.toFixed(Math.min(digits, 2))));
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      bump(e.key === "ArrowUp" ? 1 : -1);
    }
  }

  const button =
    "inline-flex h-11 w-11 shrink-0 items-center justify-center text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 active:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white";

  return (
    <div
      className={clsx(
        "flex items-stretch overflow-hidden rounded-md border border-slate-300 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100 dark:border-slate-600 dark:bg-slate-800 dark:focus-within:ring-brand-700/30",
        aria["aria-invalid"] && "border-red-400",
        className
      )}
    >
      <button
        type="button"
        tabIndex={-1}
        className={clsx(
          button,
          "border-r border-slate-200 dark:border-slate-700"
        )}
        aria-label={`Decrease ${label}`}
        onClick={() => bump(-1)}
      >
        <Icon name="minus" className="h-4 w-4" />
      </button>
      <div className="relative min-w-0 flex-1">
        <input
          ref={ref}
          id={id}
          name={name}
          type="text"
          inputMode={decimal ? "decimal" : "numeric"}
          pattern={decimal ? "[0-9]*[.,]?[0-9]*" : "[0-9]*"}
          autoComplete="off"
          aria-label={id ? undefined : label}
          aria-describedby={aria["aria-describedby"]}
          aria-invalid={aria["aria-invalid"] || undefined}
          defaultValue={defaultValue}
          placeholder={placeholder}
          required={required}
          onKeyDown={onKeyDown}
          onFocus={e => e.currentTarget.select()}
          className={clsx(
            "h-11 w-full min-w-0 bg-transparent px-1 text-center text-base font-medium tabular-nums text-slate-900 outline-none placeholder:font-normal placeholder:text-slate-400 dark:text-slate-100",
            unit && "pr-7",
            inputClassName
          )}
        />
        {unit && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-muted"
          >
            {unit}
          </span>
        )}
      </div>
      <button
        type="button"
        tabIndex={-1}
        className={clsx(
          button,
          "border-l border-slate-200 dark:border-slate-700"
        )}
        aria-label={`Increase ${label}`}
        onClick={() => bump(1)}
      >
        <Icon name="plus" className="h-4 w-4" />
      </button>
    </div>
  );
}
