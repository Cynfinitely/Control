"use client";

import { useId, useRef, useState } from "react";
import clsx from "clsx";
import ActionForm from "@/components/ActionForm";
import Icon from "@/components/Icon";
import SubmitButton from "@/components/SubmitButton";
import { normalizeExerciseName } from "@/lib/exercise/strength";
import { filterNames } from "@/lib/exercise/suggest";
import { addExercise } from "./actions";

const CHIP_COUNT = 8;
const LIST_LIMIT = 8;

/**
 * Add an exercise to a session: one-tap chips for the most likely exercises,
 * plus a type-ahead combobox over the user's history and a common list.
 * The parent should key this by exercise count so it resets after each add.
 */
export default function ExercisePicker({
  workoutId,
  suggestions,
  existing,
}: {
  workoutId: string;
  /** Ranked names (rankExerciseNames). */
  suggestions: readonly string[];
  /** Names already in this session; hidden from the chips. */
  existing: readonly string[];
}) {
  const inputId = useId();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const taken = new Set(existing.map(normalizeExerciseName));
  const available = suggestions.filter(
    n => !taken.has(normalizeExerciseName(n))
  );
  const chips = available.slice(0, CHIP_COUNT);
  const matches = query.trim()
    ? filterNames(available, query).slice(0, LIST_LIMIT)
    : [];
  const showList = open && matches.length > 0;

  function submitName(name: string) {
    if (!inputRef.current) return;
    inputRef.current.value = name;
    setQuery(name);
    setOpen(false);
    inputRef.current.form?.requestSubmit();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" && matches.length) {
      e.preventDefault();
      setOpen(true);
      setActive(i => (i + 1) % matches.length);
    } else if (e.key === "ArrowUp" && matches.length) {
      e.preventDefault();
      setOpen(true);
      setActive(i => (i <= 0 ? matches.length - 1 : i - 1));
    } else if (e.key === "Enter" && showList && active >= 0) {
      e.preventDefault();
      submitName(matches[active]);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <ActionForm
      action={addExercise}
      successMessage="Exercise added"
      onSuccess={() => {
        setQuery("");
        setActive(-1);
        inputRef.current?.focus();
      }}
      className="space-y-3"
    >
      <input type="hidden" name="workoutId" value={workoutId} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="relative min-w-0 flex-1">
          <label htmlFor={inputId} className="label">
            Add exercise
          </label>
          <div className="relative">
            <Icon
              name="search"
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            />
            <input
              ref={inputRef}
              id={inputId}
              name="name"
              role="combobox"
              aria-expanded={showList}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={
                showList && active >= 0 ? `${listId}-${active}` : undefined
              }
              autoComplete="off"
              maxLength={100}
              required
              value={query}
              onChange={e => {
                setQuery(e.target.value);
                setOpen(true);
                setActive(-1);
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onKeyDown={onKeyDown}
              placeholder="Search or type a new exercise"
              className="input min-h-[44px] pl-9"
            />
          </div>
          {showList && (
            <ul
              id={listId}
              role="listbox"
              aria-label="Suggestions"
              className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-800"
            >
              {matches.map((name, i) => (
                <li
                  key={name}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  // mousedown, not click, so the input's blur doesn't close
                  // the list before the choice lands.
                  onMouseDown={e => {
                    e.preventDefault();
                    submitName(name);
                  }}
                  onMouseEnter={() => setActive(i)}
                  className={clsx(
                    "flex min-h-[40px] cursor-pointer items-center px-3 text-sm",
                    i === active
                      ? "bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200"
                      : "text-slate-700 dark:text-slate-200"
                  )}
                >
                  {name}
                </li>
              ))}
            </ul>
          )}
        </div>
        <SubmitButton className="btn-primary touch-target">
          <Icon name="plus" className="h-4 w-4" />
          Add
        </SubmitButton>
      </div>
      {chips.length > 0 && (
        <div>
          <p className="eyebrow mb-1.5">Quick add</p>
          <div className="flex flex-wrap gap-1.5">
            {chips.map(name => (
              <button
                key={name}
                type="button"
                onClick={() => submitName(name)}
                className="chip chip-idle"
              >
                <Icon name="plus" className="h-3.5 w-3.5" />
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
    </ActionForm>
  );
}
