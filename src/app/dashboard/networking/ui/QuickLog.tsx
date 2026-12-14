"use client";

import { createContext, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import Icon from "@/components/Icon";
import Modal from "@/components/Modal";
import { useToast } from "@/components/Toast";
import type { ComposerContact } from "@/lib/queries/networking";
import LogComposer, { type EditableInteraction } from "./LogComposer";
import PersonFormModal from "./PersonFormModal";

type DialogState =
  | { mode: "log"; contact?: ComposerContact }
  | { mode: "edit"; contact: ComposerContact; interaction: EditableInteraction }
  | { mode: "add"; initialName?: string }
  | null;

type QuickLogApi = {
  openLog: (contact?: ComposerContact) => void;
  editLog: (contact: ComposerContact, interaction: EditableInteraction) => void;
  openAddPerson: (initialName?: string) => void;
};

const QuickLogContext = createContext<QuickLogApi | null>(null);

export function useQuickLog(): QuickLogApi {
  const api = useContext(QuickLogContext);
  if (!api) throw new Error("useQuickLog must be used inside QuickLogProvider");
  return api;
}

/**
 * One log dialog and one add-person dialog for the whole networking area, so
 * every "Log" button opens the same fast composer, prefilled.
 */
export default function QuickLogProvider({
  contacts,
  suggestedTopics,
  initialPersonId,
  children,
}: {
  contacts: ComposerContact[];
  suggestedTopics: string[];
  /** `?person=<id>`: open the log dialog for this person on load. */
  initialPersonId?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = useState<DialogState>(() => {
    const c = contacts.find(x => x.id === initialPersonId);
    return c ? { mode: "log", contact: c } : null;
  });
  // A fresh key per opening resets the composer's state.
  const [openCount, setOpenCount] = useState(0);

  function open(next: DialogState) {
    setOpenCount(n => n + 1);
    setDialog(next);
  }

  function close() {
    setDialog(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has("person")) {
      url.searchParams.delete("person");
      router.replace(`${url.pathname}${url.search}`, { scroll: false });
    }
  }

  const api: QuickLogApi = {
    openLog: contact => open({ mode: "log", contact }),
    editLog: (contact, interaction) =>
      open({ mode: "edit", contact, interaction }),
    openAddPerson: initialName => open({ mode: "add", initialName }),
  };

  const logDialog =
    dialog?.mode === "log" || dialog?.mode === "edit" ? dialog : null;

  return (
    <QuickLogContext.Provider value={api}>
      {children}
      <Modal
        open={logDialog !== null}
        onClose={close}
        size="lg"
        title={
          logDialog?.mode === "edit"
            ? "Edit log"
            : logDialog?.contact
              ? `Log with ${logDialog.contact.name}`
              : "Log an interaction"
        }
      >
        {logDialog && (
          <LogComposer
            key={openCount}
            contacts={contacts}
            suggestedTopics={suggestedTopics}
            lockedContact={logDialog.contact}
            editing={
              logDialog.mode === "edit" ? logDialog.interaction : undefined
            }
            onDone={close}
            onCancel={close}
          />
        )}
      </Modal>
      {dialog?.mode === "add" && (
        <PersonFormModal
          key={openCount}
          open
          onClose={close}
          initialName={dialog.initialName}
          onCreated={created => {
            toast.success(`Added ${created.name}`, {
              label: "Log a chat",
              onClick: () => open({ mode: "log", contact: created }),
            });
          }}
        />
      )}
    </QuickLogContext.Provider>
  );
}

export function LogButton({
  contact,
  label = "Log",
  variant = "ghost",
  className,
}: {
  contact?: ComposerContact;
  label?: string;
  variant?: "primary" | "ghost" | "small";
  className?: string;
}) {
  const { openLog } = useQuickLog();
  return (
    <button
      type="button"
      onClick={() => openLog(contact)}
      className={clsx(
        variant === "primary" && "btn-primary",
        variant === "ghost" && "btn-ghost",
        variant === "small" && "btn-ghost btn-sm min-h-[36px]",
        className
      )}
      aria-label={
        contact && label === "Log"
          ? `Log an interaction with ${contact.name}`
          : undefined
      }
    >
      <Icon name="plus" className="h-4 w-4" />
      {label}
    </button>
  );
}

export function AddPersonButton({ className }: { className?: string }) {
  const { openAddPerson } = useQuickLog();
  return (
    <button
      type="button"
      onClick={() => openAddPerson()}
      className={clsx("btn-ghost", className)}
    >
      <Icon name="users" className="h-4 w-4" />
      Add person
    </button>
  );
}
