-- CreateEnum
CREATE TYPE "ListingFlagType" AS ENUM ('duplicate_image', 'similar_text', 'multi_account_contact');

-- AlterTable
ALTER TABLE "PropertyMedia" ADD COLUMN "imageHash" VARCHAR(64);

-- CreateTable
CREATE TABLE "ListingFlag" (
    "id" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "relatedPropertyId" UUID,
    "type" "ListingFlagType" NOT NULL,
    "score" DOUBLE PRECISION NOT NULL DEFAULT 1,
    "details" VARCHAR(500) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ListingFlag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PropertyMedia_imageHash_idx" ON "PropertyMedia"("imageHash");
CREATE INDEX "ListingFlag_propertyId_resolvedAt_idx" ON "ListingFlag"("propertyId", "resolvedAt");
CREATE INDEX "ListingFlag_type_createdAt_idx" ON "ListingFlag"("type", "createdAt");

-- AddForeignKey
ALTER TABLE "ListingFlag" ADD CONSTRAINT "ListingFlag_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;
