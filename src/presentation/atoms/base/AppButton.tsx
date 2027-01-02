import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type PressableProps,
  type ViewStyle,
} from 'react-native';
import { colors, fonts, spacing, touchTargets } from '../../theme/tokens';
import { AppText } from './AppText';

export type AppButtonVariant = 'primary' | 'secondary' | 'danger';

export interface AppButtonProps extends Omit<PressableProps, 'children'> {
  readonly children: ReactNode;
  readonly variant?: AppButtonVariant;
  readonly seniorFriendly?: boolean;
  readonly loading?: boolean;
}

const variantStyles: Record<AppButtonVariant, ViewStyle> = {
  primary: { backgroundColor: colors.primary, borderColor: colors.primary },
  secondary: { backgroundColor: colors.surface, borderColor: colors.primary },
  danger: { backgroundColor: colors.danger, borderColor: colors.danger },
};

export function AppButton({
  accessibilityRole,
  accessibilityState,
  children,
  disabled = false,
  loading = false,
  seniorFriendly = false,
  style,
  variant = 'primary',
  ...props
}: AppButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <Pressable
      {...props}
      accessibilityRole={accessibilityRole ?? 'button'}
      accessibilityState={{
        ...accessibilityState,
        disabled: isDisabled,
        busy: loading,
      }}
      disabled={isDisabled}
      style={(state) => [
        styles.button,
        variantStyles[variant],
        seniorFriendly && styles.seniorButton,
        isDisabled && styles.disabled,
        state.pressed && !isDisabled && styles.pressed,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={variant === 'secondary' ? colors.primary : colors.surface} />
      ) : (
        <AppText
          style={[
            styles.label,
            variant === 'secondary' ? styles.secondaryLabel : styles.filledLabel,
          ]}
        >
          {children}
        </AppText>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: touchTargets.general,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderRadius: 12,
  },
  seniorButton: {
    minHeight: touchTargets.senior,
  },
  label: {
    fontFamily: fonts.heading,
    fontSize: 16,
    fontWeight: '700',
  },
  filledLabel: {
    color: colors.surface,
  },
  secondaryLabel: {
    color: colors.primary,
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.82,
  },
});
