import { updateMeBody } from '@tripmate/validation';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { Banner, Button, Chip, ErrorState, Screen, Skeleton, Text, TextField } from '@/components/ui';
import { useCities } from '@/features/system/api';
import { useOnboarding } from '@/lib/store/onboarding';

const GENDERS = [
  { value: 'FEMALE', label: 'Woman' },
  { value: 'MALE', label: 'Man' },
  { value: 'NON_BINARY', label: 'Non-binary' },
  { value: 'UNDISCLOSED', label: 'Prefer not to say' },
] as const;

/** M-A4 — Profile setup: name, optional gender, and city. */
export default function ProfileSetupScreen() {
  const router = useRouter();
  const draft = useOnboarding();
  const cities = useCities();
  const [errors, setErrors] = useState<{ firstName?: string; lastName?: string }>({});

  // With a single live city there is nothing to choose.
  useEffect(() => {
    if (!draft.homeCitySlug && cities.data?.length === 1) draft.set({ homeCitySlug: cities.data[0]!.slug });
  }, [cities.data, draft]);

  const next = () => {
    const parsed = updateMeBody.safeParse({ firstName: draft.firstName, lastName: draft.lastName.trim() || null });
    if (!parsed.success) {
      const issues = Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]));
      setErrors({ firstName: issues['firstName'], lastName: issues['lastName'] });
      return;
    }
    router.push('/onboarding/role');
  };

  return (
    <Screen scroll>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.body}>
        <Text variant="overline" color="textSecondary">
          Step 1 of 2
        </Text>
        <Text variant="title1" accessibilityRole="header">
          Tell us about you
        </Text>
        <Text variant="body" color="textSecondary">
          Other members see your first name and initial, never your phone number.
        </Text>
        <TextField
          label="First name"
          value={draft.firstName}
          onChangeText={(t) => {
            draft.set({ firstName: t });
            setErrors({});
          }}
          autoComplete="given-name"
          textContentType="givenName"
          autoFocus
          error={errors.firstName}
        />
        <TextField
          label="Last name (optional)"
          value={draft.lastName}
          onChangeText={(t) => draft.set({ lastName: t })}
          autoComplete="family-name"
          textContentType="familyName"
          error={errors.lastName}
        />
        <View style={{ gap: 8 }}>
          <Text variant="subhead">Gender (optional)</Text>
          <Text variant="footnote" color="textSecondary">
            Used only for same-gender ride preferences.
          </Text>
          <View style={styles.chips}>
            {GENDERS.map((g) => (
              <Chip key={g.value} label={g.label} selected={draft.gender === g.value} onPress={() => draft.set({ gender: g.value })} />
            ))}
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="subhead">City</Text>
          {cities.isPending ? (
            <Skeleton height={34} width={120} radius={17} />
          ) : cities.isError ? (
            <ErrorState title="Couldn’t load cities" message={cities.error.message} action={{ label: 'Try again', onPress: () => void cities.refetch() }} />
          ) : cities.data.length === 0 ? (
            <Banner tone="warning" title="TripMate isn’t available in any city yet" />
          ) : (
            <View style={styles.chips}>
              {cities.data.map((c) => (
                <Chip key={c.slug} label={c.name} selected={draft.homeCitySlug === c.slug} onPress={() => draft.set({ homeCitySlug: c.slug })} />
              ))}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
      <View style={styles.footer}>
        <Button label="Continue" fullWidth disabled={!draft.firstName.trim() || !draft.homeCitySlug} onPress={next} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingTop: 24 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  footer: { paddingTop: 28 },
});
