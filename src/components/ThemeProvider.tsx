"use client";

import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
} from "react";
import { useIsClient, useLocalStorage } from "@/lib/use-client-store";
import {
  DEFAULT_THEME,
  getTheme,
  isMode,
  isThemeId,
  type Mode,
  type ThemeId,
} from "@/lib/themes";

// Storage keys; THEME_BOOT_SCRIPT in src/lib/themes.ts reads the same ones.
const MODE_KEY = "control-theme";
const THEME_KEY = "control-palette";

type ThemeContextValue = {
  /** Light / dark / follow the OS. */
  mode: Mode;
  setMode: (mode: Mode) => void;
  /** Colour theme (Classic, Aurora, …). */
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
  resolved: "light" | "dark";
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}

function getSystemTheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

function subscribeSystemTheme(onChange: () => void) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function applyTheme(theme: ThemeId, resolved: "light" | "dark") {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle("dark", resolved === "dark");
  const chrome = getTheme(theme).chrome[resolved];
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach(meta => meta.setAttribute("content", chrome));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [storedMode, setMode] = useLocalStorage(MODE_KEY);
  const [storedTheme, setTheme] = useLocalStorage(THEME_KEY);
  const mode: Mode = isMode(storedMode) ? storedMode : "system";
  const theme: ThemeId = isThemeId(storedTheme) ? storedTheme : DEFAULT_THEME;
  const system = useSyncExternalStore(
    subscribeSystemTheme,
    getSystemTheme,
    (): "light" | "dark" => "light"
  );
  const resolved = mode === "system" ? system : mode;
  // The inline <head> script already applied the stored theme; don't touch the
  // document until hydrated, when the stored values are read (avoids a flash).
  const hydrated = useIsClient();

  useEffect(() => {
    if (hydrated) applyTheme(theme, resolved);
  }, [hydrated, theme, resolved]);

  return (
    <ThemeContext.Provider value={{ mode, setMode, theme, setTheme, resolved }}>
      {children}
    </ThemeContext.Provider>
  );
}
