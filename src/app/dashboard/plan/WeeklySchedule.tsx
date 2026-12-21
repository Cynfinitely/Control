"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import SubmitIconButton from "@/components/SubmitIconButton";
import Icon from "@/components/Icon";
import type { ResolvedDay } from "@/lib/plan/resolve-template";
import type { PlanScheduleData } from "@/lib/queries/plan-schedule";
import {
  createDateOverride,
  deleteDateOverride,
  setPlanAutoApply,
  setTemplateWeekdays,
} from "./schedule-actions";

const WEEKDAYS = [
  { value: 1, short: "Mon" },
  { value: 2, short: "Tue" },
  { value: 3, short: "Wed" },
  { value: 4, short: "Thu" },
  { value: 5, short: "Fri" },
  { value: 6, short: "Sat" },
  { value: 0, short: "Sun" },
];

function shortDate(key: string): string {
  const d = new Date(`${key}T00:00:00`);
  return d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

function describe(day: ResolvedDay): string {
  if (day.kind === "template")
    return `${day.templateName}${day.source === "override" ? " (override)" : ""}`;
  if (day.kind === "day-off")
    return `Day off${day.label ? ` · ${day.label}` : ""}`;
  return "—";
}

type Props = {
  data: PlanScheduleData;
  preview: ResolvedDay[];
  conflicts: string[];
  todayKey: string;
};

export default function WeeklySchedule({
  data,
  preview,
  conflicts,
  todayKey,
}: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const templateName = new Map(data.templates.map(t => [t.id, t.name]));

  if (data.templates.length === 0) {
    return (
      <div className="card text-sm text-muted">
        Save a day as a template first, then assign it to weekdays here.
      </div>
    );
  }

  return (
    <div className="card space-y-5">
      <div>
        <h3 className="text-sm font-medium text-slate-800 dark:text-slate-100">
          Weekdays
        </h3>
        <ul className="mt-2 space-y-2">
          {data.templates.map(t => {
            const days = data.schedule
              .filter(s => s.templateId === t.id)
              .map(s => s.weekday);
            return (
              <li key={t.id} className="text-sm">
                {editing === t.id ? (
                  <ActionForm
                    action={setTemplateWeekdays}
                    onSuccess={() => setEditing(null)}
                    className="space-y-2"
                  >
                    <input type="hidden" name="templateId" value={t.id} />
                    <fieldset>
                      <legend className="mb-1 font-medium">{t.name}</legend>
                      <div className="flex flex-wrap gap-1.5">
                        {WEEKDAYS.map(d => (
                          <label
                            key={d.value}
                            className="flex min-h-[40px] items-center gap-1 rounded-md border border-slate-200 px-2 dark:border-slate-700"
                          >
                            <input
                              type="checkbox"
                              name="weekday"
                              value={d.value}
                              defaultChecked={days.includes(d.value)}
                              className="h-4 w-4"
                            />
                            {d.short}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                    <p className="hint">
                      A weekday can hold one template; picking it here moves it
                      from any other template.
                    </p>
                    <div className="flex gap-2">
                      <SubmitButton className="btn-primary btn-sm">
                        Save days
                      </SubmitButton>
                      <button
                        type="button"
                        className="btn-ghost btn-sm"
                        onClick={() => setEditing(null)}
                      >
                        Cancel
                      </button>
                    </div>
                  </ActionForm>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="font-medium">{t.name}</span>
                      <span className="text-muted">
                        {" "}
                        ·{" "}
                        {days.length
                          ? WEEKDAYS.filter(d => days.includes(d.value))
                              .map(d => d.short)
                              .join(", ")
                          : "not scheduled"}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn-ghost btn-sm min-h-[40px]"
                      onClick={() => setEditing(t.id)}
                      aria-label={`Choose weekdays for “${t.name}”`}
                    >
                      <Icon name="pencil" className="h-3.5 w-3.5" />
                      Days
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-slate-700">
        <h3 className="text-sm font-medium text-slate-800 dark:text-slate-100">
          Date overrides
        </h3>
        <p className="hint">
          Leave, holidays or a special day. Beats the weekday schedule.
        </p>
        {data.overrides.length > 0 && (
          <ul className="mt-2 divide-y divide-slate-100 text-sm dark:divide-slate-700">
            {data.overrides.map(o => (
              <li
                key={o.id}
                className="flex items-center justify-between gap-2 py-1.5"
              >
                <span>
                  {o.startDate}
                  {o.endDate !== o.startDate && ` → ${o.endDate}`} ·{" "}
                  {o.dayOff
                    ? "Day off"
                    : o.templateId
                      ? (templateName.get(o.templateId) ?? "Deleted template")
                      : "Deleted template"}
                  {o.label && <span className="text-muted"> · {o.label}</span>}
                </span>
                <ActionForm
                  action={deleteDateOverride}
                  confirm={{ title: "Remove this override?" }}
                >
                  <input type="hidden" name="id" value={o.id} />
                  <SubmitIconButton
                    className="btn-icon-danger"
                    icon={<Icon name="trash" className="h-4 w-4" />}
                    aria-label="Remove override"
                  />
                </ActionForm>
              </li>
            ))}
          </ul>
        )}
        <ActionForm
          action={createDateOverride}
          resetOnSuccess
          className="mt-3 grid grid-cols-2 gap-2"
        >
          <div>
            <label className="label" htmlFor="ov-start">
              From
            </label>
            <input
              id="ov-start"
              name="startDate"
              type="date"
              className="input"
              defaultValue={todayKey}
              required
            />
          </div>
          <div>
            <label className="label" htmlFor="ov-end">
              To (inclusive)
            </label>
            <input id="ov-end" name="endDate" type="date" className="input" />
          </div>
          <div>
            <label className="label" htmlFor="ov-target">
              Use
            </label>
            <select id="ov-target" name="target" className="input" required>
              <option value="day-off">Day off (leave empty)</option>
              {data.templates.map(t => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ov-label">
              Label
            </label>
            <input
              id="ov-label"
              name="label"
              className="input"
              placeholder="e.g. Annual leave"
              maxLength={80}
            />
          </div>
          <div className="col-span-2">
            <SubmitButton className="btn-ghost btn-sm min-h-[40px]">
              <Icon name="plus" className="h-3.5 w-3.5" />
              Add override
            </SubmitButton>
          </div>
        </ActionForm>
      </div>

      <div className="border-t border-slate-100 pt-4 dark:border-slate-700">
        <h3 className="text-sm font-medium text-slate-800 dark:text-slate-100">
          Next 14 days
        </h3>
        <ul className="mt-2 grid grid-cols-1 gap-x-4 text-sm sm:grid-cols-2">
          {preview.map(day => (
            <li key={day.dateKey} className="flex justify-between gap-2 py-0.5">
              <span className="text-muted">{shortDate(day.dateKey)}</span>
              <span
                className={
                  day.conflicts.length
                    ? "text-amber-700 dark:text-amber-400"
                    : undefined
                }
                title={day.conflicts.join(" ") || undefined}
              >
                {describe(day)}
              </span>
            </li>
          ))}
        </ul>
        {conflicts.length > 0 && (
          <div className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
            <p className="flex items-center gap-1.5 font-medium">
              <Icon name="alert" className="h-4 w-4" />
              Conflicts
            </p>
            <ul className="mt-1 list-disc pl-5">
              {conflicts.slice(0, 6).map(c => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-700">
        <p className="text-sm">
          <span className="font-medium">Fill empty days automatically</span>
          <span className="block text-muted">
            {data.autoApply
              ? "On. Days you edit, clear or already planned are never touched."
              : "Off. You can still apply templates by hand."}
          </span>
        </p>
        <ActionForm
          action={setPlanAutoApply}
          confirm={
            !data.autoApply && conflicts.length > 0
              ? {
                  title: "Switch on despite conflicts?",
                  message: `${conflicts.length} conflict${conflicts.length === 1 ? "" : "s"} in the next 14 days. Days with a deleted template stay empty.`,
                  confirmLabel: "Switch on",
                  variant: "default",
                }
              : undefined
          }
        >
          <input
            type="hidden"
            name="enabled"
            value={data.autoApply ? "false" : "true"}
          />
          <input type="hidden" name="acknowledge" value="true" />
          <SubmitButton
            className={
              data.autoApply ? "btn-ghost btn-sm" : "btn-primary btn-sm"
            }
          >
            {data.autoApply ? "Switch off" : "Switch on"}
          </SubmitButton>
        </ActionForm>
      </div>
    </div>
  );
}
