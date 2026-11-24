import { useRouter } from 'expo-router';
import { Ban, LogOut, Mail, MonitorSmartphone, Phone, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import { Card, Dialog, Divider, ListRow, Screen, ScreenHeader, Text } from '@/components/ui';
import { signOut } from '@/features/auth/api';
import { useMe } from '@/features/me/api';

/** M-P9 — Settings. */
export default function SettingsScreen() {
  const router = useRouter();
  const me = useMe().data;
  const [confirm, setConfirm] = useState<'one' | 'all' | null>(null);
  const [busy, setBusy] = useState(false);

  const doSignOut = async (everywhere: boolean) => {
    setBusy(true);
    try {
      await signOut(everywhere);
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  };

  return (
    <Screen scroll>
      <ScreenHeader title="Settings" />
      <Text variant="overline" color="textSecondary" style={{ marginTop: 8, marginBottom: 10 }}>
        Account
      </Text>
      <Card padding={0}>
        <ListRow icon={Phone} title="Phone" subtitle={me?.phone} />
        <Divider inset={64} />
        <ListRow
          icon={Mail}
          title="Email"
          subtitle={me?.email ? `${me.email}${me.emailVerified ? '' : ' (not verified)'}` : 'Add an email for account recovery'}
          onPress={() => router.push('/settings/email')}
        />
      </Card>

      <Text variant="overline" color="textSecondary" style={{ marginTop: 24, marginBottom: 10 }}>
        Privacy & security
      </Text>
      <Card padding={0}>
        <ListRow icon={MonitorSmartphone} title="Devices" subtitle="Where you’re signed in" onPress={() => router.push('/settings/sessions')} />
        <Divider inset={64} />
        <ListRow icon={Ban} title="Blocked members" onPress={() => router.push('/settings/blocked')} />
      </Card>

      <View style={{ marginTop: 24 }}>
        <Card padding={0}>
          <ListRow icon={LogOut} title="Sign out" onPress={() => setConfirm('one')} />
          <Divider inset={64} />
          <ListRow icon={LogOut} title="Sign out of all devices" onPress={() => setConfirm('all')} />
          <Divider inset={64} />
          <ListRow icon={Trash2} title="Delete account" destructive onPress={() => router.push('/settings/delete-account')} />
        </Card>
      </View>

      <Dialog
        visible={confirm !== null}
        title={confirm === 'all' ? 'Sign out everywhere?' : 'Sign out?'}
        message={confirm === 'all' ? 'You’ll be signed out on every device, including this one.' : 'You can sign back in with your phone number.'}
        confirmLabel="Sign out"
        loading={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void doSignOut(confirm === 'all')}
      />
    </Screen>
  );
}
