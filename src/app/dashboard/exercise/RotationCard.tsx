"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import Icon from "@/components/Icon";
import {
  formatBudget,
  upcomingSessions,
  type RotationConfig,
} from "@/lib/exercise/rotation";
import { deleteRotation, saveRotation } from "./rotation-actions";

const WEEKDAYS = [
  { value: 1, short: "Mon" },
  { value: 2, short: "Tue" },
  { value: 3, short: "Wed" },
  { value: 4, short: "Thu" },
  { value: 5, short: "Fri" },
  { value: 6, short: "Sat" },
  { value: 0, short: "Sun" },
];

export type RotationCardData = {
  programAId: string;
  programBId: string;
  weekdays: number[];
  anchorDate: string;
  warmupMin: number;
  workMin: number;
  cooldownMin: number;
};

function dayLabel(key: string) {
  return new Date(`${key}T00:00:00`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export default function RotationCard({
  rotation,
  programs,
  todayKey,
}: {
  rotation: RotationCardData | null;
  programs: { id: string; name: string }[];
  todayKey: string;
}) {
  const [editing, setEditing] = useState(rotation === null);
  // Live preview of the form state, so the A/B pattern shows before saving.
  const [draft, setDraft] = useState<RotationConfig>({
    programAId: rotation?.programAId ?? programs[0]?.id ?? "",
    programBId: rotation?.programBId ?? programs[1]?.id ?? "",
    weekdays: rotation?.weekdays ?? [1, 3, 5],
    anchorDate: rotation?.anchorDate ?? todayKey,
  });
  const names = new Map(programs.map(p => [p.id, p.name]));
  const preview = upcomingSessions(
    editing || !rotation ? draft : { ...rotation },
    editing ? draft.anchorDate : todayKey,
    6
  );

  if (programs.length < 2) {
    return (
      <div className="card text-sm text-muted">
        Create two programs to alternate them as an A/B rotation.
      </div>
    );
  }

  const previewList = (
    <ol className="mt-2 grid grid-cols-2 gap-1 text-sm sm:grid-cols-3">
      {preview.map(s => (
        <li key={s.dateKey} className="flex gap-2">
          <span className="badge-brand w-6 justify-center">{s.slot}</span>
          <span className="text-muted">{dayLabel(s.dateKey)}</span>
          <span className="truncate">{names.get(s.programId) ?? "?"}</span>
        </li>
      ))}
    </ol>
  );

  if (!editing && rotation) {
    return (
      <div className="card space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="text-sm">
            <p className="font-medium">
              A: {names.get(rotation.programAId) ?? "archived program"} · B:{" "}
              {names.get(rotation.programBId) ?? "archived program"}
            </p>
            <p className="text-muted">
              {WEEKDAYS.filter(d => rotation.weekdays.includes(d.value))
                .map(d => d.short)
                .join(", ")}{" "}
              · {formatBudget(rotation)}
            </p>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              className="btn-ghost btn-sm min-h-[40px]"
              onClick={() => setEditing(true)}
            >
              <Icon name="pencil" className="h-3.5 w-3.5" />
              Edit
            </button>
            <ActionForm
              action={deleteRotation}
              confirm={{
                title: "Remove the A/B rotation?",
                message: "Programs and logged workouts are kept.",
                confirmLabel: "Remove",
              }}
            >
              <SubmitButton className="btn-ghost btn-sm min-h-[40px]">
                Remove
              </SubmitButton>
            </ActionForm>
          </div>
        </div>
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">
            Next sessions
          </p>
          {previewList}
        </div>
      </div>
    );
  }

  return (
    <ActionForm
      action={saveRotation}
      onSuccess={() => setEditing(false)}
      className="card grid grid-cols-2 gap-3"
    >
      {(["programAId", "programBId"] as const).map((field, i) => (
        <div key={field}>
          <label className="label" htmlFor={`rot-${field}`}>
            Program {i === 0 ? "A" : "B"}
          </label>
          <select
            id={`rot-${field}`}
            name={field}
            className="input"
            value={draft[field]}
            onChange={e => setDraft({ ...draft, [field]: e.target.value })}
          >
            {programs.map(p => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      ))}
      <fieldset className="col-span-2">
        <legend className="label">Training days</legend>
        <div className="flex flex-wrap gap-1.5">
          {WEEKDAYS.map(d => (
            <label
              key={d.value}
              className="flex min-h-[40px] items-center gap-1 rounded-md border border-slate-200 px-2 text-sm dark:border-slate-700"
            >
              <input
                type="checkbox"
                name="weekday"
                value={d.value}
                checked={draft.weekdays.includes(d.value)}
                onChange={e =>
                  setDraft({
                    ...draft,
                    weekdays: e.target.checked
                      ? [...draft.weekdays, d.value]
                      : draft.weekdays.filter(w => w !== d.value),
                  })
                }
                className="h-4 w-4"
              />
              {d.short}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="col-span-2">
        <label className="label" htmlFor="rot-anchor">
          Anchor week (first session is A)
        </label>
        <input
          id="rot-anchor"
          name="anchorDate"
          type="date"
          className="input"
          value={draft.anchorDate}
          onChange={e => setDraft({ ...draft, anchorDate: e.target.value })}
          required
        />
      </div>
      {(
        [
          ["warmupMin", "Warm-up", rotation?.warmupMin ?? 5],
          ["workMin", "Working", rotation?.workMin ?? 30],
          ["cooldownMin", "Cool-down", rotation?.cooldownMin ?? 5],
        ] as const
      ).map(([name, label, value]) => (
        <div key={name}>
          <label className="label" htmlFor={`rot-${name}`}>
            {label} (min)
          </label>
          <input
            id={`rot-${name}`}
            name={name}
            type="number"
            min={0}
            max={180}
            inputMode="numeric"
            className="input"
            defaultValue={value}
          />
        </div>
      ))}
      <div className="col-span-2">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          Preview from the anchor week
        </p>
        {previewList}
      </div>
      <div className="col-span-2 flex gap-2">
        <SubmitButton className="btn-primary">Save rotation</SubmitButton>
        {rotation && (
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setEditing(false)}
          >
            Cancel
          </button>
        )}
      </div>
    </ActionForm>
  );
}
