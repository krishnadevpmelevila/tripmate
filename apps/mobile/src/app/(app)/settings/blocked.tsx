import { Ban } from 'lucide-react-native';
import { View } from 'react-native';
import { Avatar, Button, Card, Divider, EmptyState, ErrorState, ListRow, Screen, ScreenHeader, Skeleton, Text } from '@/components/ui';
import { useBlocks, useUnblock } from '@/features/me/api';

/** Blocked members (part of M-P12). */
export default function BlockedScreen() {
  const blocks = useBlocks();
  const unblock = useUnblock();
  return (
    <Screen scroll>
      <ScreenHeader title="Blocked members" />
      <Text variant="callout" color="textSecondary" style={{ marginBottom: 16 }}>
        You and people you block won’t be matched, see each other in groups, or be able to message.
      </Text>
      {blocks.isPending ? (
        <Skeleton height={60} />
      ) : blocks.isError ? (
        <ErrorState title="Couldn’t load blocked members" message={blocks.error.message} action={{ label: 'Try again', onPress: () => void blocks.refetch() }} />
      ) : blocks.data.length === 0 ? (
        <Card padding={0}>
          <EmptyState icon={Ban} title="No one is blocked" message="You can block a member from their profile or a trip." />
        </Card>
      ) : (
        <Card padding={0}>
          {blocks.data.map((b, i) => (
            <View key={b.userId}>
              {i > 0 ? <Divider inset={72} /> : null}
              <ListRow
                leading={<Avatar name={b.firstName} size={40} />}
                title={b.firstName}
                subtitle={`Blocked ${new Date(b.blockedAt).toLocaleDateString('en-IN')}`}
                trailing={<Button label="Unblock" size="sm" variant="secondary" onPress={() => unblock.mutate(b.userId)} />}
              />
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}
