// Admin (manager) API. Sees all salesmen.
import type { FastifyInstance } from 'fastify';
import { prisma } from '../db';
import { authenticate, forgetUser, HttpError, normalizePhone, requireRole } from '../auth';
import { followUpInclude, initials, istDay, istToday, meetingInclude, OUTCOME_TO_DB, toAppUser, toFollowUp, toMeeting } from '../dto';
import { dayTargets, followUpQuery } from '../planning';
import { withFileUrls } from '../storage';
import { audit } from '../audit';
import { revokeAllForUser } from '../sessions';
import { dayRoute, latestLocations } from '../tracking';
import { currentIstMonth, getMonthlyExpenseReports } from '../expenses';
import { adminAttendanceQuery, adminFollowUpsQuery, adminMeetingsQuery, adminTargetsQuery, createSalesmanBody, dayRouteQuery, idParam, setTargetBody } from '../schemas';
import type { AdminFollowUp, AdminOverview, AttendanceDayRecord, CreateSalesmanInput, Outlet, FieldStatus, FollowUpScope, MeetingOutcome, SalesmanAttendanceReport, SalesmanExpenseReport, SalesmanProgress, SetTargetInput, WeeklyPlan } from '../../../src/types';

/** Today's field status + numbers for every active salesman. Used by overview and monitoring. */
async function todayProgress(): Promise<SalesmanProgress[]> {
  const { start, end } = istToday();
  const salesmen = await prisma.user.findMany({
    where: { role: 'SALESMAN', isActive: true },
    orderBy: { name: 'asc' },
    include: {
      meetings: { where: { checkInAt: { gte: start, lt: end } }, select: { id: true, outcome: true, dealValue: true, checkInAt: true, checkOutAt: true }, orderBy: { checkInAt: 'desc' } },
      attendance: { where: { punchInAt: { gte: start, lt: end } }, select: { punchOutAt: true } },
      locationPings: { where: { recordedAt: { gte: start, lt: end } }, orderBy: { recordedAt: 'desc' }, take: 1, select: { recordedAt: true } },
    },
  });

  return salesmen.map((s) => {
    const inMeeting = s.meetings.some((m) => m.checkOutAt === null);
    const punchedIn = s.attendance.some((a) => a.punchOutAt === null);
    const status: FieldStatus = inMeeting ? 'In meeting' : punchedIn ? 'On the road' : s.attendance.length ? 'Day ended' : 'Not started';
    const times = [...s.meetings.map((m) => m.checkInAt), ...s.locationPings.map((p) => p.recordedAt)];
    const last = times.length ? new Date(Math.max(...times.map((t) => t.getTime()))) : null;
    return {
      id: s.id,
      name: s.name,
      phone: s.phone,
      initials: initials(s.name),
      status,
      visits: s.meetings.length,
      dealValue: s.meetings.filter((m) => m.outcome === 'CLOSED').reduce((sum, m) => sum + Number(m.dealValue), 0),
      lastActivityAt: last?.toISOString() ?? null,
      lastMeetingId: s.meetings[0]?.id ?? null,
    };
  }).sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name)); // working first
}

const STATUS_ORDER: Record<FieldStatus, number> = { 'In meeting': 0, 'On the road': 1, 'Day ended': 2, 'Not started': 3 };

