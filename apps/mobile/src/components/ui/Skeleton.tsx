import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, type DimensionValue } from 'react-native';
import { useTheme } from '@/theme';

/** Loading placeholder with a gentle pulse; static when the user prefers reduced motion. */
export function Skeleton({
  width = '100%',
  height = 16,
  radius = 6,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
}) {
  const { colors } = useTheme();
  // Lazy state initialiser: stable across renders, and supported on web (useAnimatedValue is not).
  const [opacity] = useState(() => new Animated.Value(1));

  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || cancelled) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [opacity]);

  return (
    <Animated.View
      aria-hidden
      style={{ width, height, borderRadius: radius, backgroundColor: colors.surfaceMuted, opacity }}
    />
  );
}
