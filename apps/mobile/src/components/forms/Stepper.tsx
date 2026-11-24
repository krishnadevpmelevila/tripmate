import { Minus, Plus } from 'lucide-react-native';
import { View } from 'react-native';
import { IconButton, Text } from '@/components/ui';

/** Number input with − / + buttons. */
export function Stepper({ label, value, min, max, step = 1, format, onChange }: { label: string; value: number; min: number; max: number; step?: number; format?: (v: number) => string; onChange: (v: number) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: format ? format(value) : String(value) }}>
      <Text variant="body" style={{ flex: 1 }}>
        {label}
      </Text>
      <IconButton icon={Minus} variant="ghost" size={40} accessibilityLabel={`Decrease ${label}`} disabled={value <= min} onPress={() => onChange(Math.max(min, value - step))} />
      <Text variant="bodyStrong" style={{ minWidth: 64, textAlign: 'center' }}>
        {format ? format(value) : value}
      </Text>
      <IconButton icon={Plus} variant="ghost" size={40} accessibilityLabel={`Increase ${label}`} disabled={value >= max} onPress={() => onChange(Math.min(max, value + step))} />
    </View>
  );
}
