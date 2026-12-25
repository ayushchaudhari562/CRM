-- Track when the 8:00 AM IST morning route plan WhatsApp alert was sent for a day.
ALTER TABLE "WeeklyPlan" ADD COLUMN "morningAlertSentAt" TIMESTAMPTZ(3);
