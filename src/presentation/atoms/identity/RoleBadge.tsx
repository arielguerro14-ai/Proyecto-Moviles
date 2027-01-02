import { StyleSheet, View } from 'react-native';
import type { UserRole } from '../../../domain/shared/roles';
import { colors, fonts, spacing } from '../../theme/tokens';
import { AppText } from '../base/AppText';

interface RoleBadgeMeta {
  readonly shortCode: string;
  readonly label: string;
  readonly color: string;
}

const ROLE_META: Record<UserRole, RoleBadgeMeta> = {
  senior: {
    shortCode: 'AM',
    label: 'Adulto mayor',
    color: colors.success,
  },
  family: {
    shortCode: 'FM',
    label: 'Familiar',
    color: colors.primary,
  },
  trusted: {
    shortCode: 'CF',
    label: 'Persona de confianza',
    color: colors.warning,
  },
};

export interface RoleBadgeProps {
  readonly role: UserRole;
  readonly compact?: boolean;
}

export function RoleBadge({ compact = false, role }: RoleBadgeProps) {
  const meta = ROLE_META[role];

  return (
    <View
      accessibilityLabel={`Rol: ${meta.label}`}
      accessibilityRole="text"
      style={[
        styles.badge,
        {
          borderColor: meta.color,
          backgroundColor: `${meta.color}14`,
        },
      ]}
    >
      <AppText style={[styles.code, { color: meta.color }]} variant="mono">
        {meta.shortCode}
      </AppText>
      {!compact ? (
        <AppText style={[styles.label, { color: meta.color }]} variant="caption">
          {meta.label}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderRadius: 999,
  },
  code: {
    fontFamily: fonts.mono,
    fontWeight: '700',
  },
  label: {
    fontWeight: '700',
  },
});

