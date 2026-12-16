import { describe, expect, it } from "vitest";
import {
  THEMES,
  THEME_BOOT_SCRIPT,
  THEME_IDS,
  contrastRatio,
  hexToChannels,
  resolvePalette,
  themeTokenCss,
} from "@/lib/themes";

const AA = 4.5;

describe("theme tokens", () => {
  it("converts hex to rgb channels", () => {
    expect(hexToChannels("#4f46e5")).toBe("79 70 229");
  });

  it("emits Classic as the :root default and every theme selector", () => {
    const css = themeTokenCss();
    expect(css).toContain(':root,[data-theme="classic"]');
    for (const id of THEME_IDS) expect(css).toContain(`[data-theme="${id}"]`);
    expect(css).toContain("--brand-600:79 70 229");
  });

  it("boot script knows every theme id", () => {
    for (const id of THEME_IDS) expect(THEME_BOOT_SCRIPT).toContain(id);
  });
});

describe.each(THEMES.map(t => [t.label, t] as const))(
  "%s contrast (WCAG AA)",
  (_label, theme) => {
    const light = resolvePalette(theme, false);
    const dark = resolvePalette(theme, true);

    it("light: body and muted text on surfaces", () => {
      expect(contrastRatio(light.slate[800], light.slate[50])).toBeGreaterThan(
        AA
      );
      expect(contrastRatio(light.slate[500], light.white)).toBeGreaterThan(AA);
      expect(contrastRatio(light.slate[500], light.slate[50])).toBeGreaterThan(
        AA
      );
    });

    it("light: primary buttons and links", () => {
      expect(contrastRatio(light.white, light.brand[600])).toBeGreaterThan(AA);
      expect(contrastRatio(light.brand[700], light.white)).toBeGreaterThan(AA);
      expect(contrastRatio(light.brand[700], light.brand[50])).toBeGreaterThan(
        AA
      );
    });

    it("dark: body and muted text on surfaces", () => {
      expect(contrastRatio(dark.slate[100], dark.slate[900])).toBeGreaterThan(
        AA
      );
      expect(contrastRatio(dark.slate[400], dark.slate[800])).toBeGreaterThan(
        AA
      );
      expect(contrastRatio(dark.slate[400], dark.slate[900])).toBeGreaterThan(
        AA
      );
    });

    it("dark: primary buttons and links", () => {
      expect(contrastRatio(dark.white, dark.brand[600])).toBeGreaterThan(AA);
      expect(contrastRatio(dark.brand[400], dark.slate[800])).toBeGreaterThan(
        AA
      );
      expect(contrastRatio(dark.brand[300], dark.brand[950])).toBeGreaterThan(
        AA
      );
    });
  }
);
