import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Linking } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp, CalendarCheck, Receipt, Phone, MapPin } from 'lucide-react-native';
import { useTheme, fonts } from '../../../src/theme';
import { Card, Chip, Button, Field, DateFilterChip, LoadingView, ErrorView, EmptyView } from '../../../src/components';
import { crmService } from '../../../src/services';
import { formatDateTime, formatINR } from '../../../src/utils/format';

const RANGES = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This Week' },
] as const;

export default function AdminReportsTabScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [salesmanId, setSalesmanId] = useState<string | null>(null);
  const [salesmanQuery, setSalesmanQuery] = useState('');
  const [range, setRange] = useState<'today' | 'week' | 'all'>('all');
  const [pickedDate, setPickedDate] = useState<string | null>(null);

  const overview = useQuery({ queryKey: ['admin-overview'], queryFn: crmService.getAdminOverview });
  const salesmen = useQuery({
    queryKey: ['salesman-progress'],
    queryFn: crmService.getSalesmanProgress,
  });
  const meetings = useQuery({
    queryKey: ['admin-meetings', salesmanId, range, pickedDate],
    queryFn: () =>
      crmService.getAllMeetings(100, salesmanId ?? undefined, pickedDate ? undefined : range, pickedDate ?? undefined),
  });

  const matchingSalesmen = useMemo(() => {
    const q = salesmanQuery.trim().toLowerCase();
    if (!q) return [];
    return (salesmen.data ?? []).filter((s) => s.name.toLowerCase().includes(q)).slice(0, 6);
  }, [salesmen.data, salesmanQuery]);

  if (overview.isLoading || meetings.isLoading) return <LoadingView message="Loading reports..." />;
  if (overview.error || meetings.error || !overview.data || !meetings.data) {
    const err = overview.error ?? meetings.error;
    return (
      <ErrorView
        message={err?.message ?? 'Could not load reports'}
        onRetry={() => {
          overview.refetch();
          meetings.refetch();
        }}
      />
    );
  }

  const o = overview.data;
  const qLower = salesmanQuery.trim().toLowerCase();
  const list = salesmanId || !qLower
    ? meetings.data
    : meetings.data.filter((m) => m.salesmanName.toLowerCase().includes(qLower));
  const latest = list[0];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.bg }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.colors.text }]}>Manager Reports</Text>
        <Text style={[styles.subtitle, { color: theme.colors.muted }]}>
          Daily visit summaries and field analytics
        </Text>
      </View>

      <Card surface="surface" style={styles.heroReportCard}>
        <TrendingUp size={24} color={theme.colors.accent} />
        <Text style={[styles.reportCardTitle, { color: theme.colors.text }]}>
          Today&apos;s field report
        </Text>
        <Text style={[styles.reportCardSub, { color: theme.colors.muted }]}>
          {o.visitsDone} visits logged · {formatINR(o.dealValueTotal)} closed · {o.followupsOverdue}{' '}
          follow-ups overdue
        </Text>
        {latest ? (
          <Button
            title="Open latest visit report"
            onPress={() => router.push(`/admin/report/${latest.id}`)}
            variant="primary"
            size="compact"
            style={{ marginTop: 8 }}
          />
        ) : null}
      </Card>

      <View style={styles.quickNavRow}>
        <Pressable
          onPress={() => router.push('/admin/attendance' as never)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.quickNavCard,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <CalendarCheck size={18} color={theme.colors.accent} />
          <Text style={[styles.quickNavTitle, { color: theme.colors.text }]}>Attendance</Text>
          <Text style={[styles.subText, { color: theme.colors.muted }]}>Daily & monthly</Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/admin/expenses' as never)}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.quickNavCard,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Receipt size={18} color={theme.colors.accent} />
          <Text style={[styles.quickNavTitle, { color: theme.colors.text }]}>Expenses & DA</Text>
          <Text style={[styles.subText, { color: theme.colors.muted }]}>Km, Bus/Train, ₹100</Text>
        </Pressable>
      </View>

      <Text style={[styles.sectionHeading, { color: theme.colors.muted }]}>
        SALESMAN-WISE VISITS ({list.length})
      </Text>

      <Field
        value={salesmanQuery}
        onChangeText={(t) => {
          setSalesmanQuery(t);
          if (!t.trim()) setSalesmanId(null);
        }}
        placeholder="Search salesman by name (default: All)"
        autoCorrect={false}
      />

      {matchingSalesmen.length > 0 ? (
        <View style={styles.chipsRow}>
          <Chip
            label="All"
            selected={!salesmanId}
            onPress={() => {
              setSalesmanId(null);
              setSalesmanQuery('');
            }}
          />
          {matchingSalesmen.map((s) => (
            <Chip
              key={s.id}
              label={s.name}
              selected={salesmanId === s.id}
              onPress={() => setSalesmanId(salesmanId === s.id ? null : s.id)}
            />
          ))}
        </View>
      ) : null}

      <View style={styles.chipsRow}>
        {RANGES.map((r) => (
          <Chip
            key={r.key}
            label={r.label}
            selected={!pickedDate && range === r.key}
            onPress={() => {
              setPickedDate(null);
              setRange(r.key);
            }}
          />
        ))}
        <DateFilterChip value={pickedDate} onChange={setPickedDate} />
      </View>

      {list.length === 0 ? (
        <EmptyView title="No visits yet" description="No visits match this salesman or date range." />
      ) : (
        <View style={styles.reportsList}>
          {list.map((m) => {
            const addr = m.clientAddress ?? m.location?.address;
            return (
              <Card key={m.id} surface="surface" style={styles.meetingItemCard}>
                <View style={styles.itemHeader}>
                  <View style={styles.itemInfo}>
                    <Text style={[styles.clientName, { color: theme.colors.text }]}>
                      {m.clientName}
                    </Text>
                    <Text style={[styles.subText, { color: theme.colors.muted }]}>
                      {m.salesmanName} · {m.outcome} · {formatDateTime(m.checkInAt)}
                    </Text>
                    {m.contactNumber ? (
                      <Pressable
                        onPress={() => Linking.openURL(`tel:${m.contactNumber!.replace(/\s+/g, '')}`)}
                        style={styles.metaRow}
                      >
                        <Phone size={12} color={theme.colors.accent} />
                        <Text style={[styles.subText, { color: theme.colors.accent }]}>
                          {m.contactNumber}
                        </Text>
                      </Pressable>
                    ) : null}
                    {addr ? (
                      <View style={styles.metaRow}>
                        <MapPin size={12} color={theme.colors.muted} />
                        <Text style={[styles.subText, { color: theme.colors.muted, flex: 1 }]} numberOfLines={1}>
                          {addr}
                        </Text>
                      </View>
                    ) : null}
                    {m.note ? (
                      <Text style={[styles.subText, { color: theme.colors.text }]} numberOfLines={2}>
                        {m.note}
                      </Text>
                    ) : null}
                  </View>
                  <Button
                    title="View"
                    onPress={() => router.push(`/admin/report/${m.id}`)}
                    variant="outline"
                    size="small"
                    fullWidth={false}
                    accessibilityLabel={`View report for ${m.clientName}`}
                  />
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 16,
  },
  header: {
    gap: 4,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 26,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 13,
  },
  heroReportCard: {
    padding: 20,
    gap: 10,
  },
  reportCardTitle: {
    fontFamily: fonts.semibold,
    fontSize: 17,
  },
  reportCardSub: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  sectionHeading: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    letterSpacing: 0.5,
    marginTop: 8,
  },
  reportsList: {
    gap: 12,
  },
  meetingItemCard: {
    padding: 16,
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemInfo: {
    flex: 1,
    gap: 2,
  },
  clientName: {
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
  subText: {
    fontFamily: fonts.regular,
    fontSize: 12,
  },
  quickNavRow: {
    flexDirection: 'row',
    gap: 12,
  },
  quickNavCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 4,
  },
  quickNavTitle: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    marginTop: 4,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
});
