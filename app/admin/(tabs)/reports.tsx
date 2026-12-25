import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp, CalendarCheck, Receipt, ChevronRight } from 'lucide-react-native';
import { useTheme, fonts } from '../../../src/theme';
import { Card, Button, Field, LoadingView, ErrorView, EmptyView } from '../../../src/components';
import { crmService } from '../../../src/services';
import { formatINR } from '../../../src/utils/format';

export default function AdminReportsTabScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [salesmanQuery, setSalesmanQuery] = useState('');

  const overview = useQuery({ queryKey: ['admin-overview'], queryFn: crmService.getAdminOverview });
  const salesmen = useQuery({
    queryKey: ['salesman-progress'],
    queryFn: crmService.getSalesmanProgress,
  });
  const latestMeeting = useQuery({
    queryKey: ['admin-meetings-latest'],
    queryFn: () => crmService.getAllMeetings(1),
  });

  const filteredSalesmen = useMemo(() => {
    const list = salesmen.data ?? [];
    const q = salesmanQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (s) => s.name.toLowerCase().includes(q) || (s.phone ?? '').includes(q),
    );
  }, [salesmen.data, salesmanQuery]);

  if (overview.isLoading || salesmen.isLoading) return <LoadingView message="Loading reports..." />;
  if (overview.error || salesmen.error || !overview.data || !salesmen.data) {
    const err = overview.error ?? salesmen.error;
    return (
      <ErrorView
        message={err?.message ?? 'Could not load reports'}
        onRetry={() => {
          overview.refetch();
          salesmen.refetch();
        }}
      />
    );
  }

  const o = overview.data;
  const latest = latestMeeting.data?.[0];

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
        SALESMAN-WISE REPORTS ({filteredSalesmen.length})
      </Text>

      <Field
        value={salesmanQuery}
        onChangeText={setSalesmanQuery}
        placeholder="Search salesman by name (default: All)"
        autoCorrect={false}
      />

      {filteredSalesmen.length === 0 ? (
        <EmptyView title="No salesmen found" description="Try another name." />
      ) : (
        <View style={styles.reportsList}>
          {filteredSalesmen.map((s) => (
            <Pressable
              key={s.id}
              onPress={() =>
                router.push({
                  pathname: '/admin/salesman/[id]',
                  params: { id: s.id, name: s.name },
                } as never)
              }
              accessibilityRole="button"
              accessibilityLabel={`Open visits for ${s.name}`}
              style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
            >
              <Card surface="surface" style={styles.meetingItemCard}>
                <View style={styles.itemHeader}>
                  <View style={styles.avatar}>
                    <Text style={[styles.avatarText, { color: theme.colors.accent }]}>
                      {s.initials}
                    </Text>
                  </View>
                  <View style={styles.itemInfo}>
                    <Text style={[styles.clientName, { color: theme.colors.text }]}>
                      {s.name}
                    </Text>
                    <Text style={[styles.subText, { color: theme.colors.muted }]}>
                      {s.status} · {s.visits} {s.visits === 1 ? 'visit' : 'visits'} today
                    </Text>
                  </View>
                  <ChevronRight size={18} color={theme.colors.muted} />
                </View>
              </Card>
            </Pressable>
          ))}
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
    gap: 10,
  },
  meetingItemCard: {
    padding: 14,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(16,185,129,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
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
});
