"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import SegmentedControl from "@/components/SegmentedControl";
import Modal from "@/components/Modal";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import Icon from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  DAY_MODES,
  DAY_MODE_LABELS,
  type DayMode,
  type ModePreview,
} from "@/lib/plan/modes";
import { applyDayMode, previewDayMode } from "./mode-actions";

const MODE_HINTS: Record<DayMode, string> = {
  normal: "The day as planned. Mode changes are undone; your edits stay.",
  busy: "Flexible blocks are shortened. Fixed commitments stay as they are.",
  recovery:
    "Workouts and content production become optional and get no reminders.",
};

type Props = { dateKey: string; mode: DayMode; compact?: boolean };

export default function DayModeSwitcher({ dateKey, mode, compact }: Props) {
  const toast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [preview, setPreview] = useState<ModePreview | null>(null);

  function choose(next: DayMode) {
    if (next === mode && next === "normal") return;
    startTransition(async () => {
      const res = await previewDayMode(dateKey, next);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setPreview(res.preview);
    });
  }

  const shortenable =
    preview?.changes.filter(c => c.action === "shorten") ?? [];

  return (
    <div className={compact ? undefined : "space-y-1"}>
      <SegmentedControl
        aria-label="Day mode"
        size="sm"
        value={mode}
        disabled={pending}
        options={DAY_MODES.map(m => ({ value: m, label: DAY_MODE_LABELS[m] }))}
        onChange={choose}
      />
      {!compact && <p className="hint">{MODE_HINTS[mode]}</p>}

      <Modal
        open={preview !== null}
        onClose={() => setPreview(null)}
        title={
          preview ? `Switch this day to ${DAY_MODE_LABELS[preview.mode]}?` : ""
        }
        description={preview ? MODE_HINTS[preview.mode] : undefined}
      >
        {preview && (
          <ActionForm
            action={applyDayMode}
            onSuccess={() => {
              setPreview(null);
              router.refresh();
            }}
            className="space-y-4"
          >
            <input type="hidden" name="dateKey" value={dateKey} />
            <input type="hidden" name="mode" value={preview.mode} />
            {shortenable.length > 0 && (
              <input type="hidden" name="hasSelection" value="true" />
            )}
            {preview.changes.length === 0 ? (
              <p className="text-sm text-muted">
                No blocks change. The mode is still recorded for reminders.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-700">
                {preview.changes.map(c => (
                  <li key={c.id} className="flex items-start gap-2 py-2">
                    {c.action === "shorten" ? (
                      <input
                        type="checkbox"
                        name="selected"
                        value={c.id}
                        defaultChecked
                        className="mt-1 h-4 w-4"
                        aria-label={`Shorten “${c.title}”`}
                      />
                    ) : (
                      <span className="mt-1 h-4 w-4" />
                    )}
                    <span className="min-w-0">
                      <span className="font-medium">{c.title}</span>
                      <span className="block text-muted tabular-nums">
                        {c.action === "shorten" &&
                          `${c.before.startTime}–${c.before.endTime} → ${c.after.startTime}–${c.after.endTime}`}
                        {c.action === "make-optional" && "Becomes optional"}
                        {c.action === "restore" &&
                          `Back to ${c.after.startTime}–${c.after.endTime}${c.before.optional ? ", required again" : ""}`}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {preview.conflicts.length > 0 && (
              <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                <p className="flex items-center gap-1.5 font-medium">
                  <Icon name="alert" className="h-4 w-4" />
                  Conflicts with fixed commitments
                </p>
                <ul className="mt-1 list-disc pl-5">
                  {preview.conflicts.map(c => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </div>
            )}
            <p className="hint">
              Nothing is moved to another day, and your saved template is not
              changed.
            </p>
            <div className="flex flex-wrap gap-2">
              <SubmitButton className="btn-primary" pendingLabel="Applying…">
                Apply {DAY_MODE_LABELS[preview.mode]}
              </SubmitButton>
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setPreview(null)}
              >
                Cancel
              </button>
            </div>
          </ActionForm>
        )}
      </Modal>
    </div>
  );
}
