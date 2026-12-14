"use client";

import { useId, useMemo, useState } from "react";
import clsx from "clsx";
import {
  RELATIONSHIPS,
  RELATIONSHIP_LABELS,
  relationshipLabel,
} from "@/lib/contacts";
import type { ComposerContact } from "@/lib/queries/networking";
import PersonAvatar from "./PersonAvatar";

type Option =
  | { kind: "contact"; contact: ComposerContact }
  | { kind: "create"; name: string };

export type PersonChoice = {
  query: string;
  selectedId: string;
  relationship: string;
};

/** The person a choice resolves to: an existing id, or a name to create. */
export function resolvePerson(
  choice: PersonChoice,
  contacts: ComposerContact[]
) {
  const q = choice.query.trim();
  const exact = contacts.find(c => c.name.toLowerCase() === q.toLowerCase());
  const contactId = choice.selectedId || exact?.id || "";
  const createName = !contactId && q ? q : "";
  return { contactId, createName };
}

export default function PersonCombobox({
  contacts,
  value,
  onChange,
}: {
  contacts: ComposerContact[];
  value: PersonChoice;
  onChange: (next: PersonChoice) => void;
}) {
  const uid = useId();
  const listboxId = `${uid}-people`;
  const optionId = (i: number) => `${uid}-opt-${i}`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const matches = useMemo(() => {
    const q = value.query.trim().toLowerCase();
    if (!q) return contacts.slice(0, 8);
    // Names starting with the query first, then other matches.
    const starts = contacts.filter(c => c.name.toLowerCase().startsWith(q));
    const rest = contacts.filter(
      c =>
        !c.name.toLowerCase().startsWith(q) && c.name.toLowerCase().includes(q)
    );
    return [...starts, ...rest].slice(0, 8);
  }, [contacts, value.query]);

  const { createName } = resolvePerson(value, contacts);
  const options: Option[] = [
    ...matches.map(contact => ({ kind: "contact" as const, contact })),
    ...(createName ? [{ kind: "create" as const, name: createName }] : []),
  ];

  function choose(opt: Option) {
    if (opt.kind === "contact") {
      onChange({
        ...value,
        selectedId: opt.contact.id,
        query: opt.contact.name,
      });
    } else {
      onChange({ ...value, selectedId: "" });
    }
    setOpen(false);
    setActiveIndex(-1);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex(i =>
        options.length === 0 ? -1 : (i + 1) % options.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      setActiveIndex(i =>
        options.length === 0 ? -1 : i <= 0 ? options.length - 1 : i - 1
      );
    } else if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
      if (open && activeIndex >= 0 && options[activeIndex]) {
        e.preventDefault();
        choose(options[activeIndex]);
      }
    } else if (e.key === "Escape" && open) {
      // Close the list, not the dialog around it.
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      setActiveIndex(-1);
    }
  }

  return (
    <div className="relative">
      <label className="label" htmlFor={`${uid}-person`}>
        Who
      </label>
      <input
        id={`${uid}-person`}
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        aria-activedescendant={
          open && activeIndex >= 0 ? optionId(activeIndex) : undefined
        }
        aria-describedby={`${uid}-hint`}
        className="input"
        placeholder="Type a name"
        autoComplete="off"
        data-autofocus
        value={value.query}
        onChange={e => {
          onChange({ ...value, query: e.target.value, selectedId: "" });
          setOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={onKeyDown}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActiveIndex(-1);
        }}
      />
      <ul
        id={listboxId}
        role="listbox"
        aria-label="People"
        hidden={!open || options.length === 0}
        className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-600 dark:bg-slate-800"
      >
        {options.map((opt, i) => {
          const active = i === activeIndex;
          if (opt.kind === "create") {
            return (
              <li
                key="__create"
                id={optionId(i)}
                role="option"
                aria-selected={active}
                className={clsx(
                  "cursor-pointer border-t border-slate-100 px-3 py-2.5 text-sm font-medium text-brand-700 dark:border-slate-700 dark:text-brand-400",
                  active
                    ? "bg-brand-50 dark:bg-slate-700"
                    : "hover:bg-brand-50 dark:hover:bg-slate-700"
                )}
                onMouseDown={e => e.preventDefault()}
                onClick={() => choose(opt)}
              >
                + Add “{opt.name}” as a new person
              </li>
            );
          }
          const rel = relationshipLabel(opt.contact.relationship);
          return (
            <li
              key={opt.contact.id}
              id={optionId(i)}
              role="option"
              aria-selected={active}
              className={clsx(
                "flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm",
                active
                  ? "bg-slate-100 dark:bg-slate-700"
                  : "hover:bg-slate-50 dark:hover:bg-slate-700"
              )}
              onMouseDown={e => e.preventDefault()}
              onClick={() => choose(opt)}
            >
              <PersonAvatar
                id={opt.contact.id}
                name={opt.contact.name}
                size="sm"
              />
              <span className="min-w-0 flex-1 truncate font-medium text-slate-800 dark:text-slate-100">
                {opt.contact.name}
              </span>
              {rel && <span className="text-xs text-muted">{rel}</span>}
            </li>
          );
        })}
      </ul>
      <p id={`${uid}-hint`} className="hint" aria-live="polite">
        {createName
          ? `“${createName}” will be added as a new person when you save.`
          : contacts.length === 0
            ? "Type a name to add your first person."
            : null}
      </p>
      {createName && (
        <div className="mt-3">
          <span className="label" id={`${uid}-rel`}>
            Relationship
          </span>
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-labelledby={`${uid}-rel`}
          >
            {RELATIONSHIPS.map(r => (
              <button
                key={r}
                type="button"
                aria-pressed={value.relationship === r}
                onClick={() => onChange({ ...value, relationship: r })}
                className={clsx(
                  "chip",
                  value.relationship === r ? "chip-active" : "chip-idle"
                )}
              >
                {RELATIONSHIP_LABELS[r]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
