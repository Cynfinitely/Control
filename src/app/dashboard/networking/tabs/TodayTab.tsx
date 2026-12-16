import Link from "next/link";
import Icon from "@/components/Icon";
import EmptyState from "@/components/EmptyState";
import type { TodayData } from "@/lib/queries/networking-today";
import { daysUntilDue, plural } from "@/lib/networking-rhythm";
import QueueCard from "../today/QueueCard";
import ComingUpList from "../today/ComingUpList";
import Timeline from "../ui/Timeline";
import { AddPersonButton, LogButton } from "../ui/QuickLog";

/** Show this many reach-out suggestions before "Show all". */
const REACH_OUT_LIMIT = 6;

function Summary({
  items,
}: {
  items: { label: string; value: number; tone?: "warn" | "default" }[];
}) {
  return (
    <dl className="mb-6 grid grid-cols-2 gap-3 @2xl:grid-cols-4">
      {items.map(item => (
        <div key={item.label} className="card px-4 py-3">
          <dt className="text-xs text-muted">{item.label}</dt>
          <dd
            className={
              item.tone === "warn" && item.value > 0
                ? "text-2xl font-semibold tabular-nums text-amber-700 dark:text-amber-400"
                : "text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100"
            }
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function SectionHeading({
  id,
  title,
  count,
  hint,
}: {
  id: string;
  title: string;
  count?: number;
  hint?: string;
}) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      <h2 id={id} className="section-title">
        {title}
        {count !== undefined && count > 0 && (
          <span className="ml-2 align-middle text-sm font-medium text-muted">
            {count}
          </span>
        )}
      </h2>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export default function TodayTab({
  data,
  now,
  showAll,
}: {
  data: TodayData;
  now: Date;
  showAll: boolean;
}) {
  const { queue, recent, loggedThisWeek, people } = data;

  if (people.length === 0) {
    return (
      <EmptyState
        icon="users"
        title="Who do you want to stay close to?"
        description="Add the people who matter, choose how often you'd like to be in touch, and this page tells you who to reach out to each day."
      >
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <AddPersonButton className="btn-primary" />
          <LogButton label="Log a chat" />
        </div>
      </EmptyState>
    );
  }

  const reachOut = showAll
    ? queue.reachOut
    : queue.reachOut.slice(0, REACH_OUT_LIMIT);
  const hiddenCount = queue.reachOut.length - reachOut.length;
  const allClear =
    queue.followUpsDue.length === 0 && queue.reachOut.length === 0;

  // The next person due, for the all-clear message.
  const next = people
    .map(p => ({ p, until: daysUntilDue(p, now) }))
    .filter(
      (x): x is { p: (typeof people)[number]; until: number } =>
        x.until !== null && x.until > 0
    )
    .sort((a, b) => a.until - b.until)[0];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <Summary
          items={[
            {
              label: "Follow-ups due",
              value: queue.counts.followUpsDue,
              tone: "warn",
            },
            { label: "Drifting", value: queue.counts.drifting, tone: "warn" },
            {
              label: "Birthdays this week",
              value: queue.counts.birthdaysThisWeek,
            },
            { label: "Logged this week", value: loggedThisWeek },
          ]}
        />

        {allClear && (
          <div className="card mb-6 flex items-center gap-4">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300">
              <Icon name="check" className="h-6 w-6" />
            </span>
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                You&apos;re all caught up
              </p>
              <p className="text-sm text-muted">
                {next
                  ? `Next up: ${next.p.name}, in ${plural(next.until, "day")}.`
                  : "Nobody is waiting on you right now."}
              </p>
            </div>
          </div>
        )}

        {queue.followUpsDue.length > 0 && (
          <section aria-labelledby="nw-followups" className="mb-6">
            <SectionHeading
              id="nw-followups"
              title="Follow-ups"
              count={queue.followUpsDue.length}
              hint="Promises and next steps"
            />
            <ul className="card-flush divide-y divide-slate-100 overflow-visible dark:divide-slate-700">
              {queue.followUpsDue.map(item => (
                <QueueCard key={`f-${item.id}`} kind="followup" item={item} />
              ))}
            </ul>
          </section>
        )}

        {queue.reachOut.length > 0 && (
          <section aria-labelledby="nw-reach" className="mb-6">
            <SectionHeading
              id="nw-reach"
              title="Reach out"
              count={queue.reachOut.length}
              hint="Past their rhythm, longest first"
            />
            <ul className="card-flush divide-y divide-slate-100 overflow-visible dark:divide-slate-700">
              {reachOut.map(item => (
                <QueueCard
                  key={`r-${item.contact.id}`}
                  kind="reach"
                  item={item}
                />
              ))}
            </ul>
            {hiddenCount > 0 && (
              <Link
                href="/dashboard/networking?all=1"
                className="link mt-2 inline-block text-sm"
                scroll={false}
              >
                Show {hiddenCount} more
              </Link>
            )}
          </section>
        )}
      </div>

      <aside className="min-w-0 space-y-6">
        <section aria-labelledby="nw-coming">
          <h2 id="nw-coming" className="section-title mb-2">
            Coming up
          </h2>
          {queue.comingUp.length > 0 ? (
            <div className="card-flush">
              <ComingUpList items={queue.comingUp} />
            </div>
          ) : (
            <p className="card text-sm text-muted">
              No birthdays, follow-ups or check-ins in the next two weeks.
            </p>
          )}
        </section>

        <section aria-labelledby="nw-recent">
          <div className="mb-2 flex items-baseline justify-between">
            <h2 id="nw-recent" className="section-title">
              Recent
            </h2>
            <Link
              href="/dashboard/networking?tab=insights"
              className="link text-xs"
            >
              All activity
            </Link>
          </div>
          <div className="card">
            <Timeline
              items={recent}
              showPerson
              empty="Nothing logged yet."
              relationships={Object.fromEntries(
                people.map(p => [p.id, p.relationship])
              )}
            />
          </div>
        </section>
      </aside>
    </div>
  );
}
