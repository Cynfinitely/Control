"use client";

import Link from "next/link";
import { useState } from "react";
import clsx from "clsx";
import Icon from "@/components/Icon";
import { isNavActive, type NavItem, type NavSection } from "@/lib/nav";
import { useLocalStorage } from "@/lib/use-client-store";

const CLOSED_KEY = "control-nav-closed";

type Tip = { label: string; top: number; left: number } | null;

function parseClosed(raw: string | null): string[] {
  return raw ? raw.split("|").filter(Boolean) : [];
}

/**
 * Sections of links. In rail mode (desktop, collapsed) links show icons only,
 * with a floating label on hover/focus; section headers become dividers.
 */
export default function SidebarNav({
  sections,
  pathname,
  rail,
}: {
  sections: NavSection[];
  pathname: string;
  rail: boolean;
}) {
  const [closedRaw, setClosedRaw] = useLocalStorage(CLOSED_KEY);
  const closed = parseClosed(closedRaw);
  const [tip, setTip] = useState<Tip>(null);

  function toggleSection(title: string) {
    const next = closed.includes(title)
      ? closed.filter(t => t !== title)
      : [...closed, title];
    setClosedRaw(next.join("|"));
  }

  function showTip(e: React.SyntheticEvent<HTMLElement>, label: string) {
    if (!rail) return;
    const r = e.currentTarget.getBoundingClientRect();
    setTip({ label, top: r.top + r.height / 2, left: r.right + 10 });
  }

  function renderLink(item: NavItem) {
    const active = isNavActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        prefetch={false}
        aria-current={active ? "page" : undefined}
        onPointerEnter={e => showTip(e, item.label)}
        onPointerLeave={() => setTip(null)}
        onFocus={e => showTip(e, item.label)}
        onBlur={() => setTip(null)}
        className={clsx(
          "group relative flex min-h-[40px] items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
          rail && "md:justify-center md:px-0",
          active
            ? "bg-brand-50 text-brand-700 dark:bg-brand-950/70 dark:text-brand-200"
            : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        )}
      >
        {active && (
          <span
            aria-hidden="true"
            className={clsx(
              "absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r-full bg-brand-600 dark:bg-brand-400",
              rail && "md:-left-3"
            )}
          />
        )}
        <Icon
          name={item.icon}
          className={clsx(
            "h-5 w-5 shrink-0 transition-colors",
            active
              ? "text-brand-600 dark:text-brand-300"
              : "text-slate-500 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-200"
          )}
        />
        <span className={clsx("truncate", rail && "md:sr-only")}>
          {item.label}
        </span>
      </Link>
    );
  }

  return (
    <>
      {sections.map((section, i) => {
        const hasActive = section.items.some(it =>
          isNavActive(pathname, it.href)
        );
        // The section holding the current page always stays open.
        const isOpen = rail || hasActive || !closed.includes(section.title);
        const listId = `nav-section-${i}`;
        return (
          <div key={section.title} className="mt-4 first:mt-1">
            {rail && i > 0 && (
              <hr className="mx-2 mb-3 hidden border-slate-200 dark:border-slate-700 md:block" />
            )}
            <button
              type="button"
              onClick={() => toggleSection(section.title)}
              aria-expanded={isOpen}
              aria-controls={listId}
              disabled={hasActive}
              className={clsx(
                "eyebrow mb-1 flex w-full items-center justify-between rounded-md px-3 py-1 text-left transition hover:text-slate-700 disabled:cursor-default disabled:hover:text-slate-500 dark:hover:text-slate-200 dark:disabled:hover:text-slate-400",
                rail && "md:hidden"
              )}
            >
              {section.title}
              {!hasActive && (
                <Icon
                  name="chevronDown"
                  className={clsx(
                    "h-3.5 w-3.5 transition-transform",
                    !isOpen && "-rotate-90"
                  )}
                />
              )}
            </button>
            <div id={listId} hidden={!isOpen} className="space-y-0.5">
              {section.items.map(renderLink)}
            </div>
          </div>
        );
      })}
      {rail && tip && (
        <span
          role="tooltip"
          className="pointer-events-none fixed z-[80] hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900 md:block"
          style={{ top: tip.top, left: tip.left }}
        >
          {tip.label}
        </span>
      )}
    </>
  );
}
