import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RequestSmsOtpResult } from '../../../application/identity/RequestSmsOtpUseCase';
import type { VerifySmsOtpResult } from '../../../application/identity/VerifySmsOtpUseCase';
import { OtpCooldownError } from '../../../application/identity/OtpVerificationRegistry';
import { OTP_DIGIT_LENGTH } from '../../../domain/identity/value-objects/OtpCode';
import { PhoneNumber } from '../../../domain/identity/value-objects/PhoneNumber';
import {
  OtpDigitBox,
  type OtpDigitBoxRef,
  type OtpDigitBoxStatus,
} from '../../atoms/identity/OtpDigitBox';
import { AppButton } from '../../atoms/base/AppButton';
import { AppInput } from '../../atoms/base/AppInput';
import { AppText } from '../../atoms/base/AppText';
import { colors, fonts, spacing } from '../../theme/tokens';

export interface PhoneSmsAuthMoleculeProps {
  readonly phone: string;
  readonly onPhoneChange: (phone: string) => void;
  readonly onRequestOtp: (phone: string) => Promise<RequestSmsOtpResult>;
  readonly onVerifyOtp: (phone: string, code: string) => Promise<VerifySmsOtpResult>;
  readonly onVerifiedChange?: (verified: boolean, normalizedPhone: string | null) => void;
  readonly label?: string;
  readonly helperText?: string;
  readonly seniorFriendly?: boolean;
  readonly disabled?: boolean;
  readonly initialVerifiedPhone?: string;
}

