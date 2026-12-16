import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Minus, Plus, X } from 'lucide-react-native';
import { useTheme, fonts } from '../theme';
import { crmService } from '../services';
import { Chip } from './Chip';
import { Field } from './Field';
import type { Product } from '../types';

/** productId -> quantity */
export type Order = Record<string, number>;

const MAX_QTY = 100_000;
const MAX_SHOWN = 60; // list stays fast; search narrows it down

const rupees = (n: number) =>
  `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** Details line under an item name, e.g. "BKT Tyres · BKT-001 · Rear · TL · 10 inch". */
const details = (p: Product, showOutlet: boolean) =>
  [showOutlet ? p.outletName : null, p.sku, p.wheelPosition, p.tubeType, p.rimSize ? `${p.rimSize} inch` : null].filter(Boolean).join(' · ');

export function orderTotals(order: Order, products: Product[]) {
  let quantity = 0;
  let amount = 0;
  for (const p of products) {
    const q = order[p.id];
    if (!q) continue;
    quantity += q;
    amount += q * (p.dealerPrice ?? 0);
  }
  return { quantity, amount: Math.round(amount * 100) / 100 };
}

interface Props {
  value: Order;
  onChange: (o: Order) => void;
  disabled?: boolean;
}

/** Order with quantity from the salesman's own outlet (the server sends only those items). */
export function OrderPicker({ value, onChange, disabled }: Props) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { data: products = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['products'],
    queryFn: crmService.getProducts,
    staleTime: 10 * 60_000,
  });
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [outletFilter, setOutletFilter] = useState<string | null>(null);
  const [segment, setSegment] = useState<string | null>(null);
  const [rim, setRim] = useState<number | null>(null);

  const outletNames = useMemo(
    () => [...new Set(products.map((p) => p.outletName).filter((n): n is string => !!n))],
    [products],
  );
  const outletProducts = useMemo(
    () => (outletFilter ? products.filter((p) => p.outletName === outletFilter) : products),
    [products, outletFilter],
  );
  const segments = useMemo(
    () => [...new Set(outletProducts.map((p) => p.segment).filter((s): s is string => !!s))],
    [outletProducts],
  );
  const rims = useMemo(
    () =>
      [
        ...new Set(
          outletProducts
            .filter((p) => !segment || p.segment === segment)
            .map((p) => p.rimSize)
            .filter((r): r is number => r !== null),
        ),
      ].sort((a, b) => a - b),
    [outletProducts, segment],
  );
  const filtered = useMemo(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return outletProducts.filter(
      (p) =>
        (!segment || p.segment === segment) &&
        (rim === null || p.rimSize === rim) &&
        words.every((w) => `${p.name} ${p.sku ?? ''} ${p.outletName ?? ''}`.toLowerCase().includes(w)),
    );
  }, [outletProducts, q, segment, rim]);

  const picked = products.filter((p) => value[p.id]);
  const totals = orderTotals(value, products);

  const setQty = (id: string, qty: number) => {
    const next = { ...value };
    if (qty > 0) next[id] = Math.min(qty, MAX_QTY);
    else delete next[id];
    onChange(next);
  };

  const label = [styles.label, { color: c.muted }];

  if (isLoading) return <Text style={label}>Loading items…</Text>;
  if (isError) {
    return (
      <Pressable onPress={() => refetch()} accessibilityRole="button">
        <Text style={label}>Could not load items. Tap to try again.</Text>
      </Pressable>
    );
  }
  if (!products.length) {
    return <Text style={label}>Order: no items for your outlet yet. Ask your manager.</Text>;
  }

  const qtyBox = (p: Product) => (
    <View style={styles.stepper}>
      <Pressable
        onPress={() => setQty(p.id, (value[p.id] ?? 0) - 1)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`Less ${p.name}`}
        hitSlop={6}
        style={[styles.stepBtn, { backgroundColor: c.surface2 }]}
      >
        <Minus size={16} color={c.text} />
      </Pressable>
      <TextInput
        value={String(value[p.id] ?? 0)}
        onChangeText={(t) => setQty(p.id, Number(t.replace(/\D/g, '')) || 0)}
        keyboardType="number-pad"
        editable={!disabled}
        selectTextOnFocus
        accessibilityLabel={`Quantity of ${p.name}`}
        style={[styles.qtyInput, { color: c.text, borderColor: c.border }]}
      />
      <Pressable
        onPress={() => setQty(p.id, (value[p.id] ?? 0) + 1)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`More ${p.name}`}
        hitSlop={6}
        style={[styles.stepBtn, { backgroundColor: c.accentSoftBg }]}
      >
        <Plus size={16} color={c.accent} />
      </Pressable>
    </View>
  );

  return (
    <View style={styles.block}>
      <Text style={label}>Order (dealer price)</Text>

      {/* Items in the order */}
      {picked.map((p) => (
        <View key={p.id} style={[styles.row, { backgroundColor: c.surface, borderColor: c.border }]}>
          <View style={styles.rowText}>
            <Text style={[styles.name, { color: c.text }]}>{p.name}</Text>
            <Text style={[styles.sub, { color: c.muted }]}>
              {p.dealerPrice === null
                ? `${value[p.id]} ${value[p.id] === 1 ? 'piece' : 'pieces'} (price on request)`
                : `${value[p.id]} × ${rupees(p.dealerPrice)} = ${rupees(p.dealerPrice * value[p.id]!)}`}
            </Text>
          </View>
          {qtyBox(p)}
        </View>
      ))}

      {picked.length ? (
        <View style={[styles.totalBox, { backgroundColor: c.accentSoftBg }]}>
          <Text style={[styles.total, { color: c.text }]}>
            Total: {totals.quantity} {totals.quantity === 1 ? 'piece' : 'pieces'}
          </Text>
          <Text style={[styles.total, { color: c.accent }]}>{rupees(totals.amount)}</Text>
        </View>
      ) : null}

      <Chip
        label={open ? 'Close item list' : picked.length ? '+ Add more items' : '+ Add items'}
        icon={open ? <X size={14} color={c.text} /> : undefined}
        onPress={() => setOpen(!open)}
        style={styles.toggle}
      />

      {/* Item list: filters + search */}
      {open ? (
        <View style={styles.block}>
          <Field value={q} onChangeText={setQ} placeholder="Search size, name or code (e.g. 90/100-10)" autoCorrect={false} />
          {outletNames.length > 1 ? (
            <View style={styles.chips}>
              <Chip label="All outlets" selected={!outletFilter} onPress={() => (setOutletFilter(null), setSegment(null), setRim(null))} />
              {outletNames.map((n) => (
                <Chip key={n} label={n} selected={outletFilter === n} onPress={() => (setOutletFilter(n), setSegment(null), setRim(null))} />
              ))}
            </View>
          ) : null}
          {segments.length > 1 ? (
            <View style={styles.chips}>
              <Chip label="All" selected={!segment} onPress={() => (setSegment(null), setRim(null))} />
              {segments.map((s) => (
                <Chip key={s} label={s} selected={segment === s} onPress={() => (setSegment(s), setRim(null))} />
              ))}
            </View>
          ) : null}
          {rims.length > 1 ? (
            <View style={styles.chips}>
              <Chip label="Any rim" selected={rim === null} onPress={() => setRim(null)} />
              {rims.map((r) => (
                <Chip key={r} label={`${r} inch`} selected={rim === r} onPress={() => setRim(r)} />
              ))}
            </View>
          ) : null}

          {filtered.slice(0, MAX_SHOWN).map((p) => (
            <View key={p.id} style={[styles.row, { backgroundColor: c.surface, borderColor: value[p.id] ? c.accent : c.border }]}>
              <View style={styles.rowText}>
                <Text style={[styles.name, { color: c.text }]}>{p.name}</Text>
                <Text style={[styles.sub, { color: c.muted }]}>{details(p, outletNames.length > 1)}</Text>
                {p.dealerPrice === null ? (
                  <Text style={[styles.sub, { color: c.muted }]}>Price on request</Text>
                ) : (
                  <Text style={[styles.price, { color: c.accent }]}>{rupees(p.dealerPrice)}</Text>
                )}
              </View>
              {qtyBox(p)}
            </View>
          ))}
          <Text style={[styles.sub, { color: c.muted }]}>
            {filtered.length === 0
              ? 'No item matches. Change the search or filters.'
              : filtered.length > MAX_SHOWN
                ? `Showing ${MAX_SHOWN} of ${filtered.length}. Type to narrow down.`
                : `${filtered.length} items`}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  label: { fontFamily: fonts.regular, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { alignSelf: 'flex-start' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  rowText: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.medium, fontSize: 14 },
  sub: { fontFamily: fonts.regular, fontSize: 12 },
  price: { fontFamily: fonts.semibold, fontSize: 13 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  qtyInput: {
    minWidth: 44,
    height: 34,
    borderWidth: 1,
    borderRadius: 10,
    textAlign: 'center',
    fontFamily: fonts.semibold,
    fontSize: 14,
    paddingVertical: 0,
  },
  totalBox: { flexDirection: 'row', justifyContent: 'space-between', borderRadius: 14, padding: 12 },
  total: { fontFamily: fonts.semibold, fontSize: 15 },
});
