-- AlterTable
ALTER TABLE "User" ADD COLUMN     "subscriberGoal" INTEGER;

-- CreateTable
CREATE TABLE "Video" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "series" TEXT,
    "format" TEXT NOT NULL DEFAULT 'long',
    "stage" TEXT NOT NULL DEFAULT 'idea',
    "url" TEXT,
    "publishedDate" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Video_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductionLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "videoId" TEXT,
    "planBlockId" TEXT,
    "kind" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "dateKey" TEXT NOT NULL,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductionLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChannelSnapshot" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dateKey" TEXT NOT NULL,
    "subscribers" INTEGER NOT NULL,
    "watchHours" DOUBLE PRECISION,
    "windowDays" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChannelSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Video_userId_stage_idx" ON "Video"("userId", "stage");

-- CreateIndex
CREATE INDEX "Video_userId_publishedDate_idx" ON "Video"("userId", "publishedDate");

-- CreateIndex
CREATE INDEX "ProductionLog_userId_dateKey_idx" ON "ProductionLog"("userId", "dateKey");

-- CreateIndex
CREATE INDEX "ProductionLog_videoId_idx" ON "ProductionLog"("videoId");

-- CreateIndex
CREATE UNIQUE INDEX "ChannelSnapshot_userId_dateKey_key" ON "ChannelSnapshot"("userId", "dateKey");

-- AddForeignKey
ALTER TABLE "Video" ADD CONSTRAINT "Video_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionLog" ADD CONSTRAINT "ProductionLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductionLog" ADD CONSTRAINT "ProductionLog_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChannelSnapshot" ADD CONSTRAINT "ChannelSnapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
