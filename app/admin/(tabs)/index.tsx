import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { X, LogOut } from 'lucide-react-native';
import { useTheme, fonts } from '../../../src/theme';
import { TickRing, Button, Field, LoadingView, ErrorView, OutletSelect } from '../../../src/components';
import { crmService } from '../../../src/services';
import type { AdminOverview } from '../../../src/types';
import { useAppStore } from '../../../src/store';
import { formatDay, formatINRShort } from '../../../src/utils/format';

export default function AdminHomeScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { user, logout } = useAppStore();
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSalesmanName, setNewSalesmanName] = useState('');
  const [newSalesmanPhone, setNewSalesmanPhone] = useState('');
  const [newSalesmanOutlet, setNewSalesmanOutlet] = useState<string[]>([]);
  const [addError, setAddError] = useState('');
  const qc = useQueryClient();
  const addSalesman = useMutation({
    mutationFn: crmService.addSalesman,
    onSuccess: () => {
      setShowAddModal(false);
      setNewSalesmanName('');
      setNewSalesmanPhone('');
      setAddError('');
      qc.invalidateQueries({ queryKey: ['admin-overview'] });
      qc.invalidateQueries({ queryKey: ['admin-progress'] });
    },
    onError: (e) => setAddError(e.message),
  });

  const {
    data: overview,
    isLoading,
    error,
    refetch,
  } = useQuery<AdminOverview>({
    queryKey: ['admin-overview'],
    queryFn: () => crmService.getAdminOverview(),
    refetchInterval: 60_000, // live numbers: refresh every minute
  });

  if (isLoading) {
    return <LoadingView message="Loading manager dashboard..." />;
  }

  if (error || !overview) {
    return (
      <ErrorView
        message={error?.message ?? 'Could not load admin stats'}
        onRetry={() => refetch()}
      />
    );
  }

  const handleAddSalesman = () =>
    newSalesmanOutlet.length
      ? addSalesman.mutate({ name: newSalesmanName, phone: newSalesmanPhone, outletIds: newSalesmanOutlet })
      : setAddError('Select at least one outlet.');
  const targetPct = overview.visitsTarget
    ? Math.round((overview.visitsDone / overview.visitsTarget) * 100)
    : 0;

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors.bg }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.topSection}>
        {/* Header date and Add salesman */}
        <View style={styles.topRow}>
          <Text style={[styles.dateText, { color: theme.colors.muted }]}>{formatDay()}</Text>
          <View style={styles.topActions}>
            <Pressable
              onPress={() => setShowAddModal(true)}
              accessibilityRole="button"
              accessibilityLabel="Add salesman"
              style={[styles.addBtn, { borderColor: theme.colors.border }]}
            >
              <Text style={[styles.addBtnText, { color: theme.colors.text }]}>+ Add salesman</Text>
            </Pressable>
            <Pressable
              onPress={logout} // route guard sends the user back to login
              accessibilityRole="button"
              accessibilityLabel="Sign out"
              style={[styles.iconBtn, { borderColor: theme.colors.border }]}
            >
              <LogOut size={16} color={theme.colors.muted} />
            </Pressable>
          </View>
        </View>

        {/* Welcome Manager heading */}
        <View style={styles.headingBlock}>
          <Text style={[styles.heading, { color: theme.colors.text }]}>
            Welcome in,{'\n'}
            {user?.name.split(' ')[0] ?? 'Manager'}
          </Text>
          <Pressable
            onPress={() => router.push('/admin/monitoring')}
            accessibilityRole="button"
            accessibilityLabel="Manage team"
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}
          >
            <Text style={[styles.salesmanCount, { color: theme.colors.accent }]}>
              {overview.salesmenCount} salesmen · Manage Team →
            </Text>
          </Pressable>
        </View>

        {/* 86 Visits Today Ring */}
        <View style={styles.ringWrapper}>
          <TickRing
            value={overview.visitsDone.toString()}
            label="Visits today"
            activeCount={overview.visitsDone}
            totalCount={overview.visitsTarget}
            size={240}
          />
        </View>
      </View>

      {/* Bottom Sheet Card */}
      <View
        style={[
          styles.bottomSheet,
          {
            backgroundColor: theme.colors.surface,
            borderTopLeftRadius: theme.radius.sheet,
            borderTopRightRadius: theme.radius.sheet,
          },
        ]}
      >
        <Text style={[styles.sheetTitle, { color: theme.colors.text }]}>Today&apos;s summary</Text>

        {/* 2 Tiles: Visits and Deals */}
        <View style={styles.metricsRow}>
          {/* Tile 1 */}
          <View style={[styles.metricTile, { backgroundColor: theme.colors.surface2 }]}>
            <Text style={[styles.metricNumber, { color: theme.colors.text }]}>
              {overview.visitsDone}
            </Text>
            <View style={styles.metricSubRow}>
              <Text style={[styles.metricSubText, { color: theme.colors.muted }]}>
                Visits of {overview.visitsTarget}
              </Text>
              <Text style={[styles.metricHighlight, { color: theme.colors.accent }]}>
                {targetPct}%
              </Text>
            </View>
          </View>

          {/* Tile 2 */}
          <View style={[styles.metricTile, { backgroundColor: theme.colors.surface2 }]}>
            <Text style={[styles.metricNumber, { color: theme.colors.text }]}>
              {overview.dealsClosed}
            </Text>
            <View style={styles.metricSubRow}>
              <Text style={[styles.metricSubText, { color: theme.colors.muted }]}>
                Deals closed
              </Text>
              <Text style={[styles.metricHighlight, { color: theme.colors.accent }]}>
                {formatINRShort(overview.dealValueTotal)}
              </Text>
            </View>
          </View>
        </View>

        {/* Outcome pills: tap to see today's visits with that outcome */}
        <View style={styles.outcomesRow}>
          {(
            [
              ['Interested', overview.outcomes.interested],
              ['Closed', overview.outcomes.closed],
              ['Not interested', overview.outcomes.notInterested],
            ] as const
          ).map(([label, n]) => (
            <Pressable
              key={label}
              onPress={() =>
                router.push({ pathname: '/admin/outcome', params: { outcome: label } })
              }
              accessibilityRole="button"
              accessibilityLabel={`${label} ${n}. Show visits`}
              style={({ pressed }) => [
                styles.outcomePill,
                {
                  backgroundColor: theme.colors.surface2,
                  borderColor: theme.colors.border,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text style={[styles.outcomeLabel, { color: theme.colors.text }]}>
                {label}{' '}
                <Text style={{ color: theme.colors.accent, fontFamily: fonts.semibold }}>{n}</Text>
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Add Salesman Modal */}
      <Modal
        visible={showAddModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowAddModal(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <Pressable
            style={styles.modalBackdropPressable}
            onPress={() => {
              Keyboard.dismiss();
              setShowAddModal(false);
            }}
          />
          <View
            style={[
              styles.modalBox,
              { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.colors.text }]}>
                Add new salesman
              </Text>
              <Pressable
                onPress={() => setShowAddModal(false)}
                accessibilityRole="button"
                accessibilityLabel="Close"
              >
                <X size={20} color={theme.colors.muted} />
              </Pressable>
            </View>

            <Field
              label="Full name"
              value={newSalesmanName}
              onChangeText={setNewSalesmanName}
              placeholder="e.g. Rahul Sharma"
            />

            <Field
              label="Phone number"
              value={newSalesmanPhone}
              onChangeText={setNewSalesmanPhone}
              keyboardType="phone-pad"
              placeholder="98765 43210"
            />

            <OutletSelect value={newSalesmanOutlet} onChange={setNewSalesmanOutlet} />

            {addError ? (
              <Text
                accessibilityRole="alert"
                style={{ color: theme.colors.adminRedText, fontFamily: fonts.regular }}
              >
                {addError}
              </Text>
            ) : null}
            <Button
              title="Add Salesman"
              loading={addSalesman.isPending}
              onPress={handleAddSalesman}
              variant="primary"
              size="normal"
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  topSection: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dateText: {
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  topActions: {
    flexDirection: 'row',
    gap: 8,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtn: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtnText: {
    fontFamily: fonts.medium,
    fontSize: 14,
  },
  headingBlock: {
    paddingTop: 16,
    gap: 6,
  },
  heading: {
    fontFamily: fonts.semibold,
    fontSize: 30,
    lineHeight: 35,
  },
  salesmanCount: {
    fontFamily: fonts.regular,
    fontSize: 13,
  },
  ringWrapper: {
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
    paddingVertical: 10,
  },
  bottomSheet: {
    padding: 20,
    gap: 16,
    marginTop: 12,
  },
  sheetTitle: {
    fontFamily: fonts.semibold,
    fontSize: 20,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  metricTile: {
    flex: 1,
    borderRadius: 18,
    padding: 16,
    gap: 8,
  },
  metricNumber: {
    fontFamily: fonts.semibold,
    fontSize: 36,
    lineHeight: 40,
  },
  metricSubRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  metricSubText: {
    fontFamily: fonts.regular,
    fontSize: 13,
  },
  metricHighlight: {
    fontFamily: fonts.semibold,
    fontSize: 13,
  },
  outcomesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  outcomePill: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  outcomeLabel: {
    fontFamily: fonts.regular,
    fontSize: 14,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  modalBackdropPressable: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  modalBox: {
    borderRadius: 24,
    padding: 20,
    gap: 16,
    borderWidth: 1,
    marginBottom: Platform.OS === 'ios' ? 16 : 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontFamily: fonts.semibold,
    fontSize: 18,
  },
});
