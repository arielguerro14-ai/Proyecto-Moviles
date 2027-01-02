import { useEffect, useMemo, useRef, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import type { WellbeingRequest } from '../../../domain/verification/entities/WellbeingRequest';
import type { VideoCallOrigin, VideoCallSession } from '../../../domain/verification/entities/VideoCallSession';
import type { RiskLevel, WellbeingRequestKind } from '../../../domain/verification/value-objects/RiskLevel';
import { ChangeRiskPolicyUseCase } from '../../../application/verification/ChangeRiskPolicyUseCase';
import { RespondWellbeingUseCase } from '../../../application/verification/RespondWellbeingUseCase';
import { RunAutoCheckSchedulerUseCase } from '../../../application/verification/RunAutoCheckSchedulerUseCase';
import { SendWellbeingRequestUseCase } from '../../../application/verification/SendWellbeingRequestUseCase';
import { ValidateSeniorCameraUseCase } from '../../../application/verification/ValidateSeniorCameraUseCase';
import type { DomainEvent } from '../../../domain/shared/events';
import { InMemoryEventBus } from '../../../adapters/shared/InMemoryEventBus';
import { ExpoCameraMediaAdapter } from '../../../infrastructure/verification/ExpoCameraMediaAdapter';
import { FrameDiffAdapter } from '../../../infrastructure/verification/FrameDiffAdapter';
import { GeminiCameraVisionAdapter } from '../../../infrastructure/verification/GeminiCameraVisionAdapter';
import { InMemoryWellbeingRequestRepository } from '../../../infrastructure/verification/InMemoryWellbeingRequestRepository';
import { M3DemoSchedulerAdapter } from '../../../infrastructure/verification/M3DemoSchedulerAdapter';
import { MockVideoCallAdapter } from '../../../infrastructure/verification/MockVideoCallAdapter';
import type { CameraCheckPanelProps } from '../../organisms/verification/CameraCheckPanel';
import { VerifyTabScreen } from './VerifyTabScreen';
import { VideoCallScreen } from './VideoCallScreen';
import { WellbeingAlertModal } from './WellbeingAlertModal';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppInput } from '../../atoms/base/AppInput';
import { AppText } from '../../atoms/base/AppText';
import { colors, spacing } from '../../theme/tokens';

const SENIOR_ID = 'm3-demo-senior';
const FAMILY_ID = 'm3-demo-family';

type DemoRole = 'family' | 'senior';

interface M3DemoServices {
  readonly eventBus: InMemoryEventBus;
  readonly requests: InMemoryWellbeingRequestRepository;
  readonly schedulerPort: M3DemoSchedulerAdapter;
  readonly scheduler: RunAutoCheckSchedulerUseCase;
  readonly changeRiskPolicy: ChangeRiskPolicyUseCase;
  readonly sendWellbeingRequest: SendWellbeingRequestUseCase;
  readonly videoCall: MockVideoCallAdapter;
}

let demoEventSequence = 0;

