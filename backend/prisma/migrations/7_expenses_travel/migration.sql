-- Travelling expenses (Bus / Train with receipt). Bike km and ₹100/day DA are computed from LocationPing and Attendance.

-- CreateEnum
CREATE TYPE "TravelMode" AS ENUM ('BUS', 'TRAIN');

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "salesmanId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "mode" "TravelMode" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "fromLocation" TEXT NOT NULL,
    "toLocation" TEXT NOT NULL,
    "receiptUrl" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Expense_salesmanId_date_idx" ON "Expense"("salesmanId", "date");

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_salesmanId_fkey" FOREIGN KEY ("salesmanId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hide from Supabase Data API like all other tables.
ALTER TABLE "Expense" ENABLE ROW LEVEL SECURITY;
