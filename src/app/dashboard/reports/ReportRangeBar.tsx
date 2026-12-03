"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import Icon from "@/components/Icon";
import StepNavigator from "@/components/StepNavigator";
import DateRangeCalendar from "@/components/DateRangeCalendar";

export type RangeShortcutLink = {
  id: string;
  label: string;
  group: string;
  href: string;
};

type Props = {
  label: string;
  sublabel: string;
  compareLabel: string;
  shortcuts: RangeShortcutLink[];
  activeShortcut: string | null;
  prevHref: string;
  nextHref: string | null;
  resetHref: string | null;
  resetText: string;
  from: string;
  to: string;
  today: string;
};

function customHref(from: string, to: string) {
  return `/dashboard/reports?range=custom&from=${from}&to=${to}`;
}

function isTyping(target: EventTarget | null) {
  const el = target as HTMLElement | null;
  return Boolean(
    el &&
    (el.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName))
  );
}

/**
 * Range picker: preset menu with a calendar for custom ranges, prev/next
 * stepping (also ← / → keys) and the comparison period. All state is in the URL.
 */
export default function ReportRangeBar(props: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { prevHref, nextHref } = props;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (e.key === "ArrowLeft" && !open)
        router.push(prevHref, { scroll: false });
      if (e.key === "ArrowRight" && !open && nextHref)
        router.push(nextHref, { scroll: false });
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, prevHref, nextHref, open]);

  useEffect(() => {
    if (!open) return;
    function onPointer(e: PointerEvent) {
      const t = e.target as Node;
      if (!panelRef.current?.contains(t) && !buttonRef.current?.contains(t))
        setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const groups = [...new Set(props.shortcuts.map(s => s.group))];
  const activeLabel =
    props.shortcuts.find(s => s.id === props.activeShortcut)?.label ??
    "Custom range";

  return (
    <div className="no-print sticky top-0 z-20 -mx-4 mb-6 border-b border-slate-200 bg-slate-50/90 px-4 py-3 backdrop-blur dark:border-slate-700 dark:bg-slate-900/90 sm:mx-0 sm:rounded-xl sm:border sm:px-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="relative">
          <button
            ref={buttonRef}
            type="button"
            className="btn-ghost min-h-[44px]"
            aria-expanded={open}
            aria-controls="report-range-panel"
            onClick={() => setOpen(v => !v)}
          >
            <Icon name="calendar" className="h-4 w-4" />
            {activeLabel}
            <Icon
              name="chevronDown"
              className={clsx("h-4 w-4 transition", open && "rotate-180")}
            />
          </button>
          {open && (
            <div
              ref={panelRef}
              id="report-range-panel"
              role="dialog"
              aria-label="Choose report range"
              className="absolute left-0 top-full z-30 mt-2 flex max-h-[80vh] w-[calc(100vw-2rem)] flex-col overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800 sm:w-auto sm:flex-row"
            >
              <nav
                aria-label="Range presets"
                className="border-b border-slate-200 p-2 dark:border-slate-700 sm:w-44 sm:border-b-0 sm:border-r"
              >
                {groups.map(group => (
                  <div key={group} className="mb-1">
                    <p className="eyebrow px-2 pb-1 pt-2">{group}</p>
                    <ul className="grid grid-cols-2 sm:grid-cols-1">
                      {props.shortcuts
                        .filter(s => s.group === group)
                        .map(s => {
                          const active = s.id === props.activeShortcut;
                          return (
                            <li key={s.id}>
                              <Link
                                href={s.href}
                                scroll={false}
                                onClick={() => setOpen(false)}
                                aria-current={active ? "true" : undefined}
                                className={clsx(
                                  "flex min-h-[36px] items-center justify-between rounded-md px-2 text-sm",
                                  active
                                    ? "bg-brand-50 font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                                    : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-700"
                                )}
                              >
                                {s.label}
                                {active && (
                                  <Icon name="check" className="h-4 w-4" />
                                )}
                              </Link>
                            </li>
                          );
                        })}
                    </ul>
                  </div>
                ))}
              </nav>
              <div className="p-4">
                <p className="eyebrow mb-2">Custom range</p>
                <DateRangeCalendar
                  from={props.from}
                  to={props.to}
                  max={props.today}
                  onSelect={(from, to) => {
                    setOpen(false);
                    router.push(customHref(from, to), { scroll: false });
                  }}
                />
              </div>
            </div>
          )}
        </div>

        <StepNavigator
          label={props.label}
          sublabel={props.sublabel}
          prev={{ href: prevHref, label: "Previous period (←)" }}
          next={{
            href: nextHref ?? undefined,
            label: "Next period (→)",
            disabled: !nextHref,
          }}
          reset={
            props.resetHref
              ? {
                  href: props.resetHref,
                  label: props.resetText,
                  text: props.resetText,
                }
              : undefined
          }
        />

        <p className="text-xs text-slate-500 dark:text-slate-400 sm:ml-auto">
          Compared with{" "}
          <span className="font-medium text-slate-700 dark:text-slate-300">
            {props.compareLabel}
          </span>
        </p>
      </div>
    </div>
  );
}
