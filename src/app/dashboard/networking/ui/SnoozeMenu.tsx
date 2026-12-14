"use client";

import { useId, useRef, useState } from "react";
import clsx from "clsx";
import Icon from "@/components/Icon";
import { SNOOZE_OPTIONS } from "@/lib/networking-forms";
import { useDismiss } from "./useDismiss";

/** "Snooze ▾" with a short list of lengths. Escape or focus leaving closes it. */
export default function SnoozeMenu({
  onSnooze,
  personName,
  align = "right",
  className,
}: {
  onSnooze: (days: number) => void;
  personName: string;
  align?: "left" | "right";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const onBlur = useDismiss(wrapRef, open, () => setOpen(false));

  return (
    <div
      ref={wrapRef}
      className={clsx("relative", className)}
      onBlur={onBlur}
      onKeyDown={e => {
        if (e.key === "Escape" && open) {
          e.stopPropagation();
          setOpen(false);
          buttonRef.current?.focus();
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className="btn-ghost btn-sm min-h-[36px]"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Snooze ${personName}`}
        onClick={() => setOpen(o => !o)}
      >
        <Icon name="clock" className="h-4 w-4" />
        Snooze
      </button>
      <div
        id={menuId}
        hidden={!open}
        className={clsx(
          "absolute z-30 mt-1 w-40 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-600 dark:bg-slate-800",
          align === "right" ? "right-0" : "left-0"
        )}
      >
        <p className="px-3 pb-1 pt-1.5 text-xs text-muted">Remind me in</p>
        {SNOOZE_OPTIONS.map(opt => (
          <button
            key={opt.days}
            type="button"
            className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 focus-visible:bg-slate-100 focus-visible:outline-none dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:bg-slate-700"
            onClick={() => {
              setOpen(false);
              onSnooze(opt.days);
            }}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
