import { prisma } from "@/lib/db";
import {
  computePeriodTotals,
  computeSavingsRate,
  formatEuro,
  type BudgetTxRow,
} from "@/lib/budget";
import { expenseBreakdownWithUncategorized } from "@/lib/budget/analysis";
import { changeInsight, insight } from "@/lib/reports/insights";
import type { Metric } from "@/lib/reports/metrics";
import { moduleMeta, windowWhere } from "@/lib/reports/module";
import { scoreFrom } from "@/lib/reports/score";
import {
  cumulative,
  distinctDays,
  seriesOf,
  splitRows,
  type ReportWindow,
} from "@/lib/reports/series";
import type { Insight, ModuleReport, ReportContext } from "@/lib/reports/types";

export type BudgetRow = BudgetTxRow & { categoryId: string | null };
export type BudgetCategory = { id: string; name: string };

const HREF = "/dashboard/budget";
/** A savings rate at or above this scores 100. */
const SAVINGS_AIM = 20;

function spanStats(
  rows: BudgetRow[],
  categories: BudgetCategory[],
  from: Date,
  to: Date
) {
  const totals = computePeriodTotals(rows, from, to);
  const rate = computeSavingsRate(totals.incomeCents, totals.expenseCents);
  return {
    ...totals,
    rate,
    byCategory: expenseBreakdownWithUncategorized(rows, categories, from, to),
    score:
      rate === null
        ? null
        : scoreFrom([{ ratio: rate / SAVINGS_AIM, weight: 1 }]),
  };
}

export function summarizeBudget(
  rows: BudgetRow[],
  categories: BudgetCategory[],
  w: ReportWindow
): ModuleReport {
  const split = splitRows(rows, r => r.date, w);
  const cur = spanStats(split.cur, categories, w.from, w.end);
  const prev = spanStats(split.prev, categories, w.prevFrom, w.prevTo);
  const hasPrev = split.prev.length > 0;

  const income: Metric = {
    id: "income",
    label: "Income",
    value: cur.incomeCents,
    previous: hasPrev ? prev.incomeCents : null,
    format: "euro",
    polarity: "up",
    href: HREF,
  };
  const expenses: Metric = {
    id: "expenses",
    label: "Spending",
    value: cur.expenseCents,
    previous: hasPrev ? prev.expenseCents : null,
    format: "euro",
    polarity: "down",
    href: HREF,
  };
  const net: Metric = {
    id: "net",
    label: "Net",
    value: cur.netCents,
    previous: hasPrev ? prev.netCents : null,
    format: "euro",
    polarity: "up",
    href: HREF,
  };
  const rate: Metric = {
    id: "savings-rate",
    label: "Savings rate",
    value: cur.rate,
    previous: hasPrev ? prev.rate : null,
    format: "percent",
    polarity: "up",
    target: SAVINGS_AIM,
    href: HREF,
  };
  const count: Metric = {
    id: "transactions",
    label: "Transactions",
    value: split.cur.length,
    previous: split.prev.length,
    format: "count",
    polarity: "neutral",
    href: HREF,
  };

  const insights: Insight[] = [];
  const spendChange = changeInsight("budget", expenses, {
    minPct: 15,
    minValue: 5000,
  });
  if (spendChange) insights.push(spendChange);
  if (cur.netCents < 0 && cur.incomeCents > 0)
    insights.push(
      insight(
        "budget",
        "negative",
        "watch",
        `Spent ${formatEuro(-cur.netCents)} more than you earned`,
        {
          href: HREF,
          weight: 2,
        }
      )
    );
  if (cur.rate !== null && cur.rate >= SAVINGS_AIM)
    insights.push(
      insight("budget", "saved", "win", `Saved ${cur.rate}% of income`, {
        detail: `Your aim is ${SAVINGS_AIM}% or more.`,
        href: HREF,
        weight: 1.5,
      })
    );
  // The category whose spending grew the most against the previous span.
  const prevByCat = new Map(
    prev.byCategory.map(c => [c.categoryId, c.totalCents])
  );
  const grew = cur.byCategory
    .map(c => ({ ...c, before: prevByCat.get(c.categoryId) ?? 0 }))
    .filter(c => c.before > 0 && c.totalCents - c.before >= 2000)
    .sort((a, b) => b.totalCents - b.before - (a.totalCents - a.before))[0];
  if (grew && hasPrev)
    insights.push(
      insight(
        "budget",
        "category",
        "watch",
        `${grew.name} spending up ${Math.round(((grew.totalCents - grew.before) / grew.before) * 100)}%`,
        {
          detail: `${formatEuro(grew.before)} → ${formatEuro(grew.totalCents)}`,
          href: HREF,
          weight: 1.2,
        }
      )
    );
  const top = cur.byCategory[0];
  if (top && cur.expenseCents > 0)
    insights.push(
      insight(
        "budget",
        "top",
        "info",
        `${top.name} is ${Math.round((top.totalCents / cur.expenseCents) * 100)}% of spending`,
        { detail: formatEuro(top.totalCents), href: HREF, weight: 0.6 }
      )
    );

  const charts: ModuleReport["charts"] = [];
  const spend = (r: BudgetRow[], b: ReportWindow["buckets"]) =>
    cumulative(
      seriesOf(
        r.filter(x => x.type === "expense"),
        b,
        x => x.date,
        x => x.amountCents
      )
    );
  if (w.buckets.length > 1 && cur.expenseCents > 0)
    charts.push({
      kind: "trend",
      id: "budget-cumulative",
      title: "Cumulative spending",
      format: "euro",
      series: { name: "This period", values: spend(split.cur, w.buckets) },
      previous: hasPrev ? spend(split.prev, w.prevBuckets) : undefined,
      zeroBased: true,
    });
  if (cur.byCategory.length > 0) {
    const top6 = cur.byCategory.slice(0, 6);
    const rest = cur.byCategory.slice(6).reduce((s, c) => s + c.totalCents, 0);
    charts.push({
      kind: "ranked",
      id: "budget-categories",
      title: "Spending by category",
      format: "euro",
      items: [
        ...top6.map(c => ({
          label: c.name,
          value: c.totalCents,
          previous: hasPrev ? (prevByCat.get(c.categoryId) ?? 0) : undefined,
        })),
        ...(rest > 0 ? [{ label: "Other", value: rest }] : []),
      ],
    });
  }

  return {
    ...moduleMeta("budget"),
    hasData: rows.length > 0,
    empty: {
      text: "No transactions in this range.",
      actionLabel: "Import a statement",
      actionHref: HREF,
    },
    score: cur.score,
    previousScore: prev.score,
    scoreBasis: `Savings rate, where ${SAVINGS_AIM}% or more scores 100.`,
    headline: [income, expenses, net, rate],
    details: [income, expenses, net, rate, count],
    charts,
    insights,
    activeDays: [...distinctDays(split.cur, r => r.date)],
  };
}

export async function collectBudget(ctx: ReportContext): Promise<ModuleReport> {
  const { userId, window: w } = ctx;
  const [rows, categories] = await Promise.all([
    prisma.budgetTransaction.findMany({
      where: { userId, deletedAt: null, date: windowWhere(w) },
      select: {
        type: true,
        amountCents: true,
        date: true,
        categoryId: true,
        deletedAt: true,
      },
    }),
    prisma.budgetCategory.findMany({
      where: { userId },
      select: { id: true, name: true },
    }),
  ]);
  return summarizeBudget(rows, categories, w);
}
