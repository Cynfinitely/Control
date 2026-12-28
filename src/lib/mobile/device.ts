import { type Preferences } from "./prefs";
import { forget } from "./storage";
export function supported() {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}
export async function device(
  action: string,
  sub: PushSubscription,
  preferences?: Preferences
) {
  const res = await fetch("/api/mobile/device", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, endpoint: sub.endpoint, preferences }),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok)
    throw Error(
      res.status === 429
        ? "Wait 10 seconds before testing."
        : "Check sign-in and notification settings."
    );
  const data: { enabled: boolean; preferences?: Preferences } =
    await res.json();
  return data;
}
export async function unsubscribe() {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration("/");
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    try {
      await device("remove", sub);
    } finally {
      await sub.unsubscribe();
    }
  }
}
export async function clearDevice() {
  if (!(await forget())) return false;
  await unsubscribe().catch(() => null);
  return true;
}
