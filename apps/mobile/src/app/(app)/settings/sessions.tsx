import { Laptop, Smartphone } from 'lucide-react-native';
import { View } from 'react-native';
import { Button, Card, Divider, ErrorState, ListRow, Screen, ScreenHeader, Skeleton, StatusBadge, Text } from '@/components/ui';
import { useRevokeSession, useSessions } from '@/features/me/api';

const when = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** M-P11 — Devices & sessions. */
export default function SessionsScreen() {
  const sessions = useSessions();
  const revoke = useRevokeSession();
  return (
    <Screen scroll>
      <ScreenHeader title="Devices" />
      <Text variant="callout" color="textSecondary" style={{ marginBottom: 16 }}>
        Sign out any device you don’t recognise. It will need a new code to get back in.
      </Text>
      {sessions.isPending ? (
        <Skeleton height={64} />
      ) : sessions.isError ? (
        <ErrorState title="Couldn’t load devices" message={sessions.error.message} action={{ label: 'Try again', onPress: () => void sessions.refetch() }} />
      ) : (
        <Card padding={0}>
          {sessions.data.map((s, i) => (
            <View key={s.id}>
              {i > 0 ? <Divider inset={64} /> : null}
              <ListRow
                icon={s.platform === 'WEB' ? Laptop : Smartphone}
                title={s.deviceName ?? (s.platform === 'IOS' ? 'iPhone' : s.platform === 'ANDROID' ? 'Android phone' : 'Device')}
                subtitle={`Last active ${when(s.lastUsedAt)} · Signed in ${when(s.createdAt)}`}
                trailing={
                  s.current ? (
                    <StatusBadge label="This device" tone="brand" />
                  ) : (
                    <Button label="Sign out" size="sm" variant="secondary" loading={revoke.isPending && revoke.variables === s.id} onPress={() => revoke.mutate(s.id)} />
                  )
                }
              />
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
