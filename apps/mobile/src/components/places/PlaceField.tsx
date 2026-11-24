import type { LabelledPoint } from '@tripmate/types';
import { MapPin } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Text } from '@/components/ui';
import { useTheme } from '@/theme';
import { PlacePicker } from './PlacePicker';

/** A field that opens the place picker. */
export function PlaceField({
  label,
  value,
  onChange,
  placeholder = 'Search a place',
  dot = 'origin',
}: {
  label: string;
  value: LabelledPoint | null;
  onChange: (p: LabelledPoint) => void;
  placeholder?: string;
  dot?: 'origin' | 'destination';
}) {
  const { colors, radius, layout } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text variant="subhead">{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value?.label ?? 'not set'}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => ({
          minHeight: layout.inputHeight,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.borderStrong,
          backgroundColor: pressed ? colors.surfaceMuted : colors.surface,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          paddingHorizontal: 14,
        })}
      >
        {dot === 'origin' ? (
          <View style={{ width: 10, height: 10, borderRadius: 5, borderWidth: 2.5, borderColor: colors.mapRoute }} />
        ) : (
          <MapPin size={16} color={colors.textPrimary} />
        )}
        <Text variant="body" color={value ? 'textPrimary' : 'textTertiary'} numberOfLines={1} style={{ flex: 1 }}>
          {value?.label ?? placeholder}
        </Text>
      </Pressable>
      <PlacePicker
        visible={open}
        title={label}
        onClose={() => setOpen(false)}
        onSelect={(p) => {
          onChange({ label: p.label, lat: p.lat, lng: p.lng });
          setOpen(false);
        }}
      />
    </View>
  );
}
