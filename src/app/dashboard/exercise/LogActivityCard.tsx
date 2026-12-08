"use client";

import { useLocalStorage } from "@/lib/use-client-store";
import { ACTIVITY_ICONS } from "@/lib/exercise/session";
import ActionForm from "@/components/ActionForm";
import ChoiceTiles, { type ChoiceTile } from "@/components/ChoiceTiles";
import FormField from "@/components/FormField";
import Icon from "@/components/Icon";
import SubmitButton from "@/components/SubmitButton";
import { createCardioWorkout, createGymWorkout } from "./actions";
import { DateChips, NotesField, QuickNumberField } from "./LogFields";
import { StartWorkoutForm } from "./ProgramsSection";

type ActivityType = "gym" | "run" | "walk" | "swim" | "other";

const OPTIONS: ChoiceTile<ActivityType>[] = [
  { value: "gym", label: "Gym", icon: ACTIVITY_ICONS.gym },
  { value: "run", label: "Run", icon: ACTIVITY_ICONS.run },
  { value: "walk", label: "Walk", icon: ACTIVITY_ICONS.walk },
  { value: "swim", label: "Swim", icon: ACTIVITY_ICONS.swim },
  { value: "other", label: "Other", icon: ACTIVITY_ICONS.other },
];

const STORAGE_KEY = "control:exercise:last-activity";

const DURATION_PRESETS = [15, 30, 45, 60, 90];

function isActivityType(value: unknown): value is ActivityType {
  return OPTIONS.some(o => o.value === value);
}

export type QuickProgram = { id: string; name: string };

function Duration({ placeholder }: { placeholder: string }) {
  return (
    <QuickNumberField
      label="Duration (min)"
      name="durationMin"
      presets={DURATION_PRESETS}
      step={5}
      unit="min"
      placeholder={placeholder}
    />
  );
}

function Submit({ children }: { children: React.ReactNode }) {
  return (
    <div className="sm:col-span-2">
      <SubmitButton className="btn-primary touch-target w-full sm:w-auto">
        <Icon name="check" className="h-4 w-4" />
        {children}
      </SubmitButton>
    </div>
  );
}

/**
 * One card for logging any activity: big type tiles plus the matching fields.
 * Each type posts to the same server actions as before.
 */
export default function LogActivityCard({
  todayValue,
  userId,
  programs,
}: {
  todayValue: string;
  userId: string;
  programs: readonly QuickProgram[];
}) {
  // Per user, so a shared browser does not carry one person's choice to the next.
  const [saved, setSaved] = useLocalStorage(`${STORAGE_KEY}:${userId}`);
  const type: ActivityType = isActivityType(saved) ? saved : "gym";

  const grid = "mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2";

  return (
    <section className="card" aria-labelledby="log-activity-title">
      <h2 id="log-activity-title" className="section-title mb-3">
        Log activity
      </h2>
      <ChoiceTiles
        label="Activity type"
        hideLabel
        options={OPTIONS}
        value={type}
        onChange={setSaved}
      />

      {type === "gym" && (
        <>
          {programs.length > 0 && (
            <div className="mt-5">
              <p className="eyebrow mb-2">Start a program</p>
              <div className="flex flex-wrap gap-2">
                {programs.map(p => (
                  <StartWorkoutForm
                    key={p.id}
                    programId={p.id}
                    programName={p.name}
                    todayValue={todayValue}
                    label={p.name}
                    variant="chip"
                  />
                ))}
              </div>
            </div>
          )}
          <ActionForm key="gym" action={createGymWorkout} className={grid}>
            {programs.length > 0 && (
              <p className="eyebrow sm:col-span-2">Or a free session</p>
            )}
            <FormField
              label={
                <>
                  Session name{" "}
                  <span className="font-normal text-muted">(optional)</span>
                </>
              }
              className="sm:col-span-2"
            >
              {(_id, aria) => (
                <input
                  {...aria}
                  name="name"
                  maxLength={100}
                  className="input"
                  placeholder="e.g. Push day"
                />
              )}
            </FormField>
            <DateChips todayValue={todayValue} />
            <NotesField />
            <Submit>Start session</Submit>
          </ActionForm>
        </>
      )}

      {type === "run" && (
        <ActionForm
          key="run"
          action={createCardioWorkout}
          successMessage="Run logged"
          resetOnSuccess
          className={grid}
        >
          <input type="hidden" name="activityType" value="run" />
          <QuickNumberField
            label="Distance (km)"
            name="distanceKm"
            presets={[3, 5, 10, 21.1]}
            step={0.5}
            unit="km"
            decimal
            placeholder="5"
          />
          <Duration placeholder="28" />
          <DateChips todayValue={todayValue} />
          <NotesField />
          <Submit>Log run</Submit>
        </ActionForm>
      )}

      {type === "walk" && (
        <ActionForm
          key="walk"
          action={createCardioWorkout}
          successMessage="Walk logged"
          resetOnSuccess
          className={grid}
        >
          <input type="hidden" name="activityType" value="walk" />
          <FormField label="Where">
            {(_id, aria) => (
              <select
                {...aria}
                name="walkKind"
                className="input min-h-[44px]"
                defaultValue="outdoor"
              >
                <option value="outdoor">Outdoor</option>
                <option value="indoor">Indoor (treadmill)</option>
              </select>
            )}
          </FormField>
          <Duration placeholder="30" />
          <QuickNumberField
            label={
              <>
                Distance (km){" "}
                <span className="font-normal text-muted">(optional)</span>
              </>
            }
            name="distanceKm"
            presets={[1, 2, 3, 5]}
            step={0.5}
            unit="km"
            decimal
            placeholder="3"
          />
          <DateChips todayValue={todayValue} />
          <NotesField className="sm:col-span-2" />
          <Submit>Log walk</Submit>
        </ActionForm>
      )}

      {type === "swim" && (
        <ActionForm
          key="swim"
          action={createCardioWorkout}
          successMessage="Swim logged"
          resetOnSuccess
          className={grid}
        >
          <input type="hidden" name="activityType" value="swim" />
          <QuickNumberField
            label="Distance (m)"
            name="distanceM"
            presets={[500, 1000, 1500, 2000]}
            step={50}
            unit="m"
            placeholder="1500"
          />
          <Duration placeholder="35" />
          <DateChips todayValue={todayValue} />
          <NotesField />
          <Submit>Log swim</Submit>
        </ActionForm>
      )}

      {type === "other" && (
        <ActionForm
          key="other"
          action={createCardioWorkout}
          successMessage="Activity logged"
          resetOnSuccess
          className={grid}
        >
          <input type="hidden" name="activityType" value="other" />
          <FormField label="Activity" className="sm:col-span-2" required>
            {(_id, aria) => (
              <input
                {...aria}
                name="description"
                maxLength={100}
                className="input"
                placeholder="e.g. Yoga, cycling, football"
                required
              />
            )}
          </FormField>
          <Duration placeholder="45" />
          <DateChips todayValue={todayValue} />
          <Submit>Log activity</Submit>
        </ActionForm>
      )}
    </section>
  );
}
