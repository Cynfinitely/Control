"use client";
import { type ReactNode, useState, useTransition } from "react";
import { saveOrder } from "@/app/dashboard/mobile-actions";
const names = { habits: "Habits", tasks: "Tasks", plan: "Plan" };
type Section = keyof typeof names;
export default function Sections({
  order,
  ...cards
}: { order: string | null } & Record<Section, ReactNode>) {
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const ids = Object.keys(names) as Section[];
  const index = (id: Section) => order?.split(",").indexOf(id) ?? 0;
  ids.sort((a, b) => index(a) - index(b));
  function move(i: number) {
    const next = [...ids];
    next.splice(i - 1, 0, ...next.splice(i, 1));
    start(async () => {
      try {
        await saveOrder(next);
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });
  }
  return (
    <>
      {ids.map(id => (
        <div key={id}>{cards[id]}</div>
      ))}
      <details className="mb-4 text-sm text-muted">
        <summary className="cursor-pointer py-3">
          Arrange daily sections
        </summary>
        {ids.map((id, i) => (
          <div className="flex items-center justify-between" key={id}>
            {names[id]}
            <button
              className="btn-ghost min-h-11"
              disabled={pending || !i}
              onClick={() => move(i)}
            >
              Move up
            </button>
          </div>
        ))}
        {failed && <p role="alert">Couldn’t save order. Try again.</p>}
      </details>
    </>
  );
}
