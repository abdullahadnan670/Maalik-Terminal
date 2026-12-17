-- CreateTable
CREATE TABLE "Favorite" (
    "userId" UUID NOT NULL,
    "propertyId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Favorite_pkey" PRIMARY KEY ("userId","propertyId")
);

-- CreateTable
CREATE TABLE "SavedSearch" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "filters" JSONB NOT NULL,
    "emailEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedSearch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SavedSearchDigest" (
    "savedSearchId" UUID NOT NULL,
    "digestDate" DATE NOT NULL,
    "sentAt" TIMESTAMP(3),
    "claimExpiresAt" TIMESTAMP(3),

    CONSTRAINT "SavedSearchDigest_pkey" PRIMARY KEY ("savedSearchId","digestDate")
);

-- CreateIndex
CREATE INDEX "Favorite_userId_createdAt_propertyId_idx" ON "Favorite"("userId", "createdAt", "propertyId");

-- CreateIndex
CREATE INDEX "SavedSearch_userId_createdAt_id_idx" ON "SavedSearch"("userId", "createdAt", "id");

-- CreateIndex
CREATE INDEX "SavedSearchDigest_savedSearchId_sentAt_digestDate_idx" ON "SavedSearchDigest"("savedSearchId", "sentAt", "digestDate");

-- AddForeignKey
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "Property"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedSearch" ADD CONSTRAINT "SavedSearch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SavedSearchDigest" ADD CONSTRAINT "SavedSearchDigest_savedSearchId_fkey" FOREIGN KEY ("savedSearchId") REFERENCES "SavedSearch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
