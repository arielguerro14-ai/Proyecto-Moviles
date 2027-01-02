import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RegenerateInviteCodeResult } from '../../../application/identity/RegenerateInviteCodeUseCase';
import type { RegisterUserInput } from '../../../application/identity/RegisterUserUseCase';
import type { RequestSmsOtpResult } from '../../../application/identity/RequestSmsOtpUseCase';
import type { VerifySmsOtpResult } from '../../../application/identity/VerifySmsOtpUseCase';
import type { UserAccount } from '../../../domain/identity/entities/UserAccount';
import type { UserRole } from '../../../domain/shared/roles';
import type { IClipboardPort } from '../../../ports/identity/IClipboardPort';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppText } from '../../atoms/base/AppText';
import { PhoneScreenTemplate } from '../../atoms/base/PhoneScreenTemplate';
import { RoleBadge } from '../../atoms/identity/RoleBadge';
import { InviteCodeCard } from '../../molecules/identity/InviteCodeCard';
import { RegistrationForm } from '../../organisms/identity/RegistrationForm';
import { RoleSelection } from '../../organisms/identity/RoleSelection';
import { colors, spacing } from '../../theme/tokens';

export interface RegistrationScreenProps {
  readonly initialRole?: UserRole | null;
  readonly registeredAccount?: UserAccount | null;
  readonly clipboard?: IClipboardPort;
  readonly onRequestOtp: (phone: string) => Promise<RequestSmsOtpResult>;
  readonly onVerifyOtp: (phone: string, code: string) => Promise<VerifySmsOtpResult>;
  readonly onRegister: (input: RegisterUserInput) => Promise<UserAccount>;
  readonly onRegenerateInviteCode?: () => Promise<RegenerateInviteCodeResult>;
  readonly onOpenTutorial?: () => void;
  readonly onContinue?: (account: UserAccount) => void;
}

export function RegistrationScreen({
  clipboard,
  initialRole = null,
  onContinue,
  onOpenTutorial,
  onRegenerateInviteCode,
  onRegister,
  onRequestOtp,
  onVerifyOtp,
  registeredAccount = null,
}: RegistrationScreenProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(initialRole);
  const [localAccount, setLocalAccount] = useState<UserAccount | null>(registeredAccount);
  const [regenerating, setRegenerating] = useState(false);
  const [regenerateError, setRegenerateError] = useState<string | null>(null);

  const activeAccount = registeredAccount ?? localAccount;

  async function handleRegister(input: RegisterUserInput): Promise<UserAccount> {
    const account = await onRegister(input);
    setLocalAccount(account);
    return account;
  }

  async function handleRegenerate(): Promise<void> {
    if (!onRegenerateInviteCode || regenerating) {
      return;
    }
    setRegenerateError(null);
    setRegenerating(true);
    try {
      const result = await onRegenerateInviteCode();
      setLocalAccount((prev) => (
        prev && prev.role === 'family'
          ? { ...prev, trustedInviteCode: result.newCode }
          : prev
      ));
    } catch (error) {
      setRegenerateError(error instanceof Error ? error.message : String(error));
    } finally {
      setRegenerating(false);
    }
  }

  if (activeAccount) {
    const inviteCode = activeAccount.role === 'senior'
      ? activeAccount.familyLinkCode
      : activeAccount.role === 'family'
        ? activeAccount.trustedInviteCode
        : activeAccount.linkedInviteCode;

    const inviteTitle = activeAccount.role === 'senior'
      ? 'Código de vínculo familiar'
      : activeAccount.role === 'family'
        ? 'Código de persona de confianza'
        : 'Código vinculado';

    const inviteDescription = activeAccount.role === 'senior'
      ? 'Tu familiar puede usar este código TAITA-XXXX para vincularse contigo.'
      : activeAccount.role === 'family'
        ? 'Comparte este código CONF-XXXX únicamente con tus personas de confianza.'
        : 'Quedaste vinculado correctamente al círculo privado de la familia.';

    return (
      <PhoneScreenTemplate
        subtitle="Tu número celular quedó verificado por SMS."
        title="Cuenta lista en TAITA"
      >
        <AppCard style={styles.summaryCard}>
          <RoleBadge role={activeAccount.role} />
          <AppText variant="subtitle">{activeAccount.name}</AppText>
          <AppText style={styles.muted}>
            Teléfono verificado: {activeAccount.phoneFormatted}
          </AppText>
          {activeAccount.role === 'senior' ? (
            <AppText style={styles.muted}>Barrio: {activeAccount.neighborhood}</AppText>
          ) : null}
          {activeAccount.role === 'family' ? (
            <AppText style={styles.muted}>
              Acompaña a: {activeAccount.seniorProfile.name} ({activeAccount.seniorProfile.neighborhood})
            </AppText>
          ) : null}
          {activeAccount.role === 'trusted' ? (
            <AppText style={styles.muted}>
              Vínculo: {activeAccount.relation} · {activeAccount.distanceMeters} m
            </AppText>
          ) : null}
        </AppCard>

        <InviteCodeCard
          clipboard={clipboard}
          code={inviteCode}
          description={inviteDescription}
          onRegenerate={
            activeAccount.role === 'family' && onRegenerateInviteCode
              ? handleRegenerate
              : undefined
          }
          regenerating={regenerating}
          seniorFriendly={activeAccount.role === 'senior'}
          title={inviteTitle}
        />

        {regenerateError ? (
          <AppText accessibilityLiveRegion="polite" style={styles.errorText}>
            {regenerateError}
          </AppText>
        ) : null}

        {onContinue ? (
          <AppButton
            onPress={() => onContinue(activeAccount)}
            seniorFriendly={activeAccount.role === 'senior'}
            variant="primary"
          >
            Ir a mi panel
          </AppButton>
        ) : null}
      </PhoneScreenTemplate>
    );
  }

  if (!selectedRole) {
    return (
      <PhoneScreenTemplate
        subtitle="Elige cómo participarás en TAITA."
        title="Crear cuenta"
      >
        <RoleSelection onSelectRole={setSelectedRole} selectedRole={selectedRole} />
        {onOpenTutorial ? (
          <View style={styles.footerLink}>
            <AppButton onPress={onOpenTutorial} variant="secondary">
              Ver tutorial de 4 pasos
            </AppButton>
          </View>
        ) : null}
      </PhoneScreenTemplate>
    );
  }

  return (
    <PhoneScreenTemplate
      subtitle="Registro rápido con tu número celular y código SMS."
      title="Registro TAITA"
    >
      <RegistrationForm
        onChangeRole={() => setSelectedRole(null)}
        onRequestOtp={onRequestOtp}
        onSubmit={handleRegister}
        onVerifyOtp={onVerifyOtp}
        role={selectedRole}
      />
    </PhoneScreenTemplate>
  );
}

const styles = StyleSheet.create({
  summaryCard: {
    gap: spacing.xs,
  },
  muted: {
    color: colors.textMuted,
  },
  errorText: {
    color: colors.danger,
    fontWeight: '700',
  },
  footerLink: {
    marginTop: spacing.xs,
  },
});

