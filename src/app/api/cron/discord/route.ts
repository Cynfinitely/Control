import { pushDue } from "@/lib/mobile/dispatch";
import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { revalidateUserCache } from "@/lib/cache";
import { dispatchDue } from "@/lib/reminders/dispatch";

/** Constant-time check of the Authorization header against CRON_SECRET. */
function authorized(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Runs every 15 minutes (GitHub Actions, see docs/discord-reminders.md):
 * fills auto-scheduled days, sends Sunday review prompts and due Discord
 * reminders. Safe to call repeatedly or concurrently.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "CRON_SECRET not configured" },
      { status: 500 }
    );
  }
  if (!authorized(req.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await dispatchDue({
    onMaterialized: userId => revalidateUserCache(userId, "plan", "dashboard"),
  });
  const push = await pushDue().catch(() => ({ failed: 1, sent: 0 }));
  return NextResponse.json({ ok: true, ...summary, push });
}
