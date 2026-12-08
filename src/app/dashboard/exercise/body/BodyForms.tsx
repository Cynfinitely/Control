"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import FormField from "@/components/FormField";
import Icon from "@/components/Icon";
import Modal from "@/components/Modal";
import NumberStepper from "@/components/NumberStepper";
import SubmitButton from "@/components/SubmitButton";
import { MEASUREMENT_SITES } from "@/lib/exercise/body";
import { logMeasurements, logWeight, saveBodyProfile } from "../body-actions";
import { DateChips } from "../LogFields";

/** Quick weigh-in: weight prefilled from the last entry, optional body fat. */
export function WeighInForm({
  todayValue,
  lastWeight,
  lastFat,
}: {
  todayValue: string;
  lastWeight: number | null;
  lastFat: number | null;
}) {
  return (
    <ActionForm
      action={logWeight}
      successMessage="Weight logged"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1"
    >
      <FormField label="Weight" required>
        {(id, aria) => (
          <NumberStepper
            {...aria}
            id={id}
            name="weightKg"
            label="Weight"
            defaultValue={lastWeight ?? ""}
            step={0.1}
            decimal
            unit="kg"
            placeholder="75"
            required
          />
        )}
      </FormField>
      <FormField
        label={
          <>
            Body fat <span className="font-normal text-muted">(optional)</span>
          </>
        }
      >
        {(id, aria) => (
          <NumberStepper
            {...aria}
            id={id}
            name="bodyFatPct"
            label="Body fat"
            step={0.5}
            decimal
            unit="%"
            placeholder={lastFat ? String(lastFat) : "18"}
          />
        )}
      </FormField>
      <div className="sm:col-span-2 lg:col-span-1">
        <DateChips todayValue={todayValue} />
      </div>
      <div className="sm:col-span-2 lg:col-span-1">
        <SubmitButton className="btn-primary touch-target w-full sm:w-auto">
          <Icon name="check" className="h-4 w-4" />
          Log weigh-in
        </SubmitButton>
      </div>
    </ActionForm>
  );
}

/** Height, goal weight and goal date, edited in a dialog. */
export function BodySettingsButton({
  heightCm,
  goalWeightKg,
  goalDateValue,
}: {
  heightCm: number | null;
  goalWeightKg: number | null;
  goalDateValue: string;
}) {
  const [open, setOpen] = useState(false);
  const unset = heightCm == null && goalWeightKg == null;
  return (
    <>
      <button
        type="button"
        className={
          unset ? "btn-primary touch-target" : "btn-ghost touch-target"
        }
        onClick={() => setOpen(true)}
      >
        <Icon name={unset ? "target" : "settings"} className="h-4 w-4" />
        {unset ? "Set goal & height" : "Goal & height"}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Goal & height"
        description="Height is used for BMI. The goal draws a line on your chart and estimates when you'll get there."
      >
        <ActionForm
          action={saveBodyProfile}
          onSuccess={() => setOpen(false)}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <FormField label="Height">
            {(id, aria) => (
              <NumberStepper
                {...aria}
                id={id}
                name="heightCm"
                label="Height"
                defaultValue={heightCm ?? ""}
                step={1}
                decimal
                unit="cm"
                placeholder="175"
              />
            )}
          </FormField>
          <FormField label="Goal weight">
            {(id, aria) => (
              <NumberStepper
                {...aria}
                id={id}
                name="goalWeightKg"
                label="Goal weight"
                defaultValue={goalWeightKg ?? ""}
                step={0.5}
                decimal
                unit="kg"
                placeholder="72"
              />
            )}
          </FormField>
          <FormField
            label={
              <>
                Target date{" "}
                <span className="font-normal text-muted">(optional)</span>
              </>
            }
            className="sm:col-span-2"
          >
            {(_id, aria) => (
              <input
                {...aria}
                type="date"
                name="goalDate"
                defaultValue={goalDateValue}
                className="input min-h-[44px] sm:w-56"
              />
            )}
          </FormField>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              className="btn-ghost touch-target"
              onClick={() => setOpen(false)}
            >
              Cancel
            </button>
            <SubmitButton className="btn-primary touch-target">
              Save
            </SubmitButton>
          </div>
        </ActionForm>
      </Modal>
    </>
  );
}

/**
 * Log several sites in one go. Each preset site shows its last value as a
 * placeholder; blanks are skipped.
 */
export function MeasurementsForm({
  todayValue,
  latest,
}: {
  todayValue: string;
  /** Latest value per site key, for placeholders. */
  latest: Record<string, number>;
}) {
  const [showAll, setShowAll] = useState(false);
  // Sites already tracked first, then the rest of the presets on demand.
  const tracked = MEASUREMENT_SITES.filter(s => latest[s.value] != null);
  const primary = tracked.length > 0 ? tracked : MEASUREMENT_SITES.slice(0, 4);
  const rest = MEASUREMENT_SITES.filter(s => !primary.includes(s));
  const visible = showAll ? [...primary, ...rest] : primary;

  return (
    <ActionForm action={logMeasurements} resetOnSuccess className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
        {visible.map(site => (
          <FormField key={site.value} label={site.label}>
            {(id, aria) => (
              <NumberStepper
                {...aria}
                id={id}
                name={`site:${site.value}`}
                label={site.label}
                step={0.5}
                decimal
                unit="cm"
                placeholder={
                  latest[site.value] != null ? String(latest[site.value]) : ""
                }
              />
            )}
          </FormField>
        ))}
      </div>
      {rest.length > 0 && (
        <button
          type="button"
          className="link text-sm"
          aria-expanded={showAll}
          onClick={() => setShowAll(v => !v)}
        >
          {showAll ? "Fewer sites" : `More sites (${rest.length})`}
        </button>
      )}
      <details className="group rounded-lg border border-dashed border-slate-300 px-3 py-2 dark:border-slate-600">
        <summary className="cursor-pointer text-sm font-medium text-slate-700 dark:text-slate-200">
          Custom site
        </summary>
        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Site">
            {(_id, aria) => (
              <input
                {...aria}
                name="customSite"
                maxLength={40}
                className="input"
                placeholder="e.g. forearm"
              />
            )}
          </FormField>
          <FormField label="Value">
            {(id, aria) => (
              <NumberStepper
                {...aria}
                id={id}
                name="customValue"
                label="Custom site value"
                step={0.5}
                decimal
                unit="cm"
              />
            )}
          </FormField>
        </div>
      </details>
      <DateChips todayValue={todayValue} />
      <SubmitButton className="btn-primary touch-target w-full sm:w-auto">
        <Icon name="check" className="h-4 w-4" />
        Log measurements
      </SubmitButton>
    </ActionForm>
  );
}
