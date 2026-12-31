import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../../theme/tokens';
import { AppButton } from '../../atoms/base/AppButton';
import { AppInput } from '../../atoms/base/AppInput';
import { AppText } from '../../atoms/base/AppText';

export const QUICK_WELLBEING_REPLIES = [
  'Estoy bien.',
  'Necesito ayuda.',
  'Llámame, por favor.',
  'No puedo hablar ahora.',
] as const;

export interface QuickReplyListProps {
  readonly disabled?: boolean;
  readonly onReply: (message: string) => void | Promise<void>;
}

export function QuickReplyList({ disabled = false, onReply }: QuickReplyListProps) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(reply: string): Promise<void> {
    if (sending || disabled) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      await onReply(reply);
      setMessage('');
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : String(sendError));
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.container}>
      <AppText accessibilityRole="header" variant="subtitle">Respuesta rápida</AppText>
      <View style={styles.replies}>
        {QUICK_WELLBEING_REPLIES.map((reply) => (
          <AppButton
            key={reply}
            disabled={disabled || sending}
            onPress={() => void send(reply)}
            variant="secondary"
          >
            {reply}
          </AppButton>
        ))}
      </View>
      <AppInput
        editable={!disabled && !sending}
        label="Escribir un mensaje"
        maxLength={500}
        multiline
        onChangeText={setMessage}
        value={message}
      />
      <AppButton
        disabled={disabled || sending || !message.trim()}
        loading={sending}
        onPress={() => void send(message.trim())}
      >
        Enviar mensaje
      </AppButton>
      {error ? <AppText accessibilityLiveRegion="polite">{error}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.sm,
  },
  replies: {
    gap: spacing.xs,
  },
});
