"use client";

import Link from "next/link";
import clsx from "clsx";
import { formatDate } from "@/lib/date";
import {
  INTERACTION_TYPE_LABELS,
  formatActivityDate,
  parseTopics,
} from "@/lib/networking";
import Icon from "@/components/Icon";
import ActionForm from "@/components/ActionForm";
import EmptyState from "@/components/EmptyState";
import SubmitIconButton from "@/components/SubmitIconButton";
import type { ActivityItem } from "@/lib/queries/networking";
import { deleteInteraction } from "../actions";
import { TYPE_ICONS } from "./LogComposer";
import { useQuickLog } from "./QuickLog";

export type DoneFollowUp = {
  id: string;
  note: string;
  completedAt: Date;
};

type Entry =
  | { kind: "log"; date: Date; item: ActivityItem }
  | { kind: "done"; date: Date; followUp: DoneFollowUp };

function monthKey(d: Date) {
  return d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

export default function Timeline({
  items,
  doneFollowUps = [],
  showPerson = false,
  groupByMonth = false,
  empty = "No logs yet.",
  relationships = {},
}: {
  items: ActivityItem[];
  doneFollowUps?: DoneFollowUp[];
  showPerson?: boolean;
  groupByMonth?: boolean;
  empty?: string;
  /** contactId → relationship, for the edit dialog. */
  relationships?: Record<string, string | null>;
}) {
  const { editLog } = useQuickLog();
  const entries: Entry[] = [
    ...items.map(item => ({
      kind: "log" as const,
      date: new Date(item.date),
      item,
    })),
    ...doneFollowUps.map(followUp => ({
      kind: "done" as const,
      date: new Date(followUp.completedAt),
      followUp,
    })),
  ].sort((a, b) => b.date.getTime() - a.date.getTime());

  if (entries.length === 0) {
    return (
      <EmptyState
        variant="inline"
        headingLevel="h3"
        icon="users"
        title={empty}
      />
    );
  }

  const months = entries.map(e => monthKey(e.date));
  return (
    <ol className="relative">
      {entries.map((entry, index) => {
        const month = months[index];
        const showMonth =
          groupByMonth && (index === 0 || months[index - 1] !== month);
        const isLast = index === entries.length - 1;

        if (entry.kind === "done") {
          return (
            <li key={`done-${entry.followUp.id}`}>
              {showMonth && <MonthHeading label={month} />}
              <div className="relative flex gap-3 pb-4">
                <Rail isLast={isLast} />
                <span className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300">
                  <Icon name="check" className="h-4 w-4" />
                </span>
                <div className="min-w-0 pt-1 text-sm">
                  <p className="text-slate-700 dark:text-slate-200">
                    <span className="font-medium">Follow-up done:</span>{" "}
                    {entry.followUp.note}
                  </p>
                  <p className="text-xs text-muted">
                    {formatActivityDate(entry.date)}
                  </p>
                </div>
              </div>
            </li>
          );
        }

        const it = entry.item;
        const topics = parseTopics(it.topics);
        const typeLabel = INTERACTION_TYPE_LABELS[it.type] ?? it.type;
        return (
          <li key={it.id}>
            {showMonth && <MonthHeading label={month} />}
            <div className="group relative flex gap-3 pb-4">
              <Rail isLast={isLast} />
              <span
                className={clsx(
                  "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full",
                  it.type === "call"
                    ? "bg-brand-100 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                )}
                title={typeLabel}
              >
                <Icon
                  name={TYPE_ICONS[it.type] ?? "users"}
                  className="h-4 w-4"
                />
              </span>
              <div className="min-w-0 flex-1 pt-1 text-sm">
                <p className="flex flex-wrap items-baseline gap-x-1.5">
                  {showPerson && (
                    <Link
                      href={`/dashboard/networking/${it.contactId}`}
                      className="font-semibold text-slate-800 hover:underline dark:text-slate-100"
                    >
                      {it.contactName}
                    </Link>
                  )}
                  <span
                    className={
                      showPerson
                        ? "text-muted"
                        : "font-medium text-slate-800 dark:text-slate-100"
                    }
                  >
                    {showPerson ? `· ${typeLabel.toLowerCase()}` : typeLabel}
                  </span>
                </p>
                <p className="text-xs text-muted">
                  {formatActivityDate(it.date)}
                </p>
                {it.summary && (
                  <p className="mt-0.5 whitespace-pre-line text-slate-700 dark:text-slate-200">
                    {it.summary}
                  </p>
                )}
                {topics.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {topics.map(topic => (
                      <span key={topic} className="badge-muted">
                        {topic}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="-my-1 flex shrink-0 items-start opacity-100 transition [@media(hover:hover)]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                <button
                  type="button"
                  className="btn-icon h-9 w-9"
                  aria-label={`Edit ${typeLabel.toLowerCase()} log with ${it.contactName} on ${formatDate(it.date)}`}
                  onClick={() =>
                    editLog(
                      {
                        id: it.contactId,
                        name: it.contactName,
                        relationship: relationships[it.contactId] ?? null,
                      },
                      {
                        id: it.id,
                        contactId: it.contactId,
                        type: it.type,
                        date: new Date(it.date),
                        summary: it.summary,
                        topics: it.topics,
                      }
                    )
                  }
                >
                  <Icon name="pencil" className="h-4 w-4" />
                </button>
                <ActionForm
                  action={deleteInteraction}
                  confirm={{
                    title: `Delete this ${typeLabel.toLowerCase()} log?`,
                    message: `${it.contactName} · ${formatDate(it.date)}. This can't be undone.`,
                  }}
                  successMessage="Log deleted"
                >
                  <input type="hidden" name="id" value={it.id} />
                  <input type="hidden" name="contactId" value={it.contactId} />
                  <SubmitIconButton
                    className="btn-icon-danger h-9 w-9"
                    icon={<Icon name="trash" className="h-4 w-4" />}
                    aria-label={`Delete ${typeLabel.toLowerCase()} log with ${it.contactName} on ${formatDate(it.date)}`}
                  />
                </ActionForm>
              </div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function MonthHeading({ label }: { label: string }) {
  return <h3 className="eyebrow mb-3 mt-2 first:mt-0">{label}</h3>;
}

/** The vertical line joining timeline dots. */
function Rail({ isLast }: { isLast: boolean }) {
  if (isLast) return null;
  return (
    <span
      aria-hidden="true"
      className="absolute bottom-0 left-4 top-8 w-px -translate-x-1/2 bg-slate-200 dark:bg-slate-700"
    />
  );
}
