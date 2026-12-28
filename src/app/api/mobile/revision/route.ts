import { auth } from "@/lib/auth";
import { cachedQuery, cacheTag } from "@/lib/cache";
import { prisma } from "@/lib/db";
import { localDateKey, safeZone } from "@/lib/local-date";

export async function GET() {
  const id = (await auth())?.user.id;
  if (!id) return new Response(null, { status: 401 });
  const { revision, zone } = await cachedQuery(
    ["mobile-revision", id],
    [cacheTag("mobile", id)],
    async () => ({
      revision: crypto.randomUUID(),
      zone: safeZone(
        (
          await prisma.user.findUniqueOrThrow({
            where: { id },
            select: { timezone: true },
          })
        ).timezone
      ),
    })
  );
  return Response.json(
    { id, revision: revision + localDateKey(new Date(), zone) },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
