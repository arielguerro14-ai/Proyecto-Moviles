import type { ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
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
  const { width } = useWindowDimensions();
  const compact = width < 600;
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
          contentContainerStyle={[
            styles.content,
            styles.responsiveContent,
            compact && styles.compactContent,
            contentContainerStyle,
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {content}
        </ScrollView>
      ) : (
        <View
          style={[
            styles.content,
            styles.responsiveContent,
            styles.fixedContent,
            compact && styles.compactContent,
            contentContainerStyle,
          ]}
        >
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
  responsiveContent: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 1180,
  },
  compactContent: {
    paddingHorizontal: spacing.sm,
  },
  fixedContent: {
    flex: 1,
  },
  subtitle: {
    color: colors.textMuted,
    lineHeight: 22,
  },
});
