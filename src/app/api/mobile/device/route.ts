import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sealSecret } from "@/lib/reminders/secret-box";
import { channels, topics, preferences } from "@/lib/mobile/prefs";
import { publicKey, validEndpoint, fingerprint, ping } from "@/lib/mobile/push";
export async function GET() {
  if (!(await auth())?.user.id) return new Response(null, { status: 401 });
  return Response.json(
    { key: publicKey() },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
const input = z.object({
  action: z.enum(["read", "save", "remove", "test", "message"]),
  endpoint: z.string().max(4096).refine(validEndpoint),
  preferences: preferences.optional(),
});
export async function POST(req: Request) {
  const userId = (await auth())?.user.id;
  if (!userId) return new Response(null, { status: 401 });
  if (req.headers.get("origin") !== new URL(req.url).origin)
    return new Response(null, { status: 403 });
  const parsed = input.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  const { action, endpoint, preferences: p } = parsed.data,
    fp = fingerprint(endpoint);
  const device = await prisma.mobileDevice.findUnique({
    where: { fingerprint: fp, userId },
  });
  if (device && device.userId !== userId)
    return new Response(null, { status: 403 });
  if (action === "remove") {
    await prisma.mobileDevice.deleteMany({
      where: { userId, fingerprint: fp },
    });
    return Response.json({ enabled: false });
  }
  if (action === "save" && p) {
    const data = {
      preferences: JSON.stringify(p),
      endpointEnc: sealSecret(endpoint),
    };
    await prisma.mobileDevice.upsert({
      where: { fingerprint: fp, userId },
      create: { ...data, userId, fingerprint: fp },
      update: data,
    });
    return Response.json({ enabled: true });
  }
  if (!device) return Response.json({ enabled: false });
  if (action === "test") {
    const claimed = await prisma.mobileDevice.updateMany({
      where: {
        id: device.id,
        userId,
        updatedAt: { lte: new Date(Date.now() - 10000) },
      },
      data: { updatedAt: new Date() },
    });
    if (!claimed.count) return new Response(null, { status: 429 });
    const code = await ping(endpoint);
    return Response.json(
      { enabled: true },
      { status: code >= 200 && code < 300 ? 200 : 502 }
    );
  }
  const prefs = preferences.parse(JSON.parse(device.preferences));
  if (action === "message") {
    const last = await prisma.reminderDelivery.findFirst({
      where: {
        userId,
        slot: { startsWith: "push:" + device.id + ":" },
        claimedAt: { gte: new Date(Date.now() - 960000) },
        status: { in: ["claimed", "sent"] },
      },
      orderBy: { claimedAt: "desc" },
    });
    const list = last?.slot.split(":").pop()?.split(",") ?? [];
    const selected = channels.filter(
      c => list.includes(c) && prefs.topics.includes(c)
    );
    const href =
      selected.length === 1 ? "/dashboard/" + selected[0] : "/dashboard";
    return Response.json({
      href,
      body:
        prefs.private || !selected.length
          ? "Open Control to review your day."
          : selected.map(c => topics[c]).join(" · "),
    });
  }
  return Response.json({ enabled: true, preferences: prefs });
}
