"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import clsx from "clsx";
import { formatDaysAgo } from "@/lib/date";
import {
  RELATIONSHIPS,
  RELATIONSHIP_LABELS,
  isPersonalRelationship,
  relationshipLabel,
} from "@/lib/contacts";
import { INTERACTION_TYPE_LABELS } from "@/lib/networking";
import { STATUS_ORDER, type ContactStatus } from "@/lib/networking-rhythm";
import EmptyState from "@/components/EmptyState";
import Icon from "@/components/Icon";
import type { PersonRow } from "@/lib/queries/networking";
import PersonAvatar from "../ui/PersonAvatar";
import HealthMeter from "../ui/HealthMeter";
import { useQuickLog } from "../ui/QuickLog";

const STATUS_FILTERS: {
  id: string;
  label: string;
  match: (s: ContactStatus) => boolean;
}[] = [
  { id: "all", label: "All", match: () => true },
  {
    id: "attention",
    label: "Needs attention",
    match: s => s === "drifting" || s === "never",
  },
  { id: "due-soon", label: "Due soon", match: s => s === "due-soon" },
  { id: "on-track", label: "On track", match: s => s === "on-track" },
  { id: "snoozed", label: "Snoozed", match: s => s === "snoozed" },
  { id: "untracked", label: "No rhythm", match: s => s === "untracked" },
];

const SORTS = [
  { id: "attention", label: "Needs attention" },
  { id: "recent", label: "Recently in touch" },
  { id: "name", label: "Name A–Z" },
  { id: "most", label: "Most in touch" },
] as const;
type SortId = (typeof SORTS)[number]["id"];

function matchesQuery(p: PersonRow, q: string) {
  return [p.name, p.org, p.role, p.tags, p.notes, p.howWeMet, p.email]
    .filter(Boolean)
    .some(v => v!.toLowerCase().includes(q));
}

function sortPeople(people: PersonRow[], sort: SortId) {
  const list = people.slice();
  const time = (d: Date | null) => (d ? new Date(d).getTime() : 0);
  if (sort === "name") list.sort((a, b) => a.name.localeCompare(b.name));
  else if (sort === "recent")
    list.sort((a, b) => time(b.lastTouch) - time(a.lastTouch));
  else if (sort === "most")
    list.sort(
      (a, b) => b.touchCount - a.touchCount || a.name.localeCompare(b.name)
    );
  else {
    // Server order is already by status; keep pinned people first within it.
    const rank = (s: ContactStatus) => STATUS_ORDER.indexOf(s);
    list.sort(
      (a, b) =>
        rank(a.status) - rank(b.status) || Number(b.pinned) - Number(a.pinned)
    );
  }
  return list;
}

function subtitle(p: PersonRow): string {
  const work = !isPersonalRelationship(p.relationship) && (p.role || p.org);
  if (work) return [p.role, p.org].filter(Boolean).join(" · ");
  return relationshipLabel(p.relationship) ?? "Person";
}

