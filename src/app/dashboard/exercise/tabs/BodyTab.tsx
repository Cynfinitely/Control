import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/date";
import ActionForm from "@/components/ActionForm";
import FormField from "@/components/FormField";
import Icon from "@/components/Icon";
import SubmitButton from "@/components/SubmitButton";
import SubmitIconButton from "@/components/SubmitIconButton";
import {
  logWeight,
  logMeasurement,
  deleteWeight,
  deleteMeasurement,
} from "../actions";

export default async function BodyTab({
  userId,
  todayValue,
}: {
  userId: string;
  todayValue: string;
}) {
  const [weights, measurements] = await Promise.all([
    prisma.bodyWeightLog.findMany({
      where: { userId },
      orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      take: 10,
    }),
    prisma.bodyMeasurement.findMany({
      where: { userId },
      orderBy: { date: "desc" },
      take: 10,
    }),
  ]);
  const latestWeight = weights[0];
  const prevWeight = weights[1];
  const delta =
    latestWeight && prevWeight
      ? latestWeight.weightKg - prevWeight.weightKg
      : null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <section className="card" aria-labelledby="body-weight-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="body-weight-title" className="section-title">
            Body weight
          </h2>
          {latestWeight && (
            <span className="text-sm text-muted">
              Latest {latestWeight.weightKg} kg
              {delta !== null && (
                <span
                  className={
                    delta <= 0
                      ? "text-green-700 dark:text-green-400"
                      : "text-amber-700 dark:text-amber-400"
                  }
                >
                  {" "}
                  ({delta > 0 ? "+" : ""}
                  {delta.toFixed(1)})
                </span>
              )}
            </span>
          )}
        </div>
        <ActionForm
          action={logWeight}
          successMessage="Weight logged"
          resetOnSuccess
          className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
        >
          <FormField
            label="Weight (kg)"
            className="min-w-0 flex-1 sm:flex-none"
          >
            {(_id, aria) => (
              <input
                {...aria}
                name="weightKg"
                type="text"
                inputMode="decimal"
                pattern="[0-9]*[.,]?[0-9]*"
                className="input sm:w-28"
                required
              />
            )}
          </FormField>
          <FormField label="Date">
            {(_id, aria) => (
              <input
                {...aria}
                name="date"
                type="date"
                className="input"
                defaultValue={todayValue}
              />
            )}
          </FormField>
          <SubmitButton className="btn-ghost touch-target">Log</SubmitButton>
        </ActionForm>
        {weights.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No weigh-ins yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-700">
            {weights.map(w => (
              <li
                key={w.id}
                className="flex items-center justify-between gap-2 text-sm text-muted"
              >
                <span>{formatDate(w.date)}</span>
                <div className="flex items-center gap-1">
                  <span className="font-medium text-slate-700 dark:text-slate-100">
                    {w.weightKg} kg
                  </span>
                  <ActionForm
                    action={deleteWeight}
                    confirm={{
                      title: `Delete ${w.weightKg} kg from ${formatDate(w.date)}?`,
                    }}
                  >
                    <input type="hidden" name="id" value={w.id} />
                    <SubmitIconButton
                      className="btn-icon-danger"
                      aria-label={`Delete weight entry ${w.weightKg} kg, ${formatDate(w.date)}`}
                      icon={<Icon name="trash" className="h-4 w-4" />}
                    />
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby="body-measurements-title">
        <h2 id="body-measurements-title" className="section-title">
          Body measurements
        </h2>
        <ActionForm
          action={logMeasurement}
          successMessage="Measurement logged"
          resetOnSuccess
          className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
        >
          <FormField
            label="Measurement"
            className="min-w-0 flex-1 sm:flex-none"
          >
            {(_id, aria) => (
              <input
                {...aria}
                name="label"
                className="input sm:w-28"
                placeholder="waist"
                required
              />
            )}
          </FormField>
          <FormField label="cm">
            {(_id, aria) => (
              <input
                {...aria}
                name="valueCm"
                type="text"
                inputMode="decimal"
                pattern="[0-9]*[.,]?[0-9]*"
                className="input sm:w-24"
                required
              />
            )}
          </FormField>
          <FormField label="Date">
            {(_id, aria) => (
              <input
                {...aria}
                name="date"
                type="date"
                className="input"
                defaultValue={todayValue}
              />
            )}
          </FormField>
          <SubmitButton className="btn-ghost touch-target">Log</SubmitButton>
        </ActionForm>
        {measurements.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No measurements yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-700">
            {measurements.map(m => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-2 text-sm text-muted"
              >
                <span className="min-w-0">
                  <span className="capitalize">{m.label}</span> ·{" "}
                  {formatDate(m.date)}
                </span>
                <div className="flex items-center gap-1">
                  <span className="font-medium text-slate-700 dark:text-slate-100">
                    {m.valueCm} cm
                  </span>
                  <ActionForm
                    action={deleteMeasurement}
                    confirm={{
                      title: `Delete ${m.label} ${m.valueCm} cm from ${formatDate(m.date)}?`,
                    }}
                  >
                    <input type="hidden" name="id" value={m.id} />
                    <SubmitIconButton
                      className="btn-icon-danger"
                      aria-label={`Delete ${m.label} measurement, ${formatDate(m.date)}`}
                      icon={<Icon name="trash" className="h-4 w-4" />}
                    />
                  </ActionForm>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
