import type { EmergencyContact } from '@tripmate/types';
import { emergencyContactBody, normaliseIndianPhone } from '@tripmate/validation';
import { HeartHandshake, Plus, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { StepUpSheet } from '@/components/auth/StepUpSheet';
import { Banner, Button, Card, Divider, EmptyState, ErrorState, IconButton, ListRow, Screen, ScreenHeader, Sheet, Skeleton, Text, TextField } from '@/components/ui';
import { useEmergencyContacts, useRemoveEmergencyContact, useSaveEmergencyContact } from '@/features/me/api';
import { ApiError } from '@/lib/api/client';

const MAX = 3;

/** M-P3 — Emergency contacts. Adding one needs a quick phone re-check: they receive live location during SOS. */
export default function EmergencyContactsScreen() {
  const contacts = useEmergencyContacts();
  const save = useSaveEmergencyContact();
  const remove = useRemoveEmergencyContact();
  const [editing, setEditing] = useState(false);
  const [stepUp, setStepUp] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', relationship: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const submit = () => {
    const parsed = emergencyContactBody.safeParse({
      name: form.name,
      phone: normaliseIndianPhone(form.phone),
      relationship: form.relationship.trim() || null,
    });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    save.mutate(
      { body: parsed.data },
      {
        onSuccess: () => {
          setEditing(false);
          setForm({ name: '', phone: '', relationship: '' });
        },
        onError: (err) => {
          // iOS can't show two modals at once: close the form while the code sheet is up.
          if (err instanceof ApiError && err.code === 'STEP_UP_REQUIRED') {
            setEditing(false);
            setStepUp(true);
          } else {
            setEditing(true);
          }
        },
      },
    );
  };

  const saveError = save.error instanceof ApiError && save.error.code !== 'STEP_UP_REQUIRED' ? save.error.message : undefined;

  const row = (c: EmergencyContact) => (
    <ListRow
      key={c.id}
      icon={HeartHandshake}
      title={c.name}
      subtitle={[c.relationship, c.phone].filter(Boolean).join(' · ')}
      trailing={<IconButton icon={Trash2} variant="ghost" size={40} accessibilityLabel={`Remove ${c.name}`} onPress={() => remove.mutate(c.id)} />}
    />
  );

  return (
    <Screen scroll>
      <ScreenHeader title="Emergency contacts" />
      <Text variant="callout" color="textSecondary" style={{ marginBottom: 16 }}>
        If you use SOS during a trip, we’ll offer to send these people your live trip link. They aren’t told about anything else.
      </Text>
      {contacts.isPending ? (
        <Skeleton height={60} />
      ) : contacts.isError ? (
        <ErrorState title="Couldn’t load contacts" message={contacts.error.message} action={{ label: 'Try again', onPress: () => void contacts.refetch() }} />
      ) : contacts.data.length === 0 ? (
        <Card padding={0}>
          <EmptyState icon={HeartHandshake} title="No emergency contacts" message="Add someone you trust, like a family member or close friend." />
        </Card>
      ) : (
        <Card padding={0}>
          {contacts.data.map((c, i) => (
            <View key={c.id}>
              {i > 0 ? <Divider inset={64} /> : null}
              {row(c)}
            </View>
          ))}
        </Card>
      )}
      {contacts.data && contacts.data.length < MAX ? (
        <View style={{ marginTop: 16 }}>
          <Button label="Add a contact" icon={Plus} variant="secondary" fullWidth onPress={() => setEditing(true)} />
        </View>
      ) : null}

      <Sheet visible={editing} onClose={() => setEditing(false)} title="Add emergency contact">
        <View style={{ gap: 14 }}>
          <TextField label="Name" value={form.name} onChangeText={(t) => setForm({ ...form, name: t })} error={errors['name']} autoFocus />
          <TextField label="Mobile number" prefix="+91" keyboardType="phone-pad" value={form.phone} onChangeText={(t) => setForm({ ...form, phone: t })} error={errors['phone']} />
          <TextField label="Relationship (optional)" placeholder="Mother, friend…" value={form.relationship} onChangeText={(t) => setForm({ ...form, relationship: t })} />
          {saveError ? <Banner tone="danger" title={saveError} /> : null}
          <Button label="Save contact" fullWidth loading={save.isPending} onPress={submit} />
        </View>
      </Sheet>

      <StepUpSheet
        visible={stepUp}
        reason="Emergency contacts can receive your location."
        onClose={() => setStepUp(false)}
        onVerified={() => {
          setStepUp(false);
          submit();
        }}
      />
    </Screen>
  );
}
