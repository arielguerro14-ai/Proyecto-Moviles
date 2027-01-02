import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { RequestSmsOtpResult } from '../../../application/identity/RequestSmsOtpUseCase';
import type {
  UpdateProfileInput,
  UpdateProfileResult,
} from '../../../application/identity/UpdateProfileUseCase';
import type { VerifySmsOtpResult } from '../../../application/identity/VerifySmsOtpUseCase';
import type { UserAccount } from '../../../domain/identity/entities/UserAccount';
import { PhoneNumber } from '../../../domain/identity/value-objects/PhoneNumber';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppInput } from '../../atoms/base/AppInput';
import { AppText } from '../../atoms/base/AppText';
import { RoleBadge } from '../../atoms/identity/RoleBadge';
import { PhoneSmsAuthMolecule } from '../../molecules/identity/PhoneSmsAuthMolecule';
import { colors, spacing } from '../../theme/tokens';

export interface ProfileEditorProps {
  readonly account: UserAccount;
  readonly onUpdateProfile: (input: UpdateProfileInput) => Promise<UpdateProfileResult>;
  readonly onRequestOtp: (phone: string) => Promise<RequestSmsOtpResult>;
  readonly onVerifyOtp: (phone: string, code: string) => Promise<VerifySmsOtpResult>;
  readonly onSaved?: (account: UserAccount) => void;
  readonly disabled?: boolean;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function ProfileEditor({
  account,
  disabled = false,
  onRequestOtp,
  onSaved,
  onUpdateProfile,
  onVerifyOtp,
}: ProfileEditorProps) {
  const [name, setName] = useState(account.name);
  const [phone, setPhone] = useState(account.phoneFormatted);
  const [phoneVerified, setPhoneVerified] = useState(true);
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(account.phone);

  const [neighborhood, setNeighborhood] = useState(
    account.role === 'senior' ? account.neighborhood : '',
  );
  const [relationship, setRelationship] = useState(
    account.role === 'family' ? account.relationship : '',
  );
  const [seniorName, setSeniorName] = useState(
    account.role === 'family' ? account.seniorProfile.name : '',
  );
  const [seniorNeighborhood, setSeniorNeighborhood] = useState(
    account.role === 'family' ? account.seniorProfile.neighborhood : '',
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    setName(account.name);
    setPhone(account.phoneFormatted);
    setPhoneVerified(true);
    setVerifiedPhone(account.phone);
    setNeighborhood(account.role === 'senior' ? account.neighborhood : '');
    setRelationship(account.role === 'family' ? account.relationship : '');
    setSeniorName(account.role === 'family' ? account.seniorProfile.name : '');
    setSeniorNeighborhood(
      account.role === 'family' ? account.seniorProfile.neighborhood : '',
    );
    setError(null);
    setSavedMessage(null);
  }, [account.id, account.phone]);

  const isPhoneUnchanged = PhoneNumber.isValid(phone)
    && PhoneNumber.create(phone).value === account.phone;
  const canSubmitPhone = isPhoneUnchanged || (phoneVerified && verifiedPhone !== null);
  const isLocked = disabled || saving;

  async function handleSave(): Promise<void> {
    if (isLocked) {
      return;
    }

    setError(null);
    setSavedMessage(null);

    if (name.trim().length < 2) {
      setError('El nombre debe tener al menos 2 caracteres.');
      return;
    }

    if (!canSubmitPhone) {
      setError('Verifica tu nuevo número celular por SMS antes de guardar.');
      return;
    }

    const patch: UpdateProfileInput = {
      name: name.trim(),
      phone: isPhoneUnchanged ? undefined : (verifiedPhone ?? phone),
      neighborhood: account.role === 'senior' ? neighborhood.trim() : undefined,
      relationship: account.role === 'family' ? relationship.trim() : undefined,
      seniorName: account.role === 'family' ? seniorName.trim() : undefined,
      seniorNeighborhood:
        account.role === 'family' ? seniorNeighborhood.trim() : undefined,
    };

    setSaving(true);
    try {
      const result = await onUpdateProfile(patch);
      setSavedMessage('Perfil actualizado correctamente.');
      onSaved?.(result.account);
    } catch (saveError) {
      setError(errorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppCard style={styles.card}>
      <View style={styles.headerRow}>
        <AppText accessibilityRole="header" variant="subtitle">
          Editar perfil
        </AppText>
        <RoleBadge role={account.role} />
      </View>

      <AppInput
        editable={!isLocked}
        label="Nombre"
        onChangeText={(value) => {
          setName(value);
          setSavedMessage(null);
        }}
        value={name}
      />

      {account.role === 'senior' ? (
        <AppInput
          editable={!isLocked}
          label="Barrio o sector"
          onChangeText={(value) => {
            setNeighborhood(value);
            setSavedMessage(null);
          }}
          value={neighborhood}
        />
      ) : null}

      {account.role === 'family' ? (
        <>
          <AppInput
            editable={!isLocked}
            label="Parentesco"
            onChangeText={(value) => {
              setRelationship(value);
              setSavedMessage(null);
            }}
            value={relationship}
          />
          <AppInput
            editable={!isLocked}
            label="Nombre del adulto mayor"
            onChangeText={(value) => {
              setSeniorName(value);
              setSavedMessage(null);
            }}
            value={seniorName}
          />
          <AppInput
            editable={!isLocked}
            label="Barrio del adulto mayor"
            onChangeText={(value) => {
              setSeniorNeighborhood(value);
              setSavedMessage(null);
            }}
            value={seniorNeighborhood}
          />
        </>
      ) : null}

      <PhoneSmsAuthMolecule
        key={`${account.id}:${account.phone}`}
        disabled={isLocked}
        helperText="Si cambias tu celular deberás validarlo por SMS."
        initialVerifiedPhone={account.phone}
        label="Teléfono celular"
        onPhoneChange={(value) => {
          setPhone(value);
          setSavedMessage(null);
        }}
        onRequestOtp={onRequestOtp}
        onVerifiedChange={(verified, normalized) => {
          setPhoneVerified(verified);
          setVerifiedPhone(normalized);
        }}
        onVerifyOtp={onVerifyOtp}
        phone={phone}
        seniorFriendly={account.role === 'senior'}
      />

      {error ? (
        <AppText accessibilityLiveRegion="polite" style={styles.errorText}>
          {error}
        </AppText>
      ) : null}

      {savedMessage ? (
        <AppText accessibilityLiveRegion="polite" style={styles.savedText}>
          {savedMessage}
        </AppText>
      ) : null}

      <AppButton
        disabled={isLocked || !canSubmitPhone}
        loading={saving}
        onPress={() => void handleSave()}
        seniorFriendly={account.role === 'senior'}
        variant="primary"
      >
        Guardar cambios
      </AppButton>
    </AppCard>
  );
}

export const ProfileEditorOrganism = ProfileEditor;

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  errorText: {
    color: colors.danger,
    fontWeight: '700',
  },
  savedText: {
    color: colors.success,
    fontWeight: '700',
  },
});

