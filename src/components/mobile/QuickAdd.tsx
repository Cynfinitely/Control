"use client";
import { useRef, useState } from "react";
import { usePathname } from "next/navigation";
import HomeQuickActions from "@/app/dashboard/HomeQuickActions";
import type { ModuleId } from "@/lib/modules";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { expense } from "@/app/dashboard/mobile-actions";
export default function QuickAdd({ disabled }: { disabled: ModuleId[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [key, setKey] = useState("");
  const pathname = usePathname();
  return (
    <>
      <button
        className="order-2 flex min-h-14 flex-1 flex-col items-center justify-center text-[11px] font-semibold"
        onClick={() => dialog.current?.showModal()}
      >
        <span
          className="rounded-full bg-brand-600 px-4 text-xl text-white"
          aria-hidden
        >
          +
        </span>
        Add
      </button>
      <dialog
        key={pathname}
        ref={dialog}
        aria-label="Quick actions"
        className="fixed inset-x-0 bottom-0 top-auto mx-auto mb-0 max-h-[85dvh] w-full max-w-md overflow-auto rounded-t-3xl bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] text-slate-900 backdrop:bg-black/40 dark:bg-slate-900 dark:text-white"
        onClose={() => setKey("")}
        onClick={e => {
          if (e.target instanceof Element && e.target.closest("a"))
            dialog.current?.close();
        }}
      >
        <button
          className="btn-ghost float-right min-h-11"
          onClick={() => dialog.current?.close()}
        >
          Close
        </button>
        {key ? (
          <ActionForm
            action={expense}
            onSuccess={() => dialog.current?.close()}
            className="space-y-4"
          >
            <h2 className="section-title">Add expense</h2>
            <input name="operation" value={key} type="hidden" />
            <label className="block">
              Description
              <input required name="description" className="input" />
            </label>
            <label className="block">
              Amount (€)
              <input
                required
                inputMode="decimal"
                name="amount"
                className="input"
              />
            </label>
            <SubmitButton className="btn-primary">Save expense</SubmitButton>
          </ActionForm>
        ) : (
          <HomeQuickActions
            disabledModules={disabled}
            onExpense={() => setKey(crypto.randomUUID())}
            onDismiss={() => dialog.current?.close()}
          />
        )}
        <a className="btn-ghost mt-3 w-full" href="/pocket">
          Offline notebook
        </a>
      </dialog>
    </>
  );
}
