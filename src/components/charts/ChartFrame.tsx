"use client";

import { useId, useState } from "react";
import clsx from "clsx";

export type LegendItem = {
  name: string;
  color: string;
  /** Swatch for bars and areas, line for lines. */
  mark?: "swatch" | "line";
};

export type ChartTable = { head: string[]; rows: string[][] };

type Props = {
  title: string;
  subtitle?: string;
  legend?: LegendItem[];
  table: ChartTable;
  children: React.ReactNode;
};

export function LegendKey({ item }: { item: LegendItem }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
      <span
        aria-hidden
        className={clsx(
          "inline-block shrink-0",
          item.mark === "line"
            ? "h-0.5 w-4 rounded-full"
            : "h-2.5 w-2.5 rounded-sm"
        )}
        style={{ background: item.color }}
      />
      {item.name}
    </span>
  );
}

/**
 * Title, legend and a chart/table switch around one chart. The table is the
 * accessible and exact view of the same numbers.
 */
export default function ChartFrame({
  title,
  subtitle,
  legend,
  table,
  children,
}: Props) {
  const [asTable, setAsTable] = useState(false);
  const id = useId();
  return (
    <figure className="viz min-w-0" aria-labelledby={`${id}-title`}>
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <figcaption
            id={`${id}-title`}
            className="text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            {title}
          </figcaption>
          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          className="no-print rounded px-1.5 py-0.5 text-xs font-medium text-brand-700 hover:underline dark:text-brand-400"
          aria-pressed={asTable}
          onClick={() => setAsTable(v => !v)}
        >
          {asTable ? "Show chart" : "Show table"}
        </button>
      </div>
      {legend && legend.length > 1 && !asTable && (
        <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1">
          {legend.map(item => (
            <LegendKey key={item.name} item={item} />
          ))}
        </div>
      )}
      {asTable ? (
        <div className="table-wrap max-h-72 overflow-y-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="sticky top-0 bg-white text-slate-500 dark:bg-slate-800 dark:text-slate-400">
              <tr>
                {table.head.map(h => (
                  <th key={h} scope="col" className="py-1.5 pr-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
              {table.rows.map(row => (
                <tr key={row[0]}>
                  {row.map((cell, i) =>
                    i === 0 ? (
                      <th
                        key={i}
                        scope="row"
                        className="py-1.5 pr-3 font-normal text-slate-600 dark:text-slate-300"
                      >
                        {cell}
                      </th>
                    ) : (
                      <td
                        key={i}
                        className="py-1.5 pr-3 text-slate-800 dark:text-slate-200"
                      >
                        {cell}
                      </td>
                    )
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {children}
          <table className="sr-only">
            <caption>{title}</caption>
            <thead>
              <tr>
                {table.head.map(h => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map(row => (
                <tr key={row[0]}>
                  {row.map((cell, i) => (
                    <td key={i}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </figure>
  );
}
