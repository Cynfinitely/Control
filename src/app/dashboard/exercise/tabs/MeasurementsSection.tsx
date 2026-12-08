import Link from "next/link";
import clsx from "clsx";
import { formatDate, toDateInputValue } from "@/lib/date";
import {
  formatSigned,
  latestBySite,
  normalizeSite,
  type MeasurementRow,
} from "@/lib/exercise/body";
import { shortDate, uniqueLabels } from "@/lib/exercise/format";
import CollapsibleSection from "@/components/CollapsibleSection";
import EmptyState from "@/components/EmptyState";
import Sparkline from "@/components/charts/Sparkline";
import MetricChart from "../charts/MetricChart";
import { MeasurementsForm } from "../body/BodyForms";
import { MeasurementEntryRow } from "../body/EntryRows";

function Change({ value }: { value: number | null }) {
  if (value == null) return <span className="text-muted">—</span>;
  return (
    <span className="tabular-nums text-slate-700 dark:text-slate-200">
      {formatSigned(value, "cm")}
    </span>
  );
}

/**
 * Latest value per body site with changes and sparklines, a chart for the
 * selected site, and the multi-site log form.
 */
export default function MeasurementsSection({
  rows,
  todayValue,
  site,
  siteHref,
}: {
  rows: MeasurementRow[];
  todayValue: string;
  site?: string;
  siteHref: (key: string) => string;
}) {
  const sites = latestBySite(rows);
  const selected = sites.find(s => s.key === site) ?? sites[0] ?? null;
  const selectedRows = selected
    ? rows.filter(r => normalizeSite(r.label) === selected.key)
    : [];
  const latest = Object.fromEntries(sites.map(s => [s.key, s.latest.valueCm]));

  return (
    <section aria-labelledby="measurements-title">
      <h2 id="measurements-title" className="section-title mb-3">
        Measurements
      </h2>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          {sites.length === 0 ? (
            <EmptyState
              variant="inline"
              icon="ruler"
              headingLevel="h3"
              title="No measurements yet"
              description="Waist, chest and hips are a good start. Measure at the same time of day for comparable numbers."
            />
          ) : (
            <>
              <div className="table-wrap">
                <table className="w-full min-w-[28rem] text-sm">
                  <caption className="sr-only">
                    Latest measurement per site
                  </caption>
                  <thead>
                    <tr className="text-left text-xs text-muted">
                      <th scope="col" className="pb-2 font-medium">
                        Site
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        Latest
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        vs last
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        vs first
                      </th>
                      <th scope="col" className="pb-2 font-medium">
                        <span className="sr-only">Trend</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {sites.map(s => {
                      const active = s.key === selected?.key;
                      return (
                        <tr
                          key={s.key}
                          className={clsx(
                            active && "bg-brand-50/60 dark:bg-brand-950/40"
                          )}
                        >
                          <th
                            scope="row"
                            className="py-1.5 pr-3 text-left font-medium"
                          >
                            <Link
                              href={siteHref(s.key)}
                              scroll={false}
                              aria-current={active ? "true" : undefined}
                              className="link"
                            >
                              {s.label}
                            </Link>
                          </th>
                          <td className="py-1.5 pr-3 tabular-nums">
                            <span className="font-medium text-slate-800 dark:text-slate-100">
                              {s.latest.valueCm} cm
                            </span>
                            <span className="ml-1 text-xs text-muted">
                              {shortDate(s.latest.date)}
                            </span>
                          </td>
                          <td className="py-1.5 pr-3">
                            <Change
                              value={
                                s.previous
                                  ? s.latest.valueCm - s.previous.valueCm
                                  : null
                              }
                            />
                          </td>
                          <td className="py-1.5 pr-3">
                            <Change
                              value={
                                s.count > 1
                                  ? s.latest.valueCm - s.first.valueCm
                                  : null
                              }
                            />
                          </td>
                          <td className="w-24 py-1.5">
                            {s.count > 1 && (
                              <Sparkline
                                values={s.series.slice(-12)}
                                label={`${s.label} trend`}
                                className="h-6 w-20"
                              />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {selected && (
                <div className="mt-5">
                  {selected.count < 2 ? (
                    <p className="text-sm text-muted">
                      Log {selected.label.toLowerCase()} again to see a trend.
                    </p>
                  ) : (
                    <MetricChart
                      title={selected.label}
                      subtitle={`${formatSigned(selected.latest.valueCm - selected.first.valueCm, "cm")} since ${formatDate(selected.first.date)}`}
                      format="cm"
                      rows={selectedRows.map(r => ({
                        label: shortDate(r.date),
                        value: r.valueCm,
                      }))}
                      series={[
                        {
                          key: "value",
                          name: selected.label,
                          kind: "line",
                          color: 0,
                        },
                      ]}
                      table={{
                        head: ["Date", selected.label],
                        rows: uniqueLabels(
                          [...selectedRows]
                            .reverse()
                            .map(r => formatDate(r.date))
                        ).map((label, i) => [
                          label,
                          `${selectedRows[selectedRows.length - 1 - i].valueCm} cm`,
                        ]),
                      }}
                    />
                  )}
                  <CollapsibleSection
                    title={`${selected.label} entries`}
                    count={selectedRows.length}
                    className="mt-3"
                  >
                    <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                      {[...selectedRows].reverse().map(r => (
                        <MeasurementEntryRow
                          key={r.id}
                          id={r.id}
                          siteLabel={selected.label}
                          dateLabel={shortDate(r.date)}
                          dateValue={toDateInputValue(r.date)}
                          valueCm={r.valueCm}
                        />
                      ))}
                    </ul>
                  </CollapsibleSection>
                </div>
              )}
            </>
          )}
        </div>

        <div className="card">
          <h3 className="subsection-title mb-3">Log measurements</h3>
          <MeasurementsForm todayValue={todayValue} latest={latest} />
        </div>
      </div>
    </section>
  );
}
