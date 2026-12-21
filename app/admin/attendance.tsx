import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Share } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download } from 'lucide-react-native';
import { useTheme, fonts } from '../../src/theme';
import { Card, Chip, Button, Field, DateFilterChip, LoadingView, ErrorView, EmptyView } from '../../src/components';
import { crmService } from '../../src/services';
import { formatTime } from '../../src/utils/format';

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export default function AdminAttendanceReportScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [searchQuery, setSearchQuery] = useState('');
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'monthly' | 'weekly' | 'daily'>('monthly');

  const { data = [], isLoading, error, refetch } = useQuery({
    queryKey: ['admin-attendance', month],
    queryFn: () => crmService.getAttendanceReport(month),
  });

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const byName = q ? data.filter((r) => r.salesmanName.toLowerCase().includes(q)) : data;
    const limit = viewMode === 'daily' ? 1 : viewMode === 'weekly' ? 7 : 31;
    return byName.map((r) => ({
      ...r,
      records: pickedDate ? r.records.filter((rec) => rec.date === pickedDate) : r.records.slice(0, limit),
    }));
  }, [data, searchQuery, viewMode, pickedDate]);

  const handleExportCsv = async () => {
    const lines = ['Salesman,Month,Date,Status,Punch In,Punch Out'];
    for (const r of filteredReports) {
      for (const rec of r.records) {
        lines.push(
          [
            `"${r.salesmanName}"`,
            r.month,
            rec.date,
            rec.status,
            rec.punchInAt ? formatTime(rec.punchInAt) : '',
            rec.punchOutAt ? formatTime(rec.punchOutAt) : '',
          ].join(','),
        );
      }
    }
    await Share.share({
      title: `Attendance_${month}.csv`,
      message: lines.join('\n'),
    });
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.bg }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={[styles.iconBtn, { backgroundColor: theme.colors.surface2 }]}
        >
          <ChevronLeft size={20} color={theme.colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.colors.text }]}>Attendance Report</Text>
          <Text style={[styles.sub, { color: theme.colors.muted }]}>Daily, weekly & monthly</Text>
        </View>
        {filteredReports.length > 0 ? (
          <Button
            title="Export"
            icon={<Download size={14} color={theme.colors.text} />}
            onPress={handleExportCsv}
            variant="outline"
            size="small"
            fullWidth={false}
          />
        ) : null}
      </View>

      <View style={styles.controls}>
        <View style={[styles.monthBar, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} hitSlop={10}>
            <ChevronLeft size={18} color={theme.colors.text} />
          </Pressable>
          <Text style={[styles.monthText, { color: theme.colors.text }]}>{monthLabel(month)}</Text>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, 1))} hitSlop={10}>
            <ChevronRight size={18} color={theme.colors.text} />
          </Pressable>
        </View>

        <View style={styles.chipsRow}>
          {(['daily', 'weekly', 'monthly'] as const).map((m) => (
            <Chip
              key={m}
              label={m === 'daily' ? 'Daily' : m === 'weekly' ? 'Weekly' : 'Monthly'}
              selected={!pickedDate && viewMode === m}
              onPress={() => {
                setPickedDate(null);
                setViewMode(m);
              }}
            />
          ))}
          <DateFilterChip
            value={pickedDate}
            onChange={(d) => {
              setPickedDate(d);
              if (d) setMonth(d.slice(0, 7));
            }}
          />
        </View>

        <Field
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search salesman by name (default: All)"
          autoCorrect={false}
        />
      </View>

      {isLoading ? (
        <LoadingView message="Loading attendance..." />
      ) : error ? (
        <ErrorView message={error.message} onRetry={() => refetch()} />
      ) : filteredReports.length === 0 ? (
        <EmptyView title="No records" description="No salesmen found for this selection." />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {filteredReports.map((rep) => (
            <Card key={rep.salesmanId} style={styles.card}>
              <Text style={[styles.salesmanName, { color: theme.colors.text }]}>
                {rep.salesmanName}
              </Text>
              <View style={styles.summaryRow}>
                <View style={[styles.statBox, { backgroundColor: theme.colors.surface2 }]}>
                  <Text style={[styles.statNum, { color: theme.colors.text }]}>{rep.totalWorkingDays}</Text>
                  <Text style={[styles.statLbl, { color: theme.colors.muted }]}>Working</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: '#10B98115' }]}>
                  <Text style={[styles.statNum, { color: '#10B981' }]}>{rep.totalPresentDays}</Text>
                  <Text style={[styles.statLbl, { color: '#10B981' }]}>Present</Text>
                </View>
                <View style={[styles.statBox, { backgroundColor: '#EF444415' }]}>
                  <Text style={[styles.statNum, { color: '#EF4444' }]}>{rep.totalAbsentDays}</Text>
                  <Text style={[styles.statLbl, { color: '#EF4444' }]}>Absent</Text>
                </View>
              </View>

              {rep.records.length === 0 ? (
                <Text style={[styles.sub, { color: theme.colors.muted }]}>No working days in this range.</Text>
              ) : (
                rep.records.map((rec) => {
                  const isPresent = rec.status === 'PRESENT';
                  return (
                    <View key={rec.date} style={[styles.recRow, { borderTopColor: theme.colors.border }]}>
                      <View>
                        <Text style={[styles.recDate, { color: theme.colors.text }]}>{rec.date}</Text>
                        <Text style={[styles.sub, { color: theme.colors.muted }]}>
                          {isPresent
                            ? `In ${formatTime(rec.punchInAt!)}${rec.punchOutAt ? ` · Out ${formatTime(rec.punchOutAt)}` : ' · On duty'}`
                            : 'No punch-in'}
                        </Text>
                      </View>
                      <View style={[styles.pill, { backgroundColor: isPresent ? '#10B98120' : '#EF444420' }]}>
                        <Text style={[styles.pillText, { color: isPresent ? '#10B981' : '#EF4444' }]}>
                          {rec.status}
                        </Text>
                      </View>
                    </View>
                  );
                })
              )}
            </Card>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: fonts.semibold, fontSize: 20 },
  sub: { fontFamily: fonts.regular, fontSize: 12 },
  controls: { paddingHorizontal: 20, gap: 10, paddingBottom: 8 },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  monthText: { fontFamily: fonts.semibold, fontSize: 14 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scroll: { padding: 20, gap: 14, paddingBottom: 40 },
  card: { gap: 10 },
  salesmanName: { fontFamily: fonts.semibold, fontSize: 16 },
  summaryRow: { flexDirection: 'row', gap: 8 },
  statBox: { flex: 1, borderRadius: 12, padding: 10, alignItems: 'center', gap: 2 },
  statNum: { fontFamily: fonts.semibold, fontSize: 18 },
  statLbl: { fontFamily: fonts.medium, fontSize: 11 },
  recRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 8,
  },
  recDate: { fontFamily: fonts.medium, fontSize: 13 },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontFamily: fonts.semibold, fontSize: 10 },
});
