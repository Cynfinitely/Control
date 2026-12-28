"use client";

import Link from "next/link";
import { clearDevice } from "@/lib/mobile/device";
import { signOut } from "next-auth/react";
import { useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import Icon from "@/components/Icon";
import { ModeControl, ThemeSwatches } from "@/components/ThemePicker";

function initials(name: string, email: string): string {
  const source = name.trim() || email;
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}

/**
 * Account button for the sidebar footer: opens a panel with appearance
 * controls, Settings and Sign out.
 */
export default function UserMenu({
  name,
  email,
  rail,
  settingsActive,
}: {
  name: string;
  email: string;
  rail: boolean;
  settingsActive: boolean;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    function onPointer(e: PointerEvent) {
      const target = e.target as Node;
      if (
        !panelRef.current?.contains(target) &&
        !buttonRef.current?.contains(target)
      )
        setOpen(false);
    }
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-controls={open ? panelId : undefined}
        aria-label={`Account and appearance: ${name}`}
        className={clsx(
          "flex w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-slate-100 dark:hover:bg-slate-800",
          open && "bg-slate-100 dark:bg-slate-800",
          rail && "md:justify-center md:p-1.5"
        )}
      >
        <span
          aria-hidden="true"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-brand-700 text-xs font-semibold text-white"
        >
          {initials(name, email)}
        </span>
        <span className={clsx("min-w-0 flex-1", rail && "md:hidden")}>
          <span className="block truncate text-sm font-medium text-slate-800 dark:text-slate-200">
            {name}
          </span>
          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
            {email}
          </span>
        </span>
        <Icon
          name="chevronUp"
          className={clsx(
            "h-4 w-4 shrink-0 text-slate-400 transition-transform",
            !open && "rotate-180",
            rail && "md:hidden"
          )}
        />
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label="Account and appearance"
          tabIndex={-1}
          className={clsx(
            "popover absolute z-[71] w-[min(18.5rem,calc(100vw-1.5rem))] space-y-3 p-3 outline-none",
            rail
              ? "bottom-full left-0 mb-2 md:bottom-0 md:left-full md:mb-0 md:ml-3"
              : "bottom-full left-0 mb-2"
          )}
        >
          <div className="px-1">
            <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {name}
            </p>
            <p className="truncate text-xs text-muted">{email}</p>
          </div>
          <div className="space-y-2 border-t border-slate-100 pt-3 dark:border-slate-700">
            <p className="eyebrow px-1">Appearance</p>
            <ModeControl size="sm" fill />
            <ThemeSwatches />
          </div>
          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 dark:border-slate-700">
            <Link
              href="/dashboard/settings"
              prefetch={false}
              onClick={() => setOpen(false)}
              aria-current={settingsActive ? "page" : undefined}
              className="btn-ghost btn-sm min-h-[40px]"
            >
              <Icon name="settings" className="h-4 w-4" />
              Settings
            </Link>
            <button
              type="button"
              onClick={async () => {
                if (
                  await clearDevice().catch(() =>
                    confirm("Storage unavailable. Sign out anyway?")
                  )
                )
                  await signOut({ callbackUrl: "/login" });
              }}
              className="btn-ghost btn-sm min-h-[40px]"
            >
              <Icon name="logout" className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
