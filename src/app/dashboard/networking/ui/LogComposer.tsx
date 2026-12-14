"use client";

import { useActionState, useId, useState, useTransition } from "react";
import clsx from "clsx";
import { addDays, toDateInputValue } from "@/lib/date";
import {
  INTERACTION_TYPES,
  INTERACTION_TYPE_LABELS,
  parseTopics,
  serializeTopics,
} from "@/lib/networking";
import Icon from "@/components/Icon";
import Switch from "@/components/Switch";
import SubmitButton from "@/components/SubmitButton";
import { useToast } from "@/components/Toast";
import type { ActionResult } from "@/lib/action-result";
import type { ComposerContact } from "@/lib/queries/networking";
import { logTouchForm, updateInteractionForm } from "../actions";
import PersonCombobox, {
  resolvePerson,
  type PersonChoice,
} from "./PersonCombobox";
import TopicInput from "./TopicInput";
import FollowUpFields, {
  type FollowUpDraft,
  followUpDateIn,
} from "./FollowUpFields";
import PersonAvatar from "./PersonAvatar";

export const TYPE_ICONS: Record<string, string> = {
  call: "phone",
  meeting: "users",
  message: "mail",
  event: "calendar",
};

export type EditableInteraction = {
  id: string;
  contactId: string;
  type: string;
  date: Date;
  summary: string | null;
  topics: string | null;
};

type Props = {
  contacts: ComposerContact[];
  suggestedTopics: string[];
  /** Log for this person; hides the person picker. */
  lockedContact?: ComposerContact;
  /** Edit this log instead of creating one. */
  editing?: EditableInteraction;
  onDone?: () => void;
  onCancel?: () => void;
};

const today = () => toDateInputValue(new Date());
const yesterday = () => toDateInputValue(addDays(new Date(), -1));

