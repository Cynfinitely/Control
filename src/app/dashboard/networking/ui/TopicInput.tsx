"use client";

import { useState } from "react";
import IconButton from "@/components/IconButton";

/** Chip input for topics, with one-tap suggestions from earlier logs. */
export default function TopicInput({
  id,
  topics,
  onChange,
  suggestions,
}: {
  id: string;
  topics: string[];
  onChange: (topics: string[]) => void;
  suggestions: string[];
}) {
  const [draft, setDraft] = useState("");

  function add(raw: string) {
    const topic = raw.replace(/,/g, "").trim();
    setDraft("");
    if (!topic) return;
    if (topics.some(t => t.toLowerCase() === topic.toLowerCase())) return;
    onChange([...topics, topic]);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if ((e.key === "Enter" && !e.metaKey && !e.ctrlKey) || e.key === ",") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && topics.length > 0) {
      onChange(topics.slice(0, -1));
    }
  }

  const unused = suggestions
    .filter(t => !topics.some(x => x.toLowerCase() === t.toLowerCase()))
    .filter(t => !draft || t.toLowerCase().includes(draft.toLowerCase()))
    .slice(0, 8);

  return (
    <div>
      <label className="label" htmlFor={id}>
        Topics <span className="font-normal text-muted">(optional)</span>
      </label>
      <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 py-1 shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-100 dark:border-slate-600 dark:bg-slate-800 dark:focus-within:ring-brand-700/30">
        {topics.map(topic => (
          <span key={topic} className="badge-brand py-0 pr-0">
            {topic}
            <IconButton
              icon="x"
              aria-label={`Remove topic ${topic}`}
              className="h-7 w-7 text-brand-700 dark:text-brand-300"
              iconClassName="h-3.5 w-3.5"
              onClick={() => onChange(topics.filter(t => t !== topic))}
            />
          </span>
        ))}
        <input
          id={id}
          className="min-w-[8rem] flex-1 border-0 bg-transparent px-1 py-1.5 text-sm text-slate-800 outline-none focus-visible:outline-none dark:text-slate-100"
          placeholder={
            topics.length === 0 ? "work, kids, travel…" : "Add topic"
          }
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => add(draft)}
          aria-describedby={`${id}-hint`}
          autoComplete="off"
        />
      </div>
      <p id={`${id}-hint`} className="sr-only">
        Press Enter or comma to add a topic.
      </p>
      {unused.length > 0 && (
        <div
          className="mt-2 flex flex-wrap gap-1.5"
          role="group"
          aria-label="Suggested topics"
        >
          {unused.map(topic => (
            <button
              key={topic}
              type="button"
              className="chip chip-idle min-h-[32px] px-2.5 text-xs"
              onMouseDown={e => e.preventDefault()}
              onClick={() => add(topic)}
              aria-label={`Add topic ${topic}`}
            >
              + {topic}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
