-- AlterTable
ALTER TABLE "Message" ADD COLUMN "flamme" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Message" ADD COLUMN "flammeExpiresAt" DATETIME;

-- CreateTable
CREATE TABLE "FlammeView" (
    "id" TEXT NOT NOT NULL PRIMARY KEY,
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "viewedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FlammeView_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FlammeView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "FlammeView_messageId_idx" ON "FlammeView"("messageId");

-- CreateIndex
CREATE INDEX "FlammeView_userId_idx" ON "FlammeView"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FlammeView_messageId_userId_key" ON "FlammeView"("messageId", "userId");
