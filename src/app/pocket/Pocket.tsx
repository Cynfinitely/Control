"use client";
import { useEffect, useState } from "react";
import {
  blank,
  choices,
  labels,
  operation,
  project,
  type Snapshot,
  type Item,
  type Kind,
} from "@/lib/mobile/model";
import {
  readVault,
  observe,
  download,
  enqueue,
  startReplay,
  resolvePending,
} from "@/lib/mobile/storage";
import { localDateKey } from "@/lib/local-date";

type Vault = Awaited<ReturnType<typeof readVault>>;
export default function Pocket() {
  const [vault, setVault] = useState<Vault>(),
    [day, setDay] = useState(""),
    [edit, setEdit] = useState<Item>(),
    [notice, setNotice] = useState(""),
    [status, setStatus] = useState("");
  useEffect(() => {
    let live = true;
    async function load() {
      const v = await readVault().catch(() => null);
      if (live) {
        if (!v) {
          setEdit(undefined);
          setDay("");
          setNotice("");
        }
        setVault(v);
      }
    }
    void load();
    const stop = observe(load),
      cancel = startReplay(setStatus);
    const timer = setInterval(load, 30000);
    window.addEventListener("pageshow", load);
    return () => {
      live = false;
      stop();
      cancel();
      clearInterval(timer);
      window.removeEventListener("pageshow", load);
    };
  }, []);
  const s = day ? vault?.days.find(d => d.day === day) : vault?.days[0];
  function begin(row: Item) {
    if (!s) return;
    setDay(s.day);
    setEdit(row);
    window.scrollTo({ top: 0 });
  }
  async function refresh(key?: string) {
    try {
      setDay(await download(key, true));
      setNotice("");
      window.dispatchEvent(new Event("control-retry"));
    } catch {
      setNotice(
        "Could not download. Check your connection, storage and sign-in."
      );
    }
  }
  async function save(row: Item) {
    if (!s) return;
    const key = crypto.randomUUID();
    const input = operation.safeParse({
      owner: s.owner,
      key,
      day: s.day,
      row: { ...row, id: row.id || key },
    });
    if (!input.success) {
      setNotice("Check the title, units and time range.");
      return;
    }
    try {
      await enqueue(input.data);
      setEdit(undefined);
      setNotice("");
      window.dispatchEvent(new Event("control-retry"));
    } catch {
      setNotice("Not saved. Check storage and pending changes.");
    }
  }
  const rows = s && vault ? project(s, vault.queue) : [];
  return (
    <main
      className="mx-auto max-w-xl space-y-4 px-4 pb-20 pt-[calc(1rem+env(safe-area-inset-top))]"
      id="main-content"
    >
      <a className="btn-ghost" href="/dashboard">
        ← Control
      </a>
      <h1 className="text-2xl font-bold">Offline notebook</h1>
      <p role="status">
        {status} {notice}
      </p>
      {vault === undefined ? (
        <p>Opening…</p>
      ) : !vault || !s ? (
        <section className="card space-y-4">
          <p>
            Save up to seven recent days on this device, including journal and
            personal tracking data. Anyone using this browser while unlocked can
            read them. Reconnect daily to renew access. Signing out clears local
            records.
          </p>
          <button className="btn-primary" onClick={() => refresh()}>
            Enable on this device
          </button>{" "}
          <a className="btn-ghost" href="/login">
            Sign in
          </a>
        </section>
      ) : (
        <>
          <p className="text-sm text-muted">
            {s.day} · Snapshot · {new Date(s.saved).toLocaleString()} · {s.zone}
          </p>
          <div className="flex flex-wrap gap-2">
            {vault.days.map(d => (
              <button
                key={d.day}
                disabled={!!edit}
                className={s.day === d.day ? "btn-primary" : "btn-ghost"}
                onClick={() => setDay(d.day)}
              >
                {d.day}
              </button>
            ))}
            <button
              className="btn-ghost"
              disabled={!!edit}
              onClick={() => refresh()}
            >
              Refresh today
            </button>
          </div>
          <label className="block text-sm">
            Download a previous day
            <input
              className="input"
              type="date"
              disabled={!!edit}
              max={localDateKey(new Date(), s.zone)}
              onChange={e => {
                if (e.target.value) void refresh(e.target.value);
              }}
            />
          </label>
          {s.day !== localDateKey(new Date(), s.zone) && (
            <p>Viewing a saved day. Entries will use {s.day}.</p>
          )}
          {vault.queue.length > 0 && (
            <section className="card space-y-3">
              <h2 className="section-title">{vault.queue.length} pending</h2>
              <button
                className="btn-ghost"
                onClick={() => window.dispatchEvent(new Event("control-retry"))}
              >
                Retry sync
              </button>
              {vault.queue.map(q => {
                const latest = vault.days
                  .find(d => d.day === q.day)
                  ?.rows.find(r => r.id === q.row.id && r.kind === q.row.kind);
                return (
                  <div key={q.key} className="break-words">
                    {q.day} · {q.row.text} {q.row.state} {q.row.amount || ""}{" "}
                    {q.row.kind === "plan" && q.row.start + "–" + q.row.end}{" "}
                    {q.problem}
                    {q.problem && latest && (
                      <>
                        <p>
                          Server copy · {latest.text} {latest.state}{" "}
                          {latest.amount || ""}{" "}
                          {latest.kind === "plan" &&
                            latest.start + "–" + latest.end}
                        </p>
                        <button
                          className="btn-ghost"
                          onClick={async () => {
                            if (
                              confirm(
                                "Replace the server copy with your pending entry?"
                              )
                            ) {
                              await resolvePending(q.key, {
                                key: crypto.randomUUID(),
                                day: q.day,
                                owner: q.owner,
                                row: { ...q.row, version: latest.version },
                              });
                              window.dispatchEvent(new Event("control-retry"));
                            }
                          }}
                        >
                          Keep mine
                        </button>
                      </>
                    )}
                    <button
                      className="btn-ghost"
                      onClick={() => {
                        if (confirm("Discard this local change?"))
                          void resolvePending(q.key);
                      }}
                    >
                      Discard
                    </button>
                  </div>
                );
              })}
            </section>
          )}
          {edit ? (
            <Editor
              key={edit.kind + edit.id}
              row={edit}
              data={s}
              save={save}
              cancel={() => setEdit(undefined)}
            />
          ) : (
            <>
              {s.reports && (
                <p className="card">
                  Daily summary ·{" "}
                  {
                    rows.filter(r => r.kind === "todos" && r.state === "done")
                      .length
                  }{" "}
                  tasks done ·{" "}
                  {rows
                    .filter(r => r.kind === "food")
                    .reduce((n, r) => n + r.amount, 0)}{" "}
                  kcal ·{" "}
                  {rows
                    .filter(r => r.kind === "exercise")
                    .reduce((n, r) => n + r.amount, 0)}{" "}
                  min
                </p>
              )}
              {s.enabled.map(kind => (
                <section className="card space-y-2" key={kind}>
                  <div className="flex items-center justify-between">
                    <h2 className="section-title">{labels[kind]}</h2>
                    {canAdd(kind, s) && (
                      <button
                        className="btn-ghost"
                        onClick={() => begin(blank(kind, ""))}
                      >
                        + Add
                      </button>
                    )}
                  </div>
                  {kind === "shopping" && !s.meals.length && (
                    <p>Plan a meal online before adding ingredients.</p>
                  )}
                  {rows
                    .filter(r => r.kind === kind)
                    .map(r => {
                      const pending = vault.queue.some(
                        q =>
                          q.row.id === r.id &&
                          q.row.kind === kind &&
                          q.day === s.day
                      );
                      return (
                        <button
                          className="flex min-h-12 w-full items-center justify-between gap-2 break-words border-t py-2 text-left"
                          key={r.id}
                          disabled={pending}
                          onClick={() => begin(r)}
                        >
                          <span className="min-w-0">
                            {r.text || "Write a note"}{" "}
                            {kind === "shopping" &&
                              s.meals.find(m => m.id === r.meal)?.name}
                          </span>
                          <span className="shrink-0 text-sm">
                            {pending ? "Pending" : r.state}{" "}
                            {kind === "food" && r.amount + " kcal"}
                            {kind === "exercise" && r.amount + " min"}
                            {kind === "plan" && " " + r.start + "–" + r.end}
                          </span>
                        </button>
                      );
                    })}
                </section>
              ))}
            </>
          )}
        </>
      )}
    </main>
  );
}
function canAdd(k: Kind, s: Snapshot) {
  return (
    !["habits", "journal", "religious"].includes(k) &&
    (k !== "shopping" || s.meals.length > 0)
  );
}
function Editor({
  row,
  data,
  save,
  cancel,
}: {
  row: Item;
  data: Snapshot;
  save: (r: Item) => Promise<void>;
  cancel: () => void;
}) {
  const k = row.kind;
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="card space-y-4"
      onSubmit={async e => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        const get = (name: keyof Item) => String(form.get(name) ?? row[name]);
        setBusy(true);
        await save({
          ...row,
          text: get("text"),
          amount: Number(get("amount")),
          start: get("start"),
          end: get("end"),
          state: get("state"),
          meal: get("meal"),
        });
        setBusy(false);
      }}
    >
      <h2 className="section-title">
        {labels[k]} · {data.day}
      </h2>
      {k === "religious" || k === "habits" ? (
        <p>{row.text}</p>
      ) : (
        <label className="block">
          Entry
          <textarea
            required
            rows={k === "journal" ? 7 : 2}
            name="text"
            className="input"
            defaultValue={row.text}
            maxLength={k === "journal" ? 8000 : 200}
          />
        </label>
      )}
      {choices[k].length > 0 && (
        <label className="block">
          Status or activity
          <select className="input" name="state" defaultValue={row.state}>
            {choices[k].map(v => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      )}
      {k === "shopping" && !row.id && (
        <label className="block">
          Planned meal
          <select className="input" name="meal">
            {data.meals.map(m => (
              <option value={m.id} key={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {(k === "food" || k === "exercise") && (
        <label className="block">
          {k === "food" ? "Calories (kcal)" : "Duration (minutes)"}
          <input
            name="amount"
            className="input"
            type="number"
            min="0"
            step={k === "food" ? "any" : 1}
            inputMode="decimal"
            defaultValue={row.amount}
          />
        </label>
      )}
      {k === "plan" &&
        (["start", "end"] as const).map(f => (
          <label className="block" key={f}>
            {f}
            <input
              name={f}
              type="time"
              className="input"
              defaultValue={row[f]}
              required
            />
          </label>
        ))}
      <button disabled={busy} className="btn-primary">
        Save
      </button>{" "}
      <button type="button" className="btn-ghost" onClick={cancel}>
        Cancel
      </button>
    </form>
  );
}
