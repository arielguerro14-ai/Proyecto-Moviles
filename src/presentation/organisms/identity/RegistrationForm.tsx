import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RegisterUserInput } from '../../../application/identity/RegisterUserUseCase';
import type { RequestSmsOtpResult } from '../../../application/identity/RequestSmsOtpUseCase';
import type { VerifySmsOtpResult } from '../../../application/identity/VerifySmsOtpUseCase';
import type { UserAccount } from '../../../domain/identity/entities/UserAccount';
import { InviteCode } from '../../../domain/identity/value-objects/InviteCode';
import type { UserRole } from '../../../domain/shared/roles';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppInput } from '../../atoms/base/AppInput';
import { AppText } from '../../atoms/base/AppText';
import { RoleBadge } from '../../atoms/identity/RoleBadge';
import { PhoneSmsAuthMolecule } from '../../molecules/identity/PhoneSmsAuthMolecule';
import { colors, spacing } from '../../theme/tokens';

export interface RegistrationFormProps {
  readonly role: UserRole;
  readonly onRequestOtp: (phone: string) => Promise<RequestSmsOtpResult>;
  readonly onVerifyOtp: (phone: string, code: string) => Promise<VerifySmsOtpResult>;
  readonly onSubmit: (input: RegisterUserInput) => Promise<UserAccount>;
  readonly onChangeRole?: () => void;
  readonly busy?: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function RegistrationForm({
  busy = false,
  onChangeRole,
  onRequestOtp,
  onSubmit,
  onVerifyOtp,
  role,
}: RegistrationFormProps) {
  const [phone, setPhone] = useState('');
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [neighborhood, setNeighborhood] = useState('');
  const [familyLinkCode, setFamilyLinkCode] = useState('');

  const [relationship, setRelationship] = useState('');
  const [seniorName, setSeniorName] = useState('');
  const [seniorNeighborhood, setSeniorNeighborhood] = useState('');

  const [relation, setRelation] = useState('');
  const [distanceMeters, setDistanceMeters] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seniorFriendly = role === 'senior';
  const isLocked = busy || submitting;

  function buildSubmissionInput(): RegisterUserInput {
    const activePhone = verifiedPhone ?? phone;
    if (!phoneVerified || !verifiedPhone) {
      throw new Error('Verifica tu número celular por SMS antes de completar el registro.');
    }

    if (role === 'senior') {
      if (name.trim().length < 2) {
        throw new Error('Ingresa tu nombre corto (al menos 2 caracteres).');
      }
      if (neighborhood.trim().length < 2) {
        throw new Error('Ingresa el barrio o sector donde vives.');
      }
      if (familyLinkCode.trim()) {
        InviteCode.create(familyLinkCode, 'family_link');
      }
      return {
        role: 'senior',
        name: name.trim(),
        phone: activePhone,
        neighborhood: neighborhood.trim(),
        familyLinkCode: familyLinkCode.trim() || undefined,
      };
    }

    if (role === 'family') {
      if (name.trim().length < 2) {
        throw new Error('Ingresa tu nombre completo (al menos 2 caracteres).');
      }
      if (seniorName.trim().length < 2) {
        throw new Error('Ingresa el nombre del adulto mayor a acompañar.');
      }
      if (seniorNeighborhood.trim().length < 2) {
        throw new Error('Ingresa el barrio del adulto mayor.');
      }
      if (familyLinkCode.trim()) {
        InviteCode.create(familyLinkCode, 'family_link');
      }
      return {
        role: 'family',
        name: name.trim(),
        phone: activePhone,
        relationship: relationship.trim() || undefined,
        seniorName: seniorName.trim(),
        seniorNeighborhood: seniorNeighborhood.trim(),
        familyLinkCode: familyLinkCode.trim() || undefined,
      };
    }

    if (name.trim().length < 2) {
      throw new Error('Ingresa tu nombre completo (al menos 2 caracteres).');
    }
    if (relation.trim().length < 2) {
      throw new Error('Indica tu vínculo con la familia (ej. Vecino cercano).');
    }
    const trimmedDistance = distanceMeters.trim();
    if (!/^\d+$/.test(trimmedDistance)) {
      throw new Error('Ingresa una distancia aproximada entera válida entre 1 y 5000 metros.');
    }
    const parsedDistance = Number(trimmedDistance);
    if (!Number.isInteger(parsedDistance) || parsedDistance < 1 || parsedDistance > 5000) {
      throw new Error('Ingresa una distancia aproximada válida entre 1 y 5000 metros.');
    }
    const normalizedInvite = InviteCode.create(inviteCode, 'trusted_invite');
    return {
      role: 'trusted',
      name: name.trim(),
      phone: activePhone,
      relation: relation.trim(),
      distanceMeters: parsedDistance,
      inviteCode: normalizedInvite.value,
    };
  }

  async function handleSubmit(): Promise<void> {
    if (isLocked) {
      return;
    }

    setError(null);
    let input: RegisterUserInput;
    try {
      input = buildSubmissionInput();
    } catch (validationError) {
      setError(errorMessage(validationError));
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit(input);
    } catch (submitError) {
      setError(errorMessage(submitError));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.container}>
      <AppCard style={styles.headerCard}>
        <View style={styles.headerRow}>
          <RoleBadge role={role} />
          {onChangeRole ? (
            <AppButton
              disabled={isLocked}
              onPress={onChangeRole}
              seniorFriendly={seniorFriendly}
              variant="secondary"
            >
              Cambiar rol
            </AppButton>
          ) : null}
        </View>
        <AppText style={styles.headerHint} variant="caption">
          Primero verifica tu celular con el código SMS y luego completa tus datos.
        </AppText>
      </AppCard>

      <AppCard style={styles.sectionCard}>
        <PhoneSmsAuthMolecule
          disabled={isLocked}
          onPhoneChange={setPhone}
          onRequestOtp={onRequestOtp}
          onVerifiedChange={(verified, normalized) => {
            setPhoneVerified(verified);
            setVerifiedPhone(normalized);
          }}
          onVerifyOtp={onVerifyOtp}
          phone={phone}
          seniorFriendly={seniorFriendly}
        />
      </AppCard>

      <AppCard style={styles.sectionCard}>
        <AppText accessibilityRole="header" variant="subtitle">
          Datos de la cuenta
        </AppText>

        {role === 'senior' ? (
          <>
            <AppInput
              editable={!isLocked}
              label="Nombre corto"
              onChangeText={setName}
              placeholder="Ej. Don Manuel"
              value={name}
            />
            <AppInput
              editable={!isLocked}
              label="Barrio o sector"
              onChangeText={setNeighborhood}
              placeholder="Ej. La Mariscal, Quito"
              value={neighborhood}
            />
            <AppInput
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!isLocked}
              helperText="Opcional: si lo dejas vacío generaremos un código TAITA-XXXX nuevo."
              label="Código familiar (opcional)"
              onChangeText={setFamilyLinkCode}
              placeholder="TAITA-0000"
              value={familyLinkCode}
            />
          </>
        ) : null}

        {role === 'family' ? (
          <>
            <AppInput
              editable={!isLocked}
              label="Tu nombre"
              onChangeText={setName}
              placeholder="Ej. Sofía Paredes"
              value={name}
            />
            <AppInput
              editable={!isLocked}
              label="Parentesco (opcional)"
              onChangeText={setRelationship}
              placeholder="Ej. Hija, Hijo, Sobrina"
              value={relationship}
            />
            <AppInput
              editable={!isLocked}
              label="Nombre del adulto mayor"
              onChangeText={setSeniorName}
              placeholder="Ej. Don Manuel"
              value={seniorName}
            />
            <AppInput
              editable={!isLocked}
              label="Barrio del adulto mayor"
              onChangeText={setSeniorNeighborhood}
              placeholder="Ej. La Mariscal, Quito"
              value={seniorNeighborhood}
            />
            <AppInput
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!isLocked}
              helperText="Opcional: ingresa TAITA-XXXX del adulto mayor o déjalo vacío para crear uno."
              label="Código familiar (opcional)"
              onChangeText={setFamilyLinkCode}
              placeholder="TAITA-0000"
              value={familyLinkCode}
            />
          </>
        ) : null}

