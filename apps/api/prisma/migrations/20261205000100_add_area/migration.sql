CREATE TYPE "AreaType" AS ENUM ('sector', 'society');

CREATE TABLE "Area" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "type" "AreaType" NOT NULL,
    "city" TEXT NOT NULL,
    "location" geometry(Point,4326),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Area_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Area_slug_key" ON "Area"("slug");
CREATE INDEX "Area_type_idx" ON "Area"("type");
CREATE INDEX "Area_active_idx" ON "Area"("active");
CREATE INDEX "Area_location_idx" ON "Area" USING GIST ("location");
