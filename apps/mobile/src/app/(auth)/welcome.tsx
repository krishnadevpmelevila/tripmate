import { useRouter } from 'expo-router';
import { Repeat, ShieldCheck, Users } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { Logo } from '@/components/brand/Logo';
import { Button, Screen, Text } from '@/components/ui';
import { useTheme } from '@/theme';

const POINTS = [
  { icon: ShieldCheck, title: 'Verified people', body: 'Drivers and vehicles are checked before they can offer rides.' },
  { icon: Repeat, title: 'Both ways, every day', body: 'Plan your morning and evening commute together.' },
  { icon: Users, title: 'Share the cost', body: 'Split running costs with people already going your way.' },
];

/** M-A1 — Welcome. */
export default function WelcomeScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  return (
    <Screen>
      <View style={styles.top}>
        <Logo />
        <View style={styles.hero}>
          <Text variant="display" accessibilityRole="header">
            Your daily commute, shared.
          </Text>
          <Text variant="body" color="textSecondary">
            Find people in Kochi travelling your way, by car or bike.
          </Text>
        </View>
        <View style={styles.points}>
          {POINTS.map(({ icon: Icon, title, body }) => (
            <View key={title} style={styles.point}>
              <View style={[styles.icon, { backgroundColor: colors.surfaceMuted, borderRadius: radius.sm }]}>
                <Icon size={18} color={colors.textPrimary} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="subhead">{title}</Text>
                <Text variant="footnote" color="textSecondary">
                  {body}
                </Text>
              </View>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.bottom}>
        <Button label="Continue with phone number" fullWidth onPress={() => router.push('/phone')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flex: 1, paddingTop: 16, gap: 32 },
  hero: { gap: 10 },
  points: { gap: 16 },
  point: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  icon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  bottom: { paddingBottom: 12, paddingTop: 12 },
});
