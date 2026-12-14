import Link from "next/link";
import { notFound } from "next/navigation";
import { requireModule } from "@/lib/session";
import { formatDate } from "@/lib/date";
import { isPersonalRelationship, relationshipLabel } from "@/lib/contacts";
import { parseTopics } from "@/lib/networking";
import {
  STATUS_LABELS,
  birthdayLabel,
  contactStatus,
  nextBirthday,
  shortDay,
  statusDetail,
} from "@/lib/networking-rhythm";
import Breadcrumb from "@/components/Breadcrumb";
import PageHelp from "@/components/PageHelp";
import {
  getComposerContacts,
  getSuggestedTopics,
} from "@/lib/queries/networking";
import { getPersonDetail } from "@/lib/queries/networking-today";
import QuickLogProvider from "../ui/QuickLog";
import Timeline from "../ui/Timeline";
import PersonHeader from "./PersonHeader";
import FollowUpPanel from "./FollowUpPanel";
import RhythmCard from "./RhythmCard";

export const metadata = { title: "Person" };

function Fact({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-800 dark:text-slate-100">
        {children}
      </dd>
    </div>
  );
}

export default async function ContactDetail(props: {
  params: Promise<{ id: string }>;
}) {
  const params = await props.params;
  const user = await requireModule("networking");
  const [detail, contacts, suggestedTopics] = await Promise.all([
    getPersonDetail(user.id, params.id),
    getComposerContacts(user.id),
    getSuggestedTopics(user.id),
  ]);
  if (!detail) notFound();

  const { contact, activity, followUps, applications, stats } = detail;
  const now = new Date();
  const lastTouch = activity[0]?.date ?? null;
  const rhythmInput = {
    lastTouch,
    touchCadenceDays: contact.touchCadenceDays,
    snoozedUntil: contact.snoozedUntil,
  };
  const status = contactStatus(rhythmInput, now);
  const statusText =
    status === "on-track" || status === "due-soon"
      ? `${STATUS_LABELS[status]} · ${statusDetail(rhythmInput, now).toLowerCase()}`
      : statusDetail(rhythmInput, now);
  const relLabel = relationshipLabel(contact.relationship);
  const subtitle = (
    isPersonalRelationship(contact.relationship)
      ? [relLabel]
      : [contact.role, contact.org, relLabel]
  )
    .filter(Boolean)
    .join(" · ");
  const birthday = nextBirthday(contact.birthday, now);
  const tags = parseTopics(contact.tags);
  const openFollowUps = followUps.filter(f => !f.done);
  const doneFollowUps = followUps
    .filter(f => f.done)
    .map(f => ({
      id: f.id,
      note: f.note,
      completedAt: f.completedAt ?? f.createdAt,
    }));

  return (
    <QuickLogProvider contacts={contacts} suggestedTopics={suggestedTopics}>
      <div className="flex items-start justify-between gap-2">
        <Breadcrumb
          items={[
            { label: "Networking", href: "/dashboard/networking" },
            { label: "People", href: "/dashboard/networking?tab=people" },
            { label: contact.name },
          ]}
        />
        <PageHelp topic="networking:person" />
      </div>

      <PersonHeader
        person={contact}
        subtitle={subtitle || null}
        status={status}
        statusText={statusText}
        pinned={contact.pinned}
        snoozedUntil={contact.snoozedUntil}
        nowIso={now.toISOString()}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section
          aria-labelledby="history-heading"
          className="card order-last min-w-0 lg:order-none"
        >
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 id="history-heading" className="section-title">
              History
            </h2>
            <p className="text-xs text-muted">
              {stats.touches === 0
                ? "Nothing logged yet"
                : `${stats.touches} ${stats.touches === 1 ? "log" : "logs"}`}
            </p>
          </div>
          <Timeline
            items={activity}
            doneFollowUps={doneFollowUps}
            groupByMonth
            empty={`Log your first chat with ${contact.name} to start their history.`}
            relationships={{ [contact.id]: contact.relationship }}
          />
        </section>

        <aside className="min-w-0 space-y-6">
          <FollowUpPanel
            contactId={contact.id}
            contactName={contact.name}
            followUps={openFollowUps}
            nowIso={now.toISOString()}
          />

          <RhythmCard contactId={contact.id} cadence={contact.touchCadenceDays}>
            <dl className="mt-4 grid grid-cols-3 gap-2 border-t border-slate-100 pt-4 text-center dark:border-slate-700">
              <div>
                <dt className="text-xs text-muted">Logs</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {stats.touches}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Typical gap</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {stats.averageGapDays === null
                    ? "—"
                    : `${stats.averageGapDays}d`}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Last</dt>
                <dd className="text-sm font-semibold leading-7">
                  {lastTouch ? shortDay(lastTouch, now) : "—"}
                </dd>
              </div>
            </dl>
          </RhythmCard>

          <section aria-labelledby="about-heading" className="card">
            <h2 id="about-heading" className="section-title mb-3">
              About
            </h2>
            <dl className="space-y-3">
              {birthday && contact.birthday && (
                <Fact label="Birthday">
                  {contact.birthday.toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "long",
                    timeZone: "UTC",
                  })}
                  <span className="text-muted">
                    {" "}
                    · {birthdayLabel(birthday)}
                  </span>
                </Fact>
              )}
              {contact.howWeMet && (
                <Fact label="How you met">{contact.howWeMet}</Fact>
              )}
              <Fact label="Known since">
                {formatDate(stats.firstTouch ?? contact.createdAt)}
              </Fact>
              {contact.email && (
                <Fact label="Email">
                  <a href={`mailto:${contact.email}`} className="link">
                    {contact.email}
                  </a>
                </Fact>
              )}
              {contact.phone && (
                <Fact label="Phone">
                  <a href={`tel:${contact.phone}`} className="link">
                    {contact.phone}
                  </a>
                </Fact>
              )}
              {tags.length > 0 && (
                <Fact label="Tags">
                  <span className="flex flex-wrap gap-1">
                    {tags.map(t => (
                      <span key={t} className="badge-muted">
                        {t}
                      </span>
                    ))}
                  </span>
                </Fact>
              )}
              {contact.notes && (
                <Fact label="Notes">
                  <span className="whitespace-pre-line">{contact.notes}</span>
                </Fact>
              )}
            </dl>
            {!contact.howWeMet && !contact.birthday && !contact.notes && (
              <p className="mt-3 text-xs text-muted">
                Tip: add a birthday, how you met and a few notes with Edit, so
                you have context before every chat.
              </p>
            )}
          </section>

          {stats.topTopics.length > 0 && (
            <section aria-labelledby="topics-heading" className="card">
              <h2 id="topics-heading" className="section-title mb-3">
                You talk about
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {stats.topTopics.map(t => (
                  <span key={t.topic} className="badge-brand">
                    {t.topic}
                    <span className="tabular-nums opacity-70">{t.count}</span>
                  </span>
                ))}
              </div>
            </section>
          )}

          {applications.length > 0 && (
            <section aria-labelledby="apps-heading" className="card">
              <h2 id="apps-heading" className="section-title mb-3">
                Job applications
              </h2>
              <ul className="space-y-2">
                {applications.map(a => (
                  <li
                    key={a.id}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <Link
                      href="/dashboard/career"
                      className="truncate font-medium text-slate-800 hover:underline dark:text-slate-100"
                    >
                      {a.role} · {a.company}
                    </Link>
                    <span className="badge-muted capitalize">{a.stage}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </QuickLogProvider>
  );
}
