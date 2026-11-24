import type { RolePreference } from '@tripmate/types';
import { useRouter } from 'expo-router';
import { ArrowLeft, Car, Repeat, Search, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';
import { Banner, Button, IconButton, Screen, Text } from '@/components/ui';
import { useUpdateMe } from '@/features/me/api';
import { ApiError } from '@/lib/api/client';
import { useOnboarding } from '@/lib/store/onboarding';
import { useTheme } from '@/theme';

const OPTIONS: { value: RolePreference; icon: LucideIcon; title: string; body: string }[] = [
  { value: 'PASSENGER', icon: Search, title: 'Find rides', body: 'Ride with people going your way and share the cost.' },
  { value: 'DRIVER', icon: Car, title: 'Offer rides', body: 'Fill empty seats on trips you already make.' },
  { value: 'BOTH', icon: Repeat, title: 'Both', body: 'Drive some days, ride on others.' },
];

/** M-A5 — How will you use TripMate? Submits the whole profile. */
export default function RoleScreen() {
  const router = useRouter();
  const { colors, radius } = useTheme();
  const draft = useOnboarding();
  const update = useUpdateMe();

  const finish = () =>
    update.mutate({
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim() || null,
      gender: draft.gender,
      homeCitySlug: draft.homeCitySlug ?? undefined,
      rolePreference: draft.rolePreference,
    });
  // On success the session gains a profile and navigation moves to the app automatically.

  return (
    <Screen>
      <IconButton icon={ArrowLeft} accessibilityLabel="Back" variant="ghost" onPress={() => router.back()} />
      <View style={styles.body}>
        <Text variant="overline" color="textSecondary">
          Step 2 of 2
        </Text>
        <Text variant="title1" accessibilityRole="header">
          How will you use TripMate?
        </Text>
        <Text variant="body" color="textSecondary">
          You can switch any time — it’s one account either way.
        </Text>
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          {OPTIONS.map(({ value, icon: Icon, title, body }) => {
            const selected = draft.rolePreference === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => draft.set({ rolePreference: value })}
                style={[
                  styles.option,
                  {
                    borderRadius: radius.md,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth: selected ? 2 : 1,
                    padding: selected ? 15 : 16,
                    backgroundColor: colors.surface,
                  },
                ]}
              >
                <View style={[styles.icon, { backgroundColor: selected ? colors.accentSubtle : colors.surfaceMuted, borderRadius: radius.sm }]}>
                  <Icon size={20} color={colors.textPrimary} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text variant="bodyStrong">{title}</Text>
                  <Text variant="footnote" color="textSecondary">
                    {body}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        {draft.rolePreference !== 'PASSENGER' ? (
          <Banner tone="info" title="Drivers are verified" message="Before offering rides you’ll add your vehicle and documents. We’ll guide you." />
        ) : null}
        {update.error ? <Banner tone="danger" title={update.error instanceof ApiError ? update.error.message : 'Couldn’t save your profile'} /> : null}
      </View>
      <View style={styles.footer}>
        <Button label="Finish" fullWidth loading={update.isPending} onPress={finish} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, gap: 14, paddingTop: 8 },
  option: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingBottom: 12 },
});
