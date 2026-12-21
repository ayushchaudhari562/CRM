import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image, Modal } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, X } from 'lucide-react-native';
import { useTheme, fonts } from '../../src/theme';
import { Card, Field, DateFilterChip, LoadingView, ErrorView, EmptyView } from '../../src/components';
import { crmService } from '../../src/services';
import { formatINR } from '../../src/utils/format';

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default function AdminExpensesReportScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [searchQuery, setSearchQuery] = useState('');
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['admin-expenses', month],
    queryFn: () => crmService.getAdminExpenses(month),
  });

  const filteredData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const byName = q ? data.filter((r) => r.salesmanName.toLowerCase().includes(q)) : data;
    if (!pickedDate) return byName;
    return byName.map((r) => ({
      ...r,
      dailyTravel: r.dailyTravel.filter((d) => d.date === pickedDate),
      expenses: r.expenses.filter((e) => e.date === pickedDate),
    }));
  }, [data, searchQuery, pickedDate]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.bg }]}>
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={[styles.iconBtn, { backgroundColor: theme.colors.surface2 }]}>
          <ChevronLeft size={20} color={theme.colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.colors.text }]}>Expenses & Travel</Text>
          <Text style={[styles.sub, { color: theme.colors.muted }]}>Bike km, Bus/Train & ₹100/day DA</Text>
        </View>
      </View>

      <View style={styles.controls}>
        <View style={[styles.monthBar, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} hitSlop={10}>
            <ChevronLeft size={18} color={theme.colors.text} />
          </Pressable>
          <Text style={[styles.monthText, { color: theme.colors.text }]}>{month}</Text>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, 1))} hitSlop={10}>
            <ChevronRight size={18} color={theme.colors.text} />
          </Pressable>
        </View>

        <Field
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search salesman by name (default: All)"
          autoCorrect={false}
        />

        <DateFilterChip
          value={pickedDate}
          onChange={(d) => {
            setPickedDate(d);
            if (d) setMonth(d.slice(0, 7));
          }}
        />
      </View>

      {isLoading ? (
        <LoadingView message="Loading expenses..." />
      ) : error ? (
        <ErrorView message={error.message} onRetry={() => refetch()} />
      ) : filteredData.length === 0 ? (
        <EmptyView title="No data" description="No salesmen match your filter." />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {filteredData.map((rep) => (
            <Card key={rep.salesmanId} style={styles.card}>
              <View style={styles.headerRow}>
                <Text style={[styles.salesmanName, { color: theme.colors.text }]}>{rep.salesmanName}</Text>
                <Text style={[styles.totalAmt, { color: theme.colors.accent }]}>{formatINR(rep.grandTotal)}</Text>
              </View>

              <View style={styles.summaryRow}>
                <View style={[styles.statBox, { backgroundColor: theme.colors.surface2 }]}>
                  <Text style={[styles.statNum, { color: theme.colors.text }]}>{rep.bikeKmTotal} km</Text>
                  <Text style={[styles.sub, { color: theme.colors.muted }]}>Bike Km</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: theme.colors.surface2 }]}>
                  <Text style={[styles.statNum, { color: theme.colors.text }]}>{formatINR(rep.daAmount)}</Text>
                  <Text style={[styles.sub, { color: theme.colors.muted }]}>DA ({rep.daDays}d)</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: theme.colors.surface2 }]}>
                  <Text style={[styles.statNum, { color: theme.colors.text }]}>{formatINR(rep.busTrainTotal)}</Text>
                  <Text style={[styles.sub, { color: theme.colors.muted }]}>Bus/Train</Text>
                </View>
              </View>

              {rep.expenses.length > 0 ? (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.subHeading, { color: theme.colors.muted }]}>BUS / TRAIN RECEIPTS</Text>
                  {rep.expenses.map((e) => (
                    <View key={e.id} style={[styles.row, { borderTopColor: theme.colors.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: theme.colors.text }]}>
                          {e.mode} · {e.fromLocation} → {e.toLocation}
                        </Text>
                        <Text style={[styles.sub, { color: theme.colors.muted }]}>{e.date}</Text>
                        {e.receiptUrl ? (
                          <Pressable onPress={() => setPreviewImg(e.receiptUrl)}>
                            <Text style={[styles.sub, { color: theme.colors.accent }]}>View receipt</Text>
                          </Pressable>
                        ) : null}
                      </View>
                      <Text style={[styles.rowAmt, { color: theme.colors.text }]}>{formatINR(e.amount)}</Text>
                    </View>
                  ))}
                </View>
              ) : null}

              {rep.dailyTravel.length > 0 ? (
                <View style={{ gap: 6 }}>
                  <Text style={[styles.subHeading, { color: theme.colors.muted }]}>DAILY BIKE KM</Text>
                  {rep.dailyTravel.slice(0, 7).map((d) => (
                    <View key={d.date} style={[styles.row, { borderTopColor: theme.colors.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.rowTitle, { color: theme.colors.text }]}>{d.date}</Text>
                        <Text style={[styles.sub, { color: theme.colors.muted }]}>
                          {d.startLocation} → {d.endLocation}
                        </Text>
                      </View>
                      <Text style={[styles.rowAmt, { color: theme.colors.text }]}>{d.km} km</Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>
          ))}
        </ScrollView>
      )}

      <Modal visible={!!previewImg} transparent animationType="fade" onRequestClose={() => setPreviewImg(null)}>
        <View style={styles.fullModal}>
          <Pressable onPress={() => setPreviewImg(null)} style={styles.closeBtn}>
            <X size={24} color="#fff" />
          </Pressable>
          {previewImg ? <Image source={{ uri: previewImg }} style={{ width: '100%', height: '80%' }} resizeMode="contain" /> : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.semibold, fontSize: 20 },
  sub: { fontFamily: fonts.regular, fontSize: 12 },
  controls: { paddingHorizontal: 20, gap: 10, paddingBottom: 8 },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  monthText: { fontFamily: fonts.semibold, fontSize: 14 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scroll: { padding: 20, gap: 14, paddingBottom: 40 },
  card: { gap: 10 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  salesmanName: { fontFamily: fonts.semibold, fontSize: 16 },
  totalAmt: { fontFamily: fonts.semibold, fontSize: 16 },
  summaryRow: { flexDirection: 'row', gap: 8 },
  statBox: { flex: 1, borderRadius: 12, padding: 10, alignItems: 'center', gap: 2 },
  statNum: { fontFamily: fonts.semibold, fontSize: 15 },
  subHeading: { fontFamily: fonts.semibold, fontSize: 11, letterSpacing: 0.4, marginTop: 4 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, paddingTop: 8, gap: 10 },
  rowTitle: { fontFamily: fonts.medium, fontSize: 13 },
  rowAmt: { fontFamily: fonts.semibold, fontSize: 13 },
  fullModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' },
  closeBtn: { position: 'absolute', top: 48, right: 20, zIndex: 10, padding: 8 },
});
