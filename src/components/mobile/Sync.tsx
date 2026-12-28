"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  checkOwner,
  lockVault,
  readVault,
  startReplay,
  observe,
  download,
} from "@/lib/mobile/storage";
export default function Sync({
  owner,
  build,
}: {
  owner: string;
  build: string;
}) {
  const router = useRouter();
  const [network, setNetwork] = useState("");
  const [state, setState] = useState(""),
    [pending, setPending] = useState(0),
    [stale, setStale] = useState(false),
    [worker, setWorker] = useState<ServiceWorker>();
  useEffect(() => {
    let live = true,
      busy = false,
      last = "",
      dirty = false;
    let cancel: (() => void) | undefined;
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker
        .register("/sw.js?v=" + build, { updateViaCache: "none" })
        .then(reg => {
          const check = () => {
            if (live && reg.waiting && navigator.serviceWorker.controller)
              setWorker(reg.waiting);
          };
          check();
          reg.onupdatefound = () =>
            reg.installing?.addEventListener("statechange", check);
        })
        .catch(() => setState("Offline install failed"));
    }
    const edited = (e: Event) => {
      if (!(e.target instanceof Element) || !e.target.closest("form")) return;
      dirty = true;
    };
    const submitted = () => {
      dirty = false;
    };
    async function count() {
      const v = await readVault().catch(() => null);
      if (live) setPending(v?.owner === owner ? v.queue.length : 0);
    }
    const stop = observe(count);
    async function poll() {
      if (!live || busy || document.hidden || !navigator.onLine) return;
      busy = true;
      try {
        const res = await fetch("/api/mobile/revision", {
          cache: "no-store",
          signal: AbortSignal.timeout(12000),
        });
        if (res.status === 401) {
          await lockVault();
          setState("Sign in again");
          return;
        }
        if (!res.ok) throw Error();
        const value: { id: string; revision: string } = await res.json();
        if (value.id !== owner) {
          await checkOwner(value.id);
          location.reload();
          return;
        }
        setState(s => (s === "Offline install failed" ? s : ""));
        if (value.revision !== last) {
          const changed = !!last;
          last = value.revision;
          if (
            changed &&
            (dirty ||
              document.querySelector(
                "dialog[open],input:focus,textarea:focus,[contenteditable=true]:focus"
              ))
          )
            setStale(true);
          else if (changed) {
            router.refresh();
            setStale(false);
          }
          if (await readVault()) await download();
        }
      } catch {
        if (live) setState("Refresh failed");
      } finally {
        busy = false;
      }
    }
    void checkOwner(owner)
      .catch(() => null)
      .then(() => {
        if (!live) return;
        cancel = startReplay(setNetwork);
        void count();
        void poll();
      });
    const timer = setInterval(poll, 20000);
    const events = ["online", "focus", "pageshow", "control-retry"];
    events.forEach(e => window.addEventListener(e, poll));
    document.addEventListener("visibilitychange", poll);
    document.addEventListener("input", edited);
    document.addEventListener("submit", submitted);
    return () => {
      live = false;
      clearInterval(timer);
      stop();
      cancel?.();
      events.forEach(e => window.removeEventListener(e, poll));
      document.removeEventListener("visibilitychange", poll);
      document.removeEventListener("input", edited);
      document.removeEventListener("submit", submitted);
    };
  }, [owner, router, build]);
  if (!state && !network && !pending && !stale && !worker) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-2 bg-slate-100 p-2 text-sm dark:bg-slate-800"
    >
      {network} {state} {pending > 0 && pending + " pending"}{" "}
      <a className="underline" href="/pocket">
        Offline notebook
      </a>
      {state === "Sign in again" ? (
        <a href="/login">Sign in</a>
      ) : (
        (state || network) && (
          <button
            onClick={() => window.dispatchEvent(new Event("control-retry"))}
          >
            Retry
          </button>
        )
      )}
      {stale && (
        <button
          className="btn-ghost"
          onClick={() => {
            router.refresh();
            setStale(false);
          }}
        >
          Refresh latest
        </button>
      )}
      {worker && !pending && (
        <button
          className="btn-ghost"
          onClick={() => {
            if (confirm("Reload Control? Finish any unsaved forms first.")) {
              navigator.serviceWorker.addEventListener(
                "controllerchange",
                () => location.reload(),
                { once: true }
              );
              worker.postMessage("update");
            }
          }}
        >
          Update available
        </button>
      )}
    </div>
  );
}
