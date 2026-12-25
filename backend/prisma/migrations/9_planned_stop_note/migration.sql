-- Add optional note / landmark field to PlannedStop for unknown locations.
ALTER TABLE "PlannedStop" ADD COLUMN "note" TEXT;
