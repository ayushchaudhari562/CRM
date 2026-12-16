-- Allow a salesman to be assigned multiple outlets (many-to-many). Only adds; nothing is lost.

-- CreateTable
CREATE TABLE "UserOutlet" (
    "userId" TEXT NOT NULL,
    "outletId" TEXT NOT NULL,

    CONSTRAINT "UserOutlet_pkey" PRIMARY KEY ("userId","outletId")
);

-- CreateIndex
CREATE INDEX "UserOutlet_outletId_idx" ON "UserOutlet"("outletId");

-- AddForeignKey
ALTER TABLE "UserOutlet" ADD CONSTRAINT "UserOutlet_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserOutlet" ADD CONSTRAINT "UserOutlet_outletId_fkey" FOREIGN KEY ("outletId") REFERENCES "Outlet"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Hide from Supabase Data API like all other tables.
ALTER TABLE "UserOutlet" ENABLE ROW LEVEL SECURITY;

-- Backfill existing salesman outlet assignments so no one loses access.
INSERT INTO "UserOutlet" ("userId", "outletId")
SELECT "id", "outletId" FROM "User" WHERE "outletId" IS NOT NULL
ON CONFLICT DO NOTHING;
