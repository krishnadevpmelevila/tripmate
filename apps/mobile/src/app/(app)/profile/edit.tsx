import { updateMeBody, type UpdateMeBody } from '@tripmate/validation';
import type { Gender, RolePreference } from '@tripmate/types';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { Banner, Button, Chip, Screen, ScreenHeader, SegmentedControl, Text, TextField } from '@/components/ui';
import { useMe, useUpdateMe } from '@/features/me/api';
import { ApiError } from '@/lib/api/client';
import { useTheme } from '@/theme';

const GENDERS: { value: Gender; label: string }[] = [
  { value: 'FEMALE', label: 'Woman' },
  { value: 'MALE', label: 'Man' },
  { value: 'NON_BINARY', label: 'Non-binary' },
  { value: 'UNDISCLOSED', label: 'Prefer not to say' },
];

/** M-P1 — Edit profile. */
export default function EditProfileScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const me = useMe().data!;
  const update = useUpdateMe();
  const [form, setForm] = useState({
    firstName: me.profile?.firstName ?? '',
    lastName: me.profile?.lastName ?? '',
    bio: me.profile?.bio ?? '',
    gender: me.profile?.gender ?? 'UNDISCLOSED',
    sameGenderRidesOnly: me.profile?.sameGenderRidesOnly ?? false,
    rolePreference: me.rolePreference,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const save = () => {
    const body: UpdateMeBody = {
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim() || null,
      bio: form.bio.trim() || null,
      gender: form.gender,
      sameGenderRidesOnly: form.gender !== 'UNDISCLOSED' && form.sameGenderRidesOnly,
      rolePreference: form.rolePreference,
    };
    const parsed = updateMeBody.safeParse(body);
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    update.mutate(parsed.data, { onSuccess: () => router.back() });
  };

  return (
    <Screen scroll>
      <ScreenHeader title="Edit profile" />
      <View style={styles.body}>
        <TextField label="First name" value={form.firstName} onChangeText={(t) => setForm({ ...form, firstName: t })} error={errors['firstName']} />
        <TextField label="Last name (optional)" value={form.lastName} onChangeText={(t) => setForm({ ...form, lastName: t })} error={errors['lastName']} />
        <TextField
          label="About you (optional)"
          value={form.bio}
          onChangeText={(t) => setForm({ ...form, bio: t })}
          multiline
          maxLength={280}
          helper={`${form.bio.length}/280 · e.g. “Developer at Infopark, quiet rides preferred”`}
          error={errors['bio']}
        />
        <View style={{ gap: 8 }}>
          <Text variant="subhead">I mostly want to</Text>
          <SegmentedControl<RolePreference>
            accessibilityLabel="How you use TripMate"
            value={form.rolePreference}
            onChange={(v) => setForm({ ...form, rolePreference: v })}
            options={[
              { value: 'PASSENGER', label: 'Find rides' },
              { value: 'DRIVER', label: 'Offer rides' },
              { value: 'BOTH', label: 'Both' },
            ]}
          />
        </View>
        <View style={{ gap: 8 }}>
          <Text variant="subhead">Gender</Text>
          <View style={styles.chips}>
            {GENDERS.map((g) => (
              <Chip key={g.value} label={g.label} selected={form.gender === g.value} onPress={() => setForm({ ...form, gender: g.value })} />
            ))}
          </View>
        </View>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text variant="body">Same-gender rides only</Text>
            <Text variant="footnote" color="textSecondary">
              {form.gender === 'UNDISCLOSED' ? 'Choose a gender above to use this.' : 'Only match with people of the same gender.'}
            </Text>
          </View>
          <Switch
            accessibilityLabel="Same-gender rides only"
            value={form.gender !== 'UNDISCLOSED' && form.sameGenderRidesOnly}
            disabled={form.gender === 'UNDISCLOSED'}
            onValueChange={(v) => setForm({ ...form, sameGenderRidesOnly: v })}
            trackColor={{ true: colors.primary, false: colors.borderStrong }}
          />
        </View>
        {update.error ? <Banner tone="danger" title={update.error instanceof ApiError ? update.error.message : 'Couldn’t save'} /> : null}
        <Button label="Save" fullWidth loading={update.isPending} onPress={save} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: 16, paddingTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
