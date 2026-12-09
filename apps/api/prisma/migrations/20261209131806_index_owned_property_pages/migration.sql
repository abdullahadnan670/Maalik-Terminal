-- DropIndex
DROP INDEX "Property_ownerUserId_createdAt_id_idx";

-- CreateIndex
CREATE INDEX "Property_ownerUserId_deletedAt_createdAt_id_idx" ON "Property"("ownerUserId", "deletedAt", "createdAt", "id");
