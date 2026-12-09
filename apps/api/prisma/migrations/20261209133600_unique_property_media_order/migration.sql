-- CreateIndex
CREATE UNIQUE INDEX "PropertyMedia_propertyId_order_key"
ON "PropertyMedia"("propertyId", "order");
