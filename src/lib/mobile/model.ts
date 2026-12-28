import { z } from "zod";
import { isDateKey } from "@/lib/local-date";
import { isValidTimeRange } from "@/lib/plan/time";
export const labels = {
  todos: "Tasks",
  habits: "Habits",
  food: "Meals",
  exercise: "Workouts",
  religious: "Prayers",
  plan: "Plan",
  shopping: "Shopping",
  journal: "Journal",
} as const;
export type Kind = keyof typeof labels;
export const kinds = Object.keys(labels) as Kind[];
export const choices = {
  todos: ["open", "done"],
  habits: ["unlogged", "yes", "no"],
  religious: ["unlogged", "ontime", "missed"],
  plan: ["planned", "done", "skipped"],
  shopping: ["needed", "checked"],
  exercise: ["walk", "run", "swim", "gym", "other"],
  food: [],
  journal: [],
} satisfies Record<Kind, string[]>;
export const item = z.object({
  kind: z.enum(kinds as [Kind, ...Kind[]]),
  id: z.string().min(1).max(80),
  text: z.string().trim().max(8000),
  state: z.string().max(20),
  amount: z.number().nonnegative().max(100000),
  start: z.string().max(5),
  end: z.string().max(5),
  meal: z.string().max(80),
  version: z.string().max(80),
});
export type Item = z.infer<typeof item>;
export function blank(kind: Kind, id: string, text = ""): Item {
  return {
    id,
    kind,
    text,
    state: choices[kind][0] ?? "",
    amount: 0,
    start: "09:00",
    end: "09:30",
    meal: "",
    version: "",
  };
}
export const operation = z
  .object({
    owner: z.string().max(80),
    key: z.string().uuid(),
    day: z.string().refine(isDateKey),
    row: item,
  })
  .refine(({ row: r }) => {
    const values: readonly string[] = choices[r.kind];
    return (
      (!values.length || values.includes(r.state)) &&
      r.text.length > 0 &&
      (r.kind === "journal" || r.text.length <= 200) &&
      (r.kind !== "plan" || isValidTimeRange(r.start, r.end)) &&
      (r.kind !== "exercise" ||
        (Number.isInteger(r.amount) && r.amount <= 1440))
    );
  }, "Check the title, duration and time range.");
export type Operation = z.infer<typeof operation>;
export type Snapshot = {
  owner: string;
  day: string;
  zone: string;
  enabled: Kind[];
  rows: Item[];
  meals: { id: string; name: string }[];
  reports: boolean;
  saved: number;
};
export function project(s: Snapshot, ops: Operation[]) {
  const rows = new Map(s.rows.map(r => [r.kind + ":" + r.id, r]));
  for (const { row, day, owner } of ops)
    if (s.day === day && owner === s.owner && s.enabled.includes(row.kind))
      rows.set(row.kind + ":" + row.id, row);
  return [...rows.values()];
}
