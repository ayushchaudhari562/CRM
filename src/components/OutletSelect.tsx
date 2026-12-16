import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTheme, fonts } from '../theme';
import { crmService } from '../services';
import { Chip } from './Chip';

interface Props {
  value: string[];
  onChange: (outletIds: string[]) => void;
}

/** Multi-select outlet picker for "Add salesman" (manager). With only one outlet it is picked automatically. */
export function OutletSelect({ value, onChange }: Props) {
  const { theme } = useTheme();
  const { data: outlets = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['outlets'],
    queryFn: crmService.getOutlets,
    staleTime: 10 * 60_000,
  });

  useEffect(() => {
    if (value.length === 0 && outlets.length === 1) onChange([outlets[0]!.id]);
  }, [value.length, outlets, onChange]);

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);

  const label = [styles.label, { color: theme.colors.muted }];
  return (
    <View style={styles.block}>
      <Text style={label}>Outlets (salesman sees items from selected outlets)</Text>
      {isLoading ? (
        <Text style={label}>Loading outlets…</Text>
      ) : isError ? (
        <Pressable onPress={() => refetch()} accessibilityRole="button">
          <Text style={label}>Could not load outlets. Tap to try again.</Text>
        </Pressable>
      ) : (
        <View style={styles.chips}>
          {outlets.map((o) => (
            <Chip key={o.id} label={o.name} selected={value.includes(o.id)} onPress={() => toggle(o.id)} />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8 },
  label: { fontFamily: fonts.regular, fontSize: 13 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
