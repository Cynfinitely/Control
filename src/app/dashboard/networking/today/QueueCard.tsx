"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import clsx from "clsx";
import Icon from "@/components/Icon";
import { useToast } from "@/components/Toast";
import {
  followUpDueLabel,
  reachOutReason,
  type FollowUpItem,
  type QueueContact,
  type ReachOutItem,
} from "@/lib/networking-queue";
import type { ActionResult } from "@/lib/action-result";
import { snoozeContact } from "../person-actions";
import { setFollowUpDone } from "../follow-up-actions";
import PersonAvatar from "../ui/PersonAvatar";
import SnoozeMenu from "../ui/SnoozeMenu";
import { useQuickLog } from "../ui/QuickLog";

type Props =
  | { kind: "followup"; item: FollowUpItem }
  | { kind: "reach"; item: ReachOutItem };

function fd(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

function subtitle(c: QueueContact): string | null {
  return [c.role, c.org].filter(Boolean).join(" · ") || null;
}

/**
 * One person who needs you today. Actions hide the card at once; the toast
 * offers Undo, and the server refresh settles the list.
 */
export default function QueueCard(props: Props) {
  const contact = props.item.contact;
  const { openLog } = useQuickLog();
  const toast = useToast();
  const [hidden, setHidden] = useState(false);
  const [, startTransition] = useTransition();

  function run(
    action: (f: FormData) => Promise<ActionResult>,
    fields: Record<string, string>,
    undo?: {
      action: (f: FormData) => Promise<ActionResult>;
      fields: Record<string, string>;
    }
  ) {
    setHidden(true);
    startTransition(async () => {
      const result = await action(fd(fields));
      if (!result.ok) {
        setHidden(false);
        toast.error(result.error);
        return;
      }
      toast.success(
        result.message ?? "Done",
        undo && {
          label: "Undo",
          onClick: () =>
            startTransition(async () => {
              const r = await undo.action(fd(undo.fields));
              if (r.ok) setHidden(false);
              else toast.error(r.error);
            }),
        }
      );
    });
  }

  if (hidden) return null;

  const isFollowUp = props.kind === "followup";
  const late =
    isFollowUp && props.item.daysUntil !== null && props.item.daysUntil < 0;
  const composerContact = {
    id: contact.id,
    name: contact.name,
    relationship: contact.relationship,
  };

  return (
    <li className="group relative flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <PersonAvatar
          id={contact.id}
          name={contact.name}
          pinned={contact.pinned}
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <Link
              href={`/dashboard/networking/${contact.id}`}
              className="font-semibold text-slate-900 hover:underline dark:text-slate-100"
            >
              {contact.name}
            </Link>
            {subtitle(contact) && (
              <span className="truncate text-xs text-muted">
                {subtitle(contact)}
              </span>
            )}
          </div>
          {props.kind === "followup" ? (
            <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-200">
              <span
                className={clsx(
                  "mr-1.5 font-medium",
                  late
                    ? "text-amber-700 dark:text-amber-400"
                    : "text-brand-700 dark:text-brand-400"
                )}
              >
                {followUpDueLabel(props.item.daysUntil)}:
              </span>
              {props.item.note}
            </p>
          ) : (
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
              {reachOutReason(props.item)}
            </p>
          )}
          {!isFollowUp && contact.lastNote && (
            <p className="mt-1 line-clamp-2 text-xs text-muted">
              <span className="font-medium">Last time:</span> {contact.lastNote}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-[52px] sm:pl-0">
        {contact.phone && (
          <a
            href={`tel:${contact.phone}`}
            className="btn-icon sm:h-9 sm:w-9"
            aria-label={`Call ${contact.name}`}
            title={`Call ${contact.phone}`}
          >
            <Icon name="phone" className="h-4 w-4" />
          </a>
        )}
        {contact.email && (
          <a
            href={`mailto:${contact.email}`}
            className="btn-icon sm:h-9 sm:w-9"
            aria-label={`Email ${contact.name}`}
            title={contact.email}
          >
            <Icon name="mail" className="h-4 w-4" />
          </a>
        )}
        {props.kind === "followup" ? (
          <button
            type="button"
            className="btn-ghost btn-sm min-h-[36px]"
            onClick={() =>
              run(
                setFollowUpDone,
                { id: props.item.id, done: "true" },
                {
                  action: setFollowUpDone,
                  fields: { id: props.item.id, done: "false" },
                }
              )
            }
            aria-label={`Mark follow-up with ${contact.name} done`}
          >
            <Icon name="check" className="h-4 w-4" />
            Done
          </button>
        ) : (
          <SnoozeMenu
            personName={contact.name}
            onSnooze={days =>
              run(
                snoozeContact,
                { id: contact.id, days: String(days) },
                { action: snoozeContact, fields: { id: contact.id, days: "0" } }
              )
            }
          />
        )}
        <button
          type="button"
          className="btn-primary btn-sm min-h-[36px]"
          onClick={() => openLog(composerContact)}
          aria-label={`Log an interaction with ${contact.name}`}
        >
          <Icon name="plus" className="h-4 w-4" />
          Log
        </button>
      </div>
    </li>
  );
}
