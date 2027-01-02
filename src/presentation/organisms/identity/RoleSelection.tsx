import { Pressable, StyleSheet, View } from 'react-native';
import type { UserRole } from '../../../domain/shared/roles';
import { AppText } from '../../atoms/base/AppText';
import { RoleBadge } from '../../atoms/identity/RoleBadge';
import { colors, spacing, touchTargets } from '../../theme/tokens';

export interface RoleOption {
  readonly role: UserRole;
  readonly title: string;
  readonly description: string;
}

export const ROLE_OPTIONS: readonly RoleOption[] = [
  {
    role: 'senior',
    title: 'Adulto mayor',
    description:
      'Pantalla simple con botones grandes "Estoy Bien", SOS y verificación rápida.',
  },
  {
    role: 'family',
    title: 'Familiar',
    description:
      'Monitorea alertas, configura el nivel de riesgo y administra el código de confianza.',
  },
  {
    role: 'trusted',
    title: 'Persona de confianza',
    description:
      'Vecino o cercano invitado con código CONF-XXXX para acudir ante emergencias.',
  },
];

export interface RoleSelectionProps {
  readonly selectedRole: UserRole | null;
  readonly onSelectRole: (role: UserRole) => void;
  readonly disabled?: boolean;
}

export function RoleSelection({
  disabled = false,
  onSelectRole,
  selectedRole,
}: RoleSelectionProps) {
  return (
    <View accessibilityRole="radiogroup" style={styles.container}>
      {ROLE_OPTIONS.map((option) => {
        const selected = selectedRole === option.role;
        return (
          <Pressable
            key={option.role}
            accessibilityLabel={`${option.title}. ${option.description}`}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            disabled={disabled}
            onPress={() => onSelectRole(option.role)}
            style={(state) => [
              styles.card,
              selected && styles.selectedCard,
              state.pressed && !disabled && styles.pressedCard,
              disabled && styles.disabledCard,
            ]}
          >
            <View style={styles.cardHeader}>
              <RoleBadge role={option.role} />
              {selected ? (
                <AppText style={styles.selectedTag} variant="caption">
                  Seleccionado
                </AppText>
              ) : null}
            </View>
            <AppText variant="subtitle">{option.title}</AppText>
            <AppText style={styles.description}>{option.description}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export const RoleSelectionOrganism = RoleSelection;

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  card: {
    minHeight: touchTargets.senior,
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  selectedCard: {
    borderColor: colors.primary,
    backgroundColor: `${colors.primary}0B`,
  },
  pressedCard: {
    opacity: 0.86,
  },
  disabledCard: {
    opacity: 0.6,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  selectedTag: {
    color: colors.primary,
    fontWeight: '700',
  },
  description: {
    color: colors.textMuted,
  },
});

