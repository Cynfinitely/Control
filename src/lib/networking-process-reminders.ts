import { prisma } from "@/lib/db";
import { parseDisabledModules } from "@/lib/modules";
import { computeNetworkingNotifications } from "@/lib/networking-reminders";

/**
 * Insert follow-up and birthday notifications for every user (or one user).
 * Safe to run repeatedly: Notification has a unique (userId, dedupeKey).
 */
export async function processNetworkingReminders(opts?: {
  userId?: string;
  now?: Date;
}) {
  const now = opts?.now ?? new Date();
  const users = await prisma.user.findMany({
    where: opts?.userId ? { id: opts.userId } : undefined,
    select: { id: true, timezone: true, disabledModules: true },
  });

  let created = 0;
  for (const user of users) {
    if (parseDisabledModules(user.disabledModules).includes("networking")) {
      continue;
    }
    const [contacts, followUps] = await Promise.all([
      prisma.contact.findMany({
        where: { userId: user.id, deletedAt: null, birthday: { not: null } },
        select: { id: true, name: true, birthday: true },
      }),
      prisma.followUp.findMany({
        where: {
          userId: user.id,
          done: false,
          // The pure step keeps only those due by the end of the user's day.
          dueDate: { not: null, lte: new Date(now.getTime() + 86_400_000) },
          contact: { deletedAt: null },
        },
        select: {
          id: true,
          contactId: true,
          note: true,
          dueDate: true,
          contact: { select: { name: true } },
        },
      }),
    ]);

    const notifications = computeNetworkingNotifications({
      contacts,
      followUps: followUps.map(f => ({
        id: f.id,
        contactId: f.contactId,
        contactName: f.contact.name,
        note: f.note,
        dueDate: f.dueDate,
      })),
      now,
      zone: user.timezone,
    });

    for (const n of notifications) {
      try {
        await prisma.notification.create({ data: { userId: user.id, ...n } });
        created += 1;
      } catch {
        // Unique constraint = already notified
      }
    }
  }

  return { created, users: users.length };
}
