/**
 * Theme source of truth. Each theme supplies a neutral ramp (exposed to
 * Tailwind as `slate-*`), a brand ramp (`brand-*`) and a surface colour
 * (`white`). Every existing utility class reads these through CSS variables,
 * so switching `data-theme` on <html> re-skins the whole app.
 *
 * Light/dark mode is independent: `.dark` picks the dark-mode classes that
 * components already use. A theme may override its ramps for dark mode.
 */

export const THEME_IDS = ["classic", "aurora", "retro", "japandi"] as const;
export type ThemeId = (typeof THEME_IDS)[number];

export const MODES = ["system", "light", "dark"] as const;
export type Mode = (typeof MODES)[number];

export const SHADES = [
  50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
] as const;
export type Shade = (typeof SHADES)[number];
export type Ramp = Record<Shade, string>;

type Palette = { slate: Ramp; brand: Ramp; white: string };

export type ThemeDef = {
  id: ThemeId;
  label: string;
  description: string;
  light: Palette;
  /** Overrides for dark mode; anything omitted falls back to `light`. */
  dark?: Partial<Palette>;
  /** Browser chrome colour (`<meta name="theme-color">`). */
  chrome: { light: string; dark: string };
};

function ramp(...hex: string[]): Ramp {
  if (hex.length !== SHADES.length) throw new Error("A ramp needs 11 shades");
  return Object.fromEntries(SHADES.map((s, i) => [s, hex[i]])) as Ramp;
}

// prettier-ignore
const SLATE = ramp("#f8fafc", "#f1f5f9", "#e2e8f0", "#cbd5e1", "#94a3b8", "#64748b", "#475569", "#334155", "#1e293b", "#0f172a", "#020617");
// prettier-ignore
const INDIGO = ramp("#eef2ff", "#e0e7ff", "#c7d2fe", "#a5b4fc", "#818cf8", "#6366f1", "#4f46e5", "#4338ca", "#3730a3", "#312e81", "#1e1b4b");

export const THEMES: readonly ThemeDef[] = [
  {
    id: "classic",
    label: "Classic",
    description: "Clean slate and indigo. Calm and familiar.",
    light: { slate: SLATE, brand: INDIGO, white: "#ffffff" },
    chrome: { light: "#ffffff", dark: "#0f172a" },
  },
  {
    id: "aurora",
    label: "Aurora",
    description: "Frosted glass over drifting northern lights.",
    light: {
      // prettier-ignore
      slate: ramp("#f6f7fd", "#eceefa", "#dadff2", "#bcc3e3", "#8d95bd", "#5c6490", "#464d77", "#333a5e", "#1c2142", "#0e1129", "#06081a"),
      // prettier-ignore
      brand: ramp("#f4f0ff", "#ebe3ff", "#d8cbff", "#bca5ff", "#9d78ff", "#8352fb", "#6d35ec", "#5b27cc", "#4b22a5", "#3e2084", "#261252"),
      white: "#ffffff",
    },
    chrome: { light: "#f6f7fd", dark: "#0e1129" },
  },
  {
    id: "retro",
    label: "Retro Arcade",
    description: "Pixel headings, hard shadows and neon on cartridge grey.",
    light: {
      // prettier-ignore
      slate: ramp("#f6f3e4", "#ece7cf", "#dcd5b4", "#c2b98f", "#968e66", "#68613f", "#524e34", "#3f3c28", "#2a2819", "#1b1a10", "#0e0d07"),
      // prettier-ignore
      brand: ramp("#fff0fa", "#ffe0f5", "#ffc2eb", "#ff94da", "#ff5bc3", "#f72fa9", "#c8127f", "#a50f6b", "#870f58", "#6f104a", "#45032b"),
      white: "#fffdf2",
    },
    dark: {
      // prettier-ignore
      slate: ramp("#f3f1ff", "#e6e2fb", "#cdc6f0", "#a9a0d8", "#958bc9", "#6b6299", "#4b4475", "#352f58", "#221d3d", "#130f26", "#0a0716"),
    },
    chrome: { light: "#f6f3e4", dark: "#130f26" },
  },
  {
    id: "japandi",
    label: "Japandi",
    description: "Warm paper, sage ink and quiet serif headings.",
    light: {
      // prettier-ignore
      slate: ramp("#f7f5f1", "#efebe4", "#e2dcd2", "#cbc2b4", "#a39a8d", "#71685d", "#5b544b", "#46413a", "#2e2b27", "#1f1d1a", "#121110"),
      // prettier-ignore
      brand: ramp("#f3f6f2", "#e5ebe3", "#ccd8c9", "#a9bda5", "#87a282", "#658460", "#4e674a", "#41553e", "#364534", "#2d392c", "#161e16"),
      white: "#fdfcf9",
    },
    chrome: { light: "#f7f5f1", dark: "#1f1d1a" },
  },
];

export const DEFAULT_THEME: ThemeId = "classic";

export function isThemeId(value: unknown): value is ThemeId {
  return (THEME_IDS as readonly unknown[]).includes(value);
}

export function isMode(value: unknown): value is Mode {
  return (MODES as readonly unknown[]).includes(value);
}

export function getTheme(id: ThemeId): ThemeDef {
  return THEMES.find(t => t.id === id) ?? THEMES[0];
}

/** The palette a theme uses in the given mode. */
export function resolvePalette(theme: ThemeDef, dark: boolean): Palette {
  if (!dark || !theme.dark) return theme.light;
  return { ...theme.light, ...theme.dark };
}

/** "#4f46e5" -> "79 70 229" (the form Tailwind's <alpha-value> needs). */
export function hexToChannels(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

function paletteVars(p: Partial<Palette>): string {
  const out: string[] = [];
  for (const key of ["slate", "brand"] as const) {
    const r = p[key];
    if (r)
      for (const s of SHADES) out.push(`--${key}-${s}:${hexToChannels(r[s])}`);
  }
  if (p.white) out.push(`--white:${hexToChannels(p.white)}`);
  return out.join(";");
}

/**
 * CSS custom properties for every theme. Classic is the `:root` default, so
 * the page is styled before the theme script runs.
 */
export function themeTokenCss(): string {
  return THEMES.map(t => {
    const base =
      t.id === DEFAULT_THEME
        ? `:root,[data-theme="${t.id}"]`
        : `[data-theme="${t.id}"]`;
    const rules = [`${base}{${paletteVars(t.light)}}`];
    if (t.dark)
      rules.push(`[data-theme="${t.id}"].dark{${paletteVars(t.dark)}}`);
    return rules.join("");
  }).join("");
}

/** Relative luminance per WCAG 2.x. */
function luminance(hex: string): number {
  const [r, g, b] = hexToChannels(hex)
    .split(" ")
    .map(v => {
      const c = Number(v) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Inline script for <head>: applies the stored theme and mode before first
 * paint so there is no flash. Keys must match ThemeProvider.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var d=document.documentElement;var m=localStorage.getItem("control-theme");var t=localStorage.getItem("control-palette");var ids=${JSON.stringify(THEME_IDS)};d.dataset.theme=ids.indexOf(t)>-1?t:"${DEFAULT_THEME}";var dark=m==="dark"||(m!=="light"&&window.matchMedia("(prefers-color-scheme: dark)").matches);d.classList.toggle("dark",dark);}catch(e){}})();`;
