import { StyleSheet } from 'react-native';
import { AppButton, type AppButtonProps } from '../base/AppButton';

export interface CallControlBtnProps extends Omit<AppButtonProps, 'children'> {
  readonly label: string;
}

export function CallControlBtn({ label, style, ...props }: CallControlBtnProps) {
  return (
    <AppButton
      {...props}
      accessibilityLabel={label}
      style={(state) => [
        styles.control,
        typeof style === 'function' ? style(state) : style,
      ]}
      variant="secondary"
    >
      {label}
    </AppButton>
  );
}

const styles = StyleSheet.create({
  control: {
    flexGrow: 1,
    minWidth: 112,
  },
});
