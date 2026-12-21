import React, { useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Calendar, X } from 'lucide-react-native';
import { useTheme, fonts } from '../theme';
import { Chip } from './Chip';
import { Button } from './Button';

function toYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function shortDate(ymd: string): string {
  const d = new Date(`${ymd}T00:00:00`);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

interface Props {
  value: string | null;
  onChange: (date: string | null) => void;
  label?: string;
}

/** Compact date-picker chip (null = All dates). Works on Android & iOS without extra dependencies. */
export function DateFilterChip({ value, onChange, label = 'Pick date' }: Props) {
  const { theme } = useTheme();
  const [iosDate, setIosDate] = useState<Date | null>(null);

  const openPicker = () => {
    const start = value ? new Date(`${value}T00:00:00`) : new Date();
    if (Platform.OS === 'ios') {
      setIosDate(start);
      return;
    }
    DateTimePickerAndroid.open({
      value: start,
      mode: 'date',
      onChange: (e, day) => {
        if (e.type === 'set' && day) onChange(toYmd(day));
      },
    });
  };

  return (
    <>
      <View style={styles.row}>
        <Chip
          label={value ? shortDate(value) : label}
          icon={<Calendar size={13} color={value ? theme.colors.onAccent : theme.colors.muted} />}
          selected={!!value}
          onPress={openPicker}
        />
        {value ? (
          <Pressable
            onPress={() => onChange(null)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear selected date"
            style={[styles.clearBtn, { backgroundColor: theme.colors.surface2 }]}
          >
            <X size={13} color={theme.colors.text} />
          </Pressable>
        ) : null}
      </View>

      {Platform.OS === 'ios' && iosDate ? (
        <Modal transparent animationType="fade" onRequestClose={() => setIosDate(null)}>
          <View style={styles.overlay}>
            <View style={[styles.card, { backgroundColor: theme.colors.surface, borderColor: theme.colors.border }]}>
              <Text style={[styles.title, { color: theme.colors.text }]}>Select date</Text>
              <DateTimePicker
                value={iosDate}
                mode="date"
                display="spinner"
                onChange={(_e, d) => d && setIosDate(d)}
              />
              <View style={styles.actions}>
                <Button title="Cancel" variant="outline" size="small" fullWidth={false} onPress={() => setIosDate(null)} />
                <Button
                  title="Apply"
                  variant="primary"
                  size="small"
                  fullWidth={false}
                  onPress={() => {
                    onChange(toYmd(iosDate));
                    setIosDate(null);
                  }}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  clearBtn: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 },
  card: { borderRadius: 20, borderWidth: 1, padding: 16, gap: 12 },
  title: { fontFamily: fonts.semibold, fontSize: 16 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
});
