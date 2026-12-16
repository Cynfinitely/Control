import type { Config } from "tailwindcss";
import containerQueries from "@tailwindcss/container-queries";
import { SHADES } from "./src/lib/themes";

/** A Tailwind colour ramp backed by the theme's CSS variables (see src/lib/themes.ts). */
function themedRamp(name: string) {
  return Object.fromEntries(
    SHADES.map(s => [s, `rgb(var(--${name}-${s}) / <alpha-value>)`])
  );
}

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  future: {
    // Hover styles only on devices that can hover, so hover-revealed
    // controls stay visible on touch screens.
    hoverOnlyWhenSupported: true,
  },
  theme: {
    extend: {
      colors: {
        slate: themedRamp("slate"),
        brand: themedRamp("brand"),
        white: "rgb(var(--white) / <alpha-value>)",
      },
      fontFamily: {
        sans: [
          "var(--font-body)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
          "Apple Color Emoji",
          "Segoe UI Emoji",
        ],
        display: [
          "var(--font-display)",
          "var(--font-body)",
          "ui-sans-serif",
          "system-ui",
          "sans-serif",
        ],
      },
      borderRadius: {
        sm: "var(--radius-sm)",
        DEFAULT: "var(--radius)",
        md: "var(--radius-md)",
        lg: "var(--radius-lg)",
        xl: "var(--radius-xl)",
        "2xl": "var(--radius-2xl)",
      },
    },
  },
  plugins: [containerQueries],
};

export default config;
