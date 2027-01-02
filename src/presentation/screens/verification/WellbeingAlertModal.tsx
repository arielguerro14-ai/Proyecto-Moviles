import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import type { WellbeingRequest } from '../../../domain/verification/entities/WellbeingRequest';
import { colors, spacing } from '../../theme/tokens';
import { QuickReplyList } from '../../molecules/verification/QuickReplyList';
import { SeniorWellbeingAlertOverlay } from '../../organisms/verification/SeniorWellbeingAlertOverlay';
import { AppButton } from '../../atoms/base/AppButton';
import { AppText } from '../../atoms/base/AppText';

export interface WellbeingAlertModalProps {
  readonly visible: boolean;
  readonly request: WellbeingRequest | null;
  readonly busy?: boolean;
  readonly onTakePhotoOrVideo: () => void | Promise<void>;
  readonly onCallFamily: () => void | Promise<void>;
  readonly onSendMessage: (message: string) => void | Promise<void>;
  readonly onDismiss: () => void;
}

export function WellbeingAlertModal({
  busy = false,
  onCallFamily,
  onDismiss,
  onSendMessage,
  onTakePhotoOrVideo,
  request,
  visible,
}: WellbeingAlertModalProps) {
  const [showMessageComposer, setShowMessageComposer] = useState(false);

  return (
    <Modal
      animationType="fade"
      onRequestClose={onDismiss}
      statusBarTranslucent
      transparent
      visible={visible && request !== null}
    >
      <View accessibilityViewIsModal style={styles.backdrop}>
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {request ? (
            <>
              <SeniorWellbeingAlertOverlay
                busy={busy}
                onCallFamily={onCallFamily}
                onSendMessage={() => setShowMessageComposer(true)}
                onTakePhotoOrVideo={onTakePhotoOrVideo}
                request={request}
              />
              {showMessageComposer ? (
                <View style={styles.composer}>
                  <AppText accessibilityRole="header" variant="subtitle">
                    Elige una respuesta o escribe un mensaje
                  </AppText>
                  <QuickReplyList disabled={busy} onReply={onSendMessage} />
                  <AppButton
                    disabled={busy}
                    onPress={() => setShowMessageComposer(false)}
                    variant="secondary"
                  >
                    Volver
                  </AppButton>
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.md,
    backgroundColor: '#0F172ACC',
  },
  content: {
    flexGrow: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  composer: {
    width: '100%',
    maxWidth: 640,
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 20,
    backgroundColor: colors.surface,
  },
});
