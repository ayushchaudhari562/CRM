import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MapPin } from 'lucide-react-native';
import { useTheme, fonts } from '../theme';
import { Field } from './Field';
import { MAP_KEY } from '../utils/maps';

interface Props {
  label: string;
  placeholder?: string;
  value: string;
  onChangeText: (text: string) => void;
}

async function fetchPlaceSuggestions(query: string, signal: AbortSignal): Promise<string[]> {
  if (MAP_KEY) {
    try {
      const url = `https://api.olamaps.io/places/v1/autocomplete?input=${encodeURIComponent(query)}&api_key=${encodeURIComponent(MAP_KEY)}`;
      const res = await fetch(url, { signal });
      if (res.ok) {
        const json = (await res.json()) as { predictions?: { description?: string }[] };
        const list = (json.predictions ?? []).map((p) => p.description?.trim()).filter((s): s is string => !!s);
        if (list.length) return list.slice(0, 5);
      }
    } catch {
      // Fall through to Nominatim
    }
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      signal,
      headers: { 'User-Agent': 'JTA-CRM/1.0' },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { display_name?: string }[];
    return json.map((r) => r.display_name?.trim()).filter((s): s is string => !!s).slice(0, 5);
  } catch {
    return [];
  }
}

/** Text input with live place autocomplete dropdown (Ola Maps with OSM fallback). */
export function LocationAutocompleteField({ label, placeholder, value, onChangeText }: Props) {
  const { theme } = useTheme();
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const skipNextFetch = useRef(false);

  useEffect(() => {
    const q = value.trim();
    if (skipNextFetch.current) {
      skipNextFetch.current = false;
      return;
    }
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const results = await fetchPlaceSuggestions(q, controller.signal);
      if (!controller.signal.aborted) setSuggestions(results);
    }, 350);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [value]);

  const handleSelect = (place: string) => {
    skipNextFetch.current = true;
    setSuggestions([]);
    onChangeText(place);
  };

  return (
    <View style={styles.wrap}>
      <Field
        label={label}
        placeholder={placeholder}
        value={value}
        onChangeText={onChangeText}
        autoCorrect={false}
      />
      {suggestions.length > 0 ? (
        <View
          style={[
            styles.dropdown,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
          ]}
        >
          {suggestions.map((place, idx) => (
            <Pressable
              key={`${place}-${idx}`}
              onPress={() => handleSelect(place)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.item,
                idx > 0 && { borderTopWidth: 1, borderTopColor: theme.colors.border },
                pressed && { backgroundColor: theme.colors.surface2 },
              ]}
            >
              <MapPin size={14} color={theme.colors.accent} />
              <Text style={[styles.itemText, { color: theme.colors.text }]} numberOfLines={2}>
                {place}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  dropdown: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  itemText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
  },
});
