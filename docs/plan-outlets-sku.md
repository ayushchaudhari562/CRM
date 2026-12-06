# Plan: outlets and outlet-wise items (SKUs)

Prepared 15 Nov 2026. **Built 6 Dec 2026 on branch `feature/outlets-sku`** (not merged / deployed yet).

## 0. Owner's decisions (6 Dec 2026) and what was built
- First outlet: **BKT Tyres** (BKT 2-wheeler price list, 42 items, effective 20 Jul 2026). The other 3 outlets come later.
- Salesman takes an **order with quantity** (e.g. 5 pieces) and sees the **dealer price** (with tax) and the order total.
- **One manager** sees everything. The manager only picks the outlet when adding a salesman (no "change outlet" screen yet).
- Price list changes later: the owner will say what is needed; the import script already updates prices and switches off removed items.
- The list has no SKU codes: our codes `BKT-001`... are given in the CSV; an item is matched by outlet + description.
- With an order, the visit's deal value = order total (computed by the server from the list price, never from the phone).
- Migration `5_outlets_orders` creates the BKT Tyres outlet and puts every existing salesman in it.
- Files: `backend/data/bkt-2w-price-list-2026-07-20.csv`, `backend/src/scripts/importSkus.ts` (`npm run db:import-skus -- <file> [--yes]`),
  `src/components/OrderPicker.tsx`, `src/components/OutletSelect.tsx`, tests `outlets.test.ts`, `importSkus.test.ts`.

## 1. What the client wants
JTA has **4 outlet showrooms**. When the manager adds a salesman, the manager picks the salesman's **outlet**.
That salesman then sees **only that outlet's items (SKUs)**. The client will send the SKU list.

## 2. What it will look like

**Manager: "Add salesman"**
```
Name            [ Rahul Sharma        ]
Mobile number   [ 98765 43210         ]
Outlet          [ Bhagalpur Main    ▼ ]   <- new, required for a salesman
                [ Add salesman ]
```
- The team list shows each salesman's outlet.
- The manager can move a salesman to another outlet later ("Change outlet"). Old visits stay as they were.

**Salesman: meeting form**
```
Items discussed
[ Search item or SKU code...     ]
  [x] MRF ZVTS 90/90-17   (SKU MRF-1234)
  [ ] Apollo Amazer 4G 165/80 R14
  ...
```
- Only items of the salesman's own outlet appear. A long list gets a search box (code or name).
- Saved items show in the visit report for the manager (this already exists: reports list item names).

## 3. How it will work (rules)
1. Each salesman belongs to **one outlet**. Managers are not tied to an outlet and see all 4.
2. Each item belongs to one outlet and has an **SKU code** and a **name** (plus price / unit if the list has them).
   The same SKU code may exist in more than one outlet (each outlet's list is separate).
3. **The server enforces it**, not only the screen: the item list sent to a salesman contains only their outlet's items,
   and saving a visit with an item from another outlet is refused. (This also covers visits saved offline and synced later.)
4. An item removed from a new list is **switched off, never deleted**, because old visits point to it (data is kept for life).
5. Existing salesmen have no outlet yet. Until the manager sets one, they see **no items** and the manager sees
   "Outlet not set" next to their name.

## 4. Changes, part by part

| Part | Change |
|---|---|
| Database | New table **Outlet** (name, optional address, active). Salesman gets **outletId**. Item gets **outletId**, **sku**, optional **price** / **unit**. Item names no longer need to be unique across the company (two outlets can sell the same item); the code is unique **per outlet**. One migration, only adds columns/tables (nothing is lost). New table hidden from the Supabase public API like the others. |
| Backend | `GET /admin/outlets` (list). Add salesman takes an outlet. `PATCH /admin/salesmen/:id/outlet` (move). `GET /products` returns only the caller's outlet items. Visit save and offline sync refuse items from another outlet. |
| SKU import | A script: `npm run db:import-skus -- <file.csv>`. Shows a preview first (how many added / changed / switched off per outlet), writes only with `--yes`. Running it again with a new list updates prices / names and switches off removed items. |
| Manager app | Outlet dropdown in "Add salesman", outlet name in the team list, "Change outlet". |
| Salesman app | Searchable item picker in the meeting form (back in the form, now outlet-wise). |
| Tests | Salesman sees only own outlet items; item from another outlet refused (online and offline sync); add salesman without outlet refused; move outlet; import preview and update; managers see all. |

**No new library, no extra monthly cost.** The app part is plain JavaScript, so it reaches phones as an
**over-the-air update** (no new APK).

## 5. Steps (I report after each one and wait for your "go")
1. Database + migration (outlets, salesman outlet, item SKU fields). Create the 4 outlets.
2. Backend rules + tests (item list per outlet, refuse other outlets' items, add / move salesman).
3. SKU import script with preview (needs the client's file; I can build and test it with a sample file first).
4. Manager app: outlet in "Add salesman", team list, "Change outlet".
5. Salesman app: searchable item picker in the meeting form.
6. Check everything on Render, publish the over-the-air update, update `HANDOVER.md`.

Rough effort: about one working day of building and testing after your answers, plus importing the real list.

## 6. Questions for you / the client (answers change the plan)
1. **The 4 outlet names** (and address if you want it shown).
2. **SKU list format:** Excel or CSV is fine. Which columns? Ideally: `outlet`, `sku code`, `item name`, and if available
   `price`, `unit / size`, `category`.
3. **Same item in more than one outlet?** (Fine either way: the list just repeats it per outlet.)
4. **What the salesman does with items:** only tick "items discussed" (simple), or take an **order with quantity**?
   Quantity / order is a bigger feature (totals, order report).
5. **Can one salesman work for 2 outlets?** The plan assumes one outlet each, movable later.
6. **Managers:** one manager sees all 4 outlets (plan), or does **each outlet have its own manager** who sees only
   its own salesmen? The second needs outlet filters on every manager screen.
7. **Show price to the salesman?** Yes / no.
8. **Who updates the list later:** you send a new file and it is imported (plan), or the manager adds / edits items
   in the app? (The second is an extra screen.)

## 7. Risks
- A very long list (thousands of items) needs paging in the picker; the plan's search box handles a few thousand.
- Wrong outlet names or codes in the file would create wrong items: that is why the import shows a preview first.
- Salesmen added before this change see no items until the manager sets their outlet.