const EMPTY_DIGITS: readonly string[] = ['', '', '', ''];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function PhoneSmsAuthMolecule({
  disabled = false,
  helperText = 'Ingresa tu celular (ej. 099 123 4567 o +593 99 123 4567).',
  initialVerifiedPhone,
  label = 'Número celular',
  onPhoneChange,
  onRequestOtp,
  onVerifiedChange,
  onVerifyOtp,
  phone,
  seniorFriendly = false,
}: PhoneSmsAuthMoleculeProps) {
  const [digits, setDigits] = useState<readonly string[]>(EMPTY_DIGITS);
  const [otpSent, setOtpSent] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verified, setVerified] = useState(() => Boolean(initialVerifiedPhone));
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(
    initialVerifiedPhone ?? null,
  );
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [demoHint, setDemoHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const inputRefs = useRef<Array<OtpDigitBoxRef | null>>([null, null, null, null]);
  const lastSubmittedCodeRef = useRef<string | null>(null);
  const requestSeqRef = useRef(0);
  const latestPhoneRef = useRef(phone);
  latestPhoneRef.current = phone;
  const focusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (focusTimerRef.current) {
        clearTimeout(focusTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (cooldownSeconds <= 0) {
      return;
    }

    const timer = setInterval(() => {
      setCooldownSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  function resetOtpState(notifyParent: boolean): void {
    requestSeqRef.current += 1;
    if (focusTimerRef.current) {
      clearTimeout(focusTimerRef.current);
      focusTimerRef.current = null;
    }
    setDigits(EMPTY_DIGITS);
    setOtpSent(false);
    setVerified(false);
    setVerifiedPhone(null);
    setCooldownSeconds(0);
    setDemoHint(null);
    setError(null);
    setStatusMessage(null);
    lastSubmittedCodeRef.current = null;
    if (notifyParent) {
      onVerifiedChange?.(false, null);
    }
  }

  function handlePhoneInputChange(nextPhone: string): void {
    latestPhoneRef.current = nextPhone;
    const wasVerified = verified || otpSent || Boolean(error);
    let matchesPreviouslyVerified = false;
    if (verifiedPhone && PhoneNumber.isValid(nextPhone)) {
      matchesPreviouslyVerified = PhoneNumber.create(nextPhone).value === verifiedPhone;
    }

    if (!matchesPreviouslyVerified && (wasVerified || requesting || verifying)) {
      resetOtpState(true);
    } else if (!matchesPreviouslyVerified) {
      requestSeqRef.current += 1;
      setError(null);
    }

    onPhoneChange(nextPhone);
  }

  async function handleRequestOtp(): Promise<void> {
    if (disabled || requesting || verifying || cooldownSeconds > 0) {
      return;
    }

    const targetPhone = phone;
    const seq = ++requestSeqRef.current;
    setError(null);
    setStatusMessage(null);
    setRequesting(true);

    try {
      const result = await onRequestOtp(targetPhone);
      if (seq !== requestSeqRef.current || latestPhoneRef.current !== targetPhone) {
        return;
      }

      setOtpSent(true);
      setVerified(false);
      setVerifiedPhone(null);
      setDigits(EMPTY_DIGITS);
      lastSubmittedCodeRef.current = null;
      setCooldownSeconds(result.cooldownSeconds);
      setDemoHint(result.demoCodeHint ?? null);
      setStatusMessage(`Enviamos un SMS de 4 dígitos al ${result.formattedPhone}.`);
      onVerifiedChange?.(false, null);
      focusTimerRef.current = setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 40);
    } catch (requestError) {
      if (seq !== requestSeqRef.current || latestPhoneRef.current !== targetPhone) {
        return;
      }
      if (requestError instanceof OtpCooldownError) {
        setCooldownSeconds(requestError.remainingSeconds);
      }
      setError(errorMessage(requestError));
    } finally {
      if (seq === requestSeqRef.current) {
        setRequesting(false);
      }
    }
  }

  async function verifyCode(code: string): Promise<void> {
    if (disabled || verifying || lastSubmittedCodeRef.current === code) {
      return;
    }

    const targetPhone = phone;
    const seq = ++requestSeqRef.current;
    lastSubmittedCodeRef.current = code;
    setVerifying(true);
    setError(null);

    try {
      const result = await onVerifyOtp(targetPhone, code);
      if (seq !== requestSeqRef.current || latestPhoneRef.current !== targetPhone) {
        return;
      }

      if (result.verified) {
        setVerified(true);
        setVerifiedPhone(result.normalizedPhone);
        setStatusMessage(`Celular verificado: ${result.formattedPhone}.`);
        setError(null);
        onVerifiedChange?.(true, result.normalizedPhone);
      } else {
        setVerified(false);
        setVerifiedPhone(null);
        setError(result.message);
        onVerifiedChange?.(false, null);
      }
    } catch (verifyError) {
      if (seq !== requestSeqRef.current || latestPhoneRef.current !== targetPhone) {
        return;
      }
      setVerified(false);
      setVerifiedPhone(null);
      setError(errorMessage(verifyError));
      onVerifiedChange?.(false, null);
    } finally {
      if (seq === requestSeqRef.current) {
        setVerifying(false);
      }
    }
  }

  function handleChangeDigit(index: number, rawValue: string): void {
    if (disabled || verifying) {
      return;
    }

    const numeric = rawValue.replace(/\D/g, '');
    setError(null);

    if (numeric.length === 0) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      lastSubmittedCodeRef.current = null;
      if (verified) {
        setVerified(false);
        setVerifiedPhone(null);
        onVerifiedChange?.(false, null);
      }
      return;
    }

    const next = [...digits];
    if (numeric.length > 1) {
      const slice = numeric.slice(0, OTP_DIGIT_LENGTH);
      for (let offset = 0; offset < slice.length; offset += 1) {
        const targetIndex = index + offset;
        if (targetIndex < OTP_DIGIT_LENGTH) {
          next[targetIndex] = slice[offset];
        }
      }
      setDigits(next);
      const focusTarget = Math.min(index + slice.length, OTP_DIGIT_LENGTH - 1);
      inputRefs.current[focusTarget]?.focus();
    } else {
      next[index] = numeric;
      setDigits(next);
      if (index < OTP_DIGIT_LENGTH - 1) {
        inputRefs.current[index + 1]?.focus();
      }
    }

    const joined = next.join('');
    if (joined.length === OTP_DIGIT_LENGTH && /^\d{4}$/.test(joined)) {
      void verifyCode(joined);
    }
  }

  function handleBackspaceEmpty(index: number): void {
    if (index <= 0) {
      return;
    }

    const next = [...digits];
    next[index - 1] = '';
    setDigits(next);
    lastSubmittedCodeRef.current = null;
    inputRefs.current[index - 1]?.focus();
  }

  const boxStatus: OtpDigitBoxStatus = verified
    ? 'verified'
    : error && otpSent
      ? 'error'
      : 'default';

  const sendButtonLabel = cooldownSeconds > 0
    ? `Reenviar en ${cooldownSeconds} s`
    : otpSent
      ? 'Reenviar SMS'
      : 'Enviar SMS';

  return (
    <View style={styles.container}>
      <AppInput
        autoComplete="tel"
        editable={!disabled && !requesting && !verifying}
        error={!otpSent ? error ?? undefined : undefined}
        helperText={helperText}
        keyboardType="phone-pad"
        label={label}
        onChangeText={handlePhoneInputChange}
        placeholder="099 123 4567"
        textContentType="telephoneNumber"
        value={phone}
      />

      <View style={styles.actionRow}>
        <AppButton
          disabled={disabled || verifying || cooldownSeconds > 0 || !phone.trim()}
          loading={requesting}
          onPress={() => void handleRequestOtp()}
          seniorFriendly={seniorFriendly}
          style={styles.sendButton}
          variant={verified ? 'secondary' : 'primary'}
        >
          {sendButtonLabel}
        </AppButton>

        {verified ? (
          <View
            accessibilityLabel="Número celular verificado"
            accessibilityLiveRegion="polite"
            accessibilityRole="text"
            style={styles.verifiedBadge}
          >
            <AppText style={styles.verifiedBadgeText} variant="caption">
              Verificado
            </AppText>
          </View>
        ) : null}
      </View>

      {otpSent && !verified ? (
        <View style={styles.otpSection}>
          <AppText style={styles.otpLabel} variant="caption">
            Ingresa el código de 4 dígitos enviado por SMS:
          </AppText>
          <View style={styles.otpRow}>
            {digits.map((digit, index) => (
              <OtpDigitBox
                key={index}
                ref={(node) => {
                  inputRefs.current[index] = node;
                }}
                editable={!disabled && !verifying}
                index={index}
                onBackspaceEmpty={handleBackspaceEmpty}
                onChangeDigit={handleChangeDigit}
                seniorFriendly={seniorFriendly}
                status={boxStatus}
                totalDigits={OTP_DIGIT_LENGTH}
                value={digit}
              />
            ))}
          </View>
          {demoHint ? (
            <AppText style={styles.demoHint} variant="caption">
              Código de demostración: {demoHint}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {statusMessage && !error ? (
        <AppText
          accessibilityLiveRegion="polite"
          style={[styles.statusText, verified && styles.verifiedText]}
          variant="caption"
        >
          {statusMessage}
        </AppText>
      ) : null}

      {error && otpSent ? (
        <AppText accessibilityLiveRegion="polite" style={styles.errorText} variant="caption">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sendButton: {
    flexGrow: 1,
  },
  verifiedBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: 999,
    backgroundColor: `${colors.success}14`,
  },
  verifiedBadgeText: {
    color: colors.success,
    fontWeight: '700',
  },
  otpSection: {
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  otpLabel: {
    color: colors.text,
    fontWeight: '700',
  },
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  demoHint: {
    color: colors.primary,
    fontFamily: fonts.mono,
    fontVariant: ['tabular-nums'],
  },
  statusText: {
    color: colors.textMuted,
  },
  verifiedText: {
    color: colors.success,
    fontWeight: '700',
  },
  errorText: {
    color: colors.danger,
  },
});
