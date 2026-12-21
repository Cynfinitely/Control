# Plan reminders on Discord

Control can send the plan-aware reminder messages (Settings → Reminders) to a
Discord channel through a channel webhook. Delivery is opt-in per account and
off by default.

## How it runs

- `.github/workflows/discord-reminders.yml` calls `GET /api/cron/discord`
  every 15 minutes with `Authorization: Bearer $CRON_SECRET`. GitHub may start
  scheduled runs a few minutes late, so a slot may still go out up to 90
  minutes after its local time.
- Each run:
  1. fills today's plan from the weekly template schedule for accounts that
     switched that on (#12), in each account's timezone;
  2. creates the in-app Sunday review prompt for accounts that want it (#18);
  3. for each account with Discord on and not paused, sends every slot whose
     local time has come (DST-aware), building the message from the live plan
     at that moment.
- Before sending, a `ReminderDelivery` row is inserted for (account, local
  date, slot). The unique key means a slot is sent at most once even when two
  runs overlap.
- Outcomes: `sent`, `skipped` (nothing to say and quiet mode is on), `retry`
  (Discord 429 or 5xx; retried by later runs with backoff, up to 3 attempts),
  `failed` (4xx, redirect, or unreadable webhook), and `ambiguous` (timeout or
  dropped connection; the message may have arrived, so it is never re-sent
  automatically). The latest outcomes are listed on the Reminders page.
- The webhook URL is validated (`https://discord.com/api/webhooks/<id>/<token>`
  and the `discordapp.com`, `ptb.` and `canary.` hosts), stored encrypted with
  AES-256-GCM using a key derived from `NEXTAUTH_SECRET`, and never sent back
  to the browser. Requests refuse redirects and disable all mentions. Logs and
  stored errors never contain the URL or the message body.
- The existing daily `/api/cron/reminders` Vercel cron (calendar and
  networking notifications) is unchanged.

## Setup

1. In GitHub → Settings → Secrets and variables → Actions, add:
   - `APP_URL`: the deployed URL, e.g. `https://control.example.com`
   - `CRON_SECRET`: the same value as the `CRON_SECRET` environment variable
     in Vercel.
2. Run the workflow once by hand (Actions → Plan reminders dispatcher → Run
   workflow) and check it returns `{"ok":true,...}`.
3. In Control, open Settings → Reminders, set the times and privacy, and check
   the preview.

## Cutover from an existing sender

Only one sender may be active at a time, or every reminder arrives twice.

1. Connect the webhook in Settings → Reminders and use **Send test**. Leave
   Discord switched **off**.
2. Compare the preview with what the old sender posts for a day or two.
3. Stop the old external schedule (disable its job or remove its webhook).
4. Immediately switch Discord **on** in Control. The next due slot is sent by
   the dispatcher.

## Rollback

1. In Control, **Pause** (keeps the webhook) or **Switch off** Discord, or
   **Disconnect** to delete the webhook.
2. Re-enable the old external sender.
3. To stop all automated calls, disable the "Plan reminders dispatcher"
   workflow in GitHub. Auto-filled plans and review prompts then stop too.

No data migration is needed in either direction; the new tables only record
settings and delivery outcomes.
