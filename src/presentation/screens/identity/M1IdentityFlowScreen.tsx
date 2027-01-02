import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { InMemoryEventBus } from '../../../adapters/shared/InMemoryEventBus';
import { OtpVerificationRegistry } from '../../../application/identity/OtpVerificationRegistry';
import {
  RegenerateInviteCodeUseCase,
  type RegenerateInviteCodeResult,
} from '../../../application/identity/RegenerateInviteCodeUseCase';
import { RegisterUserUseCase } from '../../../application/identity/RegisterUserUseCase';
import { RequestSmsOtpUseCase } from '../../../application/identity/RequestSmsOtpUseCase';
import { UpdateProfileUseCase } from '../../../application/identity/UpdateProfileUseCase';
import { VerifySmsOtpUseCase } from '../../../application/identity/VerifySmsOtpUseCase';
import type { UserAccount } from '../../../domain/identity/entities/UserAccount';
import type { InvitationCodeRegeneratedEvent } from '../../../domain/identity/events/IdentityDomainEvent';
import { ClipboardAdapter } from '../../../infrastructure/identity/ClipboardAdapter';
import { createDefaultIdentityStoragePort } from '../../../infrastructure/identity/DefaultIdentityStorage';
import { IdentityEventBusAdapter } from '../../../infrastructure/identity/IdentityEventBusAdapter';
import { MockSmsOtpAdapter } from '../../../infrastructure/identity/MockSmsOtpAdapter';
import { ProfileRepositoryAdapter } from '../../../infrastructure/identity/ProfileRepositoryAdapter';
import type { IClipboardPort } from '../../../ports/identity/IClipboardPort';
import type { IIdentityEventPublisherPort } from '../../../ports/identity/IIdentityEventPublisherPort';
import type { ISmsOtpPort } from '../../../ports/identity/ISmsOtpPort';
import type { IEventBusPort } from '../../../ports/shared/IEventBusPort';
import type { IStoragePort } from '../../../ports/shared/IStoragePort';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppText } from '../../atoms/base/AppText';
import { PhoneScreenTemplate } from '../../atoms/base/PhoneScreenTemplate';
import { RoleBadge } from '../../atoms/identity/RoleBadge';
import { InviteCodeCard } from '../../molecules/identity/InviteCodeCard';
import { ProfileEditor } from '../../organisms/identity/ProfileEditor';
import { colors, spacing } from '../../theme/tokens';
import { RegistrationScreen } from './RegistrationScreen';
import { TutorialScreen } from './TutorialScreen';

export type M1FlowStep = 'loading' | 'tutorial' | 'registration' | 'session';

export interface M1IdentityFlowScreenProps {
  readonly smsOtpPort?: ISmsOtpPort;
  readonly storagePort?: IStoragePort;
  readonly clipboardPort?: IClipboardPort;
  readonly eventBus?: IEventBusPort;
  readonly identityEventBus?: IIdentityEventPublisherPort;
  readonly allowDemoMode?: boolean;
  readonly seedDefaultDemoCodes?: boolean;
  readonly onSessionReady?: (account: UserAccount) => void;
  readonly onInviteCodeRegenerated?: (event: InvitationCodeRegeneratedEvent) => void;
}

interface M1IdentityServices {
  readonly configurationError: string | null;
  readonly profileRepository: ProfileRepositoryAdapter;
  readonly otpRegistry: OtpVerificationRegistry;
  readonly identityEventBus: IIdentityEventPublisherPort;
  readonly requestSmsOtp: RequestSmsOtpUseCase | null;
  readonly verifySmsOtp: VerifySmsOtpUseCase | null;
  readonly registerUser: RegisterUserUseCase | null;
  readonly regenerateInviteCode: RegenerateInviteCodeUseCase | null;
  readonly updateProfile: UpdateProfileUseCase | null;
  readonly clipboard: IClipboardPort;
}

function isDevelopmentRuntime(): boolean {
  const globalDev = (globalThis as { __DEV__?: boolean }).__DEV__;
  if (typeof globalDev === 'boolean') {
    return globalDev;
  }
  return process.env.NODE_ENV !== 'production';
}

