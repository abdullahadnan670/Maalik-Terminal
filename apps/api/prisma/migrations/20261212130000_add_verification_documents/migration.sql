-- CreateEnum
CREATE TYPE "VerificationDocumentType" AS ENUM ('cnic_front', 'cnic_back', 'license', 'other');

-- CreateEnum
CREATE TYPE "VerificationDocumentStatus" AS ENUM ('uploading', 'pending', 'approved', 'rejected');

-- CreateTable
CREATE TABLE "VerificationDocument" (
    "id" UUID NOT NULL,
    "ownerUserId" UUID NOT NULL,
    "type" "VerificationDocumentType" NOT NULL,
    "storageKey" VARCHAR(255) NOT NULL,
    "contentType" VARCHAR(100) NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "status" "VerificationDocumentStatus" NOT NULL DEFAULT 'uploading',
    "reviewedByUserId" UUID,
    "reviewNote" VARCHAR(500),
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VerificationDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VerificationDocument_storageKey_key" ON "VerificationDocument"("storageKey");
CREATE INDEX "VerificationDocument_ownerUserId_createdAt_id_idx" ON "VerificationDocument"("ownerUserId", "createdAt", "id");
CREATE INDEX "VerificationDocument_status_createdAt_id_idx" ON "VerificationDocument"("status", "createdAt", "id");

-- AddForeignKey
ALTER TABLE "VerificationDocument" ADD CONSTRAINT "VerificationDocument_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VerificationDocument" ADD CONSTRAINT "VerificationDocument_reviewedByUserId_fkey" FOREIGN KEY ("reviewedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
