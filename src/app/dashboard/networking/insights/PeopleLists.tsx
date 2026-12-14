import Link from "next/link";
import EmptyState from "@/components/EmptyState";
import { relationshipLabel } from "@/lib/contacts";
import { plural } from "@/lib/networking-rhythm";
import type {
  FadingContact,
  OverdueContact,
  PersonCount,
} from "@/lib/networking";
import PersonAvatar from "../ui/PersonAvatar";

function Row({
  id,
  name,
  detail,
  badge,
}: {
  id: string;
  name: string;
  detail?: string | null;
  badge: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-3">
      <PersonAvatar id={id} name={name} size="sm" />
      <div className="min-w-0 flex-1">
        <Link
          href={`/dashboard/networking/${id}`}
          className="block truncate text-sm font-medium text-slate-800 hover:underline dark:text-slate-100"
        >
          {name}
        </Link>
        {detail && <p className="truncate text-xs text-muted">{detail}</p>}
      </div>
      {badge}
    </li>
  );
}

export function MostInTouch({ people }: { people: PersonCount[] }) {
  if (people.length === 0) {
    return (
      <EmptyState
        variant="inline"
        headingLevel="h3"
        icon="users"
        title="No logs in this period"
      />
    );
  }
  return (
    <ul className="space-y-3">
      {people.map(p => (
        <Row
          key={p.id}
          id={p.id}
          name={p.name}
          badge={
            <span className="badge-brand tabular-nums">
              {p.count} {p.count === 1 ? "touch" : "touches"}
            </span>
          }
        />
      ))}
    </ul>
  );
}

export function Fading({ people }: { people: FadingContact[] }) {
  if (people.length === 0) {
    return (
      <EmptyState
        variant="inline"
        headingLevel="h3"
        icon="check"
        title="No one is fading"
        description="People you talk to half as often as last period show up here."
      />
    );
  }
  return (
    <ul className="space-y-3">
      {people.map(p => (
        <Row
          key={p.id}
          id={p.id}
          name={p.name}
          detail={`${p.previous} before → ${p.count} now`}
          badge={
            <span className="badge-warning tabular-nums">
              −{p.previous - p.count}
            </span>
          }
        />
      ))}
    </ul>
  );
}

export function NeedsAttention({ people }: { people: OverdueContact[] }) {
  if (people.length === 0) {
    return (
      <EmptyState
        variant="inline"
        headingLevel="h3"
        icon="check"
        title="Everyone is within their rhythm"
      />
    );
  }
  return (
    <ul className="space-y-3">
      {people.slice(0, 8).map(c => (
        <Row
          key={c.id}
          id={c.id}
          name={c.name}
          detail={relationshipLabel(c.relationship)}
          badge={
            <span className="badge-warning whitespace-nowrap">
              {c.daysOverdue === null
                ? "Not in touch yet"
                : `${plural(c.daysOverdue, "day")} over`}
            </span>
          }
        />
      ))}
      {people.length > 8 && (
        <li>
          <Link href="/dashboard/networking" className="link text-sm">
            See all {people.length} on Today
          </Link>
        </li>
      )}
    </ul>
  );
}
