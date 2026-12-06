-- Outlets, outlet-wise items (SKUs) with prices, and orders with quantity. Only adds; nothing is lost.
-- (Item names are now unique per outlet instead of company-wide.)

-- DropIndex
DROP INDEX "Product_name_key";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "outletId" TEXT;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "dealerPrice" DECIMAL(12,2),
ADD COLUMN     "mrp" DECIMAL(12,2),
ADD COLUMN     "outletId" TEXT,
ADD COLUMN     "rcp" DECIMAL(12,2),
ADD COLUMN     "rimSize" INTEGER,
ADD COLUMN     "segment" TEXT,
ADD COLUMN     "sku" TEXT,
ADD COLUMN     "tubeType" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "wheelPosition" TEXT;

-- CreateTable
CREATE TABLE "Outlet" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Outlet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OrderItem" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPrice" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "OrderItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Outlet_name_key" ON "Outlet"("name");

-- CreateIndex
CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");

-- CreateIndex
CREATE UNIQUE INDEX "OrderItem_meetingId_productId_key" ON "OrderItem"("meetingId", "productId");

-- CreateIndex
CREATE INDEX "User_outletId_idx" ON "User"("outletId");

-- CreateIndex
CREATE INDEX "Product_outletId_isActive_idx" ON "Product"("outletId", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "Product_outletId_name_key" ON "Product"("outletId", "name");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Product" ADD CONSTRAINT "Product_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- New tables are hidden from the Supabase Data API like all others (see 1_enable_rls).
ALTER TABLE "Outlet" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "OrderItem" ENABLE ROW LEVEL SECURITY;

-- The first outlet. Every existing salesman is put in it (it is the only one for now; the manager picks it for new salesmen).
INSERT INTO "Outlet" ("id", "name") VALUES ('outlet_bkt', 'BKT Tyres');
UPDATE "User" SET "outletId" = 'outlet_bkt' WHERE "role" = 'SALESMAN';
