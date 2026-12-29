import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { colors, fontSizes, fonts, spacing, touchTargets } from '../../theme/tokens';
import { AppText } from './AppText';

export interface AppInputProps extends TextInputProps {
  readonly label: string;
  readonly error?: string;
  readonly helperText?: string;
}

export function AppInput({
  accessibilityLabel,
  error,
  helperText,
  label,
  style,
  ...props
}: AppInputProps) {
  const describedBy = error ?? helperText;

  return (
    <View style={styles.container}>
      <AppText nativeID={`${props.nativeID ?? 'app-input'}-label`} style={styles.label}>
        {label}
      </AppText>
      <TextInput
        {...props}
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityHint={props.accessibilityHint ?? describedBy}
        accessibilityState={{ disabled: props.editable === false }}
        style={[styles.input, error && styles.inputError, style]}
      />
      {describedBy ? (
        <AppText
          accessibilityLiveRegion={error ? 'polite' : 'none'}
          style={[styles.supportingText, error && styles.errorText]}
        >
          {describedBy}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  label: {
    fontFamily: fonts.heading,
    fontSize: fontSizes.body,
    fontWeight: '700',
  },
  input: {
    minHeight: touchTargets.general,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.body,
    fontSize: fontSizes.body,
  },
  inputError: {
    borderColor: colors.danger,
  },
  supportingText: {
    color: colors.textMuted,
  },
  errorText: {
    color: colors.danger,
  },
});
