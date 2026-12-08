import Link from "next/link";
import clsx from "clsx";
import { formatDate } from "@/lib/date";
import {
  activityIcon,
  activityLabel,
  formatWorkoutSummary,
} from "@/lib/exercise/session";
import ActionForm from "@/components/ActionForm";
import Icon from "@/components/Icon";
import SubmitIconButton from "@/components/SubmitIconButton";
import { deleteWorkout } from "./actions";

export type WorkoutRowData = {
  id: string;
  name: string;
  activityType: string;
  walkKind: string | null;
  date: Date;
  durationMin: number | null;
  distanceM: number | null;
  exerciseCount: number;
};

const TYPE_TINT: Record<string, string> = {
  gym: "bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300",
  run: "bg-orange-50 text-orange-600 dark:bg-orange-950/60 dark:text-orange-300",
  walk: "bg-green-50 text-green-600 dark:bg-green-950/60 dark:text-green-300",
  swim: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-300",
  other:
    "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-300",
};

/** One logged workout in a list: icon, name, summary, open + delete. */
export default function WorkoutRow({
  workout: w,
  showDate = true,
}: {
  workout: WorkoutRowData;
  showDate?: boolean;
}) {
  const summary = formatWorkoutSummary(w);
  return (
    <li className="flex items-center gap-3 px-4 py-2 sm:px-5">
      <span
        className={clsx(
          "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
          TYPE_TINT[w.activityType] ?? TYPE_TINT.other
        )}
        aria-hidden="true"
      >
        <Icon name={activityIcon(w.activityType)} className="h-5 w-5" />
      </span>
      <Link
        href={`/dashboard/exercise/${w.id}`}
        className="group min-w-0 flex-1 rounded-md py-1.5"
      >
        <p className="truncate font-medium text-slate-800 group-hover:text-brand-700 dark:text-slate-100 dark:group-hover:text-brand-300">
          {w.name}
        </p>
        <p className="truncate text-xs text-muted">
          <span className="sr-only">{activityLabel(w.activityType)} · </span>
          {showDate && <>{formatDate(w.date)} · </>}
          {summary}
        </p>
      </Link>
      <ActionForm
        action={deleteWorkout}
        confirm={{
          title: `Delete “${w.name}”?`,
          message:
            w.activityType === "gym"
              ? "The session and all its exercises and sets will be removed."
              : "This workout will be removed from your log.",
        }}
      >
        <input type="hidden" name="id" value={w.id} />
        <SubmitIconButton
          className="btn-icon-danger"
          aria-label={`Delete ${w.name}`}
          icon={<Icon name="trash" className="h-4 w-4" />}
        />
      </ActionForm>
    </li>
  );
}
