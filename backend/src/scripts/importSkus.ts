// Import an outlet's price list (items / SKUs) from a CSV file.
// Safe by default: it only prints what it WOULD change. Add --yes to really write.
//   npm run db:import-skus -- data/bkt-2w-price-list-2026-07-20.csv          (preview)
//   npm run db:import-skus -- data/bkt-2w-price-list-2026-07-20.csv --yes    (write)
//
// CSV columns (first line = these names): outlet, sku, segment, description, wheel_position, tl_tt, rim_size, dealer_price, rcp, mrp
// Required: outlet, description, dealer_price. An item is matched by outlet + description.
// Running it again with a new list: new items are added, prices / details are updated, and items of that outlet
// missing from the file are SWITCHED OFF (never deleted: old visits point to them). A new outlet name creates the outlet.
import { readFileSync } from 'node:fs';
import { prisma } from '../db';

const COLUMNS = ['outlet', 'sku', 'segment', 'description', 'wheel_position', 'tl_tt', 'rim_size', 'dealer_price', 'rcp', 'mrp'] as const;

export interface SkuRow {
  outlet: string;
  name: string;
  sku: string | null;
  segment: string | null;
  wheelPosition: string | null;
  tubeType: string | null;
  rimSize: number | null;
  dealerPrice: number | null;
  rcp: number | null;
  mrp: number | null;
}

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** One CSV line -> cells (handles "quoted, cells" and "" inside quotes). */
function cells(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted && c === '"' && line[i + 1] === '"') (cur += '"'), i++;
    else if (c === '"') quoted = !quoted;
    else if (c === ',' && !quoted) out.push(cur), (cur = '');
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** Parse and check the whole file. Throws with every problem listed (line numbers as in Excel). */
export function parseSkuCsv(text: string): SkuRow[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  const header = cells(lines[0] ?? '').map((h) => clean(h).toLowerCase());
  const missing = COLUMNS.filter((c) => !header.includes(c));
  if (missing.length) throw new Error(`Missing columns: ${missing.join(', ')}. First line must be: ${COLUMNS.join(',')}`);
  const col = (cs: string[], name: (typeof COLUMNS)[number]) => clean(cs[header.indexOf(name)]);
  const money = (s: string) => (s ? Number(s.replace(/[₹,\s]/g, '')) : null);

  const rows: SkuRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  lines.slice(1).forEach((line, i) => {
    if (!line.trim()) return;
    const n = i + 2;
    const cs = cells(line);
    const rawDealerPrice = col(cs, 'dealer_price');
    const row: SkuRow = {
      outlet: col(cs, 'outlet'),
      name: col(cs, 'description'),
      sku: col(cs, 'sku') || null,
      segment: col(cs, 'segment') || null,
      wheelPosition: col(cs, 'wheel_position') || null,
      tubeType: col(cs, 'tl_tt').toUpperCase() || null,
      rimSize: col(cs, 'rim_size') ? Number(col(cs, 'rim_size')) : null,
      dealerPrice: money(rawDealerPrice),
      rcp: money(col(cs, 'rcp')),
      mrp: money(col(cs, 'mrp')),
    };
    if (!row.outlet) errors.push(`line ${n}: outlet is empty`);
    if (!row.name) errors.push(`line ${n}: description is empty`);
    if (row.dealerPrice !== null && !(row.dealerPrice >= 0)) errors.push(`line ${n}: dealer_price is not a number`);
    if (row.rimSize !== null && !Number.isInteger(row.rimSize)) errors.push(`line ${n}: rim_size is not a whole number`);
    for (const [k, v] of [['rcp', row.rcp], ['mrp', row.mrp]] as const) if (v !== null && !(v >= 0)) errors.push(`line ${n}: ${k} is not a number`);
    const key = `${row.outlet.toLowerCase()}|${row.name.toLowerCase()}`;
    if (seen.has(key)) errors.push(`line ${n}: "${row.name}" is in the file twice for ${row.outlet}`);
    seen.add(key);
    rows.push(row);
  });
  if (errors.length) throw new Error(`The file has problems, nothing was changed:\n  ${errors.join('\n  ')}`);
  if (!rows.length) throw new Error('The file has no items.');
  return rows;
}

