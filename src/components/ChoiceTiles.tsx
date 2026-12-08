"use client";

import { useId } from "react";
import clsx from "clsx";
import Icon from "@/components/Icon";

export type ChoiceTile<T extends string> = {
  value: T;
  label: string;
  icon: string;
  hint?: string;
};

type Props<T extends string> = {
  label: string;
  options: readonly ChoiceTile<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Visually hide the group label (still announced). */
  hideLabel?: boolean;
  className?: string;
};

/**
 * Large icon tiles for picking one option, backed by native radio inputs so
 * keyboard (arrow keys) and screen readers behave like a radio group.
 */
export default function ChoiceTiles<T extends string>({
  label,
  options,
  value,
  onChange,
  hideLabel = false,
  className,
}: Props<T>) {
  const name = useId();
  return (
    <fieldset className={className}>
      <legend className={hideLabel ? "sr-only" : "label mb-1.5"}>
        {label}
      </legend>
      <div
        className="grid gap-2"
        style={{
          gridTemplateColumns: `repeat(auto-fit, minmax(4.5rem, 1fr))`,
        }}
      >
        {options.map(opt => {
          const active = opt.value === value;
          return (
            <label
              key={opt.value}
              className={clsx(
                "group relative flex min-h-[64px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-2 py-2 text-center text-sm font-medium transition",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 has-[:focus-visible]:ring-offset-2 dark:has-[:focus-visible]:ring-offset-slate-900",
                active
                  ? "border-brand-500 bg-brand-50 text-brand-700 shadow-sm dark:border-brand-400 dark:bg-brand-950/60 dark:text-brand-200"
                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/60"
              )}
            >
              <input
                type="radio"
                name={name}
                value={opt.value}
                checked={active}
                onChange={() => onChange(opt.value)}
                className="sr-only"
              />
              <Icon
                name={opt.icon}
                className={clsx(
                  "h-5 w-5",
                  active
                    ? "text-brand-600 dark:text-brand-300"
                    : "text-slate-500 group-hover:text-slate-700 dark:text-slate-400"
                )}
              />
              <span>{opt.label}</span>
              {opt.hint && (
                <span className="text-[11px] font-normal text-muted">
                  {opt.hint}
                </span>
              )}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
