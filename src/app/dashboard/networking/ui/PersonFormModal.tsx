"use client";

import { useState } from "react";
import clsx from "clsx";
import {
  RELATIONSHIPS,
  RELATIONSHIP_LABELS,
  isPersonalRelationship,
} from "@/lib/contacts";
import { toDateInputValue } from "@/lib/date";
import Modal from "@/components/Modal";
import ActionForm from "@/components/ActionForm";
import FormField from "@/components/FormField";
import SubmitButton from "@/components/SubmitButton";
import {
  createContact,
  updateContact,
  type CreateContactResult,
} from "../actions";
import RhythmPicker, { rhythmValue } from "./RhythmPicker";

export type EditablePerson = {
  id: string;
  name: string;
  relationship: string | null;
  org: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  tags: string | null;
  notes: string | null;
  howWeMet: string | null;
  birthday: Date | null;
  touchCadenceDays: number | null;
};

/** Typical rhythm for a new person, by relationship. */
const SUGGESTED_RHYTHM: Record<string, string> = {
  family: "7",
  friend: "30",
  professional: "90",
  other: "30",
};

export default function PersonFormModal({
  open,
  onClose,
  person,
  initialName = "",
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  /** Edit this person; omit to add someone new. */
  person?: EditablePerson;
  initialName?: string;
  onCreated?: (created: {
    id: string;
    name: string;
    relationship: string;
  }) => void;
}) {
  const [relationship, setRelationship] = useState(
    person?.relationship ?? "friend"
  );
  const [rhythm, setRhythm] = useState(
    person ? rhythmValue(person.touchCadenceDays) : SUGGESTED_RHYTHM.friend
  );
  const [rhythmTouched, setRhythmTouched] = useState(Boolean(person));
  const [moreOpen, setMoreOpen] = useState(
    Boolean(
      person &&
      (person.org || person.role || person.email || person.phone || person.tags)
    )
  );
  const showWorkFirst =
    !isPersonalRelationship(relationship) && relationship !== "other";

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={person ? `Edit ${person.name}` : "Add a person"}
      description={
        person
          ? undefined
          : "Only the name is required. Add the rest whenever you like."
      }
    >
      <ActionForm
        action={person ? updateContact : createContact}
        successMessage={person ? "Saved" : false}
        onSuccess={result => {
          const r = result as CreateContactResult | undefined;
          if (!person && r?.contactId) {
            onCreated?.({ id: r.contactId, name: r.name ?? "", relationship });
          }
          onClose();
        }}
        className="space-y-5"
      >
        {person && <input type="hidden" name="id" value={person.id} />}
        <input type="hidden" name="relationship" value={relationship} />

        <FormField label="Name" required>
          {(_id, aria) => (
            <input
              {...aria}
              name="name"
              className="input"
              required
              maxLength={120}
              autoComplete="off"
              defaultValue={person?.name ?? initialName}
              data-autofocus
            />
          )}
        </FormField>

        <fieldset>
          <legend className="label">Relationship</legend>
          <div className="flex flex-wrap gap-2">
            {RELATIONSHIPS.map(r => (
              <button
                key={r}
                type="button"
                aria-pressed={relationship === r}
                onClick={() => {
                  setRelationship(r);
                  if (!rhythmTouched) setRhythm(SUGGESTED_RHYTHM[r]);
                  if (r === "professional") setMoreOpen(true);
                }}
                className={clsx(
                  "chip",
                  relationship === r ? "chip-active" : "chip-idle"
                )}
              >
                {RELATIONSHIP_LABELS[r]}
              </button>
            ))}
          </div>
        </fieldset>

        <RhythmPicker
          name="touchCadenceDays"
          value={rhythm}
          onChange={v => {
            setRhythm(v);
            setRhythmTouched(true);
          }}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField label="How you met" hint="Where, when, through whom">
            {(_id, aria) => (
              <input
                {...aria}
                name="howWeMet"
                className="input"
                maxLength={500}
                defaultValue={person?.howWeMet ?? ""}
                placeholder="Uni, via Sam, a conference…"
              />
            )}
          </FormField>
          <FormField
            label="Birthday"
            hint="You'll get a reminder the day before"
          >
            {(_id, aria) => (
              <input
                {...aria}
                name="birthday"
                type="date"
                className="input"
                defaultValue={
                  person?.birthday
                    ? person.birthday.toISOString().slice(0, 10)
                    : ""
                }
                max={toDateInputValue(new Date())}
              />
            )}
          </FormField>
        </div>

        <FormField label="Notes" hint="Family, interests, things to remember">
          {(_id, aria) => (
            <textarea
              {...aria}
              name="notes"
              className="input"
              rows={3}
              maxLength={4000}
              defaultValue={person?.notes ?? ""}
            />
          )}
        </FormField>

        <div className="rounded-lg border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen(o => !o)}
            className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            {showWorkFirst
              ? "Work & contact details"
              : "Contact details & work"}
            <span
              aria-hidden="true"
              className={clsx("transition", moreOpen && "rotate-180")}
            >
              ▾
            </span>
          </button>
          {/* Hidden, not unmounted: the fields still submit when collapsed. */}
          <div
            hidden={!moreOpen}
            className="grid grid-cols-1 gap-4 border-t border-slate-200 p-3 dark:border-slate-700 sm:grid-cols-2"
          >
            <FormField label="Organisation">
              {(_id, aria) => (
                <input
                  {...aria}
                  name="org"
                  className="input"
                  maxLength={120}
                  defaultValue={person?.org ?? ""}
                />
              )}
            </FormField>
            <FormField label="Role">
              {(_id, aria) => (
                <input
                  {...aria}
                  name="role"
                  className="input"
                  maxLength={120}
                  defaultValue={person?.role ?? ""}
                />
              )}
            </FormField>
            <FormField label="Email">
              {(_id, aria) => (
                <input
                  {...aria}
                  name="email"
                  type="email"
                  autoComplete="off"
                  className="input"
                  maxLength={200}
                  defaultValue={person?.email ?? ""}
                />
              )}
            </FormField>
            <FormField label="Phone">
              {(_id, aria) => (
                <input
                  {...aria}
                  name="phone"
                  type="tel"
                  autoComplete="off"
                  className="input"
                  maxLength={40}
                  defaultValue={person?.phone ?? ""}
                />
              )}
            </FormField>
            <FormField
              label="Tags"
              hint="Comma separated, e.g. design, london"
              className="sm:col-span-2"
            >
              {(_id, aria) => (
                <input
                  {...aria}
                  name="tags"
                  className="input"
                  maxLength={300}
                  defaultValue={person?.tags ?? ""}
                />
              )}
            </FormField>
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 dark:border-slate-700 sm:flex-row sm:justify-end">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton className="btn-primary">
            {person ? "Save changes" : "Add person"}
          </SubmitButton>
        </div>
      </ActionForm>
    </Modal>
  );
}
