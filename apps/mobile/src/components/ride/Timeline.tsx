import { Footprints } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Text } from '@/components/ui';
import { fmtTime } from '@/features/mobility/format';
import { useTheme } from '@/theme';

export interface TimelineStop {
  time: string;
  title: string;
  detail?: string;
  walk?: string;
}

/** Pickup → drop-off with times and walking legs. */
export function Timeline({ stops }: { stops: TimelineStop[] }) {
  const { colors } = useTheme();
  return (
    <View>
      {stops.map((s, i) => {
        const last = i === stops.length - 1;
        return (
          <View key={i} style={styles.row}>
            <Text variant="subhead" style={styles.time}>
              {fmtTime(s.time)}
            </Text>
            <View style={styles.rail}>
              <View style={[styles.dot, { borderColor: colors.mapRoute, backgroundColor: last ? colors.mapRoute : colors.surface }]} />
              {!last ? <View style={[styles.line, { backgroundColor: colors.borderStrong }]} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2, paddingBottom: last ? 0 : 16 }}>
              <Text variant="subhead">{s.title}</Text>
              {s.detail ? (
                <Text variant="footnote" color="textSecondary">
                  {s.detail}
                </Text>
              ) : null}
              {s.walk ? (
                <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
                  <Footprints size={13} color={colors.textSecondary} />
                  <Text variant="footnote" color="textSecondary">
                    {s.walk}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  time: { width: 64 },
  rail: { alignItems: 'center', width: 14 },
  dot: { width: 13, height: 13, borderRadius: 7, borderWidth: 3, marginTop: 3 },
  line: { width: 2, flex: 1, marginTop: 2 },
});
