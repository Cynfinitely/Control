import Link from "next/link";
import { requireModule } from "@/lib/session";
import {
  addDaysToKey,
  isDateKey,
  mondayOf,
  weekBounds,
} from "@/lib/local-date";
import { getUserTodayKey } from "@/lib/user-zone";
import { getYoutubeData } from "@/lib/queries/youtube";
import {
  FORMAT_LABELS,
  KIND_LABELS,
  PRODUCTION_KINDS,
  STAGE_LABELS,
  VIDEO_FORMATS,
  VIDEO_STAGES,
  actualMinutes,
  formatMinutes,
  plannedMinutes,
  publishedByFormat,
  subscriberChange,
} from "@/lib/youtube";
import { blockDurationMinutes } from "@/lib/plan/time";
import PageHeader from "@/components/PageHeader";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import SubmitIconButton from "@/components/SubmitIconButton";
import StatCard from "@/components/StatCard";
import Icon from "@/components/Icon";
import VideoCard, { VideoFields } from "./VideoCard";
import ChannelPanel from "./ChannelPanel";
import { createVideo, deleteProductionLog, logProduction } from "./actions";

export const metadata = { title: "YouTube" };

export default async function YoutubePage(props: {
  searchParams: Promise<{ week?: string }>;
}) {
  const searchParams = await props.searchParams;
  const user = await requireModule("youtube");
  const todayKey = await getUserTodayKey(user.id);
  const weekStart = isDateKey(searchParams.week)
    ? mondayOf(searchParams.week)
    : mondayOf(todayKey);
  const range = weekBounds(weekStart);
  const data = await getYoutubeData(user.id, range.start, range.end);

  const published = publishedByFormat(data.videos, range);
  const actual = actualMinutes(data.logs, range);
  const planned = plannedMinutes(data.blocks, range);
  const subs = subscriberChange(data.snapshots, range);

  const actualByVideo = new Map<string, number>();
  for (const l of data.logs)
    if (l.videoId)
      actualByVideo.set(
        l.videoId,
        (actualByVideo.get(l.videoId) ?? 0) + l.minutes
      );
  const plannedByVideo = new Map<string, number>();
  for (const b of data.blocks)
    if (b.linkType === "video" && b.linkId && b.status !== "skipped")
      plannedByVideo.set(
        b.linkId,
        (plannedByVideo.get(b.linkId) ?? 0) +
          (blockDurationMinutes(b.startTime, b.endTime) ?? 0)
      );
  const loggedBlocks = new Set(
    data.logs.map(l => l.planBlockId).filter(Boolean)
  );
  const titles = new Map(data.videos.map(v => [v.id, v.title]));
  const weekLogs = data.logs.filter(
    l => l.dateKey >= range.start && l.dateKey <= range.end
  );
  const weekHref = (key: string) => `/dashboard/youtube?week=${key}`;

  return (
    <div>
      <PageHeader
        help="youtube"
        title="YouTube"
        description="From idea to published: planned vs actual time and channel progress."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Link
          href={weekHref(addDaysToKey(weekStart, -7))}
          className="btn-ghost btn-sm min-h-[40px]"
          aria-label="Previous week"
        >
          <Icon name="chevronLeft" className="h-4 w-4" />
        </Link>
        <span className="text-sm font-medium">
          Week of {range.start} – {range.end}
        </span>
        <Link
          href={weekHref(addDaysToKey(weekStart, 7))}
          className="btn-ghost btn-sm min-h-[40px]"
          aria-label="Next week"
        >
          <Icon name="chevronRight" className="h-4 w-4" />
        </Link>
      </div>

      <section
        aria-label="This week"
        className="mb-6 grid grid-cols-2 gap-3 @2xl:grid-cols-4"
      >
        <StatCard
          size="sm"
          label="Published"
          value={published.total}
          hint={
            VIDEO_FORMATS.filter(f => published[f] > 0)
              .map(f => `${published[f]} ${FORMAT_LABELS[f].toLowerCase()}`)
              .join(" · ") || "nothing this week"
          }
        />
        <StatCard
          size="sm"
          label="Production time"
          value={formatMinutes(actual.total)}
          hint={`planned ${formatMinutes(planned)}`}
        />
        <StatCard
          size="sm"
          label="By kind"
          value={formatMinutes(actual.recording + actual.editing)}
          hint={PRODUCTION_KINDS.map(
            k => `${KIND_LABELS[k]} ${formatMinutes(actual[k])}`
          ).join(" · ")}
        />
        <StatCard
          size="sm"
          label="Subscribers"
          value={subs ? `${subs.change >= 0 ? "+" : ""}${subs.change}` : "—"}
          hint={
            subs
              ? `${subs.from.dateKey} → ${subs.to.dateKey}`
              : "needs two snapshots"
          }
        />
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section aria-labelledby="pipeline-title">
            <h2 id="pipeline-title" className="section-title mb-3">
              Pipeline
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {VIDEO_STAGES.map(stage => {
                const items = data.videos.filter(v => v.stage === stage);
                return (
                  <div key={stage}>
                    <h3 className="subsection-title mb-2">
                      {STAGE_LABELS[stage]}{" "}
                      <span className="text-muted">({items.length})</span>
                    </h3>
                    {items.length === 0 ? (
                      <p className="text-sm text-muted">Nothing here.</p>
                    ) : (
                      <ul className="space-y-2">
                        {items
                          .slice(0, stage === "published" ? 8 : 50)
                          .map(v => (
                            <VideoCard
                              key={v.id}
                              todayKey={todayKey}
                              video={{
                                ...v,
                                actualMinutes: actualByVideo.get(v.id) ?? 0,
                                plannedMinutes: plannedByVideo.get(v.id) ?? 0,
                              }}
                            />
                          ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="add-video-title">
            <h2 id="add-video-title" className="section-title mb-3">
              Add a video
            </h2>
            <ActionForm
              action={createVideo}
              resetOnSuccess
              className="card grid grid-cols-2 gap-3"
            >
              <VideoFields idPrefix="new-video" />
              <SubmitButton className="btn-primary col-span-2 sm:w-auto">
                Add video
              </SubmitButton>
            </ActionForm>
          </section>

          <section aria-labelledby="blocks-title">
            <h2 id="blocks-title" className="section-title mb-3">
              Planned content blocks this week
            </h2>
            {data.blocks.length === 0 ? (
              <p className="text-sm text-muted">
                No content blocks planned. Use “Plan block” on a video.
              </p>
            ) : (
              <ul className="card divide-y divide-slate-100 text-sm dark:divide-slate-700">
                {data.blocks.map(b => {
                  const minutes =
                    blockDurationMinutes(b.startTime, b.endTime) ?? 0;
                  return (
                    <li
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2"
                    >
                      <span>
                        {b.dateKey} {b.startTime}–{b.endTime} · {b.title}
                        <span className="text-muted">
                          {" "}
                          · planned {formatMinutes(minutes)}
                        </span>
                      </span>
                      {loggedBlocks.has(b.id) ? (
                        <span className="badge-success">Logged</span>
                      ) : b.status === "skipped" ? (
                        <span className="badge-muted">Skipped</span>
                      ) : (
                        <ActionForm
                          action={logProduction}
                          className="flex gap-1"
                        >
                          <input
                            type="hidden"
                            name="planBlockId"
                            value={b.id}
                          />
                          <input
                            type="hidden"
                            name="dateKey"
                            value={b.dateKey}
                          />
                          {b.linkType === "video" && b.linkId && (
                            <input
                              type="hidden"
                              name="videoId"
                              value={b.linkId}
                            />
                          )}
                          <select
                            name="kind"
                            className="input py-1"
                            aria-label="Kind of work"
                          >
                            {PRODUCTION_KINDS.map(k => (
                              <option key={k} value={k}>
                                {KIND_LABELS[k]}
                              </option>
                            ))}
                          </select>
                          <input
                            name="minutes"
                            type="number"
                            min={1}
                            className="input w-20 py-1"
                            defaultValue={minutes}
                            aria-label="Actual minutes"
                          />
                          <SubmitButton className="btn-ghost btn-sm">
                            Log
                          </SubmitButton>
                        </ActionForm>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="logs-title">
            <h2 id="logs-title" className="section-title mb-3">
              Time logged this week
            </h2>
            {weekLogs.length === 0 ? (
              <p className="text-sm text-muted">Nothing logged this week.</p>
            ) : (
              <ul className="card divide-y divide-slate-100 text-sm dark:divide-slate-700">
                {weekLogs.map(l => (
                  <li
                    key={l.id}
                    className="flex items-center justify-between gap-2 py-1.5"
                  >
                    <span>
                      {l.dateKey} ·{" "}
                      {KIND_LABELS[l.kind as keyof typeof KIND_LABELS] ??
                        l.kind}{" "}
                      {formatMinutes(l.minutes)}
                      {l.videoId && (
                        <span className="text-muted">
                          {" "}
                          · {titles.get(l.videoId)}
                        </span>
                      )}
                    </span>
                    <ActionForm
                      action={deleteProductionLog}
                      confirm={{ title: "Delete this time entry?" }}
                    >
                      <input type="hidden" name="id" value={l.id} />
                      <SubmitIconButton
                        className="btn-icon-danger"
                        aria-label="Delete time entry"
                        icon={<Icon name="trash" className="h-4 w-4" />}
                      />
                    </ActionForm>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <ChannelPanel
          snapshots={data.snapshots}
          goal={data.goal}
          todayKey={todayKey}
        />
      </div>
    </div>
  );
}
