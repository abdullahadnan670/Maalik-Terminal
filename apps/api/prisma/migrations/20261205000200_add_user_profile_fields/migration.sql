ALTER TABLE "User"
ADD COLUMN "avatarKey" TEXT,
ADD COLUMN "deletionRequestedAt" TIMESTAMP(3);

CREATE INDEX "User_deletionRequestedAt_idx" ON "User"("deletionRequestedAt");
