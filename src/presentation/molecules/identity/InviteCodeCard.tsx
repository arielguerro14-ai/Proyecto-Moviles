import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { IClipboardPort } from '../../../ports/identity/IClipboardPort';
import { AppButton } from '../../atoms/base/AppButton';
import { AppCard } from '../../atoms/base/AppCard';
import { AppText } from '../../atoms/base/AppText';
import { colors, fontSizes, fonts, spacing } from '../../theme/tokens';

export interface InviteCodeCardProps {
  readonly code: string;
  readonly title?: string;
  readonly description?: string;
  readonly clipboard?: IClipboardPort;
  readonly onCopy?: (code: string) => Promise<boolean>;
  readonly onRegenerate?: () => Promise<void> | void;
  readonly regenerating?: boolean;
  readonly disabled?: boolean;
  readonly seniorFriendly?: boolean;
}

export function InviteCodeCard({
  clipboard,
  code,
  description = 'Comparte este código solo con personas elegidas por tu familia.',
  disabled = false,
  onCopy,
  onRegenerate,
  regenerating = false,
  seniorFriendly = false,
  title = 'Código de invitación',
}: InviteCodeCardProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  useEffect(() => {
    if (!copied) {
      return;
    }

    const timer = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(timer);
  }, [copied]);

  async function handleCopy(): Promise<void> {
    setCopyError(null);
    let ok = false;

    if (onCopy) {
      ok = await onCopy(code);
    } else if (clipboard) {
      ok = await clipboard.copyText(code);
    } else {
      const nav = (globalThis as {
        navigator?: { clipboard?: { writeText?: (text: string) => Promise<void> } };
      }).navigator;
      if (nav?.clipboard && typeof nav.clipboard.writeText === 'function') {
        try {
          await nav.clipboard.writeText(code);
          ok = true;
        } catch {
          ok = false;
        }
      }
    }

    if (ok) {
      setCopied(true);
    } else {
      setCopyError('No se pudo copiar automáticamente. Cópialo manualmente.');
    }
  }

  return (
    <AppCard style={styles.card}>
      <AppText accessibilityRole="header" variant="subtitle">
        {title}
      </AppText>
      <AppText style={styles.description} variant="caption">
        {description}
      </AppText>

      <View
        accessibilityLabel={`${title}: ${code}`}
        accessibilityRole="text"
        style={styles.codeBox}
      >
        <AppText style={styles.codeText}>{code}</AppText>
      </View>

      <View style={styles.actions}>
        <AppButton
          disabled={disabled || regenerating}
          onPress={() => void handleCopy()}
          seniorFriendly={seniorFriendly}
          style={styles.actionButton}
          variant="primary"
        >
          {copied ? 'Código copiado' : 'Copiar código'}
        </AppButton>

        {onRegenerate ? (
          <AppButton
            disabled={disabled}
            loading={regenerating}
            onPress={() => void onRegenerate()}
            seniorFriendly={seniorFriendly}
            style={styles.actionButton}
            variant="secondary"
          >
            Renovar
          </AppButton>
        ) : null}
      </View>

      {copied ? (
        <AppText accessibilityLiveRegion="polite" style={styles.copiedText} variant="caption">
          Código copiado al portapapeles.
        </AppText>
      ) : null}

      {copyError ? (
        <AppText accessibilityLiveRegion="polite" style={styles.errorText} variant="caption">
          {copyError}
        </AppText>
      ) : null}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
  },
  description: {
    color: colors.textMuted,
  },
  codeBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  codeText: {
    fontFamily: fonts.mono,
    fontSize: fontSizes.title,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    letterSpacing: 2,
    color: colors.text,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  actionButton: {
    flexGrow: 1,
  },
  copiedText: {
    color: colors.success,
    fontWeight: '700',
  },
  errorText: {
    color: colors.danger,
  },
});

