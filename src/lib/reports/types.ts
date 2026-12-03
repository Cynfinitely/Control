import type { ModuleId } from "@/lib/modules";
import type { Metric, MetricFormat } from "@/lib/reports/metrics";
import type { ReportWindow } from "@/lib/reports/series";

export type InsightKind = "win" | "watch" | "info";

export type Insight = {
  id: string;
  module: ModuleId;
  kind: InsightKind;
  title: string;
  detail?: string;
  href?: string;
  /** Ranking weight; higher surfaces first in the overview. */
  weight: number;
};

export type ChartSeries = {
  name: string;
  values: (number | null)[];
};

/** Plain data the client chart components draw. Bucket labels come from the report axis. */
export type ChartSpec =
  | {
      kind: "bars";
      id: string;
      title: string;
      format: MetricFormat;
      series: ChartSeries[];
      stacked?: boolean;
    }
  | {
      kind: "trend";
      id: string;
      title: string;
      format: MetricFormat;
      series: ChartSeries;
      /** Same measure over the previous span, aligned by bucket index. */
      previous?: (number | null)[];
      target?: number | null;
      /** Zero baseline (area) or fitted to the data (line, e.g. body weight). */
      zeroBased?: boolean;
    }
  | {
      kind: "ranked";
      id: string;
      title: string;
      format: MetricFormat;
      items: { label: string; value: number; previous?: number }[];
    }
  | {
      kind: "split";
      id: string;
      title: string;
      format: MetricFormat;
      items: { label: string; value: number }[];
    };

export type ModuleReport = {
  module: ModuleId;
  title: string;
  icon: string;
  href: string;
  /** False when nothing was logged in either span; the card shows `empty`. */
  hasData: boolean;
  empty: { text: string; actionLabel: string; actionHref: string };
  /** 0–100 consistency score, null when it can't be judged. */
  score: number | null;
  previousScore: number | null;
  /** One sentence: how the score is calculated. */
  scoreBasis: string;
  headline: Metric[];
  details: Metric[];
  charts: ChartSpec[];
  insights: Insight[];
  /** yyyy-mm-dd days with any activity in the current span (activity heatmap). */
  activeDays: string[];
};

export type ReportContext = {
  userId: string;
  window: ReportWindow;
  timeZone: string;
};
