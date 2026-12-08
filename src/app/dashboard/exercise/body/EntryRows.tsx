"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import Icon from "@/components/Icon";
import NumberStepper from "@/components/NumberStepper";
import SubmitButton from "@/components/SubmitButton";
import SubmitIconButton from "@/components/SubmitIconButton";
import {
  deleteMeasurement,
  deleteWeight,
  updateMeasurement,
  updateWeight,
} from "../body-actions";

type Props = {
  id: string;
  dateLabel: string;
  dateValue: string;
};

function RowShell({
  dateLabel,
  value,
  sub,
  onEdit,
  editLabel,
  remove,
}: {
  dateLabel: string;
  value: string;
  sub?: string;
  onEdit: () => void;
  editLabel: string;
  remove: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-2 py-1 text-sm">
      <span className="w-24 shrink-0 text-muted">{dateLabel}</span>
      <span className="min-w-0 flex-1 font-medium tabular-nums text-slate-800 dark:text-slate-100">
        {value}
        {sub && <span className="ml-2 font-normal text-muted">{sub}</span>}
      </span>
      <button
        type="button"
        className="btn-icon"
        aria-label={editLabel}
        onClick={onEdit}
      >
        <Icon name="pencil" className="h-4 w-4" />
      </button>
      {remove}
    </li>
  );
}

function EditShell({
  action,
  id,
  dateValue,
  onDone,
  children,
}: {
  action: (formData: FormData) => Promise<unknown>;
  id: string;
  dateValue: string;
  onDone: () => void;
  children: React.ReactNode;
}) {
  return (
    <li className="py-2">
      <ActionForm
        action={action}
        onSuccess={onDone}
        className="flex flex-wrap items-end gap-2"
      >
        <input type="hidden" name="id" value={id} />
        <input
          type="date"
          name="date"
          aria-label="Date"
          defaultValue={dateValue}
          className="input min-h-[44px] w-auto"
        />
        {children}
        <SubmitButton className="btn-primary touch-target">Save</SubmitButton>
        <button
          type="button"
          className="btn-ghost touch-target"
          onClick={onDone}
        >
          Cancel
        </button>
      </ActionForm>
    </li>
  );
}

export function WeightEntryRow({
  id,
  dateLabel,
  dateValue,
  weightKg,
  bodyFatPct,
}: Props & { weightKg: number; bodyFatPct: number | null }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <EditShell
        action={updateWeight}
        id={id}
        dateValue={dateValue}
        onDone={() => setEditing(false)}
      >
        <NumberStepper
          name="weightKg"
          label="Weight"
          defaultValue={weightKg}
          step={0.1}
          decimal
          unit="kg"
          className="w-40"
        />
        <NumberStepper
          name="bodyFatPct"
          label="Body fat"
          defaultValue={bodyFatPct ?? ""}
          step={0.5}
          decimal
          unit="%"
          className="w-36"
        />
      </EditShell>
    );
  }
  return (
    <RowShell
      dateLabel={dateLabel}
      value={`${weightKg} kg`}
      sub={bodyFatPct != null ? `${bodyFatPct}% fat` : undefined}
      editLabel={`Edit weigh-in from ${dateLabel}`}
      onEdit={() => setEditing(true)}
      remove={
        <ActionForm
          action={deleteWeight}
          confirm={{ title: `Delete ${weightKg} kg from ${dateLabel}?` }}
        >
          <input type="hidden" name="id" value={id} />
          <SubmitIconButton
            className="btn-icon-danger"
            aria-label={`Delete weigh-in from ${dateLabel}`}
            icon={<Icon name="trash" className="h-4 w-4" />}
          />
        </ActionForm>
      }
    />
  );
}

export function MeasurementEntryRow({
  id,
  dateLabel,
  dateValue,
  siteLabel,
  valueCm,
}: Props & { siteLabel: string; valueCm: number }) {
  const [editing, setEditing] = useState(false);
  if (editing) {
    return (
      <EditShell
        action={updateMeasurement}
        id={id}
        dateValue={dateValue}
        onDone={() => setEditing(false)}
      >
        <NumberStepper
          name="valueCm"
          label={siteLabel}
          defaultValue={valueCm}
          step={0.5}
          decimal
          unit="cm"
          className="w-40"
        />
      </EditShell>
    );
  }
  return (
    <RowShell
      dateLabel={dateLabel}
      value={`${valueCm} cm`}
      editLabel={`Edit ${siteLabel} from ${dateLabel}`}
      onEdit={() => setEditing(true)}
      remove={
        <ActionForm
          action={deleteMeasurement}
          confirm={{
            title: `Delete ${siteLabel} ${valueCm} cm from ${dateLabel}?`,
          }}
        >
          <input type="hidden" name="id" value={id} />
          <SubmitIconButton
            className="btn-icon-danger"
            aria-label={`Delete ${siteLabel} from ${dateLabel}`}
            icon={<Icon name="trash" className="h-4 w-4" />}
          />
        </ActionForm>
      }
    />
  );
}
