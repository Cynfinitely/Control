import { z } from "zod";
export const topics = {
  plan: "Daily plan",
  todos: "Pending tasks",
  habits: "Habits",
  religious: "Planned prayers",
  exercise: "Planned workouts",
  networking: "Follow-ups",
  goals: "Goal deadlines",
  review: "Weekly review",
};
export type Topic = keyof typeof topics;
export const channels = Object.keys(topics) as Topic[];
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const preferences = z.object({
  from: time,
  to: time,
  topics: z.array(z.enum(channels as [Topic, ...Topic[]])).max(channels.length),
  private: z.boolean(),
});
export type Preferences = z.infer<typeof preferences>;
export const defaults: Preferences = {
  from: "23:00",
  to: "06:00",
  topics: ["plan", "review"],
  private: true,
};
export function quiet(p: Preferences, now: string) {
  return p.from > p.to
    ? now >= p.from || now < p.to
    : now >= p.from && now < p.to;
}