export interface OutletReport {
  outlet: string;
  newOutlet: boolean;
  added: number;
  updated: number;
  unchanged: number;
  switchedOff: number;
}

// Prices come back from the DB as Decimal objects: compare everything as text, numbers as numbers.
const norm = (v: unknown) => (v === null || v === undefined ? null : typeof v === 'string' ? v : String(Number(v)));
const same = (a: unknown, b: unknown) => norm(a) === norm(b);
const FIELDS = ['sku', 'segment', 'wheelPosition', 'tubeType', 'rimSize', 'dealerPrice', 'rcp', 'mrp'] as const;

export async function importSkus(rows: SkuRow[], { yes = false } = {}): Promise<OutletReport[]> {
  const reports: OutletReport[] = [];
  // Group by outlet ignoring case ("BKT Tyres" and "bkt tyres" are one outlet; the first spelling names a new one).
  const byOutlet = new Map<string, SkuRow[]>();
  rows.forEach((r) => byOutlet.set(r.outlet.toLowerCase(), [...(byOutlet.get(r.outlet.toLowerCase()) ?? []), r]));

  for (const list of byOutlet.values()) {
    const outletName = list[0]!.outlet;
    const outlet = await prisma.outlet.findFirst({ where: { name: { equals: outletName, mode: 'insensitive' } } });
    const existing = outlet ? await prisma.product.findMany({ where: { outletId: outlet.id } }) : [];
    const byName = new Map(existing.map((p) => [p.name.toLowerCase(), p]));
    const inFile = new Set(list.map((r) => r.name.toLowerCase()));
    const report: OutletReport = { outlet: outlet?.name ?? outletName, newOutlet: !outlet, added: 0, updated: 0, unchanged: 0, switchedOff: 0 };

    const toCreate: SkuRow[] = [];
    const toUpdate: { id: string; row: SkuRow }[] = [];
    for (const r of list) {
      const p = byName.get(r.name.toLowerCase());
      if (!p) toCreate.push(r);
      else if (!p.isActive || FIELDS.some((f) => !same(p[f], r[f]))) toUpdate.push({ id: p.id, row: r });
      else report.unchanged++;
    }
    const toSwitchOff = existing.filter((p) => p.isActive && !inFile.has(p.name.toLowerCase())).map((p) => p.id);
    report.added = toCreate.length;
    report.updated = toUpdate.length;
    report.switchedOff = toSwitchOff.length;
    reports.push(report);

    if (!yes) continue;
    await prisma.$transaction(
      async (tx) => {
        const outletId = outlet?.id ?? (await tx.outlet.create({ data: { name: outletName } })).id;
        const data = (r: SkuRow) => ({ sku: r.sku, segment: r.segment, wheelPosition: r.wheelPosition, tubeType: r.tubeType, rimSize: r.rimSize, dealerPrice: r.dealerPrice, rcp: r.rcp, mrp: r.mrp, isActive: true });
        if (toCreate.length) await tx.product.createMany({ data: toCreate.map((r) => ({ outletId, name: r.name, ...data(r) })) });
        for (const u of toUpdate) await tx.product.update({ where: { id: u.id }, data: data(u.row) });
        if (toSwitchOff.length) await tx.product.updateMany({ where: { id: { in: toSwitchOff } }, data: { isActive: false } });
      },
      { timeout: 60_000 },
    );
  }
  return reports;
}

// Run directly (not when imported by tests).
if (/importSkus\.(ts|js)$/.test(process.argv[1] ?? '')) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith('--'));
  const yes = args.includes('--yes');
  (async () => {
    if (!file) throw new Error('Give the CSV file: npm run db:import-skus -- data/file.csv');
    const reports = await importSkus(parseSkuCsv(readFileSync(file, 'utf8')), { yes });
    for (const r of reports) {
      console.log(`${r.outlet}${r.newOutlet ? ' (NEW outlet)' : ''}: ${r.added} new, ${r.updated} updated, ${r.unchanged} unchanged, ${r.switchedOff} switched off`);
    }
    console.log(yes ? 'Done. Saved.' : 'Preview only, nothing changed. Add --yes to save.');
  })()
    .catch((e: Error) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
