"use client";

import { useState } from "react";
import Modal from "@/components/Modal";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { createFollowUp } from "../follow-up-actions";
import FollowUpFields, {
  followUpDateIn,
  type FollowUpDraft,
} from "./FollowUpFields";

export default function AddFollowUpModal({
  open,
  onClose,
  contactId,
  contactName,
}: {
  open: boolean;
  onClose: () => void;
  contactId: string;
  contactName: string;
}) {
  const [draft, setDraft] = useState<FollowUpDraft>({
    note: "",
    date: followUpDateIn(7),
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Follow up with ${contactName}`}
      description="A promise to keep or a next step. You'll see it on Today and get a reminder when it's due."
    >
      <ActionForm
        action={createFollowUp}
        onSuccess={onClose}
        className="space-y-5"
      >
        <input type="hidden" name="contactId" value={contactId} />
        <input type="hidden" name="note" value={draft.note} />
        <input type="hidden" name="dueDate" value={draft.date} />
        <FollowUpFields value={draft} onChange={setDraft} autoFocus />
        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 dark:border-slate-700 sm:flex-row sm:justify-end">
          <button type="button" className="btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <SubmitButton className="btn-primary" disabled={!draft.note.trim()}>
            Add follow-up
          </SubmitButton>
        </div>
      </ActionForm>
    </Modal>
  );
}
