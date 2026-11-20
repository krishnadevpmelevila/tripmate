import { BadgeCheck } from 'lucide-react-native';
import { Image, StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

export interface AvatarProps {
  name: string;
  uri?: string;
  size?: number;
  verified?: boolean;
}

export function Avatar({ name, uri, size = 44, verified = false }: AvatarProps) {
  const { colors } = useTheme();
  const initials = name
    .replace(/^DEV\s+/, '')
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <View
      accessible
      accessibilityLabel={verified ? `${name}, verified` : name}
      style={{ width: size, height: size }}
    >
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
      ) : (
        <View
          style={[
            styles.fallback,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: colors.surfaceMuted,
              borderWidth: 1,
              borderColor: colors.border,
            },
          ]}
        >
          <Text variant={size >= 56 ? 'title3' : 'subhead'} color="textPrimary">
            {initials}
          </Text>
        </View>
      )}
      {verified ? (
        <View style={[styles.badge, { backgroundColor: colors.surface, borderRadius: 10 }]}>
          <BadgeCheck size={size >= 56 ? 18 : 14} color={colors.success} strokeWidth={2.4} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', right: -2, bottom: -2, padding: 1 },
});
