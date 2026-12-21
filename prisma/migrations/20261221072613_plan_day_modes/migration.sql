-- AlterTable
ALTER TABLE "PlanBlock" ADD COLUMN     "flex" TEXT NOT NULL DEFAULT 'auto',
ADD COLUMN     "optional" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "originalEndTime" TEXT,
ADD COLUMN     "originalStartTime" TEXT;

-- AlterTable
ALTER TABLE "PlanTemplateBlock" ADD COLUMN     "flex" TEXT NOT NULL DEFAULT 'auto';
