import { type ComponentRef, forwardRef, useState } from 'react';
import { StyleSheet, TextInput, type TextInputProps } from 'react-native';
import { colors, fontSizes, fonts, touchTargets } from '../../theme/tokens';

export type OtpDigitBoxRef = ComponentRef<typeof TextInput>;
export type OtpDigitBoxStatus = 'default' | 'verified' | 'error';

export interface OtpDigitBoxProps
  extends Omit<
    TextInputProps,
    'value' | 'onChangeText' | 'keyboardType' | 'maxLength' | 'onKeyPress'
  > {
  readonly index: number;
  readonly totalDigits?: number;
  readonly value: string;
  readonly status?: OtpDigitBoxStatus;
  readonly seniorFriendly?: boolean;
  readonly onChangeDigit: (index: number, rawValue: string) => void;
  readonly onBackspaceEmpty?: (index: number) => void;
}

export const OtpDigitBox = forwardRef<OtpDigitBoxRef, OtpDigitBoxProps>(
  function OtpDigitBox(
    {
      accessibilityLabel,
      editable = true,
      index,
      onBackspaceEmpty,
      onBlur,
      onChangeDigit,
      onFocus,
      seniorFriendly = false,
      status = 'default',
      style,
      totalDigits = 4,
      value,
      ...props
    },
    ref,
  ) {
    const [focused, setFocused] = useState(false);

    return (
      <TextInput
        {...props}
        ref={ref}
        accessibilityLabel={
          accessibilityLabel ?? `Dígito ${index + 1} de ${totalDigits} del código SMS`
        }
        accessibilityState={{ disabled: !editable }}
        autoComplete="sms-otp"
        editable={editable}
        keyboardType="number-pad"
        maxLength={totalDigits}
        onBlur={(event) => {
          setFocused(false);
          onBlur?.(event);
        }}
        onChangeText={(raw) => onChangeDigit(index, raw)}
        onFocus={(event) => {
          setFocused(true);
          onFocus?.(event);
        }}
        onKeyPress={(event) => {
          if (event.nativeEvent.key === 'Backspace' && !value) {
            onBackspaceEmpty?.(index);
          }
        }}
        selectTextOnFocus
        style={[
          styles.box,
          seniorFriendly && styles.seniorBox,
          focused && styles.focusedBox,
          status === 'verified' && styles.verifiedBox,
          status === 'error' && styles.errorBox,
          !editable && styles.disabledBox,
          style,
        ]}
        textContentType="oneTimeCode"
        value={value}
      />
    );
  },
);

const styles = StyleSheet.create({
  box: {
    flex: 1,
    minWidth: 50,
    maxWidth: 64,
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.surface,
    color: colors.text,
    fontFamily: fonts.mono,
    fontSize: fontSizes.subtitle,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  seniorBox: {
    minHeight: touchTargets.senior,
    fontSize: fontSizes.title,
  },
  focusedBox: {
    borderColor: colors.primary,
  },
  verifiedBox: {
    borderColor: colors.success,
    backgroundColor: `${colors.success}10`,
  },
  errorBox: {
    borderColor: colors.danger,
  },
  disabledBox: {
    opacity: 0.65,
  },
});
