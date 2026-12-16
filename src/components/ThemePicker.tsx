"use client";

import { useId } from "react";
import clsx from "clsx";
import Icon from "@/components/Icon";
import SegmentedControl from "@/components/SegmentedControl";
import { useTheme } from "@/components/ThemeProvider";
import { THEMES, resolvePalette, type Mode, type ThemeDef } from "@/lib/themes";

const MODE_OPTIONS: { value: Mode; label: string; icon: string }[] = [
  { value: "system", label: "System", icon: "monitor" },
  { value: "light", label: "Light", icon: "sun" },
  { value: "dark", label: "Dark", icon: "moon" },
];

/** System / Light / Dark switch. */
export function ModeControl({
  size = "md",
  fill = false,
}: {
  size?: "sm" | "md";
  fill?: boolean;
}) {
  const { mode, setMode } = useTheme();
  return (
    <SegmentedControl
      aria-label="Colour mode"
      size={size}
      fill={fill}
      value={mode}
      onChange={setMode}
      options={MODE_OPTIONS.map(o => ({
        value: o.value,
        label: (
          <>
            <Icon name={o.icon} className="h-4 w-4" />
            {o.label}
          </>
        ),
      }))}
    />
  );
}

/** A miniature of the app drawn in the theme's own colours. */
function ThemePreview({ theme, dark }: { theme: ThemeDef; dark: boolean }) {
  const p = resolvePalette(theme, dark);
  const page = dark ? p.slate[900] : p.slate[50];
  const surface = dark ? p.slate[800] : p.white;
  const line = dark ? p.slate[700] : p.slate[200];
  const ink = dark ? p.slate[200] : p.slate[700];
  const square = theme.id === "retro";
  const r = square ? 1 : theme.id === "classic" ? 3 : 5;
  return (
    <svg
      viewBox="0 0 120 72"
      className="block h-auto w-full"
      aria-hidden="true"
      focusable="false"
    >
      <rect width="120" height="72" fill={page} />
      {theme.id === "aurora" && (
        <>
          <ellipse
            cx="30"
            cy="10"
            rx="40"
            ry="18"
            fill="#2dd4bf"
            opacity={dark ? 0.3 : 0.22}
          />
          <ellipse
            cx="95"
            cy="8"
            rx="36"
            ry="18"
            fill="#8b5cf6"
            opacity={dark ? 0.35 : 0.22}
          />
          <ellipse
            cx="80"
            cy="70"
            rx="40"
            ry="16"
            fill="#ec4899"
            opacity={dark ? 0.2 : 0.14}
          />
        </>
      )}
      <rect
        width="30"
        height="72"
        fill={surface}
        opacity={theme.id === "aurora" ? 0.7 : 1}
      />
      <rect x="30" width="0.6" height="72" fill={line} />
      <rect
        x="5"
        y="6"
        width="8"
        height="8"
        rx={square ? 0 : 4}
        fill={p.brand[dark ? 400 : 600]}
      />
      <rect
        x="5"
        y="20"
        width="20"
        height="5"
        rx={r}
        fill={dark ? p.brand[950] : p.brand[50]}
      />
      <rect x="5" y="29" width="16" height="3" rx="1.5" fill={line} />
      <rect x="5" y="36" width="18" height="3" rx="1.5" fill={line} />
      <rect x="5" y="43" width="14" height="3" rx="1.5" fill={line} />
      <rect x="38" y="8" width="44" height="6" rx={square ? 0 : 2} fill={ink} />
      <rect
        x="38"
        y="20"
        width="74"
        height="44"
        rx={r + 2}
        fill={surface}
        stroke={line}
        strokeWidth={square ? 1.4 : 0.6}
        opacity={theme.id === "aurora" ? 0.75 : 1}
      />
      <rect
        x="45"
        y="28"
        width="30"
        height="4"
        rx="2"
        fill={ink}
        opacity="0.75"
      />
      <rect x="45" y="37" width="58" height="3" rx="1.5" fill={line} />
      <rect x="45" y="44" width="48" height="3" rx="1.5" fill={line} />
      <rect x="45" y="52" width="22" height="7" rx={r} fill={p.brand[600]} />
      <rect
        x="71"
        y="52"
        width="16"
        height="7"
        rx={r}
        fill="none"
        stroke={line}
        strokeWidth="0.8"
      />
    </svg>
  );
}

/** Settings gallery: one preview card per theme, radio semantics. */
export function ThemeGallery() {
  const { theme, setTheme, resolved } = useTheme();
  const name = useId();
  return (
    <fieldset>
      <legend className="label mb-2">Theme</legend>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {THEMES.map(t => {
          const active = t.id === theme;
          return (
            <label
              key={t.id}
              className={clsx(
                "group relative cursor-pointer overflow-hidden rounded-xl border-2 bg-white transition dark:bg-slate-800",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500 has-[:focus-visible]:ring-offset-2 dark:has-[:focus-visible]:ring-offset-slate-900",
                active
                  ? "border-brand-500 dark:border-brand-400"
                  : "border-slate-200 hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600"
              )}
            >
              <input
                type="radio"
                name={name}
                value={t.id}
                checked={active}
                onChange={() => setTheme(t.id)}
                className="sr-only"
              />
              <ThemePreview theme={t} dark={resolved === "dark"} />
              <span className="flex items-start gap-2 p-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.label}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    {t.description}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={clsx(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition",
                    active
                      ? "border-brand-600 bg-brand-600 text-white"
                      : "border-slate-300 dark:border-slate-600"
                  )}
                >
                  {active && <Icon name="check" className="h-3.5 w-3.5" />}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Compact swatch row for menus. */
export function ThemeSwatches() {
  const { theme, setTheme, resolved } = useTheme();
  const name = useId();
  return (
    <fieldset>
      <legend className="sr-only">Theme</legend>
      <div className="grid grid-cols-4 gap-1.5">
        {THEMES.map(t => {
          const p = resolvePalette(t, resolved === "dark");
          const active = t.id === theme;
          return (
            <label
              key={t.id}
              title={t.label}
              className={clsx(
                "relative flex cursor-pointer flex-col items-center gap-1 rounded-lg p-1.5 text-[11px] font-medium transition",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-500",
                active
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700/60"
              )}
            >
              <input
                type="radio"
                name={name}
                value={t.id}
                checked={active}
                onChange={() => setTheme(t.id)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={clsx(
                  "relative h-7 w-7 overflow-hidden rounded-full ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-800",
                  active ? "ring-brand-500" : "ring-transparent"
                )}
                style={{
                  background: `linear-gradient(135deg, ${resolved === "dark" ? p.slate[800] : p.slate[100]} 0 50%, ${p.brand[500]} 50% 100%)`,
                }}
              />
              <span className="max-w-full truncate">
                {t.label.split(" ")[0]}
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
