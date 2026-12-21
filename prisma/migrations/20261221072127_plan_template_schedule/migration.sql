-- AlterTable
ALTER TABLE "User" ADD COLUMN     "planAutoApply" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "PlanTemplateSchedule" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanTemplateSchedule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanDateOverride" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "startDate" TEXT NOT NULL,
    "endDate" TEXT NOT NULL,
    "templateId" TEXT,
    "dayOff" BOOLEAN NOT NULL DEFAULT false,
    "label" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlanDateOverride_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanDayState" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "materializedAt" TIMESTAMP(3),
    "templateId" TEXT,
    "clearedAt" TIMESTAMP(3),
    "mode" TEXT NOT NULL DEFAULT 'normal',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlanDayState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlanTemplateSchedule_templateId_idx" ON "PlanTemplateSchedule"("templateId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanTemplateSchedule_userId_weekday_key" ON "PlanTemplateSchedule"("userId", "weekday");

-- CreateIndex
CREATE INDEX "PlanDateOverride_userId_startDate_endDate_idx" ON "PlanDateOverride"("userId", "startDate", "endDate");

-- CreateIndex
CREATE UNIQUE INDEX "PlanDayState_userId_dateKey_key" ON "PlanDayState"("userId", "dateKey");

-- AddForeignKey
ALTER TABLE "PlanTemplateSchedule" ADD CONSTRAINT "PlanTemplateSchedule_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanTemplateSchedule" ADD CONSTRAINT "PlanTemplateSchedule_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "PlanTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanDateOverride" ADD CONSTRAINT "PlanDateOverride_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanDateOverride" ADD CONSTRAINT "PlanDateOverride_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "PlanTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanDayState" ADD CONSTRAINT "PlanDayState_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
