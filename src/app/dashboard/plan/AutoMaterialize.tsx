"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { materializePlanDay } from "./schedule-actions";

/**
 * Asks the server to fill an empty day from the weekly schedule, then
 * refreshes when blocks were added. Rendered only when automation is on and
 * the day is empty; the server action is idempotent, so a repeat is harmless.
 */
export default function AutoMaterialize({ dateKey }: { dateKey: string }) {
  const router = useRouter();
  const requested = useRef<string | null>(null);

  useEffect(() => {
    if (requested.current === dateKey) return;
    requested.current = dateKey;
    const fd = new FormData();
    fd.set("dateKey", dateKey);
    materializePlanDay(fd)
      .then(res => {
        if (res.ok && res.created) router.refresh();
      })
      .catch(() => {
        // Best effort: the cron job fills the day later anyway.
      });
  }, [dateKey, router]);

  return null;
}