export default function PeopleDirectory({
  people,
  nowIso,
  initialRelationship,
}: {
  people: PersonRow[];
  nowIso: string;
  initialRelationship?: string;
}) {
  const now = useMemo(() => new Date(nowIso), [nowIso]);
  const { openLog, openAddPerson } = useQuickLog();
  const searchId = useId();
  const sortId = useId();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [relationship, setRelationship] = useState(
    RELATIONSHIPS.includes(
      initialRelationship as (typeof RELATIONSHIPS)[number]
    )
      ? initialRelationship!
      : "all"
  );
  const [sort, setSort] = useState<SortId>("attention");

  const byRelationship = useMemo(
    () =>
      relationship === "all"
        ? people
        : people.filter(p => (p.relationship ?? "other") === relationship),
    [people, relationship]
  );
  const searched = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? byRelationship.filter(p => matchesQuery(p, q)) : byRelationship;
  }, [byRelationship, query]);
  const statusFilter =
    STATUS_FILTERS.find(f => f.id === status) ?? STATUS_FILTERS[0];
  const visible = useMemo(
    () =>
      sortPeople(
        searched.filter(p => statusFilter.match(p.status)),
        sort
      ),
    [searched, statusFilter, sort]
  );
  const usedRelationships = RELATIONSHIPS.filter(r =>
    people.some(p => (p.relationship ?? "other") === r)
  );

  const filtersActive =
    query.trim() !== "" || status !== "all" || relationship !== "all";

  return (
    <div>
      <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="relative flex-1">
          <label htmlFor={searchId} className="sr-only">
            Search people
          </label>
          <Icon
            name="search"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
          <input
            id={searchId}
            type="search"
            className="input pl-9"
            placeholder="Search name, company, tags, notes…"
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor={sortId} className="text-sm text-muted">
            Sort
          </label>
          <select
            id={sortId}
            className="input w-auto"
            value={sort}
            onChange={e => setSort(e.target.value as SortId)}
          >
            {SORTS.map(s => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div
        className="mb-2 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
        role="group"
        aria-label="Filter by status"
      >
        {STATUS_FILTERS.map(f => {
          const count = searched.filter(p => f.match(p.status)).length;
          if (f.id !== "all" && count === 0 && status !== f.id) return null;
          return (
            <button
              key={f.id}
              type="button"
              aria-pressed={status === f.id}
              onClick={() => setStatus(f.id)}
              className={clsx(
                "chip min-h-[32px] text-xs",
                status === f.id ? "chip-active" : "chip-idle"
              )}
            >
              {f.label}
              <span className="tabular-nums opacity-75">{count}</span>
            </button>
          );
        })}
      </div>

      {usedRelationships.length > 1 && (
        <div
          className="mb-4 -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
          role="group"
          aria-label="Filter by relationship"
        >
          {["all", ...usedRelationships].map(r => (
            <button
              key={r}
              type="button"
              aria-pressed={relationship === r}
              onClick={() => setRelationship(r)}
              className={clsx(
                "rounded-full px-2.5 py-1 text-xs font-medium transition",
                relationship === r
                  ? "bg-slate-800 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700"
              )}
            >
              {r === "all" ? "Everyone" : RELATIONSHIP_LABELS[r]}
            </button>
          ))}
        </div>
      )}

      <p className="sr-only" aria-live="polite">
        {visible.length} {visible.length === 1 ? "person" : "people"} shown
      </p>

      {visible.length === 0 ? (
        <EmptyState
          variant="inline"
          icon="search"
          title={
            query.trim() ? `No one matches “${query.trim()}”` : "No one here"
          }
          description={filtersActive ? "Try clearing a filter." : undefined}
          onAction={
            filtersActive
              ? () => {
                  setQuery("");
                  setStatus("all");
                  setRelationship("all");
                }
              : () => openAddPerson(query.trim() || undefined)
          }
          actionLabel={filtersActive ? "Clear filters" : "Add a person"}
        />
      ) : (
        <ul className="card-flush divide-y divide-slate-100 dark:divide-slate-700">
          {visible.map(p => (
            <li
              key={p.id}
              className="group relative flex items-center gap-3 px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-700/40"
            >
              <PersonAvatar id={p.id} name={p.name} pinned={p.pinned} />
              <div className="min-w-0 flex-1">
                <Link
                  href={`/dashboard/networking/${p.id}`}
                  className="font-medium text-slate-900 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none dark:text-slate-100 [&:focus-visible]:after:rounded-md [&:focus-visible]:after:ring-2 [&:focus-visible]:after:ring-brand-500"
                >
                  {p.name}
                </Link>
                <p className="truncate text-xs text-muted">
                  {subtitle(p)}
                  {" · "}
                  {p.lastTouch
                    ? `${formatDaysAgo(p.lastTouch)}${p.lastTouchType ? ` (${(INTERACTION_TYPE_LABELS[p.lastTouchType] ?? p.lastTouchType).toLowerCase()})` : ""}`
                    : "never logged"}
                </p>
              </div>
              <HealthMeter contact={p} now={now} className="hidden sm:flex" />
              <HealthMeter
                contact={p}
                now={now}
                compact
                className="sm:hidden"
              />
              <button
                type="button"
                className="btn-icon relative z-10 h-9 w-9"
                onClick={() =>
                  openLog({
                    id: p.id,
                    name: p.name,
                    relationship: p.relationship,
                  })
                }
                aria-label={`Log an interaction with ${p.name}`}
                title="Log"
              >
                <Icon name="plus" className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
