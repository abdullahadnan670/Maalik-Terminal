-- CreateEnum
CREATE TYPE "PropertyPurpose" AS ENUM ('sale', 'rent');

-- CreateEnum
CREATE TYPE "PropertyType" AS ENUM ('house', 'flat', 'plot', 'commercial');

-- CreateEnum
CREATE TYPE "PropertyAreaUnit" AS ENUM ('marla', 'kanal', 'sqft');

-- CreateEnum
CREATE TYPE "PropertyStatus" AS ENUM ('draft', 'pending', 'active', 'sold', 'rented', 'expired', 'rejected');

-- CreateTable
CREATE TABLE "Property" (
    "id" UUID NOT NULL,
    "ownerUserId" UUID NOT NULL,
    "agentProfileId" UUID,
    "areaId" UUID NOT NULL,
    "purpose" "PropertyPurpose" NOT NULL,
    "type" "PropertyType" NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "pricePkr" INTEGER NOT NULL,
    "areaValue" DECIMAL(10,2) NOT NULL,
    "areaUnit" "PropertyAreaUnit" NOT NULL,
    "bedrooms" INTEGER,
    "bathrooms" INTEGER,
    "furnished" BOOLEAN,
    "amenities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "address" VARCHAR(500),
    "location" geometry(Point,4326),
    "status" "PropertyStatus" NOT NULL DEFAULT 'draft',
    "verifiedAt" TIMESTAMP(3),
    "featuredUntil" TIMESTAMP(3),
    "publishedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Property_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Property_ownerUserId_createdAt_id_idx" ON "Property"("ownerUserId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "Property_status_purpose_type_pricePkr_idx" ON "Property"("status", "purpose", "type", "pricePkr");

-- CreateIndex
CREATE INDEX "Property_areaId_idx" ON "Property"("areaId");

-- CreateIndex
CREATE INDEX "Property_location_idx" ON "Property" USING GIST ("location");

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_agentProfileId_fkey" FOREIGN KEY ("agentProfileId") REFERENCES "AgentProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Property" ADD CONSTRAINT "Property_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "Area"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
