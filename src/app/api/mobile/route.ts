import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { revalidateUserCache } from "@/lib/cache";
import { isDateKey } from "@/lib/local-date";
import { operation } from "@/lib/mobile/model";
import { snapshot, applyOperation, Conflict } from "@/lib/mobile/data";
export async function GET(req: Request) {
  const id = (await auth())?.user.id;
  if (!id) return new Response(null, { status: 401 });
  const day = new URL(req.url).searchParams.get("day") ?? undefined;
  if (day !== undefined && !isDateKey(day))
    return new Response(null, { status: 400 });
  return Response.json(await snapshot(prisma, id, day), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function POST(req: Request) {
  const id = (await auth())?.user.id;
  if (!id) return new Response(null, { status: 401 });
  if (req.headers.get("origin") !== new URL(req.url).origin)
    return new Response(null, { status: 403 });
  const parsed = operation.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  if (parsed.data.owner !== id) return new Response(null, { status: 403 });
  try {
    await applyOperation(parsed.data);
  } catch (e) {
    if (e instanceof Conflict) return new Response(null, { status: 409 });
    throw e;
  }
  revalidateUserCache(
    id,
    "dashboard",
    "plan",
    "goals",
    "food-planner",
    "todos",
    "networking",
    "reports",
    parsed.data.row.kind
  );
  return new Response(null, { status: 204 });
}
