// Monthly Expenses & Travel calculation (Bike/Scooter km from LocationPing, Bus/Train from Expense, ₹100/day DA from Attendance).
import { prisma } from './db';
import { istDay } from './dto';
import { signedUrls } from './storage';
import type { DailyTravelSummary, ExpenseItem, SalesmanExpenseReport } from '../../src/types';

export const DA_PER_DAY_INR = 100;
const IST_OFFSET = 5.5 * 3600_000;

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function currentIstMonth(now = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET).toISOString().slice(0, 7);
}

export async function getMonthlyExpenseReports(
  month = currentIstMonth(),
  salesmanId?: string,
): Promise<SalesmanExpenseReport[]> {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const monthStart = istDay(`${month}-01`).start;
  const nextMonth = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  const monthEnd = istDay(`${nextMonth}-01`).start;
  const dateStart = istDay(`${month}-01`).date;
  const dateEnd = istDay(`${nextMonth}-01`).date;

  const whereUser = { role: 'SALESMAN' as const, isActive: true, ...(salesmanId ? { id: salesmanId } : {}) };
  const whereSalesman = salesmanId ? { salesmanId } : {};

  const [salesmen, attendance, pings, expenses] = await Promise.all([
    prisma.user.findMany({ where: whereUser, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
    prisma.attendance.findMany({
      where: { ...whereSalesman, punchInAt: { gte: monthStart, lt: monthEnd } },
      select: { salesmanId: true, punchInAt: true },
    }),
    prisma.locationPing.findMany({
      where: { ...whereSalesman, recordedAt: { gte: monthStart, lt: monthEnd } },
      select: { salesmanId: true, latitude: true, longitude: true, recordedAt: true },
      orderBy: { recordedAt: 'asc' },
    }),
    prisma.expense.findMany({
      where: { ...whereSalesman, date: { gte: dateStart, lt: dateEnd } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    }),
  ]);

  // Sign all receipt URLs in one batch
  const receiptPaths = expenses.map((e) => e.receiptUrl).filter((p): p is string => !!p);
  const urlMap = receiptPaths.length ? await signedUrls(receiptPaths) : new Map<string, string | null>();

  // Group attendance days by salesman
  const daDaysMap = new Map<string, Set<string>>();
  for (const a of attendance) {
    const dayStr = new Date(a.punchInAt.getTime() + IST_OFFSET).toISOString().slice(0, 10);
    let set = daDaysMap.get(a.salesmanId);
    if (!set) daDaysMap.set(a.salesmanId, (set = new Set()));
    set.add(dayStr);
  }

  // Group location pings by salesman -> IST date
  const pingsMap = new Map<string, Map<string, { lat: number; lng: number }[]>>();
  for (const p of pings) {
    const dayStr = new Date(p.recordedAt.getTime() + IST_OFFSET).toISOString().slice(0, 10);
    let byDay = pingsMap.get(p.salesmanId);
    if (!byDay) pingsMap.set(p.salesmanId, (byDay = new Map()));
    let list = byDay.get(dayStr);
    if (!list) byDay.set(dayStr, (list = []));
    list.push({ lat: p.latitude, lng: p.longitude });
  }

  // Group expenses by salesman
  const expMap = new Map<string, ExpenseItem[]>();
  for (const e of expenses) {
    const item: ExpenseItem = {
      id: e.id,
      salesmanId: e.salesmanId,
      date: e.date.toISOString().slice(0, 10),
      mode: e.mode,
      amount: Number(e.amount),
      fromLocation: e.fromLocation,
      toLocation: e.toLocation,
      receiptUrl: e.receiptUrl ? (urlMap.get(e.receiptUrl) ?? null) : null,
      note: e.note,
      createdAt: e.createdAt.toISOString(),
    };
    const list = expMap.get(e.salesmanId) ?? [];
    list.push(item);
    expMap.set(e.salesmanId, list);
  }

  return salesmen.map((s) => {
    const daDays = daDaysMap.get(s.id)?.size ?? 0;
    const daAmount = daDays * DA_PER_DAY_INR;
    const byDay = pingsMap.get(s.id);
    const dailyTravel: DailyTravelSummary[] = [];
    let bikeKmTotal = 0;

    if (byDay) {
      for (const [date, pts] of [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0]))) {
        let km = 0;
        for (let i = 1; i < pts.length; i++) {
          const d = haversineKm(pts[i - 1]!.lat, pts[i - 1]!.lng, pts[i]!.lat, pts[i]!.lng);
          if (d >= 0.02 && d <= 50) km += d;
        }
        km = Math.round(km * 10) / 10;
        bikeKmTotal += km;
        const first = pts[0]!;
        const last = pts[pts.length - 1]!;
        dailyTravel.push({
          date,
          km,
          startLocation: `${first.lat.toFixed(4)}, ${first.lng.toFixed(4)}`,
          endLocation: `${last.lat.toFixed(4)}, ${last.lng.toFixed(4)}`,
        });
      }
    }
    bikeKmTotal = Math.round(bikeKmTotal * 10) / 10;
    const salesmanExpenses = expMap.get(s.id) ?? [];
    const busTrainTotal = Math.round(salesmanExpenses.reduce((n, x) => n + x.amount, 0) * 100) / 100;

    return {
      salesmanId: s.id,
      salesmanName: s.name,
      month,
      bikeKmTotal,
      daDays,
      daAmount,
      busTrainTotal,
      grandTotal: Math.round((daAmount + busTrainTotal) * 100) / 100,
      dailyTravel,
      expenses: salesmanExpenses,
    };
  });
}
