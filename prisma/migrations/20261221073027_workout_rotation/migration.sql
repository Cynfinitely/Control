/*
  Warnings:

  - A unique constraint covering the columns `[planBlockId]` on the table `Workout` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "ExerciseSet" ADD COLUMN     "side" TEXT;

-- AlterTable
ALTER TABLE "Workout" ADD COLUMN     "finishedAt" TIMESTAMP(3),
ADD COLUMN     "planBlockId" TEXT;

-- AlterTable
ALTER TABLE "WorkoutExercise" ADD COLUMN     "perSide" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "plannedSeconds" INTEGER;

-- AlterTable
ALTER TABLE "WorkoutProgramExercise" ADD COLUMN     "perSide" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "plannedSeconds" INTEGER;

-- CreateTable
CREATE TABLE "WorkoutRotation" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "programAId" TEXT NOT NULL,
    "programBId" TEXT NOT NULL,
    "weekdays" TEXT NOT NULL,
    "anchorDate" TEXT NOT NULL,
    "warmupMin" INTEGER NOT NULL DEFAULT 5,
    "workMin" INTEGER NOT NULL DEFAULT 30,
    "cooldownMin" INTEGER NOT NULL DEFAULT 5,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkoutRotation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WorkoutRotation_userId_key" ON "WorkoutRotation"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Workout_planBlockId_key" ON "Workout"("planBlockId");

-- AddForeignKey
ALTER TABLE "WorkoutRotation" ADD CONSTRAINT "WorkoutRotation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
