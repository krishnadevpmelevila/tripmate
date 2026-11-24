import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton } from './IconButton';
import { Text } from './Text';

/** Back button + title for pushed screens. */
export function ScreenHeader({ title, trailing }: { title: string; trailing?: ReactNode }) {
  const router = useRouter();
  return (
    <View style={styles.row}>
      <IconButton
        icon={ArrowLeft}
        accessibilityLabel="Back"
        variant="ghost"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <Text variant="title3" accessibilityRole="header" style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -10, paddingVertical: 6 },
  title: { flex: 1 },
});
