import type { LucideIcon } from 'lucide-react-native';
import { Pressable, type PressableProps } from 'react-native';
import { elevation, useTheme } from '@/theme';

export interface IconButtonProps extends Omit<PressableProps, 'style' | 'children'> {
  icon: LucideIcon;
  /** Required: icon-only controls must have an accessible name. */
  accessibilityLabel: string;
  variant?: 'surface' | 'ghost' | 'primary';
  size?: number;
}

export function IconButton({
  icon: Icon,
  variant = 'surface',
  size = 44,
  ...rest
}: IconButtonProps) {
  const { colors } = useTheme();
  const fg = variant === 'primary' ? colors.onPrimary : colors.textPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor:
            variant === 'primary'
              ? pressed
                ? colors.primaryPressed
                : colors.primary
              : variant === 'surface'
                ? pressed
                  ? colors.surfaceMuted
                  : colors.surfaceRaised
                : pressed
                  ? colors.surfaceMuted
                  : 'transparent',
        },
        variant === 'surface' && elevation('md'),
      ]}
      {...rest}
    >
      <Icon size={20} color={fg} strokeWidth={2.2} />
    </Pressable>
  );
}
