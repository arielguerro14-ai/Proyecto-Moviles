import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { VideoCallSession } from '../../../domain/verification/entities/VideoCallSession';
import { formatCountdownMmSs } from '../../../domain/verification/value-objects/RiskLevel';
import { colors, spacing } from '../../theme/tokens';
import { CallControlBtn } from '../../atoms/verification/CallControlBtn';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppText } from '../../atoms/base/AppText';

export type VideoCallOverlayRole = 'senior' | 'family';

export interface VideoCallOverlayProps {
  readonly role: VideoCallOverlayRole;
  readonly session: VideoCallSession;
  readonly busy?: boolean;
  readonly onAnswer: () => void | Promise<void>;
  readonly onDeclineCall: () => void | Promise<void>;
  readonly onDeclineOrRequestSos: () => void | Promise<void>;
  readonly onHangUp: () => void | Promise<void>;
  readonly onToggleMute: () => void | Promise<void>;
  readonly onToggleCamera: () => void | Promise<void>;
  readonly onEscalateSos: () => void | Promise<void>;
  readonly onEcu911?: () => void | Promise<void>;
}

export function VideoCallOverlay({
  busy = false,
  onAnswer,
  onDeclineCall,
  onDeclineOrRequestSos,
  onEcu911,
  onEscalateSos,
  onHangUp,
  onToggleCamera,
  onToggleMute,
  role,
  session,
}: VideoCallOverlayProps) {
  const isSenior = role === 'senior';
  const [error, setError] = useState<string | null>(null);

  async function runAction(action: () => void | Promise<void>): Promise<void> {
    setError(null);
    try {
      await action();
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : String(actionError));
    }
  }

  return (
    <AppCard
      accessibilityLabel={session.status === 'idle' ? 'Videollamada inactiva' : 'Videollamada'}
      style={styles.card}
    >
      <AppText accessibilityRole="header" style={styles.title} variant="title">
        {session.status === 'ringing'
          ? 'Llamada entrante'
          : session.status === 'connected' ? 'Llamada conectada' : 'Videollamada'}
      </AppText>
      {session.status === 'idle' ? (
        <AppText style={styles.muted}>No hay una llamada activa.</AppText>
      ) : (
        <>
          <AppText accessibilityRole="timer" style={styles.timer} variant="mono">
            {formatCountdownMmSs(session.elapsedSeconds)}
          </AppText>
          <AppText style={styles.muted}>
            Simulación local: no transmite audio o video entre dispositivos.
          </AppText>
        </>
      )}
      {error ? (
        <AppText accessibilityLiveRegion="polite" style={styles.error}>
          {error}
        </AppText>
      ) : null}

      {session.status === 'ringing' ? (
        <View style={styles.actions}>
          <AppButton disabled={busy} onPress={() => void runAction(onAnswer)} seniorFriendly>
            {isSenior ? 'CONTESTAR' : 'Contestar llamada'}
          </AppButton>
          {isSenior ? (
            <AppButton
              disabled={busy}
              onPress={() => void runAction(onDeclineOrRequestSos)}
              seniorFriendly
              variant="danger"
            >
              NO PUEDO / PEDIR SOS
            </AppButton>
          ) : (
            <AppButton
              disabled={busy}
              onPress={() => void runAction(onDeclineCall)}
              variant="secondary"
            >
              Rechazar llamada
            </AppButton>
          )}
        </View>
      ) : null}

      {session.status === 'connected' ? (
        <>
          <View style={styles.actions}>
            <CallControlBtn
              disabled={busy}
              label={session.isMuted ? 'Activar micrófono' : 'Silenciar'}
              onPress={() => void runAction(onToggleMute)}
            />
            <CallControlBtn
              disabled={busy}
              label={session.isCameraEnabled ? 'Apagar cámara' : 'Encender cámara'}
              onPress={() => void runAction(onToggleCamera)}
            />
          </View>
          <View style={styles.actions}>
            <AppButton disabled={busy} onPress={() => void runAction(onHangUp)} variant="danger">
              Finalizar llamada
            </AppButton>
            <AppButton disabled={busy} onPress={() => void runAction(onEscalateSos)} variant="danger">
              Pedir ayuda / SOS
            </AppButton>
            {!isSenior && onEcu911 ? (
              <AppButton disabled={busy} onPress={() => void runAction(onEcu911)} variant="danger">
                ECU-911
              </AppButton>
            ) : null}
          </View>
        </>
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    borderColor: colors.primary,
    borderWidth: 2,
  },
  title: {
    fontSize: 26,
  },
  muted: {
    color: colors.textMuted,
  },
  error: {
    color: colors.danger,
  },
  timer: {
    fontSize: 32,
    fontVariant: ['tabular-nums'],
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
});
