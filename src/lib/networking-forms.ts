import { z } from "zod";
import { RELATIONSHIPS } from "@/lib/contacts";
import {
  INTERACTION_TYPES,
  parseTopics,
  serializeTopics,
} from "@/lib/networking";

/** Longest rhythm we accept, in days (about three years). */
export const MAX_RHYTHM_DAYS = 1100;
export const SNOOZE_OPTIONS = [
  { days: 3, label: "3 days" },
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 30, label: "1 month" },
] as const;
export const FOLLOW_UP_OPTIONS = [
  { days: 1, label: "Tomorrow" },
  { days: 3, label: "3 days" },
  { days: 7, label: "1 week" },
  { days: 14, label: "2 weeks" },
  { days: 30, label: "1 month" },
] as const;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it under ${max} characters`)
    .transform(v => (v === "" ? null : v));

const dateKey = z
  .string()
  .trim()
  .refine(v => v === "" || !isNaN(new Date(v).getTime()), "Invalid date")
  .transform(v => (v === "" ? null : new Date(v)));

/** "" = default rhythm (null); "0" = no rhythm; otherwise whole days. */
const rhythm = z
  .string()
  .trim()
  .refine(
    v => v === "" || (/^\d+$/.test(v) && Number(v) <= MAX_RHYTHM_DAYS),
    `Rhythm must be between 0 and ${MAX_RHYTHM_DAYS} days`
  )
  .transform(v => (v === "" ? null : Number(v)));

const relationship = z
  .string()
  .trim()
  .transform(v =>
    RELATIONSHIPS.includes(v as (typeof RELATIONSHIPS)[number]) ? v : "other"
  );

const interactionType = z
  .string()
  .trim()
  .transform(v =>
    INTERACTION_TYPES.includes(v as (typeof INTERACTION_TYPES)[number])
      ? v
      : "call"
  );

const contactSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  relationship,
  org: text(120),
  role: text(120),
  email: text(200).refine(
    v => v === null || z.email().safeParse(v).success,
    "Enter a valid email"
  ),
  phone: text(40),
  tags: text(300).transform(v => serializeTopics(parseTopics(v))),
  notes: text(4000),
  howWeMet: text(500),
  birthday: dateKey,
  touchCadenceDays: rhythm,
});

export type ContactInput = z.infer<typeof contactSchema>;

const logSchema = z.object({
  contactId: z.string().trim().max(64),
  name: z.string().trim().max(120),
  relationship,
  type: interactionType,
  summary: text(4000),
  topics: z
    .string()
    .max(1000)
    .transform(v => serializeTopics(parseTopics(v))),
  date: dateKey,
  followUpNote: text(300),
  followUpDate: dateKey,
});

export type LogInput = z.infer<typeof logSchema>;

const followUpSchema = z.object({
  contactId: z.string().trim().min(1).max(64),
  note: z.string().trim().min(1, "Say what to follow up on").max(300),
  dueDate: dateKey,
});

type Parsed<T> = { ok: true; data: T } | { ok: false; error: string };

function read(formData: FormData, keys: readonly string[]) {
  return Object.fromEntries(
    keys.map(k => {
      const v = formData.get(k);
      return [k, typeof v === "string" ? v : ""];
    })
  );
}

function parseWith<T extends z.ZodTypeAny>(
  schema: T,
  formData: FormData,
  fallback: string
): Parsed<z.infer<T>> {
  const keys = Object.keys((schema as unknown as z.ZodObject).shape);
  const result = schema.safeParse(read(formData, keys));
  if (result.success) return { ok: true, data: result.data };
  return { ok: false, error: result.error.issues[0]?.message ?? fallback };
}

export function parseContactForm(formData: FormData): Parsed<ContactInput> {
  return parseWith(contactSchema, formData, "Check the details");
}

export function parseLogForm(formData: FormData): Parsed<LogInput> {
  return parseWith(logSchema, formData, "Check the log");
}

export function parseFollowUpForm(
  formData: FormData
): Parsed<z.infer<typeof followUpSchema>> {
  return parseWith(followUpSchema, formData, "Check the follow-up");
}

/** Snooze length in days from a form, limited to sensible values. */
export function parseSnoozeDays(value: FormDataEntryValue | null): number {
  const n = Number(typeof value === "string" ? value : "");
  return Number.isInteger(n) && n >= 0 && n <= 365 ? n : 0;
}
