import { prisma } from "@/lib/db";
import { endOfDay, startOfDay } from "@/lib/date";
import {
  busiestWeekday,
  changeInsight,
  insight,
  plural,
} from "@/lib/reports/insights";
import type { Metric } from "@/lib/reports/metrics";
import { moduleMeta, windowWhere } from "@/lib/reports/module";
import { scoreFrom } from "@/lib/reports/score";
import {
  distinctDays,
  inSpan,
  ratio,
  seriesOf,
  type ReportWindow,
} from "@/lib/reports/series";
import type { Insight, ModuleReport, ReportContext } from "@/lib/reports/types";

export type TodoRow = {
  createdAt: Date;
  completedAt: Date | null;
  dueDate: Date | null;
};

export type TodoSnapshot = { overdue: number; backlog: number };

const HREF = "/dashboard/todos";

function spanStats(rows: TodoRow[], from: Date, to: Date) {
  const created = rows.filter(r => inSpan(r.createdAt, from, to));
  const completed = rows.filter(
    r => r.completedAt && inSpan(r.completedAt, from, to)
  );
  const createdDone = created.filter(r => r.completedAt).length;
  const withDue = completed.filter(r => r.dueDate);
  const onTime = withDue.filter(
    r => r.completedAt! <= endOfDay(r.dueDate!)
  ).length;
  const completionRate = ratio(createdDone, created.length);
  const onTimeRate = ratio(onTime, withDue.length);
  return {
    created,
    completed,
    completionRate,
    onTimeRate,
    score: scoreFrom([
      { ratio: completionRate, weight: 0.6 },
      { ratio: onTimeRate, weight: 0.4 },
    ]),
  };
}

const pct = (r: number | null) => (r === null ? null : Math.round(r * 100));

export function summarizeTodos(
  rows: TodoRow[],
  snapshot: TodoSnapshot,
  w: ReportWindow
): ModuleReport {
  const cur = spanStats(rows, w.from, w.end);
  const prev = spanStats(rows, w.prevFrom, w.prevTo);
  const completedDates = cur.completed.map(r => r.completedAt!);

  const completed: Metric = {
    id: "completed",
    label: "Completed",
    value: cur.completed.length,
    previous: prev.completed.length,
    format: "count",
    polarity: "up",
    href: HREF,
    series: seriesOf(cur.completed, w.buckets, r => r.completedAt!),
  };
  const completionRate: Metric = {
    id: "completion-rate",
    label: "Completion rate",
    value: pct(cur.completionRate),
    previous: pct(prev.completionRate),
    format: "percent",
    polarity: "up",
    hint: "Share of todos created in this range that are done",
    href: HREF,
  };
  const onTime: Metric = {
    id: "on-time",
    label: "Done by due date",
    value: pct(cur.onTimeRate),
    previous: pct(prev.onTimeRate),
    format: "percent",
    polarity: "up",
    href: HREF,
  };
  const overdue: Metric = {
    id: "overdue",
    label: "Overdue now",
    value: snapshot.overdue,
    format: "count",
    polarity: "down",
    href: HREF,
  };
  const created: Metric = {
    id: "created",
    label: "Created",
    value: cur.created.length,
    previous: prev.created.length,
    format: "count",
    polarity: "neutral",
    href: HREF,
  };
  const backlog: Metric = {
    id: "backlog",
    label: "In backlog",
    value: snapshot.backlog,
    format: "count",
    polarity: "neutral",
    href: HREF,
  };

  const insights: Insight[] = [];
  const change = changeInsight("todos", completed);
  if (change) insights.push(change);
  if (snapshot.overdue > 0)
    insights.push(
      insight(
        "todos",
        "overdue",
        "watch",
        `${plural(snapshot.overdue, "todo")} overdue`,
        {
          detail: "Reschedule or drop them to keep the list honest.",
          href: HREF,
          weight: 1 + Math.min(snapshot.overdue, 10) / 10,
        }
      )
    );
  const best = busiestWeekday(completedDates);
  if (best && w.days >= 7)
    insights.push(
      insight(
        "todos",
        "weekday",
        "info",
        `${best.day}s are your most productive day`,
        {
          detail: `${Math.round(best.share * 100)}% of completed todos were finished on a ${best.day}.`,
          href: HREF,
          weight: 0.5,
        }
      )
    );
  if (
    cur.completionRate !== null &&
    cur.completionRate >= 0.8 &&
    cur.created.length >= 5
  )
    insights.push(
      insight(
        "todos",
        "rate",
        "win",
        `${pct(cur.completionRate)}% of new todos done`,
        {
          href: HREF,
          weight: 1.3,
        }
      )
    );

  return {
    ...moduleMeta("todos"),
    hasData: rows.length > 0 || snapshot.overdue > 0 || snapshot.backlog > 0,
    empty: {
      text: "No todos created or completed in this range.",
      actionLabel: "Open todos",
      actionHref: HREF,
    },
    score: cur.score,
    previousScore: prev.score,
    scoreBasis: "60% completion rate of new todos, 40% done by their due date.",
    headline: [completed, completionRate, onTime, overdue],
    details: [completed, created, completionRate, onTime, overdue, backlog],
    charts:
      w.buckets.length > 1
        ? [
            {
              kind: "bars",
              id: "todos-flow",
              title: "Completed vs created",
              format: "count",
              series: [
                { name: "Completed", values: completed.series! },
                {
                  name: "Created",
                  values: seriesOf(cur.created, w.buckets, r => r.createdAt),
                },
              ],
            },
          ]
        : [],
    insights,
    activeDays: [...distinctDays(cur.completed, r => r.completedAt!)],
  };
}

export async function collectTodos(ctx: ReportContext): Promise<ModuleReport> {
  const { userId, window: w } = ctx;
  const span = windowWhere(w);
  const [rows, overdue, backlog] = await Promise.all([
    prisma.todo.findMany({
      where: {
        userId,
        deletedAt: null,
        OR: [{ createdAt: span }, { completedAt: span }],
      },
      select: { createdAt: true, completedAt: true, dueDate: true },
    }),
    prisma.todo.count({
      where: {
        userId,
        deletedAt: null,
        status: "open",
        dueDate: { lt: startOfDay(w.now) },
      },
    }),
    prisma.todo.count({
      where: { userId, inBacklog: true, status: "open", deletedAt: null },
    }),
  ]);
  return summarizeTodos(rows, { overdue, backlog }, w);
}
