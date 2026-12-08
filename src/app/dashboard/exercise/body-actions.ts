"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  getUserId,
  str,
  num,
  parseDate,
  parseOptionalDate,
} from "@/lib/actions";
import { revalidateUserCache } from "@/lib/cache";
import { success, failure, type ActionResult } from "@/lib/action-result";
import { MEASUREMENT_SITES, normalizeSite } from "@/lib/exercise/body";

const WEIGHT_RANGE = [20, 400] as const;
const FAT_RANGE = [2, 70] as const;
const CM_RANGE = [5, 300] as const;
const HEIGHT_RANGE = [100, 250] as const;

function invalidateBody(userId: string) {
  revalidateUserCache(userId, "dashboard", "exercise");
  revalidatePath("/dashboard/exercise");
}

/** Optional number in [min, max]; "" → null; anything else invalid → NaN. */
function optionalIn(
  value: FormDataEntryValue | null,
  [min, max]: readonly [number, number]
): number | null {
  if (value === null || String(value).trim() === "") return null;
  const n = num(value, NaN);
  return n >= min && n <= max ? Math.round(n * 100) / 100 : NaN;
}

function readWeigh(
  formData: FormData
): { error: string } | { weightKg: number; bodyFatPct: number | null } {
  const weightKg = optionalIn(formData.get("weightKg"), WEIGHT_RANGE);
  const bodyFatPct = optionalIn(formData.get("bodyFatPct"), FAT_RANGE);
  if (weightKg === null || isNaN(weightKg)) {
    return {
      error: `Enter a weight between ${WEIGHT_RANGE[0]} and ${WEIGHT_RANGE[1]} kg.`,
    };
  }
  if (bodyFatPct !== null && isNaN(bodyFatPct)) {
    return {
      error: `Body fat must be between ${FAT_RANGE[0]} and ${FAT_RANGE[1]}%.`,
    };
  }
  return { weightKg, bodyFatPct };
}

export async function logWeight(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const values = readWeigh(formData);
  if ("error" in values) return failure(values.error);
  await prisma.bodyWeightLog.create({
    data: { userId, ...values, date: parseDate(formData.get("date")) },
  });
  invalidateBody(userId);
  return success("Weight logged");
}

export async function updateWeight(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const values = readWeigh(formData);
  if ("error" in values) return failure(values.error);
  const result = await prisma.bodyWeightLog.updateMany({
    where: { id, userId },
    data: { ...values, date: parseDate(formData.get("date")) },
  });
  if (result.count === 0) return failure("Entry not found.");
  invalidateBody(userId);
  return success("Weigh-in updated");
}

export async function deleteWeight(formData: FormData): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const result = await prisma.bodyWeightLog.deleteMany({
    where: { id, userId },
  });
  if (result.count === 0) return failure("Entry not found.");
  invalidateBody(userId);
  return success("Weight entry deleted");
}

/**
 * Log several measurement sites at once. Fields are named `site:<key>`;
 * blanks are skipped. A custom site comes in as `customSite` + `customValue`.
 */
export async function logMeasurements(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const date = parseDate(formData.get("date"));
  const entries: { label: string; valueCm: number }[] = [];

  const sites: string[] = MEASUREMENT_SITES.map(s => s.value);
  for (const [key, raw] of formData.entries()) {
    if (!key.startsWith("site:")) continue;
    const site = key.slice(5);
    if (!sites.includes(site)) continue;
    const value = optionalIn(raw, CM_RANGE);
    if (value === null) continue;
    if (isNaN(value)) {
      return failure(
        `Measurements must be between ${CM_RANGE[0]} and ${CM_RANGE[1]} cm.`
      );
    }
    entries.push({ label: site, valueCm: value });
  }

  const customSite = normalizeSite(str(formData.get("customSite")));
  const customValue = optionalIn(formData.get("customValue"), CM_RANGE);
  if (customSite && customValue !== null) {
    if (isNaN(customValue)) {
      return failure(
        `Measurements must be between ${CM_RANGE[0]} and ${CM_RANGE[1]} cm.`
      );
    }
    if (customSite.length > 40) return failure("Keep the site name short.");
    entries.push({ label: customSite, valueCm: customValue });
  }

  if (entries.length === 0) return failure("Enter at least one measurement.");
  await prisma.bodyMeasurement.createMany({
    data: entries.map(e => ({ userId, date, ...e })),
  });
  invalidateBody(userId);
  return success(
    entries.length === 1
      ? "Measurement logged"
      : `${entries.length} measurements logged`
  );
}

export async function updateMeasurement(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const valueCm = optionalIn(formData.get("valueCm"), CM_RANGE);
  if (valueCm === null || isNaN(valueCm)) {
    return failure(
      `Enter a value between ${CM_RANGE[0]} and ${CM_RANGE[1]} cm.`
    );
  }
  const result = await prisma.bodyMeasurement.updateMany({
    where: { id, userId },
    data: { valueCm, date: parseDate(formData.get("date")) },
  });
  if (result.count === 0) return failure("Entry not found.");
  invalidateBody(userId);
  return success("Measurement updated");
}

export async function deleteMeasurement(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const id = str(formData.get("id"));
  const result = await prisma.bodyMeasurement.deleteMany({
    where: { id, userId },
  });
  if (result.count === 0) return failure("Entry not found.");
  invalidateBody(userId);
  return success("Measurement deleted");
}

export async function saveBodyProfile(
  formData: FormData
): Promise<ActionResult> {
  const userId = await getUserId();
  const heightCm = optionalIn(formData.get("heightCm"), HEIGHT_RANGE);
  const goalWeightKg = optionalIn(formData.get("goalWeightKg"), WEIGHT_RANGE);
  if (heightCm !== null && isNaN(heightCm)) {
    return failure(
      `Height must be between ${HEIGHT_RANGE[0]} and ${HEIGHT_RANGE[1]} cm.`
    );
  }
  if (goalWeightKg !== null && isNaN(goalWeightKg)) {
    return failure(
      `Goal weight must be between ${WEIGHT_RANGE[0]} and ${WEIGHT_RANGE[1]} kg.`
    );
  }
  const data = {
    heightCm,
    goalWeightKg,
    goalDate: parseOptionalDate(formData.get("goalDate")),
  };
  await prisma.bodyProfile.upsert({
    where: { userId },
    create: { userId, ...data },
    update: data,
  });
  invalidateBody(userId);
  return success("Body settings saved");
}
