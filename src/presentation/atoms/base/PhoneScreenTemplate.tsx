import type { ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
  type ViewStyle,
} from 'react-native';
import { colors, spacing } from '../../theme/tokens';
import { AppText } from './AppText';

export interface PhoneScreenTemplateProps {
  readonly children: ReactNode;
  readonly title?: string;
  readonly subtitle?: string;
  readonly scrollable?: boolean;
  readonly contentContainerStyle?: ViewStyle;
  readonly scrollViewProps?: Omit<ScrollViewProps, 'children' | 'contentContainerStyle'>;
}

export function PhoneScreenTemplate({
  children,
  contentContainerStyle,
  scrollable = true,
  scrollViewProps,
  subtitle,
  title,
}: PhoneScreenTemplateProps) {
  const content = (
    <>
      {title ? <AppText accessibilityRole="header" variant="title">{title}</AppText> : null}
      {subtitle ? <AppText style={styles.subtitle}>{subtitle}</AppText> : null}
      {children}
    </>
  );

  return (
    <View style={styles.screen}>
      {scrollable ? (
        <ScrollView
          {...scrollViewProps}
          contentContainerStyle={[styles.content, contentContainerStyle]}
          keyboardShouldPersistTaps="handled"
        >
          {content}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fixedContent, contentContainerStyle]}>
          {content}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    gap: spacing.md,
    padding: spacing.md,
  },
  fixedContent: {
    flex: 1,
  },
  subtitle: {
    color: colors.textMuted,
  },
});
