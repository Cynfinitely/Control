import clsx from "clsx";
import {
  STATUS_LABELS,
  contactStatus,
  rhythmProgress,
  statusDetail,
  type ContactStatus,
  type RhythmInput,
} from "@/lib/networking-rhythm";

const PILL: Record<ContactStatus, string> = {
  drifting: "badge-warning",
  never: "badge-muted",
  "due-soon": "badge-brand",
  "on-track": "badge-success",
  snoozed: "badge-muted",
  untracked: "badge-muted",
};

const BAR: Record<ContactStatus, string> = {
  drifting: "bg-amber-500",
  never: "bg-slate-300 dark:bg-slate-600",
  "due-soon": "bg-brand-500",
  "on-track": "bg-green-500",
  snoozed: "bg-slate-300 dark:bg-slate-600",
  untracked: "bg-slate-300 dark:bg-slate-600",
};

/** Status as words: the pill text never relies on colour alone. */
export function StatusPill({
  status,
  label,
  className,
}: {
  status: ContactStatus;
  label?: string;
  className?: string;
}) {
  return (
    <span className={clsx(PILL[status], "whitespace-nowrap", className)}>
      {label ?? STATUS_LABELS[status]}
    </span>
  );
}

/**
 * How far through their rhythm someone is: a slim bar plus a pill like
 * "3 days overdue". `compact` hides the bar (for dense rows on phones).
 */
export default function HealthMeter({
  contact,
  now,
  compact = false,
  className,
}: {
  contact: RhythmInput;
  now: Date;
  compact?: boolean;
  className?: string;
}) {
  const status = contactStatus(contact, now);
  const progress = rhythmProgress(contact, now);
  const detail = statusDetail(contact, now);
  const showBar = !compact && progress !== null && status !== "snoozed";

  return (
    <div className={clsx("flex min-w-0 flex-col items-end gap-1", className)}>
      <StatusPill
        status={status}
        label={status === "on-track" ? STATUS_LABELS[status] : detail}
      />
      {showBar && (
        <div
          className="progress-track h-1 w-24 overflow-hidden rounded-full"
          aria-hidden="true"
          title={detail}
        >
          <div
            className={clsx("h-full rounded-full", BAR[status])}
            style={{ width: `${Math.round(Math.min(1, progress) * 100)}%` }}
          />
        </div>
      )}
    </div>
  );
}
