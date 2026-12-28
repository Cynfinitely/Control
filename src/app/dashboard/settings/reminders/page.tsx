import Link from "next/link";
import { requireUser } from "@/lib/session";
import PageHeader from "@/components/PageHeader";
import Breadcrumb from "@/components/Breadcrumb";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import {
  REMINDER_SLOTS,
  SLOT_LABELS,
  buildReminderMessage,
} from "@/lib/reminders/messages";
import {
  getReminderSettings,
  loadReminderContext,
  slotTime,
} from "@/lib/reminders/context";
import { saveReminderSettings } from "./actions";
import DiscordPanel from "./DiscordPanel";
import { prisma } from "@/lib/db";

export const metadata = { title: "Reminders" };

const TIME_FIELDS = [
  ["morningTime", "Morning"],
  ["afternoonTime", "Afternoon"],
  ["nightTime", "Night"],
  ["sundayReviewTime", "Sunday review"],
] as const;

export default async function RemindersPage() {
  const user = await requireUser();
  const [settings, discord, deliveries] = await Promise.all([
    getReminderSettings(user.id),
    prisma.reminderConfig.findUnique({
      where: { userId: user.id },
      select: {
        discordEnabled: true,
        discordPausedAt: true,
        discordWebhookHint: true,
      },
    }),
    prisma.reminderDelivery.findMany({
      where: { userId: user.id, slot: { in: [...REMINDER_SLOTS] } },
      orderBy: { claimedAt: "desc" },
      take: 8,
      select: {
        id: true,
        dateKey: true,
        slot: true,
        status: true,
        lastError: true,
      },
    }),
  ]);
  const now = new Date();
  const previews = await Promise.all(
    REMINDER_SLOTS.map(async slot => ({
      slot,
      message: buildReminderMessage(
        await loadReminderContext(user.id, slot, now, settings, {
          previewAtSlotTime: true,
        })
      ),
    }))
  );

  return (
    <div>
      <PageHeader
        help="settings:reminders"
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "Settings", href: "/dashboard/settings" },
              { label: "Reminders" },
            ]}
          />
        }
        title="Reminders"
        description="Plan-aware messages built from today's live plan."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ActionForm action={saveReminderSettings} className="card space-y-4">
          <h2 className="section-title">When and what</h2>
          <div className="grid grid-cols-2 gap-3">
            {TIME_FIELDS.map(([name, label]) => (
              <div key={name}>
                <label className="label" htmlFor={`rem-${name}`}>
                  {label}
                </label>
                <input
                  id={`rem-${name}`}
                  name={name}
                  type="time"
                  className="input"
                  defaultValue={settings[name]}
                  required
                />
              </div>
            ))}
          </div>
          <p className="hint">Times are in your account&apos;s timezone.</p>
          <fieldset>
            <legend className="label">Message content</legend>
            <label className="flex min-h-[36px] items-center gap-2 text-sm">
              <input
                type="radio"
                name="privacy"
                value="private"
                defaultChecked={settings.privacy === "private"}
                className="h-4 w-4"
              />
              Private: times and counts only (default)
            </label>
            <label className="flex min-h-[36px] items-center gap-2 text-sm">
              <input
                type="radio"
                name="privacy"
                value="titles"
                defaultChecked={settings.privacy === "titles"}
                className="h-4 w-4"
              />
              Include block titles
            </label>
          </fieldset>
          <label className="flex min-h-[36px] items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="quietWhenEmpty"
              value="true"
              defaultChecked={settings.quietWhenEmpty}
              className="h-4 w-4"
            />
            Stay quiet when nothing remains
          </label>
          <SubmitButton className="btn-primary">Save</SubmitButton>
        </ActionForm>

        <section className="card space-y-4" aria-labelledby="preview-title">
          <div>
            <h2 id="preview-title" className="section-title">
              Preview (Turkish)
            </h2>
            <p className="hint">
              Today&apos;s plan as each message would read at its time. The real
              message is built again right before it is sent.
            </p>
          </div>
          {previews.map(({ slot, message }) => (
            <div key={slot}>
              <p className="text-xs font-medium uppercase tracking-wide text-muted">
                {SLOT_LABELS[slot]} · {slotTime(settings, slot)}
              </p>
              {message.kind === "send" ? (
                <pre className="mt-1 whitespace-pre-wrap rounded-md bg-slate-50 p-3 font-sans text-sm dark:bg-slate-900/60">
                  {message.text}
                </pre>
              ) : (
                <p className="mt-1 text-sm text-muted">
                  Nothing would be sent (
                  {message.reason === "review-completed"
                    ? "review already done"
                    : "nothing remains"}
                  ).
                </p>
              )}
            </div>
          ))}
          <Link href="/dashboard/plan" className="link text-sm">
            Open today&apos;s plan →
          </Link>
        </section>

        <DiscordPanel
          hint={discord?.discordWebhookHint ?? null}
          enabled={discord?.discordEnabled ?? false}
          paused={Boolean(discord?.discordPausedAt)}
          deliveries={deliveries}
        />
      </div>
    </div>
  );
}
