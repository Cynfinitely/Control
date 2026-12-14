"use client";

import Link from "next/link";
import Icon from "@/components/Icon";
import { birthdayLabel, plural } from "@/lib/networking-rhythm";
import { followUpDueLabel, type ComingUpItem } from "@/lib/networking-queue";
import PersonAvatar from "../ui/PersonAvatar";
import { useQuickLog } from "../ui/QuickLog";

function describe(item: ComingUpItem): { icon: string; text: string } {
  if (item.kind === "birthday") {
    return {
      icon: "sparkles",
      text: `Birthday · ${birthdayLabel(item.birthday)}`,
    };
  }
  if (item.kind === "followup") {
    return {
      icon: "flag",
      text: `${followUpDueLabel(item.followUp.daysUntil)}: ${item.followUp.note}`,
    };
  }
  return {
    icon: "repeat",
    text:
      item.daysUntil === 0
        ? "Due today"
        : `Due in ${plural(item.daysUntil, "day")}`,
  };
}

export default function ComingUpList({ items }: { items: ComingUpItem[] }) {
  const { openLog } = useQuickLog();
  return (
    <ul className="divide-y divide-slate-100 dark:divide-slate-700">
      {items.map(item => {
        const contact =
          item.kind === "followup" ? item.followUp.contact : item.contact;
        const { icon, text } = describe(item);
        const key = `${item.kind}-${item.kind === "followup" ? item.followUp.id : contact.id}`;
        return (
          <li key={key} className="flex items-center gap-3 px-4 py-2.5">
            <PersonAvatar id={contact.id} name={contact.name} size="sm" />
            <div className="min-w-0 flex-1">
              <Link
                href={`/dashboard/networking/${contact.id}`}
                className="text-sm font-medium text-slate-800 hover:underline dark:text-slate-100"
              >
                {contact.name}
              </Link>
              <p className="flex items-center gap-1 truncate text-xs text-muted">
                <Icon name={icon} className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{text}</span>
              </p>
            </div>
            <button
              type="button"
              className="btn-icon h-9 w-9"
              onClick={() =>
                openLog({
                  id: contact.id,
                  name: contact.name,
                  relationship: contact.relationship,
                })
              }
              aria-label={`Log an interaction with ${contact.name}`}
              title="Log"
            >
              <Icon name="plus" className="h-4 w-4" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
