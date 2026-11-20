import { CloudOff, Inbox, type LucideIcon } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';
import { Button } from './Button';
import { Text } from './Text';

interface StateViewProps {
  title: string;
  message?: string;
  icon?: LucideIcon;
  /** Only rendered when provided — no dead buttons. */
  action?: { label: string; onPress: () => void };
}

function StateView({
  title,
  message,
  icon: Icon = Inbox,
  action,
  tone,
}: StateViewProps & { tone: 'empty' | 'error' }) {
  const { colors, radius } = useTheme();
  return (
    <View style={styles.wrap} accessibilityRole={tone === 'error' ? 'alert' : undefined}>
      <View
        style={[
          styles.icon,
          {
            borderRadius: radius.lg,
            backgroundColor: tone === 'error' ? colors.dangerSubtle : colors.surfaceMuted,
          },
        ]}
      >
        <Icon size={26} color={tone === 'error' ? colors.dangerText : colors.textSecondary} />
      </View>
      <Text variant="title3" align="center">
        {title}
      </Text>
      {message ? (
        <Text variant="callout" color="textSecondary" align="center">
          {message}
        </Text>
      ) : null}
      {action ? (
        <View style={styles.action}>
          <Button label={action.label} onPress={action.onPress} variant="secondary" size="md" />
        </View>
      ) : null}
    </View>
  );
}

export function EmptyState(props: StateViewProps) {
  return <StateView {...props} tone="empty" />;
}

export function ErrorState({ icon = CloudOff, ...props }: StateViewProps) {
  return <StateView {...props} icon={icon} tone="error" />;
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 10, paddingVertical: 32, paddingHorizontal: 24 },
  action: { marginTop: 6 },
  icon: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
});
