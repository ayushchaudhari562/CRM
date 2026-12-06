// Price list import: the real BKT file parses; preview writes nothing; re-import updates and switches off, never deletes.
import './env-setup';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { prisma } from '../src/db';
import { importSkus, parseSkuCsv } from '../src/scripts/importSkus';

/* eslint-disable @typescript-eslint/no-explicit-any */
const HEAD = 'outlet,sku,segment,description,wheel_position,tl_tt,rim_size,dealer_price,rcp,mrp';
let outlets: any[];
let products: any[];
let deleted: number;

beforeEach(() => {
  outlets = [];
  products = [];
  deleted = 0;
  const db = {
    outlet: {
      findFirst: async ({ where }: any) => outlets.find((o) => o.name.toLowerCase() === where.name.equals.toLowerCase()) ?? null,
      create: async ({ data }: any) => (outlets.push({ id: `o${outlets.length + 1}`, ...data }), outlets.at(-1)),
    },
    product: {
      findMany: async ({ where }: any) => products.filter((p) => p.outletId === where.outletId),
      createMany: async ({ data }: any) => data.forEach((d: any) => products.push({ id: `p${products.length + 1}`, ...d })),
      update: async ({ where, data }: any) => Object.assign(products.find((p) => p.id === where.id), data),
      updateMany: async ({ where, data }: any) => products.filter((p) => where.id.in.includes(p.id)).forEach((p) => Object.assign(p, data)),
      deleteMany: async () => deleted++,
    },
  };
  Object.assign(prisma, { ...db, $transaction: async (fn: any) => fn(db) });
});

describe('BKT price list file', () => {
  it('42 items, one outlet, prices read right', () => {
    const rows = parseSkuCsv(readFileSync(join(__dirname, '../data/bkt-2w-price-list-2026-07-20.csv'), 'utf8'));
    assert.equal(rows.length, 42);
    assert.deepEqual([...new Set(rows.map((r) => r.outlet))], ['BKT Tyres']);
    assert.equal(rows.filter((r) => r.segment === 'Scooter').length, 8);
    assert.deepEqual(rows[8], {
      outlet: 'BKT Tyres', name: '2.75-17 4PR BK-POINTER (41 P) TT', sku: 'BKT-009', segment: 'Motor Cycle',
      wheelPosition: 'Front', tubeType: 'TT', rimSize: 17, dealerPrice: 1323.74, rcp: 1590, mrp: 1750,
    });
  });
});

describe('parseSkuCsv', () => {
  it('lists every problem and changes nothing', () => {
    assert.throws(
      () => parseSkuCsv(`${HEAD}\nA,,Scooter,Tyre X,Rear,TL,10,abc,,\nA,,Scooter,tyre x,Rear,TL,10,100,,\n,,,,,,,,,`),
      (e: Error) => /line 2: dealer_price/.test(e.message) && /line 3: "tyre x" is in the file twice/.test(e.message) && /line 4: outlet is empty/.test(e.message),
    );
  });

  it('missing column -> clear message; quotes and "₹1,340" handled', () => {
    assert.throws(() => parseSkuCsv('outlet,description\nA,B'), /Missing columns/);
    const [r] = parseSkuCsv(`${HEAD}\nA,S1,Scooter,"Tyre, big",Rear,tl,10,"₹1,119.29",1340,`);
    assert.equal(r!.name, 'Tyre, big');
    assert.equal(r!.dealerPrice, 1119.29);
    assert.equal(r!.tubeType, 'TL');
    assert.equal(r!.mrp, null);
  });
});

describe('importSkus', () => {
  const file = (...lines: string[]) => parseSkuCsv([HEAD, ...lines].join('\n'));

  it('preview writes nothing; --yes creates the outlet and items', async () => {
    const rows = file('BKT Tyres,BKT-001,Scooter,Tyre A,Rear,TL,10,100,120,130', 'BKT Tyres,BKT-002,Scooter,Tyre B,Rear,TL,10,200,,');
    assert.deepEqual(await importSkus(rows), [{ outlet: 'BKT Tyres', newOutlet: true, added: 2, updated: 0, unchanged: 0, switchedOff: 0 }]);
    assert.equal(outlets.length + products.length, 0);
    await importSkus(rows, { yes: true });
    assert.equal(outlets.length, 1);
    assert.deepEqual(products.map((p) => [p.outletId, p.name, p.dealerPrice, p.isActive]), [['o1', 'Tyre A', 100, true], ['o1', 'Tyre B', 200, true]]);
  });

  it('new list: price change updated, missing item switched off (not deleted), same row unchanged', async () => {
    await importSkus(file('BKT Tyres,1,Scooter,Tyre A,Rear,TL,10,100,,', 'BKT Tyres,2,Scooter,Tyre B,Rear,TL,10,200,,', 'BKT Tyres,3,Scooter,Tyre C,Rear,TL,10,300,,'), { yes: true });
    products[0].dealerPrice = { toString: () => '100' }; // the DB gives Decimals back
    const r = await importSkus(file('bkt tyres,1,Scooter,Tyre A,Rear,TL,10,100,,', 'BKT Tyres,2,Scooter,Tyre B,Rear,TL,10,250,,', 'BKT Tyres,4,Scooter,Tyre D,Rear,TL,10,400,,'), { yes: true });
    assert.deepEqual(r, [{ outlet: 'BKT Tyres', newOutlet: false, added: 1, updated: 1, unchanged: 1, switchedOff: 1 }]);
    assert.deepEqual(products.map((p) => `${p.name}:${Number(p.dealerPrice)}:${p.isActive}`), ['Tyre A:100:true', 'Tyre B:250:true', 'Tyre C:300:false', 'Tyre D:400:true']);
    assert.equal(deleted, 0);
  });

  it('a switched-off item that comes back is switched on again', async () => {
    await importSkus(file('BKT Tyres,1,Scooter,Tyre A,Rear,TL,10,100,,'), { yes: true });
    products[0].isActive = false;
    assert.equal((await importSkus(file('BKT Tyres,1,Scooter,Tyre A,Rear,TL,10,100,,'), { yes: true }))[0]!.updated, 1);
    assert.equal(products[0].isActive, true);
  });
});
