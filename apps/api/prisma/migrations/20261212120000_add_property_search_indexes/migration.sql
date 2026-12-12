CREATE INDEX "Property_status_deletedAt_purpose_type_pricePkr_idx"
  ON "Property"("status", "deletedAt", "purpose", "type", "pricePkr");

CREATE INDEX "Property_status_deletedAt_pricePkr_id_idx"
  ON "Property"("status", "deletedAt", "pricePkr", "id");

CREATE INDEX "Property_status_deletedAt_bedrooms_bathrooms_furnished_idx"
  ON "Property"("status", "deletedAt", "bedrooms", "bathrooms", "furnished");

CREATE INDEX "Property_amenities_gin_idx"
  ON "Property" USING GIN ("amenities");
