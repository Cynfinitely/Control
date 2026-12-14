import TabNav from "@/components/TabNav";

const NETWORKING_TABS = [
  { id: "today", label: "Today", href: "/dashboard/networking" },
  { id: "people", label: "People", href: "/dashboard/networking?tab=people" },
  {
    id: "insights",
    label: "Insights",
    href: "/dashboard/networking?tab=insights",
  },
] as const;

export type NetworkingTabId = (typeof NETWORKING_TABS)[number]["id"];

/** Unknown and legacy values ("log") open Today. */
export function parseNetworkingTab(value: string | undefined): NetworkingTabId {
  if (value === "people" || value === "insights") return value;
  return "today";
}

export default function NetworkingTabs({
  active,
  todayCount,
  peopleCount,
}: {
  active: NetworkingTabId;
  /** Follow-ups due plus people to reach out to. */
  todayCount: number;
  peopleCount: number;
}) {
  return (
    <TabNav
      aria-label="Networking sections"
      active={active}
      variant="underline"
      items={NETWORKING_TABS.map(t => ({
        ...t,
        count:
          t.id === "today"
            ? todayCount || undefined
            : t.id === "people"
              ? peopleCount || undefined
              : undefined,
      }))}
    />
  );
}