function createDemoServices(onError: (error: unknown) => void): M3DemoServices {
  const eventBus = new InMemoryEventBus();
  const requests = new InMemoryWellbeingRequestRepository();
  const schedulerPort = new M3DemoSchedulerAdapter(onError);
  const videoCall = new MockVideoCallAdapter();
  const scheduler = new RunAutoCheckSchedulerUseCase({
    seniorId: SENIOR_ID,
    seniorName: 'Elena (demo M3)',
    riskLevel: 'bajo',
    scheduler: schedulerPort,
    requests,
    eventBus,
    videoCall,
  });

  return {
    eventBus,
    requests,
    schedulerPort,
    scheduler,
    changeRiskPolicy: new ChangeRiskPolicyUseCase(scheduler, eventBus),
    sendWellbeingRequest: new SendWellbeingRequestUseCase(
      requests,
      scheduler,
      eventBus,
    ),
    videoCall,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function cameraCheckEndpoint(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  if (!base) {
    throw new Error('Configura la URL base del servidor de IA antes de enviar la foto.');
  }

  let parsed: URL;
  try {
    parsed = new URL(base);
  } catch {
    throw new Error('La URL del servidor debe incluir http:// o https://.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('La URL del servidor debe usar HTTP o HTTPS.');
  }
  return `${base}/api/ai/camera-check`;
}

function createInitialCallSession(): VideoCallSession {
  return {
    status: 'idle',
    origin: 'manual',
    elapsedSeconds: 0,
    isMuted: false,
    isCameraEnabled: true,
  };
}

function makeSosEvent(): DomainEvent {
  demoEventSequence += 1;
  const now = new Date().toISOString();
  return {
    type: 'SOSRequested',
    eventId: `m3-demo-${Date.now()}-${demoEventSequence}`,
    occurredAt: now,
    seniorId: SENIOR_ID,
    alertId: `m3-demo-sos-${demoEventSequence}`,
    requestedAt: now,
    kind: 'sos_manual',
  };
}

export function M3VerificationDemoScreen() {
  const { width } = useWindowDimensions();
  const isWideLayout = width >= 900;
  const isCompactLayout = width < 600;
  const [lastError, setLastError] = useState<string | null>(null);
  const errorHandlerRef = useRef<(error: unknown) => void>(() => {});
  errorHandlerRef.current = (error) => setLastError(errorMessage(error));
  const [services] = useState(() =>
    createDemoServices((error) => errorHandlerRef.current(error)),
  );

  const [role, setRole] = useState<DemoRole>('family');
  const [riskLevel, setRiskLevel] = useState<RiskLevel>(
    services.scheduler.currentRiskLevel,
  );
  const [nextCheckSeconds, setNextCheckSeconds] = useState(
    services.scheduler.nextAutoCheckSeconds,
  );
  const [paused, setPaused] = useState(services.scheduler.isPaused);
  const [request, setRequest] = useState<WellbeingRequest | null>(null);
  const [callSession, setCallSession] = useState(createInitialCallSession);
  const [busy, setBusy] = useState(false);
  const [lastEvent, setLastEvent] = useState('Sin eventos M3 todavía.');
  const [apiBaseUrl, setApiBaseUrl] = useState(
    process.env.EXPO_PUBLIC_API_BASE_URL ?? '',
  );
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const [cameraReady, setCameraReady] = useState(false);
  const cameraRef = useRef<CameraView | null>(null);
  const frameDiff = useMemo(() => new FrameDiffAdapter(), []);
  const cameraCapture = useMemo(
    () => new ExpoCameraMediaAdapter(() => cameraRef.current, frameDiff),
    [frameDiff],
  );

  useEffect(() => {
    const subscriptions = [
      services.eventBus.subscribe('RiskPolicyUpdated', (event) => {
        setLastEvent(
          `RiskPolicyUpdated: ${event.riskLevel}, ${event.inactivityThresholdG.toFixed(1)} g, ` +
          `${event.autoAlertIntervalMinutes} min`,
        );
      }),
      services.eventBus.subscribe('AutoWellbeingAlertFired', async (event) => {
        if (event.seniorId !== SENIOR_ID) {
          return;
        }
        setLastEvent('AutoWellbeingAlertFired: alerta de prueba disparada.');
        const nextRequest = await services.requests.findById(event.alertId);
        if (nextRequest) {
          setRequest(nextRequest);
          setRole('senior');
        }
      }),
      services.eventBus.subscribe('WellbeingRequestCreated', async (event) => {
        if (event.seniorId !== SENIOR_ID) {
          return;
        }
        const nextRequest = await services.requests.findById(event.requestId);
        if (nextRequest) {
          setRequest(nextRequest);
          setRole('senior');
          setLastEvent(`WellbeingRequestCreated: ${nextRequest.origin}.`);
        }
      }),
      services.eventBus.subscribe('WellbeingRequestResponded', async (event) => {
        if (event.seniorId === SENIOR_ID) {
          setRequest(await services.requests.findById(event.requestId));
          setLastEvent('WellbeingRequestResponded: respuesta recibida.');
        }
      }),
      services.eventBus.subscribe('WellbeingRequestEscalated', async (event) => {
        if (event.seniorId !== SENIOR_ID) {
          return;
        }
        const escalatedRequest = await services.requests.findById(event.requestId);
        if (escalatedRequest) {
          setRequest({ ...escalatedRequest, escalatedOnTimeout: true });
        }
        if (event.action === 'family_notice') {
          setCallSession(createInitialCallSession());
          setRole('family');
        } else {
          setCallSession({
            status: 'ringing',
            origin: 'risk_escalation',
            elapsedSeconds: 0,
            isMuted: false,
            isCameraEnabled: true,
          });
          setRole('senior');
        }
        setLastEvent(`WellbeingRequestEscalated: ${event.action}.`);
      }),
    ];

    void services.scheduler.start().catch((error) => errorHandlerRef.current(error));
    return () => {
      subscriptions.forEach((unsubscribe) => unsubscribe());
      void services.scheduler.dispose().catch((error) => errorHandlerRef.current(error));
    };
  }, [services]);

  useEffect(() => {
    if (callSession.status !== 'connected') {
      return;
    }
    const timer = setInterval(() => {
      setCallSession((session) => session.status === 'connected'
        ? { ...session, elapsedSeconds: session.elapsedSeconds + 1 }
        : session);
    }, 1000);
    return () => clearInterval(timer);
  }, [callSession.status]);

  async function changeRisk(level: RiskLevel): Promise<void> {
    setLastError(null);
    await services.changeRiskPolicy.execute({
      policyId: 'm3-demo-policy',
      updatedBy: FAMILY_ID,
      riskLevel: level,
    });
    setRiskLevel(level);
    setNextCheckSeconds(services.scheduler.nextAutoCheckSeconds);
  }

  async function pauseChecks(): Promise<void> {
    await services.scheduler.pause();
    setPaused(services.scheduler.isPaused);
  }

  async function resumeChecks(): Promise<void> {
    await services.scheduler.resume();
    setPaused(services.scheduler.isPaused);
  }

  async function triggerAutoCheck(): Promise<void> {
    setLastError(null);
    await services.scheduler.triggerNow();
    setNextCheckSeconds(services.scheduler.nextAutoCheckSeconds);
  }

  async function sendManualRequest(
    kind: WellbeingRequestKind,
    messagePrompt: string,
  ): Promise<void> {
    await services.sendWellbeingRequest.execute({
      seniorId: SENIOR_ID,
      kind,
      messagePrompt,
    });
  }

  async function respondWithPhotoOrVideo(): Promise<void> {
    if (!request || request.status !== 'pending') {
      throw new Error('No hay una revisión pendiente para responder.');
    }
    const endpoint = cameraCheckEndpoint(apiBaseUrl);
    if (!cameraPermission?.granted) {
      const permission = await requestCameraPermission();
      if (!permission.granted) {
        throw new Error('Se necesita permiso de cámara para responder con foto o video.');
      }
      throw new Error('Permiso concedido. Espera a que se active la cámara y vuelve a pulsar.');
    }
    if (!cameraReady || !cameraRef.current) {
      throw new Error('La cámara todavía no está lista. Vuelve a intentar en unos segundos.');
    }

    setBusy(true);
    setLastError(null);
    try {
      const media = await cameraCapture.captureTwoFramesFromCamera();
      const responder = new RespondWellbeingUseCase(
        services.requests,
        services.videoCall,
        services.eventBus,
        new ValidateSeniorCameraUseCase(
          new GeminiCameraVisionAdapter({ endpoint }),
          services.videoCall,
        ),
      );
      const updated = await responder.execute({
        seniorId: SENIOR_ID,
        requestId: request.id,
        responseType: 'photo_video',
        media,
      });
      setRequest(updated);
      if (services.videoCall.connected) {
        setCallSession({
          status: 'ringing',
          origin: 'camera_fallback',
          elapsedSeconds: 0,
          isMuted: false,
          isCameraEnabled: true,
        });
        setRole('family');
      } else {
        setRole('family');
      }
      setNextCheckSeconds(services.scheduler.nextAutoCheckSeconds);
    } finally {
      setBusy(false);
    }
  }

  async function respondWithMessage(message: string): Promise<void> {
    if (!request || request.status !== 'pending') {
      throw new Error('No hay una revisión pendiente para responder.');
    }
    const responder = new RespondWellbeingUseCase(
      services.requests,
      services.videoCall,
      services.eventBus,
    );
    const updated = await responder.execute({
      seniorId: SENIOR_ID,
      requestId: request.id,
      responseType: 'message',
      message,
    });
    setRequest(updated);
    setNextCheckSeconds(services.scheduler.nextAutoCheckSeconds);
    setRole('family');
  }

  async function startCall(origin: VideoCallOrigin = 'manual'): Promise<void> {
    await services.videoCall.startCall();
    setCallSession({
      status: 'ringing',
      origin,
      elapsedSeconds: 0,
      isMuted: false,
      isCameraEnabled: true,
    });
    setRole(role === 'senior' ? 'family' : 'senior');
  }

  async function answerCall(): Promise<void> {
    await services.videoCall.answerCall();
    setCallSession((session) => ({ ...session, status: 'connected', elapsedSeconds: 0 }));
  }

  async function declineIncomingCall(): Promise<void> {
    await services.videoCall.endCall();
    setCallSession(createInitialCallSession());
  }

  async function hangUp(): Promise<void> {
    await services.videoCall.endCall();
    setCallSession(createInitialCallSession());
  }

  async function declineCallAndRequestSos(): Promise<void> {
    await services.videoCall.endCall();
    await services.eventBus.publish(makeSosEvent());
    setCallSession(createInitialCallSession());
    setLastEvent('SOSRequested: el adulto mayor solicita ayuda.');
    setRole('family');
  }

  async function toggleMute(): Promise<void> {
    await services.videoCall.toggleMute();
    setCallSession((session) => ({ ...session, isMuted: services.videoCall.muted }));
  }

  async function toggleCamera(): Promise<void> {
    await services.videoCall.toggleCamera();
    setCallSession((session) => ({
      ...session,
      isCameraEnabled: services.videoCall.cameraEnabled,
    }));
  }

  async function escalateSos(): Promise<void> {
    await services.eventBus.publish(makeSosEvent());
    setLastEvent('SOSRequested: escalamiento manual de la demo M3.');
    if (role === 'senior') {
      setRole('family');
    }
  }

  async function runDemoAction(action: () => Promise<void>): Promise<void> {
    setLastError(null);
    try {
      await action();
    } catch (error) {
      setLastError(errorMessage(error));
    }
  }

  const verificationProps = {
    seniorName: 'Elena (demo M3)',
    riskLevel,
    nextCheckSeconds,
    autoChecksPaused: paused,
    request,
    busy,
    onRiskLevelChange: changeRisk,
    onPauseAutoChecks: pauseChecks,
    onResumeAutoChecks: resumeChecks,
    onTriggerAutoCheck: triggerAutoCheck,
    onSendRequest: sendManualRequest,
    onVideoCall: () => startCall('manual'),
    onEscalateSos: escalateSos,
  } satisfies CameraCheckPanelProps;

  return (
    <View style={styles.root}>
      <View style={[styles.roleSwitcher, isCompactLayout && styles.compactRoleSwitcher]}>
        <AppButton
          style={isCompactLayout ? styles.compactRoleButton : undefined}
          onPress={() => setRole('family')}
          variant={role === 'family' ? 'primary' : 'secondary'}
        >
          Familia · M3
        </AppButton>
        <AppButton
          style={isCompactLayout ? styles.compactRoleButton : undefined}
          onPress={() => setRole('senior')}
          variant={role === 'senior' ? 'primary' : 'secondary'}
        >
          Adulto mayor · M3
        </AppButton>
      </View>

      {role === 'family' ? (
        <View style={[styles.familyContent, isWideLayout && styles.wideFamilyContent]}>
          <View style={[styles.testControls, isWideLayout && styles.wideTestControls]}>
            <AppInput
              autoCapitalize="none"
              autoCorrect={false}
              helperText="Emulador Android: http://10.0.2.2:3000 · Teléfono: IP local del servidor"
              label="URL base del servidor Gemini"
              onChangeText={setApiBaseUrl}
              placeholder="http://10.0.2.2:3000"
              value={apiBaseUrl}
            />
            <AppText accessibilityLiveRegion="polite" style={styles.eventText}>
              {lastEvent}
            </AppText>
            <AppButton
              disabled={!request || request.status !== 'pending' || busy}
              onPress={() => void runDemoAction(() => services.schedulerPort.fireGraceNow())}
              variant="danger"
            >
              Probar vencimiento de gracia (M3)
            </AppButton>
            {lastError ? (
              <AppText accessibilityLiveRegion="polite" style={styles.error}>
                {lastError}
              </AppText>
            ) : null}
          </View>
          <View style={styles.familyScreen}>
            <VerifyTabScreen {...verificationProps} />
            {callSession.status !== 'idle' ? (
              <View style={styles.familyCall}>
                <VideoCallScreen
                  role="family"
                  session={callSession}
                  busy={busy}
                  onAnswer={answerCall}
                  onDeclineCall={declineIncomingCall}
                  onDeclineOrRequestSos={declineCallAndRequestSos}
                  onHangUp={hangUp}
                  onToggleMute={toggleMute}
                  onToggleCamera={toggleCamera}
                  onEscalateSos={escalateSos}
                />
              </View>
            ) : null}
          </View>
        </View>
      ) : (
        <View style={styles.seniorContent}>
          {request?.status !== 'pending' ? (
            <AppText style={styles.demoNotice}>
              Simulación local M3: el cambio de rol representa la pantalla del adulto mayor.
            </AppText>
          ) : null}
          {request?.status === 'pending' && cameraPermission?.granted ? (
            <CameraView
              ref={cameraRef}
              facing="front"
              onCameraReady={() => setCameraReady(true)}
              style={styles.camera}
            />
          ) : null}
          {callSession.status !== 'idle' ? (
            <View style={styles.seniorCall}>
              <VideoCallScreen
                role="senior"
                session={callSession}
                busy={busy}
                onAnswer={answerCall}
                onDeclineCall={declineIncomingCall}
                onDeclineOrRequestSos={declineCallAndRequestSos}
                onHangUp={hangUp}
                onToggleMute={toggleMute}
                onToggleCamera={toggleCamera}
                onEscalateSos={escalateSos}
              />
            </View>
          ) : null}
          {request?.status === 'responded' ? (
            <AppCard>
              <AppText accessibilityRole="header" style={styles.responseTitle} variant="subtitle">
                Respuesta enviada
              </AppText>
              <AppText style={styles.responseStatus}>
                Tu familia ya recibió tu respuesta.
              </AppText>
              <AppText>
                {request.responseMessage ?? 'Tu respuesta fue registrada correctamente.'}
              </AppText>
            </AppCard>
          ) : null}
          {!request ? (
            <AppCard>
              <AppText accessibilityRole="header" variant="subtitle">
                No hay revisiones pendientes
              </AppText>
              <AppText style={styles.demoNotice}>
                Cuando tu familia envíe una revisión, aparecerá aquí.
              </AppText>
            </AppCard>
          ) : null}
          <WellbeingAlertModal
            visible={request?.status === 'pending'}
            request={request}
            busy={busy}
            onTakePhotoOrVideo={respondWithPhotoOrVideo}
            onCallFamily={() => startCall('manual')}
            onSendMessage={respondWithMessage}
            onDismiss={() => setRole('family')}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  roleSwitcher: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  compactRoleSwitcher: {
    paddingHorizontal: spacing.sm,
  },
  compactRoleButton: {
    flexGrow: 1,
    flexBasis: '100%',
  },
  familyContent: {
    flex: 1,
  },
  wideFamilyContent: {
    flexDirection: 'row',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 1180,
  },
  testControls: {
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  wideTestControls: {
    width: 280,
    paddingRight: spacing.sm,
  },
  eventText: {
    color: colors.textMuted,
  },
  error: {
    color: colors.danger,
  },
  familyScreen: {
    flex: 1,
  },
  familyCall: {
    maxHeight: 240,
  },
  seniorContent: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.sm,
  },
  demoNotice: {
    color: colors.textMuted,
  },
  responseTitle: {
    marginBottom: spacing.xs,
  },
  responseStatus: {
    marginBottom: spacing.xs,
    color: colors.success,
    fontWeight: '700',
  },
  camera: {
    width: '100%',
    height: 220,
    borderRadius: 12,
    overflow: 'hidden',
  },
  seniorCall: {
    flex: 1,
  },
});
