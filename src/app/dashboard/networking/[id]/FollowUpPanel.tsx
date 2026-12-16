"use client";

import { useState, useTransition } from "react";
import clsx from "clsx";
import Icon from "@/components/Icon";
import { useToast } from "@/components/Toast";
import { daysBetween } from "@/lib/networking-rhythm";
import { followUpDueLabel } from "@/lib/networking-queue";
import type { ActionResult } from "@/lib/action-result";
import { deleteFollowUp, setFollowUpDone } from "../follow-up-actions";
import AddFollowUpModal from "../ui/AddFollowUpModal";

export type OpenFollowUpRow = {
  id: string;
  note: string;
  dueDate: Date | null;
};

function fd(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

export default function FollowUpPanel({
  contactId,
  contactName,
  followUps,
  nowIso,
}: {
  contactId: string;
  contactName: string;
  followUps: OpenFollowUpRow[];
  nowIso: string;
}) {
  const toast = useToast();
  const [, startTransition] = useTransition();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [adding, setAdding] = useState(false);
  const [addKey, setAddKey] = useState(0);
  const today = new Date(nowIso);

  function act(
    id: string,
    action: (f: FormData) => Promise<ActionResult>,
    fields: Record<string, string>,
    undo?: Record<string, string>
  ) {
    setHidden(prev => new Set(prev).add(id));
    startTransition(async () => {
      const r = await action(fd(fields));
      const show = () =>
        setHidden(prev => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      if (!r.ok) {
        show();
        toast.error(r.error);
        return;
      }
      toast.success(
        r.message ?? "Done",
        undo && {
          label: "Undo",
          onClick: () =>
            startTransition(async () => {
              const u = await setFollowUpDone(fd(undo));
              if (u.ok) show();
            }),
        }
      );
    });
  }

  const visible = followUps.filter(f => !hidden.has(f.id));

  return (
    <section aria-labelledby="fu-heading" className="card">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="fu-heading" className="section-title">
          Next steps
        </h2>
        <button
          type="button"
          className="btn-ghost btn-sm min-h-[36px]"
          onClick={() => {
            setAddKey(k => k + 1);
            setAdding(true);
          }}
        >
          <Icon name="plus" className="h-4 w-4" /> Add
        </button>
      </div>
      {visible.length === 0 ? (
        <p className="text-sm text-muted">
          No open follow-ups. Add one for anything you promised or want to do
          next.
        </p>
      ) : (
        <ul className="space-y-1">
          {visible.map(f => {
            const until = f.dueDate
              ? daysBetween(today, new Date(f.dueDate))
              : null;
            const late = until !== null && until < 0;
            return (
              <li
                key={f.id}
                className="group -mx-2 flex items-start gap-2 rounded-md px-2 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/40"
              >
                <button
                  type="button"
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-slate-300 text-transparent transition hover:border-green-500 hover:text-green-600 dark:border-slate-500"
                  aria-label={`Mark “${f.note}” done`}
                  onClick={() =>
                    act(
                      f.id,
                      setFollowUpDone,
                      { id: f.id, done: "true" },
                      { id: f.id, done: "false" }
                    )
                  }
                >
                  <Icon name="check" className="h-3.5 w-3.5" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-slate-800 dark:text-slate-100">
                    {f.note}
                  </p>
                  <p
                    className={clsx(
                      "text-xs",
                      late
                        ? "font-medium text-amber-700 dark:text-amber-400"
                        : "text-muted"
                    )}
                  >
                    {followUpDueLabel(until)}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-icon-danger opacity-100 sm:h-8 sm:w-8 [@media(hover:hover)]:opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
                  aria-label={`Delete follow-up “${f.note}”`}
                  onClick={() =>
                    act(f.id, deleteFollowUp, { id: f.id, contactId })
                  }
                >
                  <Icon name="trash" className="h-4 w-4" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <AddFollowUpModal
        key={addKey}
        open={adding}
        onClose={() => setAdding(false)}
        contactId={contactId}
        contactName={contactName}
      />
    </section>
  );
}
