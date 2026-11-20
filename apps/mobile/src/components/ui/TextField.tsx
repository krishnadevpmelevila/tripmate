import type { LucideIcon } from 'lucide-react-native';
import { useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { textStyle, useTheme } from '@/theme';
import { Text } from './Text';

export interface TextFieldProps extends TextInputProps {
  label: string;
  helper?: string;
  error?: string;
  icon?: LucideIcon;
  /** Fixed text before the input, e.g. "+91". */
  prefix?: string;
  trailing?: ReactNode;
  ref?: Ref<ComponentRef<typeof TextInput>>;
}

export function TextField({
  label,
  helper,
  error,
  icon: Icon,
  prefix,
  trailing,
  editable = true,
  onFocus,
  onBlur,
  style,
  ref,
  ...rest
}: TextFieldProps) {
  const { colors, radius, layout } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.focusRing : colors.borderStrong;

  return (
    <View style={styles.wrap}>
      <Text variant="subhead" color="textPrimary">
        {label}
      </Text>
      <View
        style={[
          styles.field,
          {
            minHeight: layout.inputHeight,
            borderRadius: radius.md,
            borderColor,
            borderWidth: focused || error ? 2 : 1,
            paddingHorizontal: focused || error ? 13 : 14,
            backgroundColor: editable ? colors.surface : colors.surfaceMuted,
          },
        ]}
      >
        {Icon ? <Icon size={18} color={colors.textSecondary} /> : null}
        {prefix ? (
          <Text variant="body" color="textSecondary">
            {prefix}
          </Text>
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? helper}
          editable={editable}
          placeholderTextColor={colors.textTertiary}
          selectionColor={colors.accentText}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, textStyle('body'), { color: colors.textPrimary }, style]}
          {...rest}
        />
        {trailing}
      </View>
      {error ? (
        <Text variant="footnote" color="dangerText" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="footnote" color="textSecondary">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, paddingVertical: 12, outlineWidth: 0 },
});
