import { useRef, type ComponentRef } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '@/components/ui';
import { textStyle, useTheme } from '@/theme';

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  /** Called once six digits are entered. */
  onComplete?: (value: string) => void;
  error?: string;
  autoFocus?: boolean;
}

/** Six-box code entry backed by one input, so paste and SMS autofill work. */
export function OtpInput({ value, onChange, onComplete, error, autoFocus = true }: OtpInputProps) {
  const { colors, radius } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  return (
    <View style={{ gap: 8 }}>
      <Pressable onPress={() => input.current?.focus()} accessible={false} style={styles.row}>
        {Array.from({ length: 6 }, (_, i) => {
          const active = i === Math.min(value.length, 5);
          return (
            <View
              key={i}
              style={[
                styles.box,
                {
                  borderRadius: radius.md,
                  borderColor: error ? colors.danger : active ? colors.focusRing : colors.borderStrong,
                  borderWidth: active || error ? 2 : 1,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <Text variant="title2">{value[i] ?? ''}</Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={input}
        value={value}
        onChangeText={(t) => {
          const digits = t.replace(/\D/g, '').slice(0, 6);
          onChange(digits);
          if (digits.length === 6) onComplete?.(digits);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="sms-otp"
        autoFocus={autoFocus}
        maxLength={6}
        accessibilityLabel="Verification code"
        accessibilityHint={error}
        style={[styles.hidden, textStyle('body')]}
        caretHidden
      />
      {error ? (
        <Text variant="footnote" color="dangerText" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  box: { flex: 1, aspectRatio: 0.85, maxWidth: 56, alignItems: 'center', justifyContent: 'center' },
  hidden: { position: 'absolute', opacity: 0, height: 1, width: 1 },
});
