-- Add moderator feedback to owner-visible property drafts.
ALTER TABLE "Property"
ADD COLUMN "moderationReason" VARCHAR(500);

-- Keep moderation review queries bounded and indexed.
CREATE INDEX "Property_status_deletedAt_createdAt_id_idx"
ON "Property"("status", "deletedAt", "createdAt", "id");

-- Persist moderation decisions independently from mutable property state.
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "actorUserId" UUID NOT NULL,
    "action" VARCHAR(100) NOT NULL,
    "entityType" VARCHAR(100) NOT NULL,
    "entityId" UUID NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_actorUserId_createdAt_id_idx"
ON "AuditLog"("actorUserId", "createdAt", "id");

CREATE INDEX "AuditLog_entityType_entityId_createdAt_idx"
ON "AuditLog"("entityType", "entityId", "createdAt");

ALTER TABLE "AuditLog"
ADD CONSTRAINT "AuditLog_actorUserId_fkey"
FOREIGN KEY ("actorUserId") REFERENCES "User"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