export async function adminRoutes(app: FastifyInstance) {
  app.addHook('onRequest', authenticate);
  app.addHook('onRequest', requireRole('ADMIN'));

  app.get('/admin/overview', async (): Promise<AdminOverview> => {
    const { start, end, date } = istToday();
    const now = new Date();
    const [progress, byOutcome, targets, followupsDue, followupsOverdue, remindersSent] = await Promise.all([
      todayProgress(),
      // Counted + summed in the DB: one small row per outcome instead of every meeting.
      prisma.meeting.groupBy({ by: ['outcome'], where: { checkInAt: { gte: start, lt: end } }, _count: true, _sum: { dealValue: true } }),
      prisma.target.aggregate({ where: { date, salesman: { isActive: true } }, _sum: { visitsTarget: true } }),
      prisma.followUp.count({ where: { status: 'PENDING', dueAt: { gte: now, lt: end } } }),
      prisma.followUp.count({ where: { status: 'PENDING', dueAt: { lt: now } } }),
      prisma.followUp.count({ where: { whatsappSentAt: { gte: start, lt: end } } }),
    ]);
    const outcome = (o: (typeof byOutcome)[number]['outcome']) => byOutcome.find((g) => g.outcome === o);
    const n = (o: Parameters<typeof outcome>[0]) => outcome(o)?._count ?? 0;
    const visitsDone = byOutcome.reduce((sum, g) => sum + g._count, 0);
    const count = (s: FieldStatus) => progress.filter((p) => p.status === s).length;
    return {
      salesmenCount: progress.length,
      visitsDone,
      visitsTarget: targets._sum.visitsTarget ?? 0,
      dealsClosed: n('CLOSED'),
      dealValueTotal: Number(outcome('CLOSED')?._sum.dealValue ?? 0),
      followupsDue,
      followupsOverdue,
      remindersSent,
      fieldStatus: { inMeeting: count('In meeting'), onRoad: count('On the road'), dayEnded: count('Day ended'), notStarted: count('Not started'), total: progress.length },
      outcomes: {
        interested: n('INTERESTED'),
        closed: n('CLOSED'),
        notInterested: n('NOT_INTERESTED'),
        total: visitsDone,
      },
    };
  });

  app.get('/admin/progress', async () => todayProgress());

  // Outlets for the "Add salesman" picker.
  app.get('/admin/outlets', async (): Promise<Outlet[]> =>
    prisma.outlet.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { name: 'asc' } }),
  );

  // Add a salesman (with their outlet). They can then log in with OTP on this phone number.
  app.post<{ Body: CreateSalesmanInput }>('/admin/salesmen', { schema: createSalesmanBody }, async (req) => {
    const name = req.body.name.trim();
    const digits = req.body.phone.replace(/\D/g, '');
    const phone = digits.length === 10 ? normalizePhone('91' + digits) : digits.length === 12 && digits.startsWith('91') ? normalizePhone(digits) : null;
    if (name.length < 2) throw new HttpError(400, 'invalid', 'Enter the full name.');
    if (!phone) throw new HttpError(400, 'invalid', 'Enter a valid 10-digit mobile number.');
    const requestedIds = req.body.outletIds?.length
      ? [...new Set(req.body.outletIds)]
      : req.body.outletId
        ? [req.body.outletId]
        : [];
    if (!requestedIds.length) throw new HttpError(400, 'invalid', 'Select at least one outlet.');
    const outlets = await prisma.outlet.findMany({ where: { id: { in: requestedIds }, isActive: true }, select: { id: true } });
    if (outlets.length !== requestedIds.length) throw new HttpError(400, 'invalid', 'Select the outlet.');
    const exists = await prisma.user.findUnique({ where: { phone } });
    if (exists) {
      if (exists.isActive || exists.role !== 'SALESMAN') {
        throw new HttpError(409, 'phone_taken', 'This number is already registered.');
      }
      // Previously deactivated salesman: reactivate with the new name and outlets while keeping past history intact.
      const user = await prisma.user.update({
        where: { id: exists.id },
        data: {
          name,
          isActive: true,
          outletId: requestedIds[0],
          outlets: { deleteMany: {}, create: requestedIds.map((outletId) => ({ outletId })) },
        },
      });
      forgetUser(phone);
      await audit('salesman_reactivated', req.user!.id, { salesmanId: user.id, outletIds: requestedIds });
      return toAppUser(user);
    }
    const user = await prisma.user.create({
      data: {
        name,
        phone,
        role: 'SALESMAN',
        outletId: requestedIds[0],
        outlets: { create: requestedIds.map((outletId) => ({ outletId })) },
      },
    });
    await audit('salesman_added', req.user!.id, { salesmanId: user.id, outletIds: requestedIds });
    return toAppUser(user);
  });

  // Deactivate a salesman: logged out on every phone at once; all their data is kept.
  app.post<{ Params: { id: string } }>('/admin/salesmen/:id/deactivate', { schema: idParam }, async (req) => {
    const s = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!s || s.role !== 'SALESMAN') throw new HttpError(404, 'not_found', 'Salesman not found.');
    await prisma.user.update({ where: { id: s.id }, data: { isActive: false } });
    const sessions = await revokeAllForUser(s.id);
    forgetUser(s.phone);
    await audit('salesman_deactivated', req.user!.id, { salesmanId: s.id, sessions });
    return { ok: true };
  });

  // 7-day route plan for a salesman (today + next 6 days, one query).
  app.get<{ Params: { id: string } }>('/admin/salesmen/:id/weekly-plan', { schema: idParam }, async (req): Promise<WeeklyPlan[]> => {
    const s = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, role: true } });
    if (!s || s.role !== 'SALESMAN') throw new HttpError(404, 'not_found', 'Salesman not found.');
    const start = istToday().date;
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 6);
    const rows = await prisma.weeklyPlan.findMany({
      where: { salesmanId: s.id, date: { gte: start, lte: end } },
      include: { stops: { orderBy: { createdAt: 'asc' } } },
      orderBy: { date: 'asc' },
    });
    const byDate = new Map(rows.map((p) => [p.date.toISOString().slice(0, 10), p]));
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setUTCDate(d.getUTCDate() + i);
      const dateStr = d.toISOString().slice(0, 10);
      const plan = byDate.get(dateStr);
      return {
        id: plan?.id ?? '',
        salesmanId: s.id,
        date: dateStr,
        stops: (plan?.stops ?? []).map((st) => ({
          id: st.id,
          clientName: st.clientName,
          location: st.location,
          contactNumber: st.contactNumber,
          note: st.note,
          status: st.status,
          visitedMeetingId: st.visitedMeetingId,
          visitedAt: st.visitedAt?.toISOString() ?? null,
        })),
      };
    });
  });

  app.get<{ Querystring: { salesmanId?: string; limit: number; outcome?: MeetingOutcome; range?: 'today' | 'week' | 'all'; date?: string } }>('/admin/meetings', { schema: adminMeetingsQuery }, async (req) => {
    const { limit, salesmanId, outcome, range, date } = req.query;
    const today = istToday();
    const picked = date ? istDay(date) : null;
    const checkInFilter = picked
      ? { gte: picked.start, lt: picked.end }
      : range === 'today'
        ? { gte: today.start, lt: today.end }
        : range === 'week'
          ? { gte: new Date(today.start.getTime() - 6 * 86_400_000), lt: today.end }
          : undefined;
    const rows = await prisma.meeting.findMany({
      where: {
        ...(salesmanId ? { salesmanId } : {}),
        ...(outcome ? { outcome: OUTCOME_TO_DB[outcome] } : {}),
        ...(checkInFilter ? { checkInAt: checkInFilter } : {}),
      },
      include: meetingInclude,
      orderBy: { checkInAt: 'desc' },
      take: limit,
    });
    return withFileUrls(rows.map(toMeeting));
  });

  // Monthly / daily attendance report per salesman (1 query for all salesmen + month).
  app.get<{ Querystring: { salesmanId?: string; month?: string } }>(
    '/admin/attendance',
    { schema: adminAttendanceQuery },
    async (req): Promise<SalesmanAttendanceReport[]> => {
      const IST_OFFSET = 5.5 * 3600_000;
      const nowIst = new Date(Date.now() + IST_OFFSET);
      const todayStr = nowIst.toISOString().slice(0, 10);
      const month = req.query.month ?? todayStr.slice(0, 7);
      const [y, m] = month.split('-').map(Number) as [number, number];
      const monthStart = istDay(`${month}-01`).start;
      const nextMonth = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
      const monthEnd = istDay(`${nextMonth}-01`).start;
      const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const maxDay = month === todayStr.slice(0, 7) ? Number(todayStr.slice(8, 10)) : month > todayStr.slice(0, 7) ? 0 : daysInMonth;

      const [salesmen, rows] = await Promise.all([
        prisma.user.findMany({
          where: { role: 'SALESMAN', isActive: true, ...(req.query.salesmanId ? { id: req.query.salesmanId } : {}) },
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        }),
        prisma.attendance.findMany({
          where: {
            ...(req.query.salesmanId ? { salesmanId: req.query.salesmanId } : {}),
            punchInAt: { gte: monthStart, lt: monthEnd },
          },
          select: { salesmanId: true, punchInAt: true, punchOutAt: true },
          orderBy: { punchInAt: 'asc' },
        }),
      ]);

      const bySalesman = new Map<string, Map<string, { punchInAt: Date; punchOutAt: Date | null }>>();
      for (const r of rows) {
        const dStr = new Date(r.punchInAt.getTime() + IST_OFFSET).toISOString().slice(0, 10);
        let map = bySalesman.get(r.salesmanId);
        if (!map) bySalesman.set(r.salesmanId, (map = new Map()));
        if (!map.has(dStr)) map.set(dStr, { punchInAt: r.punchInAt, punchOutAt: r.punchOutAt });
      }

      return salesmen.map((s) => {
        const att = bySalesman.get(s.id);
        const records: AttendanceDayRecord[] = [];
        let present = 0;
        let absent = 0;
        for (let d = 1; d <= maxDay; d++) {
          const dateStr = `${month}-${String(d).padStart(2, '0')}`;
          const hit = att?.get(dateStr);
          const isSunday = new Date(`${dateStr}T00:00:00Z`).getUTCDay() === 0;
          if (hit) {
            present++;
            records.push({ date: dateStr, status: 'PRESENT', punchInAt: hit.punchInAt.toISOString(), punchOutAt: hit.punchOutAt?.toISOString() ?? null });
          } else if (!isSunday) {
            absent++;
            records.push({ date: dateStr, status: 'ABSENT', punchInAt: null, punchOutAt: null });
          }
        }
        return {
          salesmanId: s.id,
          salesmanName: s.name,
          month,
          totalWorkingDays: present + absent,
          totalPresentDays: present,
          totalAbsentDays: absent,
          records: records.reverse(), // newest day first
        };
      });
    },
  );

  // Monthly expenses & travel report (Bike km, ₹100/day DA, Bus/Train receipts).
  app.get<{ Querystring: { salesmanId?: string; month?: string } }>(
    '/admin/expenses',
    { schema: adminAttendanceQuery },
    async (req): Promise<SalesmanExpenseReport[]> => {
      const month = req.query.month ?? currentIstMonth();
      return getMonthlyExpenseReports(month, req.query.salesmanId);
    },
  );

  app.get<{ Params: { id: string } }>('/admin/meetings/:id', { schema: idParam }, async (req) => {
    const m = await prisma.meeting.findUnique({ where: { id: req.params.id }, include: meetingInclude });
    if (!m) throw new HttpError(404, 'not_found', 'Meeting not found.');
    return (await withFileUrls([toMeeting(m)]))[0];
  });

  app.get<{ Querystring: { scope: FollowUpScope; limit: number; salesmanId?: string } }>(
    '/admin/followups',
    { schema: adminFollowUpsQuery },
    async (req): Promise<AdminFollowUp[]> => {
      const { where, orderBy } = followUpQuery(req.query.scope);
      const rows = await prisma.followUp.findMany({
        where: { ...where, ...(req.query.salesmanId ? { salesmanId: req.query.salesmanId } : {}) },
        include: { ...followUpInclude, salesman: { select: { name: true } } },
        orderBy,
        take: req.query.limit,
      });
      return rows.map((f) => ({ ...toFollowUp(f), salesmanId: f.salesmanId, salesmanName: f.salesman.name }));
    },
  );

  // Target vs. achieved for all salesmen on one day (default today).
  app.get<{ Querystring: { date?: string } }>('/admin/targets', { schema: adminTargetsQuery }, async (req) =>
    dayTargets(req.query.date ?? istToday().day),
  );

  // Same target for one or many salesmen on one day (create or overwrite). Returns that day's progress.
  app.put<{ Body: SetTargetInput }>('/admin/targets', { schema: setTargetBody }, async (req) => {
    const { salesmanIds, visitsTarget, dealValueTarget } = req.body;
    const { date, day } = istDay(req.body.date);
    const valid = await prisma.user.count({ where: { id: { in: salesmanIds }, role: 'SALESMAN', isActive: true } });
    if (valid !== salesmanIds.length) throw new HttpError(400, 'invalid', 'Some salesmen were not found.');
    await prisma.$transaction(
      salesmanIds.map((salesmanId) =>
        prisma.target.upsert({
          where: { salesmanId_date: { salesmanId, date } },
          create: { salesmanId, date, visitsTarget, dealValueTarget },
          update: { visitsTarget, dealValueTarget },
        }),
      ),
    );
    return dayTargets(day);
  });

  // Map: last known point today for every salesman on duty.
  app.get('/admin/locations', async () => latestLocations());

  // One salesman's day on the map: shifts, GPS trail, visits.
  app.get<{ Params: { id: string }; Querystring: { date?: string } }>('/admin/salesmen/:id/route', { schema: dayRouteQuery }, async (req) => {
    const s = await prisma.user.findFirst({ where: { id: req.params.id, role: 'SALESMAN' }, select: { id: true } });
    if (!s) throw new HttpError(404, 'not_found', 'Salesman not found.');
    return dayRoute(s.id, req.query.date ?? istToday().day);
  });
}