        {role === 'trusted' ? (
          <>
            <AppInput
              editable={!isLocked}
              label="Tu nombre"
              onChangeText={setName}
              placeholder="Ej. Carlos Mendoza"
              value={name}
            />
            <AppInput
              editable={!isLocked}
              label="Vínculo con la familia"
              onChangeText={setRelation}
              placeholder="Ej. Vecino cercano"
              value={relation}
            />
            <AppInput
              editable={!isLocked}
              helperText="Indica a cuántos metros aproximados vives (ej. 120)."
              keyboardType="number-pad"
              label="Distancia aproximada (m)"
              onChangeText={setDistanceMeters}
              placeholder="120"
              value={distanceMeters}
            />
            <AppInput
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!isLocked}
              helperText="Solicita este código CONF-XXXX a la familia."
              label="Código de invitación CONF-XXXX"
              onChangeText={setInviteCode}
              placeholder="CONF-0000"
              value={inviteCode}
            />
          </>
        ) : null}
      </AppCard>

      {error ? (
        <AppText accessibilityLiveRegion="polite" style={styles.errorText}>
          {error}
        </AppText>
      ) : null}

      <AppButton
        disabled={!phoneVerified || isLocked}
        loading={submitting}
        onPress={() => void handleSubmit()}
        seniorFriendly={seniorFriendly}
        variant="primary"
      >
        Completar registro
      </AppButton>
    </View>
  );
}

export const RegistrationFormOrganism = RegistrationForm;

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  headerCard: {
    gap: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  headerHint: {
    color: colors.textMuted,
  },
  sectionCard: {
    gap: spacing.sm,
  },
  errorText: {
    color: colors.danger,
    fontWeight: '700',
  },
});

