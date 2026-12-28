"use client";

import Link from "next/link";
import clsx from "clsx";
import Icon from "@/components/Icon";
import QuickAdd from "../mobile/QuickAdd";
import type { ModuleId } from "@/lib/modules";
import { isNavActive, type NavItem } from "@/lib/nav";

const ITEM =
  "relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium transition-colors";

/** Bottom navigation for phones: a few key pages, Search and the full menu. */
export default function MobileTabBar({
  tabs,
  disabled,
  pathname,
  menuOpen,
  onMenu,
  menuButtonRef,
}: {
  tabs: NavItem[];
  disabled: ModuleId[];
  pathname: string;
  menuOpen: boolean;
  onMenu: () => void;
  menuButtonRef: React.RefObject<HTMLButtonElement | null>;
}) {
  return (
    <nav
      aria-label="Quick navigation"
      className="glass fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/90 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg dark:border-slate-700 dark:bg-slate-900/90 md:hidden"
    >
      <div className="mx-auto flex max-w-md items-stretch gap-1">
        {tabs.map((tab, i) => {
          const active = isNavActive(pathname, tab.href);
          return (
            <Link
              key={tab.href}
              style={{ order: i < 2 ? i : 3 }}
              href={tab.href}
              prefetch={false}
              aria-current={active ? "page" : undefined}
              className={clsx(
                ITEM,
                active
                  ? "text-brand-700 dark:text-brand-300"
                  : "text-slate-500 dark:text-slate-400"
              )}
            >
              <span
                className={clsx(
                  "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                  active && "bg-brand-100 dark:bg-brand-950"
                )}
              >
                <Icon name={tab.icon} className="h-5 w-5" />
              </span>
              {tab.label}
            </Link>
          );
        })}
        <QuickAdd disabled={disabled} />
        <button
          style={{ order: 4 }}
          ref={menuButtonRef}
          type="button"
          onClick={onMenu}
          aria-expanded={menuOpen}
          aria-controls="app-sidebar"
          className={clsx(
            ITEM,
            menuOpen
              ? "text-brand-700 dark:text-brand-300"
              : "text-slate-500 dark:text-slate-400"
          )}
        >
          <span className="flex h-7 w-12 items-center justify-center">
            <Icon name="grid" className="h-5 w-5" />
          </span>
          More
        </button>
      </div>
    </nav>
  );
}
