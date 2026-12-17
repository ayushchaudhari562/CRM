// Outlets: a salesman sees and orders only their own outlet's items; the server takes the price from the list.
import { as, fakeDb, makeApp, users } from './helpers';
import { after, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';

/* eslint-disable @typescript-eslint/no-explicit-any */
const app = makeApp();
after(() => app.close());

// Rahul works at outlet o1, Priya has no outlet yet.
const people: Record<string, any> = {
  [users.rahul.phone]: { ...users.rahul, outletId: 'o1' },
  [users.priya.phone]: { ...users.priya, outletId: null },
  [users.admin.phone]: { ...users.admin, outletId: null },
  [users.gone.phone]: { ...users.gone, outletId: 'o1' },
};
const products = [
  { id: 'p1', outletId: 'o1', name: '90/100-10 53J Zenova Street Z1', sku: 'BKT-001', dealerPrice: '1119.29', isActive: true, outlet: { name: 'BKT Tyres' } },
  { id: 'p2', outletId: 'o1', name: '2.75-17 4PR BK-POINTER (41 P) TT', sku: 'BKT-009', dealerPrice: '1323.74', isActive: true, outlet: { name: 'BKT Tyres' } },
  { id: 'p3', outletId: 'o2', name: 'Other outlet tyre', sku: 'X-1', dealerPrice: '999.00', isActive: true, outlet: { name: 'Dunlop' } },
  { id: 'p4', outletId: 'o1', name: 'Switched off tyre', sku: 'BKT-099', dealerPrice: '500.00', isActive: false, outlet: { name: 'BKT Tyres' } },
  { id: 'p5', outletId: 'o3', name: 'YOKOHAMA ROCK MINE', sku: 'YOK-001', dealerPrice: null, isActive: true, outlet: { name: 'Yokohama' } },
];
const allOutlets = [
  { id: 'o1', name: 'BKT Tyres' },
  { id: 'o2', name: 'Dunlop' },
  { id: 'o3', name: 'Yokohama' },
];
let updatedUsers: any[];
let userOutlets: Record<string, { outletId: string }[]>;
let meetings: any[];
let created: any[];
let productQueries: any[];

beforeEach(() => {
  meetings = [];
  created = [];
  updatedUsers = [];
  productQueries = [];
  userOutlets = {};
  fakeDb({
    user: {
      findUnique: async ({ where }: any) => people[where.phone] ?? null,
      create: async ({ data }: any) => {
        const u = { id: 'usr_new', isActive: true, ...data };
        created.push(u);
        return u;
      },
      update: async ({ where, data }: any) => {
        const u = { id: where.id, phone: '+919000000109', role: 'SALESMAN', ...data };
        updatedUsers.push(u);
        return u;
      },
    },
    userOutlet: {
      findMany: async ({ where }: any) => userOutlets[where.userId] ?? [],
    },
    outlet: {
      findMany: async (args?: any) => {
        const ids = args?.where?.id?.in;
        return ids ? allOutlets.filter((o) => ids.includes(o.id)) : allOutlets;
      },
    },
    product: {
      findMany: async (args: any) => {
        productQueries.push(args.where);
        const w = args.where;
        const oids = w.outletId?.in ?? [w.outletId];
        return products.filter(
          (p) => oids.includes(p.outletId) && (w.isActive === undefined || p.isActive === w.isActive) && (!w.id || w.id.in.includes(p.id)),
        );
      },
    },
    client: { findFirst: async () => null, create: async () => ({ id: 'cli_1' }), updateMany: async () => ({ count: 0 }) },
    followUp: { create: async () => ({}), updateMany: async () => ({ count: 0 }) },
    meeting: {
      findUnique: async () => null,
      create: async ({ data }: any) => {
        meetings.push(data);
        const items = data.orderItems.create.map((o: any) => ({ ...o, product: products.find((p) => p.id === o.productId) }));
        return {
          id: 'mtg_1', ...data, client: { name: 'Gupta Tyres', businessType: 'Dealer' }, salesman: { name: 'Rahul' },
          products: [], orderItems: items, attachments: [], createdAt: new Date(),
        };
      },
    },
  });
});

const visit = (extra: object = {}) => ({
  clientRequestId: `req_${Math.random()}`,
  clientId: null,
  clientName: 'Gupta Tyres',
  businessType: 'Dealer',
  contactNumber: null,
  productIds: [],
  dealValue: 5,
  outcome: 'Closed',
  note: null,
  nextVisit: null,
  whatsappReminder: false,
  checkInAt: new Date(Date.now() - 600_000).toISOString(),
  location: null,
  ...extra,
});
const save = (body: object, who = users.rahul) => app.inject({ method: 'POST', url: '/me/meetings', headers: as(who), payload: body });

describe('GET /products', () => {
  it("only my outlet's active items, price as a number", async () => {
    const r = await app.inject({ method: 'GET', url: '/products', headers: as(users.rahul) });
    assert.equal(r.statusCode, 200);
    assert.deepEqual(productQueries[0], { outletId: { in: ['o1'] }, isActive: true });
    assert.deepEqual(r.json().map((p: any) => p.id), ['p1', 'p2']);
    assert.equal(r.json()[0].dealerPrice, 1119.29);
  });

  it('no outlet set -> no items (and no query)', async () => {
    const r = await app.inject({ method: 'GET', url: '/products', headers: as(users.priya) });
    assert.deepEqual(r.json(), []);
    assert.equal(productQueries.length, 0);
  });
});

describe('order in a visit', () => {
  it('price from the list (not the phone); deal value = order total; totals returned', async () => {
    const r = await save(visit({ orderItems: [{ productId: 'p1', quantity: 5 }, { productId: 'p2', quantity: 2 }] }));
    assert.equal(r.statusCode, 200);
    assert.deepEqual(meetings[0].orderItems.create, [
      { productId: 'p1', quantity: 5, unitPrice: 1119.29 },
      { productId: 'p2', quantity: 2, unitPrice: 1323.74 },
    ]);
    assert.equal(meetings[0].dealValue, 8243.93); // 5 x 1119.29 + 2 x 1323.74, not the 5 the phone sent
    const m = r.json();
    assert.equal(m.orderQuantity, 7);
    assert.equal(m.orderTotal, 8243.93);
    assert.equal(m.order[0].lineTotal, 5596.45);
  });

  it("another outlet's item is refused, nothing saved", async () => {
    const r = await save(visit({ orderItems: [{ productId: 'p1', quantity: 1 }, { productId: 'p3', quantity: 1 }] }));
    assert.equal(r.statusCode, 400);
    assert.equal(r.json().error, 'item_not_allowed');
    assert.equal(meetings.length, 0);
  });

  it('an item switched off after it was picked is still accepted (offline visit synced later)', async () => {
    assert.equal((await save(visit({ orderItems: [{ productId: 'p4', quantity: 3 }] }))).statusCode, 200);
  });

  it('same item twice / zero quantity -> 400', async () => {
    assert.equal((await save(visit({ orderItems: [{ productId: 'p1', quantity: 1 }, { productId: 'p1', quantity: 2 }] }))).statusCode, 400);
    assert.equal((await save(visit({ orderItems: [{ productId: 'p1', quantity: 0 }] }))).statusCode, 400);
    assert.equal(meetings.length, 0);
  });

  it('salesman without an outlet cannot order', async () => {
    const r = await save(visit({ orderItems: [{ productId: 'p1', quantity: 1 }] }), users.priya);
    assert.equal(r.json().error, 'item_not_allowed');
  });

  it('no order: the typed deal value is kept (old app versions send no orderItems)', async () => {
    assert.equal((await save(visit())).statusCode, 200);
    assert.equal(meetings[0].dealValue, 5);
    assert.deepEqual(meetings[0].orderItems.create, []);
  });

  it('offline sync uses the same check: only the bad visit fails', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/me/sync',
      headers: as(users.rahul),
      payload: { meetings: [visit({ orderItems: [{ productId: 'p3', quantity: 1 }] }), visit({ orderItems: [{ productId: 'p1', quantity: 1 }] })] },
    });
    assert.deepEqual(r.json().map((x: any) => x.error ?? x.status), ['item_not_allowed', 'created']);
  });
});

