import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  Image,
  Modal,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { ChevronLeft, ChevronRight, Plus, Receipt, X } from 'lucide-react-native';
import { useTheme, fonts } from '../../src/theme';
import { Card, Chip, Button, Field, DateFilterChip, LoadingView, ErrorView } from '../../src/components';
import { crmService } from '../../src/services';
import { formatINR } from '../../src/utils/format';
import type { TravelMode } from '../../src/types';

function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default function SalesmanExpensesScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [pickedDate, setPickedDate] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [mode, setMode] = useState<TravelMode>('BUS');
  const [amount, setAmount] = useState('');
  const [fromLocation, setFromLocation] = useState('');
  const [toLocation, setToLocation] = useState('');
  const [note, setNote] = useState('');
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [receiptMime, setReceiptMime] = useState('image/jpeg');
  const [uploading, setUploading] = useState(false);
  const [previewImg, setPreviewImg] = useState<string | null>(null);

  const { data: report, isLoading, error, refetch } = useQuery({
    queryKey: ['my-expenses', month],
    queryFn: () => crmService.getMyExpenses(month),
  });

  const submitMutation = useMutation({
    mutationFn: crmService.createExpense,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['my-expenses'] });
      setModalOpen(false);
      setAmount('');
      setFromLocation('');
      setToLocation('');
      setNote('');
      setReceiptUri(null);
    },
    onError: (e: Error) => Alert.alert('Error', e.message || 'Could not save expense'),
  });

  const pickReceipt = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.7,
    });
    if (!res.canceled && res.assets[0]) {
      setReceiptUri(res.assets[0].uri);
      setReceiptMime(res.assets[0].mimeType || 'image/jpeg');
    }
  };

  const handleSave = async () => {
    const num = Number(amount);
    if (!(num > 0)) return Alert.alert('Invalid amount', 'Enter a valid expense amount.');
    if (fromLocation.trim().length < 2 || toLocation.trim().length < 2) {
      return Alert.alert('Locations required', 'Enter starting location and destination.');
    }
    try {
      setUploading(true);
      let receiptPath: string | null = null;
      if (receiptUri) {
        receiptPath = await crmService.uploadLocal('photo', receiptUri, receiptMime);
      }
      const today = new Date().toISOString().slice(0, 10);
      submitMutation.mutate({
        date: today,
        mode,
        amount: num,
        fromLocation: fromLocation.trim(),
        toLocation: toLocation.trim(),
        receiptPath,
        note: note.trim() || null,
      });
    } catch (e) {
      Alert.alert('Upload failed', (e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.bg }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.iconBtn, { backgroundColor: theme.colors.surface2 }]}
        >
          <ChevronLeft size={20} color={theme.colors.text} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.colors.text }]}>Travel & Expenses</Text>
          <Text style={[styles.sub, { color: theme.colors.muted }]}>Bike km, Bus/Train & ₹100/day DA</Text>
        </View>
        <Button
          title="Add"
          icon={<Plus size={14} color={theme.colors.onAccent} />}
          onPress={() => setModalOpen(true)}
          variant="primary"
          size="small"
          fullWidth={false}
        />
      </View>

      <View style={[styles.controls, { gap: 8 }]}>
        <View style={[styles.monthBar, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, -1))} hitSlop={10}>
            <ChevronLeft size={18} color={theme.colors.text} />
          </Pressable>
          <Text style={[styles.monthText, { color: theme.colors.text }]}>{month}</Text>
          <Pressable onPress={() => setMonth((m) => shiftMonth(m, 1))} hitSlop={10}>
            <ChevronRight size={18} color={theme.colors.text} />
          </Pressable>
        </View>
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
      ) : error || !report ? (
        <ErrorView message={error?.message ?? 'Could not load expenses'} onRetry={() => refetch()} />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <Card style={styles.statBox}>
              <Text style={[styles.statNum, { color: theme.colors.accent }]}>{report.bikeKmTotal} km</Text>
              <Text style={[styles.sub, { color: theme.colors.muted }]}>Bike / Scooter</Text>
            </Card>
            <Card style={styles.statBox}>
              <Text style={[styles.statNum, { color: theme.colors.text }]}>{formatINR(report.daAmount)}</Text>
              <Text style={[styles.sub, { color: theme.colors.muted }]}>DA ({report.daDays}d × ₹100)</Text>
            </Card>
            <Card style={styles.statBox}>
              <Text style={[styles.statNum, { color: theme.colors.text }]}>{formatINR(report.busTrainTotal)}</Text>
              <Text style={[styles.sub, { color: theme.colors.muted }]}>Bus / Train</Text>
            </Card>
          </View>

          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Bus / Train Expenses ({(pickedDate ? report.expenses.filter((e) => e.date === pickedDate) : report.expenses).length})
            </Text>
            {(pickedDate ? report.expenses.filter((e) => e.date === pickedDate) : report.expenses).length === 0 ? (
              <Text style={[styles.sub, { color: theme.colors.muted }]}>No Bus/Train expenses for this selection.</Text>
            ) : (
              (pickedDate ? report.expenses.filter((e) => e.date === pickedDate) : report.expenses).map((e) => (
                <View key={e.id} style={[styles.row, { borderTopColor: theme.colors.border }]}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.rowTitle, { color: theme.colors.text }]}>
                      {e.mode} · {e.fromLocation} → {e.toLocation}
                    </Text>
                    <Text style={[styles.sub, { color: theme.colors.muted }]}>
                      {e.date}{e.note ? ` · ${e.note}` : ''}
                    </Text>
                    {e.receiptUrl ? (
                      <Pressable onPress={() => setPreviewImg(e.receiptUrl)}>
                        <Text style={[styles.sub, { color: theme.colors.accent }]}>View ticket/receipt</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <Text style={[styles.amount, { color: theme.colors.accent }]}>{formatINR(e.amount)}</Text>
                </View>
              ))
            )}
          </Card>

          <Card style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Daily Bike / Scooter Km ({(pickedDate ? report.dailyTravel.filter((d) => d.date === pickedDate) : report.dailyTravel).length})
            </Text>
            {(pickedDate ? report.dailyTravel.filter((d) => d.date === pickedDate) : report.dailyTravel).length === 0 ? (
              <Text style={[styles.sub, { color: theme.colors.muted }]}>No GPS travel recorded for this selection.</Text>
            ) : (
              (pickedDate ? report.dailyTravel.filter((d) => d.date === pickedDate) : report.dailyTravel).map((d) => (
                <View key={d.date} style={[styles.row, { borderTopColor: theme.colors.border }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: theme.colors.text }]}>{d.date}</Text>
                    <Text style={[styles.sub, { color: theme.colors.muted }]}>
                      {d.startLocation} → {d.endLocation}
                    </Text>
                  </View>
                  <Text style={[styles.amount, { color: theme.colors.text }]}>{d.km} km</Text>
                </View>
              ))
            )}
          </Card>
        </ScrollView>
      )}

      <Modal visible={modalOpen} transparent animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Add Bus / Train Expense</Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <X size={20} color={theme.colors.muted} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label="Bus" selected={mode === 'BUS'} onPress={() => setMode('BUS')} />
              <Chip label="Train" selected={mode === 'TRAIN'} onPress={() => setMode('TRAIN')} />
            </View>
            <Field label="Amount (₹)" value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder="e.g. 250" />
            <Field label="From" value={fromLocation} onChangeText={setFromLocation} placeholder="Starting location" />
            <Field label="To" value={toLocation} onChangeText={setToLocation} placeholder="Destination" />
            <Field label="Note (optional)" value={note} onChangeText={setNote} placeholder="Ticket / remark" />
            <Button
              title={receiptUri ? 'Receipt selected (tap to change)' : 'Upload Ticket / Receipt'}
              icon={<Receipt size={16} color={theme.colors.text} />}
              onPress={pickReceipt}
              variant="outline"
              size="compact"
            />
            <Button
              title="Save Expense"
              onPress={handleSave}
              loading={uploading || submitMutation.isPending}
              variant="primary"
              size="normal"
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>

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
  controls: { paddingHorizontal: 20, paddingBottom: 8 },
  monthBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10 },
  monthText: { fontFamily: fonts.semibold, fontSize: 14 },
  scroll: { padding: 20, gap: 14, paddingBottom: 40 },
  summaryRow: { flexDirection: 'row', gap: 8 },
  statBox: { flex: 1, padding: 12, alignItems: 'center', gap: 4 },
  statNum: { fontFamily: fonts.semibold, fontSize: 16 },
  section: { gap: 10 },
  sectionTitle: { fontFamily: fonts.semibold, fontSize: 15 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, paddingTop: 8, gap: 10 },
  rowTitle: { fontFamily: fonts.medium, fontSize: 13 },
  amount: { fontFamily: fonts.semibold, fontSize: 14 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end', padding: 16 },
  modalCard: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  fullModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', justifyContent: 'center', alignItems: 'center' },
  closeBtn: { position: 'absolute', top: 48, right: 20, zIndex: 10, padding: 8 },
});
