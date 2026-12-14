"use client";

import { useId, useRef, useState, useTransition } from "react";
import Icon from "@/components/Icon";
import ActionForm from "@/components/ActionForm";
import { useToast } from "@/components/Toast";
import { isSnoozed, shortDay } from "@/lib/networking-rhythm";
import { SNOOZE_OPTIONS } from "@/lib/networking-forms";
import type { ActionResult } from "@/lib/action-result";
import { deleteContact } from "../actions";
import { setPinned, snoozeContact } from "../person-actions";
import PersonAvatar from "../ui/PersonAvatar";
import { StatusPill } from "../ui/HealthMeter";
import PersonFormModal, { type EditablePerson } from "../ui/PersonFormModal";
import AddFollowUpModal from "../ui/AddFollowUpModal";
import { useQuickLog } from "../ui/QuickLog";
import { useDismiss } from "../ui/useDismiss";
import type { ContactStatus } from "@/lib/networking-rhythm";

function fd(fields: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
}

export default function PersonHeader({
  person,
  subtitle,
  status,
  statusText,
  pinned,
  snoozedUntil,
  nowIso,
}: {
  person: EditablePerson;
  subtitle: string | null;
  status: ContactStatus;
  statusText: string;
  pinned: boolean;
  snoozedUntil: Date | null;
  nowIso: string;
}) {
  const { openLog } = useQuickLog();
  const toast = useToast();
  const [, startTransition] = useTransition();
  const [editOpen, setEditOpen] = useState(false);
  const [followUpOpen, setFollowUpOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [modalKey, setModalKey] = useState(0);
  const menuId = useId();
  const deleteFormId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const onMenuBlur = useDismiss(menuRef, menuOpen, () => setMenuOpen(false));
  const snoozed = isSnoozed(snoozedUntil, new Date(nowIso));

  function run(
    action: (f: FormData) => Promise<ActionResult>,
    fields: Record<string, string>
  ) {
    setMenuOpen(false);
    startTransition(async () => {
      const r = await action(fd(fields));
      if (r.ok) toast.success(r.message ?? "Saved");
      else toast.error(r.error);
    });
  }

  return (
    <header className="mb-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <PersonAvatar
          id={person.id}
          name={person.name}
          size="lg"
          pinned={pinned}
        />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {person.name}
          </h1>
          {subtitle && (
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {subtitle}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <StatusPill status={status} label={statusText} />
            {snoozed && snoozedUntil && (
              <span className="text-xs text-muted">
                until {shortDay(new Date(snoozedUntil))}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-primary"
          onClick={() =>
            openLog({
              id: person.id,
              name: person.name,
              relationship: person.relationship,
            })
          }
        >
          <Icon name="plus" className="h-4 w-4" /> Log a chat
        </button>
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            setModalKey(k => k + 1);
            setFollowUpOpen(true);
          }}
        >
          <Icon name="flag" className="h-4 w-4" /> Follow-up
        </button>
        {person.phone && (
          <a
            href={`tel:${person.phone}`}
            className="btn-ghost"
            aria-label={`Call ${person.name} (${person.phone})`}
          >
            <Icon name="phone" className="h-4 w-4" /> Call
          </a>
        )}
        {person.email && (
          <a
            href={`mailto:${person.email}`}
            className="btn-ghost"
            aria-label={`Email ${person.name} (${person.email})`}
          >
            <Icon name="mail" className="h-4 w-4" /> Email
          </a>
        )}
        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            setModalKey(k => k + 1);
            setEditOpen(true);
          }}
        >
          <Icon name="pencil" className="h-4 w-4" /> Edit
        </button>

        <div
          ref={menuRef}
          className="relative"
          onBlur={onMenuBlur}
          onKeyDown={e => {
            if (e.key === "Escape" && menuOpen) {
              e.stopPropagation();
              setMenuOpen(false);
            }
          }}
        >
          <button
            type="button"
            className="btn-ghost"
            aria-haspopup="true"
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen(o => !o)}
          >
            More <span aria-hidden="true">▾</span>
          </button>
          <div
            id={menuId}
            hidden={!menuOpen}
            className="absolute right-0 z-30 mt-1 w-52 rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-600 dark:bg-slate-800 sm:left-0 sm:right-auto"
          >
            <MenuItem
              onClick={() =>
                run(setPinned, { id: person.id, pinned: String(!pinned) })
              }
            >
              {pinned ? "Unpin" : "Pin (keep near the top)"}
            </MenuItem>
            {snoozed ? (
              <MenuItem
                onClick={() => run(snoozeContact, { id: person.id, days: "0" })}
              >
                End snooze
              </MenuItem>
            ) : (
              <>
                <p className="px-3 pb-1 pt-2 text-xs text-muted">Snooze for</p>
                {SNOOZE_OPTIONS.map(o => (
                  <MenuItem
                    key={o.days}
                    onClick={() =>
                      run(snoozeContact, {
                        id: person.id,
                        days: String(o.days),
                      })
                    }
                  >
                    {o.label}
                  </MenuItem>
                ))}
              </>
            )}
            <div className="my-1 border-t border-slate-100 dark:border-slate-700" />
            {/* Submits the delete form below, which lives outside this hidden menu. */}
            <button
              type="submit"
              form={deleteFormId}
              className="block w-full px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50 focus-visible:bg-red-50 focus-visible:outline-none dark:text-red-400 dark:hover:bg-red-950"
            >
              Delete person
            </button>
          </div>
        </div>
      </div>

      <ActionForm
        id={deleteFormId}
        action={deleteContact}
        confirm={{
          title: `Delete “${person.name}”?`,
          message: "Their logs and follow-ups will no longer appear anywhere.",
          confirmLabel: "Delete person",
        }}
        successMessage={false}
      >
        <input type="hidden" name="id" value={person.id} />
      </ActionForm>
      <PersonFormModal
        key={`edit-${modalKey}`}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        person={person}
      />
      <AddFollowUpModal
        key={`fu-${modalKey}`}
        open={followUpOpen}
        onClose={() => setFollowUpOpen(false)}
        contactId={person.id}
        contactName={person.name}
      />
    </header>
  );
}

function MenuItem({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 focus-visible:bg-slate-100 focus-visible:outline-none dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:bg-slate-700"
    >
      {children}
    </button>
  );
}
