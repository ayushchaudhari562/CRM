// Nightly 10:00 pm IST Route Deviation Alert to Managers.
// Checks all active salesmen's weekly plans for today. If any planned stops are still PENDING,
// marks them MISSED and alerts the manager via WhatsApp.
import { prisma } from './db';
import { istToday } from './dto';
import { sendTemplate, type SendTemplate } from './messaging';

export const ALERT_HOUR_IST = 22; // 10:00 pm India time
export const MORNING_ALERT_HOUR_IST = 8; // 8:00 am India time

function formatPlanDate(d: Date): string {
  return d.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function formatStopsSummary(stops: { clientName: string; location: string }[]): string {
  return stops
    .map((s) => `${s.clientName} (${s.location})`)
    .join(', ')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 200);
}

/** Sends the route plan immediately to the salesman and all active managers. */
export async function notifyPlanSaved(
  salesman: { name: string; phone: string },
  date: Date,
  stops: { clientName: string; location: string }[],
  send: SendTemplate = sendTemplate,
): Promise<number> {
  if (!stops.length) return 0;
  const dateStr = formatPlanDate(date);
  const countStr = String(stops.length);
  const summary = formatStopsSummary(stops);
  let sent = 0;

  try {
    await send(salesman.phone, 'plan_salesman', [salesman.name, dateStr, countStr, summary]);
    sent++;
  } catch (e) {
    console.error(`Plan alert failed for salesman ${salesman.name}:`, (e as Error).message);
  }

  const managers = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: { phone: true },
  });
  for (const m of managers) {
    try {
      await send(m.phone, 'plan_manager', [salesman.name, countStr, dateStr, summary]);
      sent++;
    } catch (e) {
      console.error(`Plan alert failed for manager ${m.phone}:`, (e as Error).message);
    }
  }
  return sent;
}

/** Sends the combined upcoming multi-day route plan (all planned days in the next 7 days) on Save. */
export async function notifyFullPlanSaved(
  salesman: { id: string; name: string; phone: string },
  send: SendTemplate = sendTemplate,
): Promise<number> {
  const start = istToday().date;
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);

  const plans = await prisma.weeklyPlan.findMany({
    where: { salesmanId: salesman.id, date: { gte: start, lte: end } },
    include: { stops: { orderBy: { createdAt: 'asc' } } },
    orderBy: { date: 'asc' },
  });
  const active = plans.filter((p) => p.stops.length > 0);
  if (!active.length) return 0;

  // If only 1 day is planned, reuse single-day formatting; otherwise combine all planned days.
  if (active.length === 1) {
    return notifyPlanSaved(salesman, active[0]!.date, active[0]!.stops, send);
  }

  const rangeStr = `${formatPlanDate(active[0]!.date)} - ${formatPlanDate(active[active.length - 1]!.date)}`;
  const totalStops = active.reduce((n, p) => n + p.stops.length, 0);
  const summary = active
    .map((p) => `${formatPlanDate(p.date)}: ${p.stops.map((s) => `${s.clientName} (${s.location})`).join(', ')}`)
    .join(' | ')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 500);

  let sent = 0;
  try {
    await send(salesman.phone, 'plan_salesman', [salesman.name, rangeStr, String(totalStops), summary]);
    sent++;
  } catch (e) {
    console.error(`Full plan alert failed for salesman ${salesman.name}:`, (e as Error).message);
  }

  const managers = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: { phone: true },
  });
  for (const m of managers) {
    try {
      await send(m.phone, 'plan_manager', [salesman.name, String(totalStops), rangeStr, summary]);
      sent++;
    } catch (e) {
      console.error(`Full plan alert failed for manager ${m.phone}:`, (e as Error).message);
    }
  }
  return sent;
}

/** Daily 8:00 AM IST morning schedule alert to each salesman and all active managers. */
export async function sendMorningPlanAlerts(now = new Date(), send: SendTemplate = sendTemplate): Promise<number> {
  const { date, start } = istToday(now);
  if (now.getTime() < start.getTime() + MORNING_ALERT_HOUR_IST * 3600_000) return 0;

  const plans = await prisma.weeklyPlan.findMany({
    where: { date, morningAlertSentAt: null },
    include: {
      salesman: { select: { id: true, name: true, phone: true, isActive: true } },
      stops: { orderBy: { createdAt: 'asc' } },
    },
  });

  const activePlans = plans.filter((p) => p.salesman.isActive && p.stops.length > 0);
  if (!activePlans.length) return 0;

  let totalSent = 0;
  for (const plan of activePlans) {
    const claimed = await prisma.weeklyPlan.updateMany({
      where: { id: plan.id, morningAlertSentAt: null },
      data: { morningAlertSentAt: now },
    });
    if (!claimed.count) continue;
    totalSent += await notifyPlanSaved(plan.salesman, plan.date, plan.stops, send);
  }
  return totalSent;
}

export async function sendNightlyRouteAlerts(now = new Date(), send: SendTemplate = sendTemplate): Promise<number> {
  const { date, start } = istToday(now);
  if (now.getTime() < start.getTime() + ALERT_HOUR_IST * 3600_000) return 0; // before 10 pm

  // Find all plans for today that have pending stops
  const plans = await prisma.weeklyPlan.findMany({
    where: { date },
    include: {
      salesman: { select: { id: true, name: true, isActive: true } },
      stops: true,
    },
  });

  const activePlans = plans.filter((p) => p.salesman.isActive && p.stops.length > 0);
  if (!activePlans.length) return 0;

  // Find all active managers to receive alerts
  const managers = await prisma.user.findMany({
    where: { role: 'ADMIN', isActive: true },
    select: { id: true, phone: true },
  });
  if (!managers.length) return 0;

  let alertsSent = 0;
  const dayStr = now.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });

  for (const plan of activePlans) {
    const pendingStops = plan.stops.filter((s) => s.status === 'PENDING');
    if (!pendingStops.length) continue; // all visited, no deviation

    const visitedCount = plan.stops.filter((s) => s.status === 'VISITED').length;
    const totalCount = plan.stops.length;
    const missedNames = pendingStops.map((s) => `${s.clientName} (${s.location})`).join(', ');

    // Mark pending stops as MISSED
    await prisma.plannedStop.updateMany({
      where: { id: { in: pendingStops.map((s) => s.id) } },
      data: { status: 'MISSED' },
    });

    for (const manager of managers) {
      try {
        await send(manager.phone, 'route_alert', [
          plan.salesman.name,
          `${visitedCount} of ${totalCount}`,
          dayStr,
          missedNames.slice(0, 150),
        ]);
        alertsSent++;
      } catch (e) {
        console.error(`Route alert failed for salesman ${plan.salesman.name} to ${manager.phone}:`, (e as Error).message);
      }
    }
  }

  return alertsSent;
}