function createIdentityServices(
  props: M1IdentityFlowScreenProps,
): M1IdentityServices {
  const demoAllowed = props.allowDemoMode ?? isDevelopmentRuntime();
  const storage = props.storagePort ?? createDefaultIdentityStoragePort();
  const profileRepository = new ProfileRepositoryAdapter(storage, {
    seedDefaultCodes: props.seedDefaultDemoCodes ?? demoAllowed,
  });
  const otpRegistry = new OtpVerificationRegistry();
  const sharedEventBus = props.eventBus ?? new InMemoryEventBus();
  const identityEventBus =
    props.identityEventBus ?? new IdentityEventBusAdapter(sharedEventBus);
  const clipboard = props.clipboardPort ?? new ClipboardAdapter();

  const resolvedSmsOtp = props.smsOtpPort ?? (demoAllowed ? new MockSmsOtpAdapter() : null);
  if (!resolvedSmsOtp) {
    return {
      configurationError:
        'No se ha configurado un proveedor SMS OTP para este entorno de producción.',
      profileRepository,
      otpRegistry,
      identityEventBus,
      requestSmsOtp: null,
      verifySmsOtp: null,
      registerUser: null,
      regenerateInviteCode: null,
      updateProfile: null,
      clipboard,
    };
  }

  return {
    configurationError: null,
    profileRepository,
    otpRegistry,
    identityEventBus,
    requestSmsOtp: new RequestSmsOtpUseCase(resolvedSmsOtp, otpRegistry),
    verifySmsOtp: new VerifySmsOtpUseCase(resolvedSmsOtp, otpRegistry),
    registerUser: new RegisterUserUseCase(profileRepository, otpRegistry, sharedEventBus),
    regenerateInviteCode: new RegenerateInviteCodeUseCase(
      profileRepository,
      identityEventBus,
    ),
    updateProfile: new UpdateProfileUseCase(profileRepository, otpRegistry, sharedEventBus),
    clipboard,
  };
}

