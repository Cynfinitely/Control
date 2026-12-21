"use client";

import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import SubmitButton from "@/components/SubmitButton";
import SubmitIconButton from "@/components/SubmitIconButton";
import Icon from "@/components/Icon";
import {
  FORMAT_LABELS,
  KIND_LABELS,
  PRODUCTION_KINDS,
  STAGE_LABELS,
  VIDEO_FORMATS,
  VIDEO_STAGES,
  formatMinutes,
} from "@/lib/youtube";
import {
  deleteVideo,
  logProduction,
  planVideoBlock,
  updateVideo,
} from "./actions";

export type VideoCardData = {
  id: string;
  title: string;
  series: string | null;
  format: string;
  stage: string;
  url: string | null;
  publishedDate: string | null;
  actualMinutes: number;
  plannedMinutes: number;
};

/** Shared fields for the add and edit video forms. */
export function VideoFields({
  video,
  idPrefix,
}: {
  video?: Partial<VideoCardData>;
  idPrefix: string;
}) {
  return (
    <>
      <div className="col-span-2">
        <label className="label" htmlFor={`${idPrefix}-title`}>
          Title
        </label>
        <input
          id={`${idPrefix}-title`}
          name="title"
          className="input"
          defaultValue={video?.title ?? ""}
          maxLength={150}
          required
        />
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-series`}>
          Game or series
        </label>
        <input
          id={`${idPrefix}-series`}
          name="series"
          className="input"
          defaultValue={video?.series ?? ""}
          maxLength={80}
          placeholder="Optional"
        />
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-format`}>
          Format
        </label>
        <select
          id={`${idPrefix}-format`}
          name="format"
          className="input"
          defaultValue={video?.format ?? "long"}
        >
          {VIDEO_FORMATS.map(f => (
            <option key={f} value={f}>
              {FORMAT_LABELS[f]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-stage`}>
          Stage
        </label>
        <select
          id={`${idPrefix}-stage`}
          name="stage"
          className="input"
          defaultValue={video?.stage ?? "idea"}
        >
          {VIDEO_STAGES.map(s => (
            <option key={s} value={s}>
              {STAGE_LABELS[s]}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label" htmlFor={`${idPrefix}-date`}>
          Published on
        </label>
        <input
          id={`${idPrefix}-date`}
          name="publishedDate"
          type="date"
          className="input"
          defaultValue={video?.publishedDate ?? ""}
        />
      </div>
      <div className="col-span-2">
        <label className="label" htmlFor={`${idPrefix}-url`}>
          Link
        </label>
        <input
          id={`${idPrefix}-url`}
          name="url"
          type="url"
          className="input"
          defaultValue={video?.url ?? ""}
          placeholder="https://youtu.be/…"
        />
      </div>
    </>
  );
}

type Panel = "edit" | "log" | "plan" | null;

export default function VideoCard({
  video,
  todayKey,
}: {
  video: VideoCardData;
  todayKey: string;
}) {
  const [panel, setPanel] = useState<Panel>(null);
  const toggle = (p: Panel) => setPanel(cur => (cur === p ? null : p));

  return (
    <li className="card space-y-2 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="break-words text-sm font-medium">
            {video.url ? (
              <a
                href={video.url}
                className="link"
                target="_blank"
                rel="noreferrer"
              >
                {video.title}
              </a>
            ) : (
              video.title
            )}
          </p>
          <p className="text-xs text-muted">
            {FORMAT_LABELS[video.format as keyof typeof FORMAT_LABELS] ??
              video.format}
            {video.series && ` · ${video.series}`}
            {video.publishedDate && ` · ${video.publishedDate}`}
          </p>
          <p className="text-xs text-muted">
            Planned {formatMinutes(video.plannedMinutes)} this week · actual{" "}
            {formatMinutes(video.actualMinutes)} total
          </p>
        </div>
        <ActionForm
          action={deleteVideo}
          confirm={{
            title: `Delete “${video.title}”?`,
            message: "Time already logged for it is kept, without the link.",
          }}
        >
          <input type="hidden" name="id" value={video.id} />
          <SubmitIconButton
            className="btn-icon-danger"
            aria-label={`Delete ${video.title}`}
            icon={<Icon name="trash" className="h-4 w-4" />}
          />
        </ActionForm>
      </div>

      <div className="flex flex-wrap gap-1">
        {(
          [
            ["edit", "Edit"],
            ["log", "Log time"],
            ["plan", "Plan block"],
          ] as const
        ).map(([p, label]) => (
          <button
            key={p}
            type="button"
            className="chip chip-idle"
            aria-expanded={panel === p}
            onClick={() => toggle(p)}
          >
            {label}
          </button>
        ))}
      </div>

      {panel === "edit" && (
        <ActionForm
          action={updateVideo}
          onSuccess={() => setPanel(null)}
          className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 dark:border-slate-700"
        >
          <input type="hidden" name="id" value={video.id} />
          <VideoFields video={video} idPrefix={`v-${video.id}`} />
          <SubmitButton className="btn-primary btn-sm col-span-2">
            Save
          </SubmitButton>
        </ActionForm>
      )}

      {panel === "log" && (
        <ActionForm
          action={logProduction}
          onSuccess={() => setPanel(null)}
          className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2 dark:border-slate-700"
        >
          <input type="hidden" name="videoId" value={video.id} />
          <select name="kind" className="input" aria-label="Kind of work">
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
            max={1440}
            inputMode="numeric"
            className="input"
            placeholder="Minutes"
            aria-label="Actual minutes"
            required
          />
          <input
            name="dateKey"
            type="date"
            className="input"
            defaultValue={todayKey}
            max={todayKey}
            aria-label="Date"
          />
          <SubmitButton className="btn-primary btn-sm col-span-3">
            Log actual time
          </SubmitButton>
        </ActionForm>
      )}

      {panel === "plan" && (
        <ActionForm
          action={planVideoBlock}
          onSuccess={() => setPanel(null)}
          className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2 dark:border-slate-700"
        >
          <input type="hidden" name="videoId" value={video.id} />
          <select name="kind" className="input" aria-label="Kind of work">
            {PRODUCTION_KINDS.map(k => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
          <input
            name="dateKey"
            type="date"
            className="input"
            defaultValue={todayKey}
            aria-label="Day"
            required
          />
          <input
            name="startTime"
            type="time"
            className="input"
            defaultValue="20:00"
            aria-label="Start"
            required
          />
          <input
            name="endTime"
            type="time"
            className="input"
            defaultValue="21:00"
            aria-label="End"
            required
          />
          <SubmitButton className="btn-primary btn-sm col-span-2">
            Add to plan
          </SubmitButton>
        </ActionForm>
      )}
    </li>
  );
}
