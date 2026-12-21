import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import { SLOT_LABELS, isReminderSlot } from "@/lib/reminders/messages";
import {
  connectDiscord,
  disconnectDiscord,
  sendDiscordTest,
  setDiscordEnabled,
  setDiscordPaused,
} from "./actions";

export type DeliveryRow = {
  id: string;
  dateKey: string;
  slot: string;
  status: string;
  lastError: string | null;
};

const STATUS_TEXT: Record<string, string> = {
  sent: "Sent",
  skipped: "Nothing to send",
  retry: "Will retry",
  failed: "Failed",
  ambiguous: "Unknown (timed out) — not re-sent",
  claimed: "Sending…",
};

/** Opt-in Discord delivery: connect, test, switch on, pause, disconnect. */
export default function DiscordPanel({
  hint,
  enabled,
  paused,
  deliveries,
}: {
  hint: string | null;
  enabled: boolean;
  paused: boolean;
  deliveries: DeliveryRow[];
}) {
  const connected = hint !== null;
  const state = !connected
    ? "Not connected"
    : !enabled
      ? "Connected, off"
      : paused
        ? "Paused"
        : "On";

  return (
    <section className="card space-y-4" aria-labelledby="discord-title">
      <div>
        <h2 id="discord-title" className="section-title">
          Discord delivery
        </h2>
        <p className="hint">
          Status: <span className="font-medium">{state}</span>
          {connected && ` · webhook ${hint}`}. Off by default; nothing is sent
          until you switch it on.
        </p>
      </div>

      <ActionForm action={connectDiscord} resetOnSuccess className="space-y-2">
        <label className="label" htmlFor="discord-webhook">
          {connected ? "Replace webhook URL" : "Channel webhook URL"}
        </label>
        <input
          id="discord-webhook"
          name="webhook"
          type="password"
          autoComplete="off"
          className="input"
          placeholder="https://discord.com/api/webhooks/…"
          required
        />
        <p className="hint">
          Discord → channel settings → Integrations → Webhooks. The URL is
          stored encrypted and never shown again.
        </p>
        <SubmitButton className="btn-ghost btn-sm min-h-[40px]">
          {connected ? "Replace" : "Connect"}
        </SubmitButton>
      </ActionForm>

      {connected && (
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-700">
          <ActionForm action={sendDiscordTest}>
            <SubmitButton className="btn-ghost btn-sm min-h-[40px]">
              Send test
            </SubmitButton>
          </ActionForm>
          <ActionForm action={setDiscordEnabled}>
            <input
              type="hidden"
              name="enabled"
              value={enabled ? "false" : "true"}
            />
            <SubmitButton
              className={
                enabled
                  ? "btn-ghost btn-sm min-h-[40px]"
                  : "btn-primary btn-sm min-h-[40px]"
              }
            >
              {enabled ? "Switch off" : "Switch on"}
            </SubmitButton>
          </ActionForm>
          {enabled && (
            <ActionForm action={setDiscordPaused}>
              <input
                type="hidden"
                name="paused"
                value={paused ? "false" : "true"}
              />
              <SubmitButton className="btn-ghost btn-sm min-h-[40px]">
                {paused ? "Resume" : "Pause"}
              </SubmitButton>
            </ActionForm>
          )}
          <ActionForm
            action={disconnectDiscord}
            confirm={{
              title: "Disconnect Discord?",
              message:
                "The webhook is deleted from Control and nothing more is sent.",
              confirmLabel: "Disconnect",
            }}
          >
            <SubmitButton className="btn-danger btn-sm min-h-[40px]">
              Disconnect
            </SubmitButton>
          </ActionForm>
        </div>
      )}

      {deliveries.length > 0 && (
        <div className="border-t border-slate-100 pt-3 dark:border-slate-700">
          <h3 className="subsection-title mb-1">Recent deliveries</h3>
          <ul className="text-sm">
            {deliveries.map(d => (
              <li
                key={d.id}
                className="flex flex-wrap justify-between gap-2 py-0.5"
              >
                <span>
                  {d.dateKey} ·{" "}
                  {isReminderSlot(d.slot) ? SLOT_LABELS[d.slot] : d.slot}
                </span>
                <span
                  className={
                    d.status === "failed" || d.status === "ambiguous"
                      ? "text-red-700 dark:text-red-400"
                      : "text-muted"
                  }
                >
                  {STATUS_TEXT[d.status] ?? d.status}
                  {d.lastError && d.status !== "skipped" && ` (${d.lastError})`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
