-- AlterTable
ALTER TABLE "User" ADD COLUMN     "reviewPromptTime" TEXT;

-- AlterTable
ALTER TABLE "WeeklyReview" ADD COLUMN     "nextAdjustment" TEXT,
ADD COLUMN     "reflection" TEXT;
