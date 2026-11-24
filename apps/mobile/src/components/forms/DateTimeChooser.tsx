import { ScrollView, View } from 'react-native';
import { Chip, Text } from '@/components/ui';
import { Stepper } from './Stepper';

const fmtTime = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h >= 12 ? 'pm' : 'am'; // matches en-IN times shown elsewhere ("7:45 pm")
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
};

/** Picks a day (today + 6) and a time in 15-minute steps, in device-local time. */
export function DateTimeChooser({ value, onChange, days = 7 }: { value: Date; onChange: (d: Date) => void; days?: number }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const options = Array.from({ length: days }, (_, i) => {
    const d = new Date(today);
    d.setDate(d.getDate() + i);
    return d;
  });
  const minutes = value.getHours() * 60 + value.getMinutes();
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const setDay = (d: Date) => {
    const n = new Date(d);
    n.setHours(value.getHours(), value.getMinutes(), 0, 0);
    onChange(n);
  };
  return (
    <View style={{ gap: 10 }}>
      <Text variant="subhead">When</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {options.map((d, i) => (
          <Chip
            key={d.toISOString()}
            label={i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' })}
            selected={sameDay(d, value)}
            onPress={() => setDay(d)}
          />
        ))}
      </ScrollView>
      <Stepper
        label="Time"
        value={minutes}
        min={0}
        max={23 * 60 + 45}
        step={15}
        format={fmtTime}
        onChange={(m) => {
          const n = new Date(value);
          n.setHours(Math.floor(m / 60), m % 60, 0, 0);
          onChange(n);
        }}
      />
    </View>
  );
}

/** Rounds up to the next quarter hour. */
export function nextQuarterHour(from = new Date(), plusMinutes = 0): Date {
  const d = new Date(from.getTime() + plusMinutes * 60_000);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15);
  return d;
}
