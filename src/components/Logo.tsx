import Link from "next/link";
import clsx from "clsx";

type LogoProps = {
  className?: string;
  href?: string;
  onClick?: () => void;
  /**
   * "mark": the symbol alone; size it with h-/w- classes.
   * "full": symbol + wordmark; size it with a text- class.
   */
  variant?: "full" | "mark";
};

/**
 * The Control mark: an open "C" dial with a check, inside crosshair ticks.
 * Drawn with currentColor so it takes the active theme's brand colour.
 * Keep in sync with public/icon.svg.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path
        d="M16 2.5v2.6M16 26.9v2.6M2.5 16h2.6M26.9 16h2.6"
        strokeWidth="2"
        opacity="0.55"
      />
      <path d="M21.8 9.1a9 9 0 1 0 0 13.8" strokeWidth="2.8" />
      <path d="M11.2 16.3l3.3 3.3 6-6" strokeWidth="2.8" />
    </svg>
  );
}

export default function Logo({
  className,
  href,
  onClick,
  variant = "full",
}: LogoProps) {
  const content =
    variant === "mark" ? (
      <LogoMark
        className={clsx(
          "h-9 w-9 text-brand-600 dark:text-brand-400",
          className
        )}
      />
    ) : (
      <span
        className={clsx(
          "inline-flex items-center gap-[0.35em] text-2xl font-semibold text-slate-900 dark:text-slate-50",
          className
        )}
      >
        <LogoMark className="h-[1.3em] w-[1.3em] shrink-0 text-brand-600 dark:text-brand-400" />
        <span className="logo-word whitespace-nowrap font-display leading-none tracking-tight">
          Control
        </span>
      </span>
    );

  if (href) {
    return (
      <Link
        href={href}
        onClick={onClick}
        className="inline-flex rounded-md"
        aria-label="Control home"
      >
        {content}
      </Link>
    );
  }

  return (
    <span role="img" aria-label="Control" className="inline-flex">
      {content}
    </span>
  );
}
