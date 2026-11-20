import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { elevation, useTheme } from '@/theme';
import { Button } from './Button';
import { Text } from './Text';

export interface DialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Confirmation dialog for consequential actions (cancel a trip, leave a group, delete account). */
export function Dialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: DialogProps) {
  const { colors, radius } = useTheme();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View style={styles.root}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}
          onPress={onCancel}
          accessibilityLabel="Dismiss"
        />
        <View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[
            styles.card,
            elevation('lg'),
            { backgroundColor: colors.surfaceRaised, borderRadius: radius.lg },
          ]}
        >
          <Text variant="title3">{title}</Text>
          <Text variant="callout" color="textSecondary">
            {message}
          </Text>
          <View style={styles.actions}>
            <Button
              label={cancelLabel}
              variant="ghost"
              size="md"
              onPress={onCancel}
              disabled={loading}
            />
            <Button
              label={confirmLabel}
              variant={destructive ? 'danger' : 'primary'}
              size="md"
              onPress={onConfirm}
              loading={loading}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center', padding: 24 },
  card: { padding: 20, gap: 10, maxWidth: 420, width: '100%', alignSelf: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
});
