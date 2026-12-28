import type { Metadata, Viewport } from "next";
import clsx from "clsx";
import { THEME_BOOT_SCRIPT, themeTokenCss } from "@/lib/themes";
import { fontVariables } from "./fonts";
import "./globals.css";
import "./themes.css";

export const metadata: Metadata = {
  title: { default: "Control", template: "%s · Control" },
  description: "Your personal life management helper",
  appleWebApp: { capable: true, title: "Control", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon.png", sizes: "48x48", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0f172a" },
  ],
};

const tokenCss = themeTokenCss();

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="classic"
      suppressHydrationWarning
      className={clsx(fontVariables)}
    >
      <head>
        <style
          id="theme-tokens"
          dangerouslySetInnerHTML={{ __html: tokenCss }}
        />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
