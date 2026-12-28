"use client";
import { useEffect, useState } from "react";
import { useIsClient } from "@/lib/use-client-store";
import { device, supported, unsubscribe } from "@/lib/mobile/device";
import { channels, topics, defaults } from "@/lib/mobile/prefs";
import { forget } from "@/lib/mobile/storage";
export default function Settings() {
  const ready = useIsClient();
  const [prefs, setPrefs] = useState(defaults),
    [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  useEffect(() => {
    if (!supported()) return;
    void navigator.serviceWorker
      .getRegistration("/")
      .then(async reg => {
        const sub = await reg?.pushManager.getSubscription();
        if (!sub) return;
        const data = await device("read", sub);
        setEnabled(data.enabled);
        if (data.preferences) setPrefs(data.preferences);
      })
      .catch(() => setMessage("Could not read device settings."));
  }, []);
  async function update(action: "save" | "remove" | "test") {
    setBusy(true);
    try {
      if (action === "remove") {
        await unsubscribe();
        setEnabled(false);
        setMessage("Disabled on this device.");
        return;
      }
      if (
        Notification.permission !== "granted" &&
        (await Notification.requestPermission()) !== "granted"
      )
        throw Error("Allow notifications for Control in system settings.");
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(Error("Install the app and reopen Settings.")),
            10000
          )
        ),
      ]);
      const res = await fetch("/api/mobile/device");
      if (!res.ok) throw Error("Sign in before enabling reminders.");
      const { key }: { key: string } = await res.json();
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        }));
      const data = await device(action, sub, prefs);
      setEnabled(data.enabled);
      setMessage(
        action === "test"
          ? "Test sent. Check notifications."
          : "Preferences saved for this device."
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not update device.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card space-y-4">
      <h2 className="section-title">Control on your phone</h2>
      <p>
        In Safari, tap Share → Add to Home Screen. Turn on Open as Web App, then
        open Control from its icon and sign in.
      </p>
      <a href="/pocket" className="btn-primary">
        Offline notebook
      </a>{" "}
      <button
        className="btn-ghost"
        onClick={async () => {
          if (await forget()) setMessage("Local copies removed.");
        }}
      >
        Remove offline data
      </button>
      <h3 className="font-semibold">Notifications on this device</h3>
      {ready && supported() ? (
        <>
          <p className="text-sm text-muted">
            Uses the schedule in Reminders. Planned prayers and workouts use
            block start times. Delivery can be delayed by 15 minutes or more.
          </p>
          <fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">
            {channels.map(c => (
              <label key={c} className="flex min-h-11 items-center gap-3">
                <input
                  type="checkbox"
                  checked={prefs.topics.includes(c)}
                  onChange={e =>
                    setPrefs({
                      ...prefs,
                      topics: e.target.checked
                        ? [...prefs.topics, c]
                        : prefs.topics.filter(t => t !== c),
                    })
                  }
                />
                {topics[c]}
              </label>
            ))}
            {(["from", "to"] as const).map(f => (
              <label key={f}>
                Quiet {f}
                <input
                  className="input"
                  type="time"
                  value={prefs[f]}
                  onChange={e => setPrefs({ ...prefs, [f]: e.target.value })}
                />
              </label>
            ))}
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={prefs.private}
                onChange={e =>
                  setPrefs({ ...prefs, private: e.target.checked })
                }
              />
              Hide reminder categories on lock screen
            </label>
          </fieldset>
          <button
            className="btn-primary"
            disabled={busy}
            onClick={() => update("save")}
          >
            {enabled ? "Save preferences" : "Enable notifications"}
          </button>
          {enabled && (
            <>
              {" "}
              <button
                className="btn-ghost"
                disabled={busy}
                onClick={() => update("test")}
              >
                Send test
              </button>{" "}
              <button
                className="btn-ghost"
                disabled={busy}
                onClick={() => update("remove")}
              >
                Disable
              </button>
            </>
          )}
        </>
      ) : (
        <p>Open the installed app on a device with Web Push support.</p>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
