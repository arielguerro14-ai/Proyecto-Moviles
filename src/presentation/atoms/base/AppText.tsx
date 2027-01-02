import type { ReactNode } from 'react';
import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';
import { colors, fontSizes, fonts } from '../../theme/tokens';

export type AppTextVariant = 'body' | 'caption' | 'subtitle' | 'title' | 'mono';

export interface AppTextProps extends TextProps {
  readonly children: ReactNode;
  readonly variant?: AppTextVariant;
}

const variantStyles: Record<AppTextVariant, TextStyle> = {
  body: { fontFamily: fonts.body, fontSize: fontSizes.body },
  caption: { fontFamily: fonts.body, fontSize: fontSizes.caption },
  subtitle: { fontFamily: fonts.heading, fontSize: fontSizes.subtitle, fontWeight: '700' },
  title: { fontFamily: fonts.heading, fontSize: fontSizes.title, fontWeight: '800' },
  mono: { fontFamily: fonts.mono, fontSize: fontSizes.caption },
};

export function AppText({ children, style, variant = 'body', ...props }: AppTextProps) {
  return (
    <Text {...props} style={[styles.text, variantStyles[variant], style]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: {
    color: colors.text,
    includeFontPadding: false,
    lineHeight: 22,
  },
});
