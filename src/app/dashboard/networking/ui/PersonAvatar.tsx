import clsx from "clsx";
import { avatarSlot, initials } from "@/lib/networking-person";

// Soft, readable pairs in light and dark mode. Colour is decoration only.
const PALETTE = [
  "bg-sky-100 text-sky-800 dark:bg-sky-900/60 dark:text-sky-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-900/60 dark:text-violet-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200",
  "bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200",
  "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200",
  "bg-orange-100 text-orange-800 dark:bg-orange-900/60 dark:text-orange-200",
];

const SIZES = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-16 w-16 text-xl",
} as const;

export default function PersonAvatar({
  id,
  name,
  size = "md",
  pinned = false,
  className,
}: {
  id: string;
  name: string;
  size?: keyof typeof SIZES;
  pinned?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={clsx(
        "relative inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold",
        SIZES[size],
        PALETTE[avatarSlot(id, PALETTE.length)],
        className
      )}
    >
      {initials(name)}
      {pinned && (
        <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white bg-brand-500 dark:border-slate-800" />
      )}
    </span>
  );
}
