import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Linking } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, Phone, MapPin } from 'lucide-react-native';
import { useTheme, fonts } from '../../../src/theme';
import {
  Card,
  Chip,
  Button,
  Field,
  DateFilterChip,
  LoadingView,
  ErrorView,
  EmptyView,
} from '../../../src/components';
import { crmService } from '../../../src/services';
import { formatDateTime } from '../../../src/utils/format';

const RANGES = [
  { key: 'all', label: 'All' },
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This Week' },
] as const;

export default function AdminSalesmanVisitsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const [searchQuery, setSearchQuery] = useState('');
  const [range, setRange] = useState<'today' | 'week' | 'all'>('all');
  const [pickedDate, setPickedDate] = useState<string | null>(null);

  const meetings = useQuery({
    queryKey: ['admin-salesman-meetings', id, range, pickedDate],
    queryFn: () =>
      crmService.getAllMeetings(200, id, pickedDate ? undefined : range, pickedDate ?? undefined),
    enabled: !!id,
  });

  const list = useMemo(() => {
    const items = meetings.data ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (m) =>
        m.clientName.toLowerCase().includes(q) ||
        (m.clientAddress ?? '').toLowerCase().includes(q) ||
        (m.contactNumber ?? '').includes(q),
    );
  }, [meetings.data, searchQuery]);

  const titleName = name || meetings.data?.[0]?.salesmanName || 'Salesman';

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
          <Text style={[styles.title, { color: theme.colors.text }]} numberOfLines={1}>
            {titleName}&apos;s Visits
          </Text>
          <Text style={[styles.sub, { color: theme.colors.muted }]}>
            {list.length} {list.length === 1 ? 'visit' : 'visits'}
          </Text>
        </View>
      </View>

      <View style={styles.controls}>
        <Field
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search dealer name, phone or location"
          autoCorrect={false}
        />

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
      </View>

      {meetings.isLoading ? (
        <LoadingView message="Loading visits..." />
      ) : meetings.error ? (
        <ErrorView message={meetings.error.message} onRetry={() => meetings.refetch()} />
      ) : list.length === 0 ? (
        <EmptyView title="No visits found" description="No visits match this date or search." />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          {list.map((m) => {
            const addr = m.clientAddress ?? m.location?.address;
            return (
              <Card key={m.id} surface="surface" style={styles.visitCard}>
                <View style={styles.itemHeader}>
                  <View style={styles.itemInfo}>
                    <Text style={[styles.clientName, { color: theme.colors.text }]}>
                      {m.clientName}
                    </Text>
                    <Text style={[styles.sub, { color: theme.colors.muted }]}>
                      {m.outcome} · {formatDateTime(m.checkInAt)}
                    </Text>
                    {m.contactNumber ? (
                      <Pressable
                        onPress={() => Linking.openURL(`tel:${m.contactNumber!.replace(/\s+/g, '')}`)}
                        style={styles.metaRow}
                      >
                        <Phone size={12} color={theme.colors.accent} />
                        <Text style={[styles.sub, { color: theme.colors.accent }]}>
                          {m.contactNumber}
                        </Text>
                      </Pressable>
                    ) : null}
                    {addr ? (
                      <View style={styles.metaRow}>
                        <MapPin size={12} color={theme.colors.muted} />
                        <Text style={[styles.sub, { color: theme.colors.muted, flex: 1 }]} numberOfLines={1}>
                          {addr}
                        </Text>
                      </View>
                    ) : null}
                    {m.note ? (
                      <Text style={[styles.sub, { color: theme.colors.text }]} numberOfLines={2}>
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
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scroll: { padding: 20, gap: 12, paddingBottom: 40 },
  visitCard: { padding: 16 },
  itemHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  itemInfo: { flex: 1, gap: 3 },
  clientName: { fontFamily: fonts.semibold, fontSize: 15 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
});