export default function LogComposer({
  contacts,
  suggestedTopics,
  lockedContact,
  editing,
  onDone,
  onCancel,
}: Props) {
  const { success, error } = useToast();
  const [, startTransition] = useTransition();
  const uid = useId();

  const [person, setPerson] = useState<PersonChoice>({
    query: lockedContact?.name ?? "",
    selectedId: lockedContact?.id ?? "",
    relationship: "friend",
  });
  const [type, setType] = useState(editing?.type ?? "call");
  const [date, setDate] = useState(
    editing ? toDateInputValue(editing.date) : today()
  );
  const [topics, setTopics] = useState<string[]>(parseTopics(editing?.topics));
  const [note, setNote] = useState(editing?.summary ?? "");
  const [withFollowUp, setWithFollowUp] = useState(false);
  const [followUp, setFollowUp] = useState<FollowUpDraft>({
    note: "",
    date: followUpDateIn(7),
  });

  const { contactId, createName } = lockedContact
    ? { contactId: lockedContact.id, createName: "" }
    : resolvePerson(person, contacts);
  const hasPerson = Boolean(contactId || createName);
  const followUpMissingNote = withFollowUp && !followUp.note.trim();

  const [, formAction] = useActionState<ActionResult | null, FormData>(
    async (prev, formData) => {
      const action = editing ? updateInteractionForm : logTouchForm;
      const result = await action(prev, formData);
      if (result.ok) {
        success(result.message ?? (editing ? "Log updated" : "Logged"));
        onDone?.();
      } else {
        error(result.error);
      }
      return result;
    },
    null
  );

  const dateChip =
    date === today() ? "today" : date === yesterday() ? "yesterday" : "custom";

  return (
    <form
      action={fd => startTransition(() => formAction(fd))}
      className="space-y-5"
      aria-label={
        editing
          ? "Edit log"
          : lockedContact
            ? `Log an interaction with ${lockedContact.name}`
            : "Log an interaction"
      }
      onKeyDown={e => {
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          if (hasPerson && !followUpMissingNote)
            e.currentTarget.requestSubmit();
        }
      }}
    >
      {editing && <input type="hidden" name="id" value={editing.id} />}
      <input type="hidden" name="contactId" value={contactId} />
      <input type="hidden" name="name" value={createName} />
      <input type="hidden" name="relationship" value={person.relationship} />
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="date" value={date} />
      <input
        type="hidden"
        name="topics"
        value={serializeTopics(topics) ?? ""}
      />
      {withFollowUp && (
        <>
          <input type="hidden" name="followUpNote" value={followUp.note} />
          <input type="hidden" name="followUpDate" value={followUp.date} />
        </>
      )}

      {lockedContact ? (
        <div className="flex items-center gap-3">
          <PersonAvatar id={lockedContact.id} name={lockedContact.name} />
          <p className="font-medium text-slate-800 dark:text-slate-100">
            {lockedContact.name}
          </p>
        </div>
      ) : (
        <PersonCombobox
          contacts={contacts}
          value={person}
          onChange={setPerson}
        />
      )}

      <fieldset>
        <legend className="label">How</legend>
        <div className="grid grid-cols-4 gap-2">
          {INTERACTION_TYPES.map(t => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => setType(t)}
              className={clsx(
                "flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-lg border text-xs font-medium transition",
                type === t
                  ? "border-brand-500 bg-brand-50 text-brand-800 dark:border-brand-400 dark:bg-brand-950 dark:text-brand-200"
                  : "border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-300 dark:hover:bg-slate-700"
              )}
            >
              <Icon name={TYPE_ICONS[t] ?? "users"} className="h-5 w-5" />
              {INTERACTION_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="label">When</legend>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={dateChip === "today"}
            onClick={() => setDate(today())}
            className={clsx(
              "chip",
              dateChip === "today" ? "chip-active" : "chip-idle"
            )}
          >
            Today
          </button>
          <button
            type="button"
            aria-pressed={dateChip === "yesterday"}
            onClick={() => setDate(yesterday())}
            className={clsx(
              "chip",
              dateChip === "yesterday" ? "chip-active" : "chip-idle"
            )}
          >
            Yesterday
          </button>
          <label htmlFor={`${uid}-date`} className="sr-only">
            Date
          </label>
          <input
            id={`${uid}-date`}
            type="date"
            className="input w-full sm:w-auto"
            value={date}
            max={today()}
            onChange={e => e.target.value && setDate(e.target.value)}
          />
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor={`${uid}-note`}>
          Notes <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id={`${uid}-note`}
          name="summary"
          className="input"
          rows={3}
          placeholder="What did you talk about? Anything to remember next time?"
          value={note}
          onChange={e => setNote(e.target.value)}
          {...(lockedContact && !editing ? { "data-autofocus": true } : {})}
        />
      </div>

      <TopicInput
        id={`${uid}-topic`}
        topics={topics}
        onChange={setTopics}
        suggestions={suggestedTopics}
      />

      {!editing && (
        <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-700">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                Set a follow-up
              </p>
              <p className="text-xs text-muted">
                A promise to keep or a next step. It shows up on Today.
              </p>
            </div>
            <Switch
              checked={withFollowUp}
              onChange={setWithFollowUp}
              label="Set a follow-up"
            />
          </div>
          {withFollowUp && (
            <div className="mt-3">
              <FollowUpFields
                value={followUp}
                onChange={setFollowUp}
                autoFocus
              />
            </div>
          )}
        </div>
      )}

      <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 dark:border-slate-700 sm:flex-row sm:items-center sm:justify-end">
        <span className="hidden text-xs text-muted sm:mr-auto sm:inline">
          <kbd className="font-sans">⌘</kbd>/
          <kbd className="font-sans">Ctrl</kbd> + Enter to save
        </span>
        {onCancel && (
          <button type="button" className="btn-ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
        <SubmitButton
          className="btn-primary"
          disabled={!hasPerson || followUpMissingNote}
        >
          {editing
            ? "Save changes"
            : createName
              ? `Add ${createName} & log`
              : "Log it"}
        </SubmitButton>
      </div>
    </form>
  );
}
