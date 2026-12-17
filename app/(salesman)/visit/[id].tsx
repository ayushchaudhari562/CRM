// Salesman: view-only meeting report in detail.
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image, Modal } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, Camera, MapPin, Mic, Paperclip, Store, X, Eye, Lock } from 'lucide-react-native';
import { useTheme, fonts } from '../../../src/theme';
import {
  Card,
  Chip,
  LoadingView,
  ErrorView,
  VoicePlayer,
} from '../../../src/components';
import { crmService } from '../../../src/services';
import { formatDateTime, formatINR, formatTime } from '../../../src/utils/format';

export default function SalesmanMeetingReportScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  const meeting = useQuery({
    queryKey: ['my-meeting', id],
    queryFn: () => crmService.getMyMeeting(id),
    enabled: !!id,
  });

  if (meeting.isLoading) return <LoadingView message="Loading report..." />;
  if (meeting.error || !meeting.data) {
    return (
      <ErrorView
        message={meeting.error?.message ?? 'Could not load report'}
        onRetry={() => meeting.refetch()}
      />
    );
  }
  const m = meeting.data;
  const muted = { color: theme.colors.muted };
  const text = { color: theme.colors.text };

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.bg }]}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={({ pressed }) => [
            styles.backBtn,
            { backgroundColor: theme.colors.surface2, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <ChevronLeft size={20} color={theme.colors.text} />
        </Pressable>
        <View style={styles.flex1}>
          <Text style={[styles.salesman, text]}>{m.clientName}</Text>
          <Text style={[styles.small, muted]}>{m.businessType}</Text>
        </View>
        <View style={[styles.lockBadge, { backgroundColor: theme.colors.surface2 }]}>
          <Lock size={12} color={theme.colors.muted} />
          <Text style={[styles.lockText, muted]}>View only</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View>
          <Text style={[styles.title, text]}>Meeting report</Text>
          <Text style={[styles.small, muted]}>
            {m.clientName} · {m.businessType} · {formatDateTime(m.checkInAt)}
          </Text>
        </View>

        {/* Outcome + deal */}
        <Card style={styles.gap8}>
          <View style={styles.rowBetween}>
            <Text style={[styles.label, muted]}>Outcome</Text>
            <Text
              style={[
                styles.value,
                { color: m.outcome === 'Closed' ? theme.colors.accent : theme.colors.text },
              ]}
            >
              {m.outcome}
            </Text>
          </View>
          <View style={styles.rowBetween}>
            <Text style={[styles.label, muted]}>Deal value</Text>
            <Text style={[styles.value, text]}>{formatINR(m.dealValue)}</Text>
          </View>
          {m.order.length ? (
            <View style={styles.gap8}>
              <Text style={[styles.label, muted]}>Order (dealer price)</Text>
              {m.order.map((o) => (
                <View key={o.productId} style={styles.rowBetween}>
                  <Text style={[styles.label, text, styles.flex1]}>
                    {o.name}
                    {'\n'}
                    <Text style={muted}>
                      {o.unitPrice > 0 ? `${o.quantity} × ${formatINR(o.unitPrice)}` : `${o.quantity} pcs`}
                    </Text>
                  </Text>
                  <Text style={[styles.value, text]}>
                    {o.unitPrice > 0 ? formatINR(o.lineTotal) : '—'}
                  </Text>
                </View>
              ))}
              <View style={styles.rowBetween}>
                <Text style={[styles.value, text]}>Total: {m.orderQuantity} pcs</Text>
                <Text style={[styles.value, { color: theme.colors.accent }]}>{formatINR(m.orderTotal)}</Text>
              </View>
            </View>
          ) : null}
          {m.products.length ? (
            <View style={styles.chips}>
              {m.products.map((p) => (
                <Chip key={p} label={p} />
              ))}
            </View>
          ) : null}
        </Card>

        {/* Visit proof */}
        <Card style={styles.gap8}>
          <Text style={[styles.cardTitle, text]}>Visit proof</Text>
          <ProofRow
            icon={<Store size={16} color={theme.colors.muted} />}
            text={`Shop address: ${m.clientAddress ?? 'not written'}`}
          />
          <ProofRow
            icon={<MapPin size={16} color={theme.colors.muted} />}
            text={
              m.location
                ? [
                    `Nearby (GPS): ${m.location.address ?? 'address not found'}`,
                    `GPS ${m.location.latitude.toFixed(5)}, ${m.location.longitude.toFixed(5)}`,
                  ].join('\n')
                : 'GPS not captured (permission denied)'
            }
          />
          {m.selfieUrl ? (
            <View style={styles.selfieBlock}>
              <View style={styles.iconRow}>
                <Camera size={16} color={theme.colors.accent} />
                <Text style={[styles.body, text]}>Check-in selfie</Text>
                <Text style={[styles.small, muted]}>· Tap to expand</Text>
              </View>
              <Pressable
                onPress={() => setSelectedImage(m.selfieUrl)}
                style={({ pressed }) => [
                  styles.selfieCard,
                  { backgroundColor: theme.colors.surface2, borderColor: theme.colors.border },
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="View full size selfie"
              >
                <Image
                  source={{ uri: m.selfieUrl }}
                  style={styles.selfieImg}
                  resizeMode="cover"
                />
                <View style={styles.selfieOverlay}>
                  <Eye size={14} color="#FFFFFF" />
                  <Text style={styles.selfieOverlayText}>Tap to view full screen</Text>
                </View>
              </Pressable>
            </View>
          ) : (
            <ProofRow
              icon={<Camera size={16} color={theme.colors.muted} />}
              text="No selfie captured"
            />
          )}
          <Text style={[styles.small, muted]}>
            Check-in {formatTime(m.checkInAt)}
            {m.checkOutAt ? ` · Check-out ${formatTime(m.checkOutAt)}` : ' · Still in meeting'}
          </Text>
        </Card>

        {/* Notes */}
        {m.note || m.aiSummary || m.voiceNoteUrl ? (
          <Card style={styles.gap8}>
            {m.note ? (
              <>
                <Text style={[styles.cardTitle, text]}>Note</Text>
                <Text style={[styles.body, text]}>{m.note}</Text>
              </>
            ) : null}
            {m.voiceNoteUrl || m.aiSummary ? (
              <>
                <View style={styles.iconRow}>
                  <Mic size={14} color={theme.colors.muted} />
                  <Text style={[styles.small, muted]}>
                    Voice note{m.voiceNoteDuration ? ` · ${m.voiceNoteDuration}s` : ''}
                    {m.aiSummary ? ' · AI summary' : ''}
                  </Text>
                </View>
                {m.voiceNoteUrl ? (
                  <VoicePlayer uri={m.voiceNoteUrl} seconds={m.voiceNoteDuration} />
                ) : null}
                {m.aiSummary ? <Text style={[styles.body, text]}>{m.aiSummary}</Text> : null}
              </>
            ) : null}
          </Card>
        ) : null}

        {/* Next visit + attachments */}
        <Card style={styles.gap8}>
          <View style={styles.rowBetween}>
            <Text style={[styles.label, muted]}>Next visit</Text>
            <Text style={[styles.value, text]}>
              {m.nextVisit ? formatDateTime(m.nextVisit) : 'Not planned'}
            </Text>
          </View>
          {m.nextVisit ? (
            <Text style={[styles.small, muted]}>
              {m.whatsappReminder ? 'WhatsApp reminder on' : 'No WhatsApp reminder'}
            </Text>
          ) : null}
          {m.attachments.length ? (
            <View style={styles.iconRow}>
              <Paperclip size={14} color={theme.colors.muted} />
              <Text style={[styles.small, muted]}>
                {m.attachments.map((a) => a.name).join(', ')}
              </Text>
            </View>
          ) : null}
        </Card>
      </ScrollView>

      <Modal
        visible={!!selectedImage}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedImage(null)}
      >
        <View style={styles.fullScreenModal}>
          <Pressable
            onPress={() => setSelectedImage(null)}
            style={styles.closeModalBtn}
            accessibilityRole="button"
            accessibilityLabel="Close full screen image"
          >
            <X size={24} color="#FFFFFF" />
          </Pressable>
          {selectedImage ? (
            <Image
              source={{ uri: selectedImage }}
              style={styles.fullScreenImg}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

function ProofRow({ icon, text }: { icon: React.ReactNode; text: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.iconRow}>
      {icon}
      <Text style={[styles.small, { color: theme.colors.muted, flex: 1 }]}>{text}</Text>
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
    paddingTop: 14,
    paddingBottom: 8,
  },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  flex1: { flex: 1 },
  salesman: { fontFamily: fonts.semibold, fontSize: 16 },
  lockBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  lockText: { fontFamily: fonts.medium, fontSize: 11 },
  scroll: { padding: 20, gap: 14, paddingBottom: 36 },
  title: { fontFamily: fonts.semibold, fontSize: 24, letterSpacing: -0.4 },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 15 },
  gap8: { gap: 8 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  label: { fontFamily: fonts.regular, fontSize: 14 },
  value: { fontFamily: fonts.semibold, fontSize: 15 },
  body: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 17 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  iconRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  selfieBlock: { gap: 8, marginTop: 4 },
  selfieCard: {
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  selfieImg: {
    width: '100%',
    height: 200,
  },
  selfieOverlay: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  selfieOverlayText: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: '#FFFFFF',
  },
  fullScreenModal: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeModalBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullScreenImg: {
    width: '100%',
    height: '80%',
  },
});
