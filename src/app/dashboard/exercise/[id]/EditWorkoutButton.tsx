"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import FormField from "@/components/FormField";
import Icon from "@/components/Icon";
import Modal from "@/components/Modal";
import NumberStepper from "@/components/NumberStepper";
import SubmitButton from "@/components/SubmitButton";
import { updateWorkout } from "../actions";

export type EditableWorkout = {
  id: string;
  name: string;
  activityType: string;
  walkKind: string | null;
  dateValue: string;
  durationMin: number | null;
  distanceM: number | null;
  notes: string | null;
};

export default function EditWorkoutButton({
  workout: w,
}: {
  workout: EditableWorkout;
}) {
  const [open, setOpen] = useState(false);
  const inKm = w.activityType === "run" || w.activityType === "walk";
  const hasDistance = w.activityType !== "gym";
  const distanceDefault =
    w.distanceM == null
      ? ""
      : inKm
        ? String(w.distanceM / 1000)
        : String(w.distanceM);

  return (
    <>
      <button
        type="button"
        className="btn-ghost touch-target"
        onClick={() => setOpen(true)}
      >
        <Icon name="pencil" className="h-4 w-4" />
        Edit
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Edit workout">
        <ActionForm
          action={updateWorkout}
          onSuccess={() => setOpen(false)}
          className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        >
          <input type="hidden" name="id" value={w.id} />
          <FormField label="Name" className="sm:col-span-2" required>
            {(_id, aria) => (
              <input
                {...aria}
                name="name"
                defaultValue={w.name}
                maxLength={100}
                required
                className="input"
              />
            )}
          </FormField>
          <FormField label="Date">
            {(_id, aria) => (
              <input
                {...aria}
                name="date"
                type="date"
                defaultValue={w.dateValue}
                className="input min-h-[44px]"
              />
            )}
          </FormField>
          <FormField label="Duration (min)">
            {(id, aria) => (
              <NumberStepper
                {...aria}
                id={id}
                name="durationMin"
                label="Duration"
                defaultValue={w.durationMin ?? ""}
                step={5}
                unit="min"
              />
            )}
          </FormField>
          {hasDistance && (
            <FormField label={inKm ? "Distance (km)" : "Distance (m)"}>
              {(id, aria) => (
                <NumberStepper
                  {...aria}
                  id={id}
                  name={inKm ? "distanceKm" : "distanceM"}
                  label="Distance"
                  defaultValue={distanceDefault}
                  step={inKm ? 0.5 : 50}
                  decimal={inKm}
                  unit={inKm ? "km" : "m"}
                />
              )}
            </FormField>
          )}
          {w.activityType === "walk" && (
            <FormField label="Where">
              {(_id, aria) => (
                <select
                  {...aria}
                  name="walkKind"
                  defaultValue={w.walkKind ?? "outdoor"}
                  className="input min-h-[44px]"
                >
                  <option value="outdoor">Outdoor</option>
                  <option value="indoor">Indoor (treadmill)</option>
                </select>
              )}
            </FormField>
          )}
          <FormField label="Notes" className="sm:col-span-2">
            {(_id, aria) => (
              <textarea
                {...aria}
                name="notes"
                defaultValue={w.notes ?? ""}
                maxLength={500}
                rows={3}
                className="input"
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
