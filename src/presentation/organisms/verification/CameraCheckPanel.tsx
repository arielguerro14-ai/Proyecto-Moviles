import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { WellbeingRequest } from '../../../domain/verification/entities/WellbeingRequest';
import type { RiskLevel, WellbeingRequestKind } from '../../../domain/verification/value-objects/RiskLevel';
import { colors, spacing } from '../../theme/tokens';
import { AiVerdictCard } from '../../molecules/verification/AiVerdictCard';
import { AutoScheduleBanner } from '../../molecules/verification/AutoScheduleBanner';
import { RiskLevelSelector } from '../../molecules/verification/RiskLevelSelector';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppInput } from '../../atoms/base/AppInput';
import { AppText } from '../../atoms/base/AppText';

export interface CameraCheckPanelProps {
  readonly seniorName: string;
  readonly riskLevel: RiskLevel;
  readonly nextCheckSeconds: number;
  readonly autoChecksPaused: boolean;
  readonly request: WellbeingRequest | null;
  readonly busy?: boolean;
  readonly onRiskLevelChange: (level: RiskLevel) => void | Promise<void>;
  readonly onPauseAutoChecks: () => void | Promise<void>;
  readonly onResumeAutoChecks: () => void | Promise<void>;
  readonly onTriggerAutoCheck: () => void | Promise<void>;
  readonly onSendRequest: (
    kind: WellbeingRequestKind,
    messagePrompt: string,
  ) => void | Promise<void>;
  readonly onVideoCall: () => void | Promise<void>;
  readonly onEscalateSos: () => void | Promise<void>;
}

const kindOptions: readonly { readonly value: WellbeingRequestKind; readonly label: string }[] = [
  { value: 'photo_video', label: 'Foto o video' },
  { value: 'message_or_media', label: 'Mensaje o archivo' },
];

export function CameraCheckPanel({
  autoChecksPaused,
  busy = false,
  nextCheckSeconds,
  onEscalateSos,
  onPauseAutoChecks,
  onResumeAutoChecks,
  onRiskLevelChange,
  onSendRequest,
  onTriggerAutoCheck,
  onVideoCall,
  request,
  riskLevel,
  seniorName,
}: CameraCheckPanelProps) {
  const [kind, setKind] = useState<WellbeingRequestKind>('photo_video');
  const [messagePrompt, setMessagePrompt] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function runAction(action: () => void | Promise<void>): Promise<void> {
    setError(null);
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : String(actionError));
    }
  }

  async function sendRequest(): Promise<void> {
    if (sending || busy || request?.status === 'pending') {
      return;
    }
    const text = messagePrompt.trim() ||
      `Hola ${seniorName}, queremos confirmar que estás bien.`;
    setSending(true);
    setError(null);
    try {
      await onSendRequest(kind, text);
      setMessagePrompt('');
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : String(sendError));
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.container}>
      <AppCard>
        <AppText accessibilityRole="header" variant="title">Verificar bienestar</AppText>
        <AppText style={styles.muted}>Adulto mayor: {seniorName}</AppText>
        <AppText>
          Nivel actual: {riskLevel}. Las revisiones automáticas respetan el período de gracia
          de esa política.
        </AppText>
      </AppCard>

      <AutoScheduleBanner
        busy={busy}
        hasPendingRequest={request?.status === 'pending'}
        nextCheckSeconds={nextCheckSeconds}
        onToggle={() => void runAction(
          autoChecksPaused ? onResumeAutoChecks : onPauseAutoChecks,
        )}
        onTriggerNow={() => void runAction(onTriggerAutoCheck)}
        paused={autoChecksPaused}
        riskLevel={riskLevel}
      />

      <AppCard>
        <RiskLevelSelector
          disabled={busy}
          onChange={(level) => void runAction(() => onRiskLevelChange(level))}
          value={riskLevel}
        />
      </AppCard>

      <AppCard>
        <AppText accessibilityRole="header" variant="subtitle">Enviar una revisión</AppText>
        <View accessibilityRole="radiogroup" style={styles.kindOptions}>
          {kindOptions.map((option) => (
            <AppButton
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: kind === option.value }}
              disabled={busy || sending}
              onPress={() => setKind(option.value)}
              variant={kind === option.value ? 'primary' : 'secondary'}
            >
              {option.label}
            </AppButton>
          ))}
        </View>
        <AppInput
          editable={!busy && !sending}
          label="Mensaje para la persona mayor"
          maxLength={500}
          multiline
          onChangeText={setMessagePrompt}
          placeholder={`Hola ${seniorName}, ¿cómo te encuentras?`}
          value={messagePrompt}
        />
        <AppButton
          disabled={busy || sending || request?.status === 'pending'}
          loading={sending}
          onPress={() => void sendRequest()}
        >
          Enviar solicitud
        </AppButton>
        {request?.status === 'pending' ? (
          <AppText style={styles.muted}>Hay una solicitud pendiente; espera su respuesta.</AppText>
        ) : null}
      </AppCard>

      <AppCard>
        <AppText accessibilityRole="header" variant="subtitle">Estado en vivo</AppText>
        {!request ? (
          <AppText style={styles.muted}>No hay una revisión activa.</AppText>
        ) : (
          <>
            <AppText>
              {request.origin === 'auto_risk_timer' ? 'Revisión automática' : 'Mensaje de tu familia'}
              {' · '}{request.riskLevel}
            </AppText>
            <AppText>{request.messagePrompt}</AppText>
            <AppText style={styles.muted}>
              {request.status === 'pending'
                ? request.isAnalyzingAi ? 'Analizando respuesta…' : 'Esperando respuesta'
                : 'Respuesta recibida'}
            </AppText>
            {request.responseMessage ? <AppText>{request.responseMessage}</AppText> : null}
            {request.aiError ? (
              <AppText accessibilityLiveRegion="polite" style={styles.error}>
                {request.aiError}
              </AppText>
            ) : null}
          </>
        )}
      </AppCard>

      <AiVerdictCard
        analysis={request?.aiAnalysis ?? null}
        frameDiffPercent={request?.media?.frameDiffPercent}
        onEscalateSos={() => void runAction(onEscalateSos)}
        onVideoCall={() => void runAction(onVideoCall)}
      />
      {error ? <AppText accessibilityLiveRegion="polite" style={styles.error}>{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  muted: {
    color: colors.textMuted,
  },
  error: {
    color: colors.danger,
  },
  kindOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
