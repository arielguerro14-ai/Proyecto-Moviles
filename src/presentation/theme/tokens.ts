export const colors = {
  background: '#F4F7FB',
  surface: '#FFFFFF',
  primary: '#2563EB',
  success: '#059669',
  danger: '#E11D48',
  warning: '#D97706',
  text: '#0F172A',
  textMuted: '#475569',
  border: '#CBD5E1',
} as const;

export const fonts = {
  heading: 'Nunito',
  body: 'Atkinson Hyperlegible',
  mono: 'IBM Plex Mono',
} as const;

export const fontSizes = {
  caption: 14,
  body: 16,
  subtitle: 20,
  title: 28,
  display: 36,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const touchTargets = {
  general: 44,
  senior: 64,
} as const;

export const tokens = {
  colors,
  fonts,
  fontSizes,
  spacing,
  touchTargets,
} as const;
