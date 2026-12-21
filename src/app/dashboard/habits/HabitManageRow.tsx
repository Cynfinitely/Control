"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import SubmitIconButton from "@/components/SubmitIconButton";
import Icon from "@/components/Icon";
import { moveHabit, renameHabit, setHabitArchived } from "./actions";

export default function HabitManageRow({
  id,
  name,
  archived,
  isFirst,
  isLast,
}: {
  id: string;
  name: string;
  archived: boolean;
  isFirst: boolean;
  isLast: boolean;
}) {
  const [editing, setEditing] = useState(false);

  if (editing) {
    return (
      <li className="py-2">
        <ActionForm
          action={renameHabit}
          onSuccess={() => setEditing(false)}
          className="flex flex-wrap gap-2"
        >
          <input type="hidden" name="id" value={id} />
          <input
            name="name"
            className="input flex-1"
            defaultValue={name}
            maxLength={60}
            aria-label={`New name for ${name}`}
            required
          />
          <SubmitButton className="btn-primary btn-sm">Save</SubmitButton>
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => setEditing(false)}
          >
            Cancel
          </button>
        </ActionForm>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-1 py-1.5">
      <span className="min-w-0 flex-1 truncate text-sm">{name}</span>
      {!archived && (
        <>
          {(["up", "down"] as const).map(direction => (
            <ActionForm
              key={direction}
              action={moveHabit}
              successMessage={false}
            >
              <input type="hidden" name="id" value={id} />
              <input type="hidden" name="direction" value={direction} />
              <SubmitIconButton
                className="btn-icon"
                aria-label={`Move ${name} ${direction}`}
                disabled={direction === "up" ? isFirst : isLast}
                icon={
                  <Icon
                    name={direction === "up" ? "chevronUp" : "chevronDown"}
                    className="h-4 w-4"
                  />
                }
              />
            </ActionForm>
          ))}
          <button
            type="button"
            className="btn-icon"
            aria-label={`Rename ${name}`}
            onClick={() => setEditing(true)}
          >
            <Icon name="pencil" className="h-4 w-4" />
          </button>
        </>
      )}
      <ActionForm
        action={setHabitArchived}
        confirm={
          archived
            ? undefined
            : {
                title: `Archive “${name}”?`,
                message:
                  "It disappears from Today and the week. Its history is kept and you can restore it.",
                confirmLabel: "Archive",
                variant: "default",
              }
        }
      >
        <input type="hidden" name="id" value={id} />
        <input
          type="hidden"
          name="archive"
          value={archived ? "false" : "true"}
        />
        <SubmitButton className="btn-ghost btn-sm min-h-[40px]">
          {archived ? "Restore" : "Archive"}
        </SubmitButton>
      </ActionForm>
    </li>
  );
}
