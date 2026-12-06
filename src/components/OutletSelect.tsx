import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTheme, fonts } from '../theme';
import { crmService } from '../services';
import { Chip } from './Chip';

interface Props {
  value: string | null;
  onChange: (outletId: string) => void;
}

/** Outlet picker for "Add salesman" (manager). With only one outlet it is picked automatically. */
export function OutletSelect({ value, onChange }: Props) {
  const { theme } = useTheme();
  const { data: outlets = [], isLoading, isError, refetch } = useQuery({
    queryKey: ['outlets'],
    queryFn: crmService.getOutlets,
    staleTime: 10 * 60_000,
  });

  useEffect(() => {
    if (!value && outlets.length === 1) onChange(outlets[0]!.id);
  }, [value, outlets, onChange]);

  const label = [styles.label, { color: theme.colors.muted }];
  return (
    <View style={styles.block}>
      <Text style={label}>Outlet (salesman sees only this outlet&apos;s items)</Text>
      {isLoading ? (
        <Text style={label}>Loading outlets…</Text>
      ) : isError ? (
        <Pressable onPress={() => refetch()} accessibilityRole="button">
          <Text style={label}>Could not load outlets. Tap to try again.</Text>
        </Pressable>
      ) : (
        <View style={styles.chips}>
          {outlets.map((o) => (
            <Chip key={o.id} label={o.name} selected={value === o.id} onPress={() => onChange(o.id)} />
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
