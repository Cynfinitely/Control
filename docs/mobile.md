# Control on iPhone

Open the production dashboard in Safari. Choose Share → Add to Home Screen, leave Open as Web App on and launch Control from the icon. Sign in with your existing account. Check the time zone in Settings before scheduling reminders.

## Daily use

- Use Add in the bottom bar. Search is in the header. Use Arrange daily sections to change the order of habits, tasks and plan across devices.
- The dashboard checks for changes every 20 seconds while visible and on resume. A refresh prompt protects an active form. Review any stale task before trying again.
- On a personal device, open Add → Offline notebook while online, then enable it. Wait for the snapshot date. Save offline changes **in the notebook**. The regular dashboard forms require a connection. After a reload without a connection, the installed app can fall back to the notebook.
- Local copies include sensitive personal information in browser storage. Use a device passcode. The notebook keeps up to seven visited dates plus days with pending edits. Online access renews the 24-hour offline window. Browser storage eviction or removing the app may lose pending entries. Check the queue before changing accounts, signing out or clearing storage.
- The notebook edits basic fields. Linked habits use their source modules. Shopping needs a planned meal. Reports show a read-only daily summary. Admin is online only. Wait for an entry to synchronize before editing it again.
- Reopen the app with connectivity to retry. Check the account and date. Compare conflicting server values before choosing Keep mine or Discard. If an entry was removed, copy your draft before discarding it.
- In Settings, enable notifications on the installed device and select categories. After ten seconds use Send test. Push is optional. Disable it on this device to leave Discord unchanged.

## Deployment and recovery

Apply the generated additive PostgreSQL migration through the repository migration job. Verify the migration completed before testing signed-in pages. No new environment variables are needed. Production requires HTTPS, NEXTAUTH_URL and a strong NEXTAUTH_SECRET. Rotating that secret requires re-enabling push. Device endpoints are sealed at rest. Only the public notebook shell and immutable resources go in Cache Storage.

Push uses the existing 15-minute Discord workflow with APP_URL and CRON_SECRET. The daily Vercel reminders job does not send Web Push. Scheduler delays are possible. Plan and review use configured slots. Tasks use afternoon, goals and follow-ups morning, habits night. Prayers and workouts use scheduled plan blocks. Private previews are the default. Inspect aggregate push counts and delivery statuses without logging endpoint URLs, records or message content. Delivery acceptance is not proof of display.

For a staged rollout, start with a test account and a clean browser profile. Enable offline access and push separately after the online smoke test. Roll back by promoting the previous stable deployment, retaining the additive schema and local queue. Avoid clearing site data. Restore a compatible build before replaying pending entries.

## Device acceptance checklist

- [ ] Verify cold launch on iPhone, portrait and landscape, Dynamic Type, VoiceOver, keyboard, home indicator, focus restoration, logout and session expiry.
- [ ] Use independent desktop and phone sessions. Complete the same task twice, edit the same note, test midnight and verify both directions within 30 seconds.
- [ ] Switch Wi-Fi to cellular, then airplane mode. Save a notebook entry, force close, reopen offline and reconnect. Verify a single saved entry, including after a lost response and a worker upgrade.
- [ ] Check denied permissions, test notification with app closed, deep link after sign-in, quiet hours, privacy, disabling and Discord independence.
- [ ] Record build, device OS and results. Verify isolation between accounts and that admin and private dashboard responses never appear in Cache Storage.
