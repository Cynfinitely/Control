"use client";

import { useOptimistic, useTransition } from "react";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/Toast";
import type { HabitState } from "@/lib/habits";
import { setHabitEntry } from "@/app/dashboard/habits/actions";

const OPTIONS = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
  { value: "clear", label: "Clear" },
] as const;

/** Explicit Yes / No / Clear for one habit on one local date. */
export default function HabitToggle({
  habitId,
  habitName,
  dateKey,
  state,
  derivedFrom,
}: {
  habitId: string;
  habitName: string;
  dateKey: string;
  state: HabitState;
  /** Module-backed habits are read-only here. */
  derivedFrom?: string | null;
}) {
  const [optimistic, setOptimistic] = useOptimistic(state);
  const [pending, startTransition] = useTransition();
  const toast = useToast();
  const router = useRouter();

  if (derivedFrom) {
    return (
      <span
        className={clsx(
          "text-sm",
          state === "yes" &&
            "font-medium text-emerald-700 dark:text-emerald-400",
          state === "no" && "font-medium text-red-700 dark:text-red-400",
          state === "unlogged" && "text-muted"
        )}
        title={`Filled in from ${derivedFrom}`}
      >
        {state === "unlogged" ? "Not logged" : state === "yes" ? "Yes" : "No"}
        <span className="ml-1 text-xs text-muted">· {derivedFrom}</span>
      </span>
    );
  }

  function choose(value: "yes" | "no" | "clear") {
    startTransition(async () => {
      setOptimistic(value === "clear" ? "unlogged" : value);
      const fd = new FormData();
      fd.set("habitId", habitId);
      fd.set("dateKey", dateKey);
      fd.set("value", value);
      try {
        const res = await setHabitEntry(fd);
        if (!res.ok) toast.error(res.error);
      } catch {
        toast.error("Couldn't save — try again");
      }
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label={`${habitName}: ${optimistic === "unlogged" ? "not logged" : optimistic}`}
      className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-900/60"
    >
      {OPTIONS.map(o => {
        const active =
          (o.value === "clear" && optimistic === "unlogged") ||
          o.value === optimistic;
        return (
          <button
            key={o.value}
            type="button"
            disabled={pending}
            aria-pressed={o.value === "clear" ? undefined : active}
            onClick={() => choose(o.value)}
            className={clsx(
              "min-h-[36px] min-w-[44px] rounded-md px-2 text-xs font-medium transition-colors",
              o.value === "yes" && active && "bg-emerald-600 text-white",
              o.value === "no" && active && "bg-red-600 text-white",
              o.value === "clear" && "text-muted",
              !active && "hover:bg-white dark:hover:bg-slate-800"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
