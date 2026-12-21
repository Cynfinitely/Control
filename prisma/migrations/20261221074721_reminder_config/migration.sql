-- CreateTable
CREATE TABLE "ReminderConfig" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "morningTime" TEXT NOT NULL DEFAULT '06:00',
    "afternoonTime" TEXT NOT NULL DEFAULT '16:30',
    "nightTime" TEXT NOT NULL DEFAULT '22:30',
    "sundayReviewTime" TEXT NOT NULL DEFAULT '20:30',
    "privacy" TEXT NOT NULL DEFAULT 'private',
    "quietWhenEmpty" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReminderConfig_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReminderConfig_userId_key" ON "ReminderConfig"("userId");

-- AddForeignKey
ALTER TABLE "ReminderConfig" ADD CONSTRAINT "ReminderConfig_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
