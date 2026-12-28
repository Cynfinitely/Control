"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { useIsMac, useLocalStorage } from "@/lib/use-client-store";
import { mobileTabs, visibleNavSections } from "@/lib/nav";
import type { ModuleId } from "@/lib/modules";
import Icon from "@/components/Icon";
import Logo from "@/components/Logo";
import NotificationBell from "@/components/NotificationBell";
import { openCommandPalette } from "@/components/CommandPalette";
import SidebarNav from "./SidebarNav";
import UserMenu from "./UserMenu";
import MobileTabBar from "./MobileTabBar";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
const RAIL_KEY = "control-sidebar";

function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return (
    el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)
  );
}

export default function Sidebar({
  name,
  email,
  isAdmin,
  disabledModules,
}: {
  name: string;
  email: string;
  isAdmin: boolean;
  disabledModules: ModuleId[];
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [railPref, setRailPref] = useLocalStorage(RAIL_KEY);
  // Rail only applies from md up; the mobile drawer always shows labels.
  const rail = railPref === "rail";
  const drawerRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const isMac = useIsMac();

  // Close the drawer whenever the route changes.
  const [drawerPathname, setDrawerPathname] = useState(pathname);
  if (drawerPathname !== pathname) {
    setDrawerPathname(pathname);
    setOpen(false);
  }

  // "[" toggles the desktop rail.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target) || document.querySelector("dialog[open]"))
        return;
      e.preventDefault();
      setRailPref(rail ? "full" : "rail");
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [rail, setRailPref]);

  useEffect(() => {
    if (!open) return;
    const drawer = drawerRef.current;
    const menuButton = menuButtonRef.current;
    drawer?.querySelector<HTMLElement>("[data-drawer-close]")?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
        return;
      }
      // Keep Tab focus inside the open drawer.
      if (e.key === "Tab" && drawer) {
        const nodes = Array.from(
          drawer.querySelectorAll<HTMLElement>(FOCUSABLE)
        ).filter(el => el.offsetParent !== null);
        if (nodes.length === 0) return;
        const first = nodes[0];
        const last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      menuButton?.focus();
    };
  }, [open]);

  const navSections = visibleNavSections(disabledModules);
  const sections = isAdmin
    ? [
        ...navSections,
        {
          title: "Admin",
          items: [{ href: "/dashboard/admin", label: "Admin", icon: "users" }],
        },
      ]
    : navSections;
  const settingsActive = pathname.startsWith("/dashboard/settings");

  return (
    <>
      {/* Mobile top bar */}
      <header className="glass fixed inset-x-0 top-0 z-40 border-b border-slate-200 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur-lg dark:border-slate-700 dark:bg-slate-900/90 md:hidden">
        <div className="flex h-14 items-center gap-1 pl-4 pr-1">
          <Logo href="/dashboard" variant="full" className="text-lg" />
          <div className="ml-auto flex items-center">
            <button
              className="btn-ghost min-h-11"
              onClick={openCommandPalette}
              aria-label="Search"
            >
              <Icon name="search" className="h-5 w-5" />
            </button>
            <NotificationBell align="right" />
          </div>
        </div>
      </header>

      <div
        className={clsx(
          "fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[2px] transition-opacity duration-200 md:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0"
        )}
        aria-hidden="true"
        onClick={() => setOpen(false)}
      />

      <aside
        id="app-sidebar"
        ref={drawerRef}
        role={open ? "dialog" : undefined}
        aria-modal={open ? true : undefined}
        aria-label={open ? "Navigation menu" : "Sidebar"}
        className={clsx(
          "glass fixed inset-y-0 left-0 z-50 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] duration-200 ease-out dark:border-slate-700 dark:bg-slate-900",
          "md:sticky md:top-0 md:z-30 md:shrink-0 md:max-w-none md:translate-x-0 md:pb-0 md:pt-0 md:visible md:transition-[width]",
          rail ? "md:w-[4.5rem]" : "md:w-64",
          // Visible immediately on open (so focus can move in); hidden only after the slide-out.
          open
            ? "visible translate-x-0 transition-transform"
            : "invisible -translate-x-full transition-[transform,visibility]"
        )}
      >
        <div
          className={clsx(
            "flex items-center gap-1 px-4 pb-2 pt-4",
            rail && "md:flex-col md:px-2"
          )}
        >
          <div className={clsx("min-w-0 flex-1", rail && "md:hidden")}>
            <Logo href="/dashboard" variant="full" className="text-xl" />
          </div>
          {rail && (
            <div className="hidden md:block">
              <Logo href="/dashboard" variant="mark" className="h-9 w-9" />
            </div>
          )}
          <div className="hidden md:block">
            <NotificationBell align="left" />
          </div>
          <button
            type="button"
            onClick={() => setRailPref(rail ? "full" : "rail")}
            className="btn-icon hidden md:inline-flex"
            aria-label={rail ? "Expand sidebar" : "Collapse sidebar"}
            title={`${rail ? "Expand" : "Collapse"} sidebar ( [ )`}
          >
            <Icon name="panelLeft" className="h-5 w-5" />
          </button>
          <button
            type="button"
            data-drawer-close
            onClick={() => setOpen(false)}
            className="btn-icon md:hidden"
            aria-label="Close menu"
          >
            <Icon name="x" className="h-5 w-5" />
          </button>
        </div>

        <div className={clsx("px-3 pb-2", rail && "md:px-2")}>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              openCommandPalette();
            }}
            aria-label="Search"
            className={clsx(
              "flex min-h-[40px] w-full items-center gap-2 rounded-lg bg-slate-100 px-3 text-sm text-slate-500 ring-1 ring-inset ring-transparent transition hover:bg-slate-200/70 hover:ring-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:hover:bg-slate-700/70 dark:hover:ring-slate-700",
              rail && "md:justify-center md:px-0"
            )}
          >
            <Icon name="search" className="h-4 w-4 shrink-0" />
            <span className={clsx("flex-1 text-left", rail && "md:hidden")}>
              Search…
            </span>
            <kbd
              className={clsx(
                "hidden rounded bg-white px-1.5 font-sans text-xs text-slate-500 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700",
                !rail && "md:inline"
              )}
            >
              {isMac ? "⌘K" : "Ctrl K"}
            </kbd>
          </button>
        </div>

        <nav
          className={clsx(
            "flex-1 overflow-y-auto overscroll-contain px-3 pb-3",
            rail && "md:px-3"
          )}
          aria-label="Main navigation"
        >
          <SidebarNav sections={sections} pathname={pathname} rail={rail} />
        </nav>

        <div
          className={clsx(
            "border-t border-slate-200 p-3 dark:border-slate-700",
            rail && "md:p-2"
          )}
        >
          <UserMenu
            name={name}
            email={email}
            rail={rail}
            settingsActive={settingsActive}
          />
        </div>
      </aside>

      <MobileTabBar
        disabled={disabledModules}
        tabs={mobileTabs(disabledModules)}
        pathname={pathname}
        menuOpen={open}
        onMenu={() => setOpen(true)}
        menuButtonRef={menuButtonRef}
      />
    </>
  );
}