describe('manager: outlets and adding a salesman', () => {
  const add = (payload: object) => app.inject({ method: 'POST', url: '/admin/salesmen', headers: as(users.admin), payload });

  it('lists outlets; a salesman cannot', async () => {
    assert.deepEqual((await app.inject({ method: 'GET', url: '/admin/outlets', headers: as(users.admin) })).json(), allOutlets);
    assert.equal((await app.inject({ method: 'GET', url: '/admin/outlets', headers: as(users.rahul) })).statusCode, 403);
  });

  it('outlet is required and must exist', async () => {
    assert.equal((await add({ name: 'Amit Kumar', phone: '9876543210' })).statusCode, 400);
    assert.equal((await add({ name: 'Amit Kumar', phone: '9876543210', outletId: 'nope' })).json().message, 'Select the outlet.');
    assert.equal((await add({ name: 'Amit Kumar', phone: '9876543210', outletIds: ['o1', 'nope'] })).json().message, 'Select the outlet.');
    assert.equal(created.length, 0);
  });

  it('new salesman is saved with single or multiple outlets', async () => {
    const r = await add({ name: 'Amit Kumar', phone: '9876543210', outletIds: ['o1', 'o2', 'o3'] });
    assert.equal(r.statusCode, 200);
    assert.equal(created[0].outletId, 'o1');
    assert.deepEqual(created[0].outlets.create, [{ outletId: 'o1' }, { outletId: 'o2' }, { outletId: 'o3' }]);
  });

  it('multi-outlet salesman sees items from all assigned outlets including null-price items', async () => {
    userOutlets[users.rahul.id] = [{ outletId: 'o1' }, { outletId: 'o3' }];
    const r = await app.inject({ method: 'GET', url: '/products', headers: as(users.rahul) });
    assert.equal(r.statusCode, 200);
    assert.deepEqual(
      r.json().map((p: any) => [p.id, p.outletName, p.dealerPrice]),
      [
        ['p1', 'BKT Tyres', 1119.29],
        ['p2', 'BKT Tyres', 1323.74],
        ['p5', 'Yokohama', null],
      ],
    );
  });

  it('re-adding a deactivated salesman reactivates them with the new name and outlets', async () => {
    const r = await add({ name: 'Returned User', phone: users.gone.phone, outletIds: ['o1', 'o2'] });
    assert.equal(r.statusCode, 200);
    assert.equal(updatedUsers.length, 1);
    assert.equal(updatedUsers[0].isActive, true);
    assert.equal(updatedUsers[0].name, 'Returned User');
    assert.deepEqual(updatedUsers[0].outlets.create, [{ outletId: 'o1' }, { outletId: 'o2' }]);
  });

  it('re-adding an active salesman still returns 409', async () => {
    const r = await add({ name: 'Rahul Copy', phone: users.rahul.phone, outletIds: ['o1'] });
    assert.equal(r.statusCode, 409);
  });
});
