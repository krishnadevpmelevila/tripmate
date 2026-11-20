import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';

export interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  edges?: Edge[];
  background?: 'background' | 'surfaceMuted';
}

export function Screen({
  children,
  scroll = false,
  padded = true,
  edges = ['top', 'bottom'],
  background = 'background',
}: ScreenProps) {
  const { colors, layout } = useTheme();
  const pad = padded ? { paddingHorizontal: layout.screenGutter } : null;
  return (
    <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: colors[background] }]}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={[pad, styles.scroll]}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.flex, pad]}>{children}</View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: 32 },
});
