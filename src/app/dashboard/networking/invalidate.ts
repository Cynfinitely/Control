import { revalidatePath } from "next/cache";
import { revalidateUserCache } from "@/lib/cache";

/** Refresh every view that shows networking data. Server-only helper. */
export function invalidateNetworking(userId: string, contactId?: string) {
  revalidateUserCache(userId, "dashboard", "networking", "plan");
  revalidatePath("/dashboard/networking");
  if (contactId) revalidatePath(`/dashboard/networking/${contactId}`);
}
