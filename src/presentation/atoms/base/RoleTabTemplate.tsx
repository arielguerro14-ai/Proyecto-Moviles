import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { UserRole } from '../../../domain/shared/roles';
import { colors, spacing } from '../../theme/tokens';
import { AppButton } from './AppButton';
import { AppText } from './AppText';

const roleLabels: Record<UserRole, string> = {
  senior: 'Adulto mayor',
  family: 'Familia',
  trusted: 'Persona de confianza',
};

export interface RoleTabTemplateProps {
  readonly activeRole: UserRole;
  readonly onRoleChange: (role: UserRole) => void;
  readonly children: ReactNode;
}

export function RoleTabTemplate({
  activeRole,
  children,
  onRoleChange,
}: RoleTabTemplateProps) {
  const roles = Object.keys(roleLabels) as UserRole[];

  return (
    <View style={styles.container}>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {roles.map((role) => (
          <AppButton
            key={role}
            accessibilityRole="tab"
            accessibilityState={{ selected: activeRole === role }}
            onPress={() => onRoleChange(role)}
            style={styles.tab}
            variant={activeRole === role ? 'primary' : 'secondary'}
          >
            {roleLabels[role]}
          </AppButton>
        ))}
      </View>
      <AppText accessibilityRole="header" variant="subtitle">
        {roleLabels[activeRole]}
      </AppText>
      <View style={styles.content}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    gap: spacing.md,
  },
  tabs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  tab: {
    flexGrow: 1,
  },
  content: {
    flex: 1,
  },
});
