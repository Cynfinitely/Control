import { requireModule } from "@/lib/session";
import { formatRange } from "@/lib/date";
import {
  buildNetworkingInsights,
  rangeForNetworkingPeriod,
  type NetworkingPeriod,
} from "@/lib/networking";
import PageHeader from "@/components/PageHeader";
import SegmentedControl from "@/components/SegmentedControl";
import {
  getComposerContacts,
  getInsightsSource,
  getSuggestedTopics,
} from "@/lib/queries/networking";
import { getTodayData } from "@/lib/queries/networking-today";
import NetworkingTabs, { parseNetworkingTab } from "./NetworkingTabs";
import InsightsPanel from "./InsightsPanel";
import TodayTab from "./tabs/TodayTab";
import PeopleDirectory from "./people/PeopleDirectory";
import QuickLogProvider, { AddPersonButton, LogButton } from "./ui/QuickLog";

export const metadata = { title: "Networking" };

function parsePeriod(value: string | undefined): NetworkingPeriod {
  if (value === "weekly" || value === "90d") return value;
  return "monthly";
}

export default async function NetworkingPage(props: {
  searchParams: Promise<{
    tab?: string;
    relationship?: string;
    period?: string;
    person?: string;
    all?: string;
  }>;
}) {
  const searchParams = await props.searchParams;
  const user = await requireModule("networking");
  const tab = parseNetworkingTab(searchParams.tab);
  const now = new Date();

  const [contacts, suggestedTopics, today] = await Promise.all([
    getComposerContacts(user.id),
    getSuggestedTopics(user.id),
    getTodayData(user.id, now),
  ]);
  const todayCount =
    today.queue.counts.followUpsDue + today.queue.counts.drifting;

  return (
    <QuickLogProvider
      contacts={contacts}
      suggestedTopics={suggestedTopics}
      initialPersonId={searchParams.person}
    >
      <PageHeader
        help={`networking:${tab}`}
        title="Networking"
        description="Stay close to the people who matter: who to reach out to, what you talked about, what you promised."
        action={
          <>
            <AddPersonButton />
            <LogButton label="Log a chat" variant="primary" />
          </>
        }
      >
        <NetworkingTabs
          active={tab}
          todayCount={todayCount}
          peopleCount={today.people.length}
        />
      </PageHeader>

      {tab === "people" ? (
        <PeopleDirectory
          people={today.people}
          nowIso={now.toISOString()}
          initialRelationship={searchParams.relationship}
        />
      ) : tab === "insights" ? (
        <InsightsTab
          userId={user.id}
          period={parsePeriod(searchParams.period)}
        />
      ) : (
        <TodayTab data={today} now={now} showAll={searchParams.all === "1"} />
      )}
    </QuickLogProvider>
  );
}

async function InsightsTab({
  userId,
  period,
}: {
  userId: string;
  period: NetworkingPeriod;
}) {
  const now = new Date();
  const range = rangeForNetworkingPeriod(period, now);
  const { contacts, interactions } = await getInsightsSource(userId, range);
  const insights = buildNetworkingInsights(contacts, interactions, range, now);
  const contactName = new Map(contacts.map(c => [c.id, c.name]));
  const activity = interactions
    .filter(it => it.date >= range.from && it.date <= range.to)
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .map(it => ({
      id: it.id,
      type: it.type,
      topics: it.topics,
      summary: it.summary,
      date: it.date,
      contactId: it.contactId,
      contactName: contactName.get(it.contactId) ?? "Unknown",
    }));

  const periods: { id: NetworkingPeriod; label: string }[] = [
    { id: "weekly", label: "This week" },
    { id: "monthly", label: "This month" },
    { id: "90d", label: "90 days" },
  ];

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {formatRange(range.from, range.to)}
        </p>
        <SegmentedControl
          aria-label="Insights period"
          value={period}
          options={periods.map(p => ({
            value: p.id,
            label: p.label,
            href: `/dashboard/networking?tab=insights&period=${p.id}`,
          }))}
        />
      </div>
      <InsightsPanel insights={insights} activity={activity} />
    </>
  );
}
