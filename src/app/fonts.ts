import {
  DM_Sans,
  Inter,
  JetBrains_Mono,
  Newsreader,
  Plus_Jakarta_Sans,
  Silkscreen,
  Space_Grotesk,
} from "next/font/google";

// Classic's font is preloaded; the others belong to one theme each and are
// only fetched by the browser once that theme's CSS uses them.

const inter = Inter({ subsets: ["latin"], variable: "--ff-inter" });

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--ff-jakarta",
  preload: false,
});
const grotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--ff-grotesk",
  preload: false,
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--ff-mono",
  preload: false,
});
const pixel = Silkscreen({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--ff-pixel",
  preload: false,
});
// Japandi: Latin-only faces (Japanese Google fonts break Turbopack's font loader).
const serif = Newsreader({
  subsets: ["latin"],
  variable: "--ff-serif",
  preload: false,
});
const dmSans = DM_Sans({
  subsets: ["latin"],
  variable: "--ff-dmsans",
  preload: false,
});

export const fontVariables = [
  inter,
  jakarta,
  grotesk,
  mono,
  pixel,
  serif,
  dmSans,
].map(f => f.variable);