export function M1IdentityFlowScreen(props: M1IdentityFlowScreenProps) {
  const { onInviteCodeRegenerated, onSessionReady } = props;
  const onSessionReadyRef = useRef(onSessionReady);
  onSessionReadyRef.current = onSessionReady;
  const onInviteCodeRegeneratedRef = useRef(onInviteCodeRegenerated);
  onInviteCodeRegeneratedRef.current = onInviteCodeRegenerated;

  const [services] = useState(() => createIdentityServices(props));
  const [step, setStep] = useState<M1FlowStep>('loading');
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = services.identityEventBus.subscribe(
      'InvitationCodeRegenerated',
      (event) => {
        onInviteCodeRegeneratedRef.current?.(event);
      },
    );
    return unsubscribe;
  }, [services]);

  useEffect(() => {
    let active = true;

    async function hydrateSession(): Promise<void> {
      try {
        const [savedAccount, tutorialDone] = await Promise.all([
          services.profileRepository.getCurrentAccount(),
          services.profileRepository.isTutorialCompleted(),
        ]);
        if (!active) {
          return;
        }

        if (savedAccount) {
          setAccount(savedAccount);
          setStep('session');
          onSessionReadyRef.current?.(savedAccount);
          return;
        }

        setStep(tutorialDone ? 'registration' : 'tutorial');
      } catch (hydrateError) {
        if (active) {
          setError(
            hydrateError instanceof Error
              ? hydrateError.message
              : String(hydrateError),
          );
          setStep('tutorial');
        }
      }
    }

    void hydrateSession();
    return () => {
      active = false;
    };
  }, [services]);

  if (
    services.configurationError
    || !services.requestSmsOtp
    || !services.verifySmsOtp
    || !services.registerUser
    || !services.regenerateInviteCode
    || !services.updateProfile
  ) {
    return (
      <PhoneScreenTemplate title="TAITA">
        <AppCard>
          <AppText accessibilityRole="header" variant="subtitle">
            Configuración requerida
          </AppText>
          <AppText accessibilityLiveRegion="polite" style={styles.errorText}>
            {services.configurationError ?? 'Faltan servicios de identidad configurados.'}
          </AppText>
        </AppCard>
      </PhoneScreenTemplate>
    );
  }

  const requestSmsOtp = services.requestSmsOtp;
  const verifySmsOtp = services.verifySmsOtp;
  const registerUser = services.registerUser;
  const regenerateInviteCode = services.regenerateInviteCode;
  const updateProfile = services.updateProfile;

  async function finishTutorial(): Promise<void> {
    setError(null);
    try {
      await services.profileRepository.setTutorialCompleted(true);
      setStep(account ? 'session' : 'registration');
    } catch (tutorialError) {
      setError(
        tutorialError instanceof Error
          ? tutorialError.message
          : String(tutorialError),
      );
    }
  }

  async function handleLogout(): Promise<void> {
    setError(null);
    try {
      await services.profileRepository.clearSession();
      services.otpRegistry.clearAll();
      setAccount(null);
      setShowEditor(false);
      setStep('registration');
    } catch (logoutError) {
      setError(
        logoutError instanceof Error
          ? logoutError.message
          : String(logoutError),
      );
    }
  }

  async function handleRegenerateInvite(): Promise<RegenerateInviteCodeResult> {
    if (regenerating) {
      throw new Error('Ya se está renovando el código de invitación.');
    }
    setError(null);
    setRegenerating(true);
    try {
      const result = await regenerateInviteCode.execute();
      const refreshed = await services.profileRepository.getCurrentAccount();
      if (refreshed) {
        setAccount(refreshed);
      }
      return result;
    } catch (regenError) {
      setError(regenError instanceof Error ? regenError.message : String(regenError));
      throw regenError;
    } finally {
      setRegenerating(false);
    }
  }

  if (step === 'loading') {
    return (
      <PhoneScreenTemplate title="TAITA">
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} size="large" />
          <AppText style={styles.muted}>Cargando sesión...</AppText>
        </View>
      </PhoneScreenTemplate>
    );
  }

  if (step === 'tutorial') {
    return <TutorialScreen onComplete={finishTutorial} onSkip={finishTutorial} />;
  }

  if (step === 'registration' || !account) {
    return (
      <RegistrationScreen
        clipboard={services.clipboard}
        onContinue={(createdAccount) => {
          setError(null);
          setAccount(createdAccount);
          setStep('session');
          onSessionReadyRef.current?.(createdAccount);
        }}
        onOpenTutorial={() => {
          setError(null);
          setStep('tutorial');
        }}
        onRegenerateInviteCode={handleRegenerateInvite}
        onRegister={async (input) => {
          setError(null);
          const created = await registerUser.execute(input);
          setAccount(created);
          return created;
        }}
        onRequestOtp={(phone) => requestSmsOtp.execute({ phone })}
        onVerifyOtp={(phone, code) => verifySmsOtp.execute({ phone, code })}
        registeredAccount={account}
      />
    );
  }

  const seniorFriendly = account.role === 'senior';
  const activeCode = account.role === 'senior'
    ? account.familyLinkCode
    : account.role === 'family'
      ? account.trustedInviteCode
      : account.linkedInviteCode;

  return (
    <PhoneScreenTemplate
      subtitle="Identidad verificada y gestión de perfil."
      title="Mi cuenta TAITA"
    >
      <AppCard style={styles.summaryCard}>
        <RoleBadge role={account.role} />
        <AppText variant="subtitle">{account.name}</AppText>
        <AppText style={styles.muted}>
          Celular: {account.phoneFormatted}
        </AppText>
        {account.role === 'senior' ? (
          <AppText style={styles.muted}>Barrio: {account.neighborhood}</AppText>
        ) : null}
        {account.role === 'family' ? (
          <AppText style={styles.muted}>
            Adulto mayor: {account.seniorProfile.name} ({account.seniorProfile.neighborhood})
          </AppText>
        ) : null}
        {account.role === 'trusted' ? (
          <AppText style={styles.muted}>
            {account.relation} · {account.distanceMeters} m
          </AppText>
        ) : null}
      </AppCard>

      <InviteCodeCard
        clipboard={services.clipboard}
        code={activeCode}
        description={
          account.role === 'family'
            ? 'Código CONF-XXXX activo para tus personas de confianza.'
            : account.role === 'senior'
              ? 'Código familiar TAITA-XXXX para vincular tu cuenta.'
              : 'Código CONF-XXXX con el que te uniste al círculo.'
        }
        onRegenerate={
          account.role === 'family'
            ? async () => {
                await handleRegenerateInvite();
              }
            : undefined
        }
        regenerating={regenerating}
        seniorFriendly={seniorFriendly}
        title={
          account.role === 'family'
            ? 'Código de persona de confianza'
            : account.role === 'senior'
              ? 'Código de vínculo familiar'
              : 'Código vinculado'
        }
      />

      {error ? (
        <AppText accessibilityLiveRegion="polite" style={styles.errorText}>
          {error}
        </AppText>
      ) : null}

      {showEditor ? (
        <ProfileEditor
          account={account}
          onRequestOtp={(phone) => requestSmsOtp.execute({ phone })}
          onSaved={(updated) => {
            setAccount(updated);
            onSessionReadyRef.current?.(updated);
          }}
          onUpdateProfile={(patch) => updateProfile.execute(patch)}
          onVerifyOtp={(phone, code) => verifySmsOtp.execute({ phone, code })}
        />
      ) : null}

      <View style={styles.actions}>
        <AppButton
          onPress={() => setShowEditor((prev) => !prev)}
          seniorFriendly={seniorFriendly}
          style={styles.actionButton}
          variant="primary"
        >
          {showEditor ? 'Ocultar edición' : 'Editar perfil'}
        </AppButton>
        <AppButton
          onPress={() => {
            setError(null);
            setStep('tutorial');
          }}
          seniorFriendly={seniorFriendly}
          style={styles.actionButton}
          variant="secondary"
        >
          Ver tutorial
        </AppButton>
        <AppButton
          onPress={() => void handleLogout()}
          seniorFriendly={seniorFriendly}
          style={styles.actionButton}
          variant="secondary"
        >
          Cambiar cuenta
        </AppButton>
      </View>
    </PhoneScreenTemplate>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xl,
  },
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
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionButton: {
    flexGrow: 1,
  },
});
