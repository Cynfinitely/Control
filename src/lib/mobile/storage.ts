import { type Operation, type Snapshot } from "./model";
type Pending = Operation & { problem?: string };
type Vault = {
  owner: string;
  expires: number;
  days: Snapshot[];
  queue: Pending[];
};
const channel = "control-mobile";
let database: Promise<IDBDatabase> | undefined;
function open() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(channel, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("vault");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }));
}
async function change(fn?: (v: Vault | null) => Vault | null) {
  const db = await open();
  return new Promise<Vault | null>((resolve, reject) => {
    const tx = db.transaction("vault", fn ? "readwrite" : "readonly");
    const store = tx.objectStore("vault");
    const read: IDBRequest<Vault | undefined> = store.get("active");
    let result: Vault | null = null;
    read.onsuccess = () => {
      result = read.result ?? null;
      if (fn) {
        result = fn(result);
        if (result) store.put(result, "active");
        else store.delete("active");
      }
    };
    tx.onabort = () => reject(tx.error);
    tx.oncomplete = () => {
      if (fn) {
        window.dispatchEvent(new Event(channel));
        const bc = new BroadcastChannel(channel);
        bc.postMessage("changed");
        bc.close();
      }
      resolve(result);
    };
  });
}
export function observe(handler: () => void) {
  const bc = new BroadcastChannel(channel);
  bc.onmessage = handler;
  window.addEventListener(channel, handler);
  return () => {
    bc.close();
    window.removeEventListener(channel, handler);
  };
}
export async function readVault() {
  const v = await change();
  return v && v.expires > Date.now() ? v : null;
}
export async function forget() {
  const v = await change();
  if (
    v?.queue.length &&
    !confirm(
      "Discard " + v.queue.length + " unsent changes and remove offline data?"
    )
  )
    return false;
  await change(() => null);
  return true;
}
export async function lockVault() {
  await change(old => old && { ...old, expires: 0 });
}
export async function checkOwner(owner: string) {
  const v = await change();
  if (v && v.owner !== owner)
    await change(old => (old?.owner === owner ? old : null));
  else if (v && v.expires <= Date.now() && navigator.onLine)
    await download(undefined, true);
}
async function requestDay(day?: string) {
  const res = await fetch("/api/mobile" + (day ? "?day=" + day : ""), {
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 401) await lockVault();
  if (!res.ok) throw new Error("Sign in and try again");
  const data: Snapshot = await res.json();
  return data;
}
export async function download(day?: string, enable = false) {
  const s = await requestDay(day);
  const v = await change(old => {
    if (old && old.owner !== s.owner) return null;
    if (old && old.expires <= Date.now() && !enable) return old;
    if (!old && !enable) return null;
    const days = [s, ...(old?.days ?? []).filter(d => d.day !== s.day)].sort(
      (a, b) => b.saved - a.saved
    );
    const queue = old?.queue ?? [];
    return {
      owner: s.owner,
      expires: Date.now() + 86400000,
      queue,
      days: days.filter((d, i) => i < 7 || queue.some(q => q.day === d.day)),
    };
  });
  if (!v) throw new Error("Offline access is disabled");
  return s.day;
}
export async function enqueue(op: Operation) {
  const v = await change(old => {
    if (!old || old.owner !== op.owner || old.expires <= Date.now()) return old;
    if (
      old.queue.some(
        q =>
          q.row.id === op.row.id &&
          q.row.kind === op.row.kind &&
          q.day === op.day
      )
    )
      return old;
    return { ...old, queue: [...old.queue, op] };
  });
  if (!v?.queue.some(q => q.key === op.key))
    throw new Error("Refresh or resolve the pending change first.");
}
export async function resolvePending(key: string, replacement?: Operation) {
  await change(
    old =>
      old && {
        ...old,
        queue: old.queue.flatMap(q =>
          q.key === key ? (replacement ? [replacement] : []) : [q]
        ),
      }
  );
}
export async function replay() {
  if (!navigator.onLine) return;
  await navigator.locks.request(channel, { ifAvailable: true }, async lock => {
    if (!lock) return;
    const v = await readVault();
    if (!v) return;
    for (const op of v.queue) {
      if (op.problem) continue;
      const current = await readVault();
      if (!current?.queue.some(q => q.key === op.key)) continue;
      const res = await fetch("/api/mobile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(op),
        signal: AbortSignal.timeout(20000),
      });
      if (res.status === 401 || res.status === 403) {
        await change(old => old && { ...old, expires: 0 });
        throw new Error("Sign in again");
      }
      if (!res.ok && ![400, 409].includes(res.status))
        throw new Error("Waiting to retry");
      await download(op.day);
      if (res.ok) await resolvePending(op.key);
      else
        await change(
          old =>
            old && {
              ...old,
              queue: old.queue.map(q =>
                q.key === op.key
                  ? {
                      ...q,
                      problem:
                        res.status === 409
                          ? "Changed or removed on another device"
                          : "Invalid entry",
                    }
                  : q
              ),
            }
        );
    }
  });
}
export function startReplay(report: (status: string) => void) {
  let stopped = false,
    delay = 15000,
    running = false,
    timer: number;
  async function run() {
    if (running || document.hidden) return;
    running = true;
    try {
      if (!navigator.onLine) report("Offline");
      else {
        await replay();
        report("");
        delay = 15000;
      }
    } catch {
      report("Sync paused · retrying");
      delay = Math.min(120000, delay * 2);
    } finally {
      running = false;
      clearTimeout(timer);
      if (!stopped) timer = window.setTimeout(run, delay);
    }
  }
  const events = ["online", "offline", "pageshow", "focus", "control-retry"];
  events.forEach(e => window.addEventListener(e, run));
  document.addEventListener("visibilitychange", run);
  void run();
  return () => {
    stopped = true;
    clearTimeout(timer);
    events.forEach(e => window.removeEventListener(e, run));
    document.removeEventListener("visibilitychange", run);
  };
}
