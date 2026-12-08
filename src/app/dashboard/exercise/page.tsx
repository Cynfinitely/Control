import { requireModule } from "@/lib/session";
import { toDateInputValue } from "@/lib/date";
import PageHeader from "@/components/PageHeader";
import TabNav from "@/components/TabNav";
import OverviewTab from "./tabs/OverviewTab";
import HistoryTab from "./tabs/HistoryTab";
import BodyTab from "./tabs/BodyTab";
import ProgressTab from "./tabs/ProgressTab";

export const metadata = { title: "Exercise" };

const TABS = [
  { id: "overview", label: "Overview", href: "/dashboard/exercise" },
  { id: "history", label: "History", href: "/dashboard/exercise?tab=history" },
  {
    id: "progress",
    label: "Progress",
    href: "/dashboard/exercise?tab=progress",
  },
  { id: "body", label: "Body", href: "/dashboard/exercise?tab=body" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function first(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function ExercisePage(props: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const searchParams = await props.searchParams;
  const user = await requireModule("exercise");
  const todayValue = toDateInputValue(new Date());
  const requested = first(searchParams.tab);
  const tab: TabId = TABS.some(t => t.id === requested)
    ? (requested as TabId)
    : "overview";

  return (
    <div>
      <PageHeader
        help="exercise"
        title="Exercise"
        description="Log training, track progress and keep an eye on your body metrics."
      />
      <TabNav
        aria-label="Exercise sections"
        items={TABS}
        active={tab}
        variant="underline"
      />

      {tab === "overview" && (
        <OverviewTab userId={user.id} todayValue={todayValue} />
      )}
      {tab === "history" && (
        <HistoryTab
          userId={user.id}
          type={first(searchParams.type)}
          page={first(searchParams.page)}
        />
      )}
      {tab === "progress" && (
        <ProgressTab
          userId={user.id}
          range={first(searchParams.range)}
          exercise={first(searchParams.ex)}
        />
      )}
      {tab === "body" && (
        <BodyTab
          userId={user.id}
          todayValue={todayValue}
          range={first(searchParams.range)}
          site={first(searchParams.site)}
        />
      )}
    </div>
  );
}
