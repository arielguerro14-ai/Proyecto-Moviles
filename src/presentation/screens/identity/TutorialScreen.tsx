import { PhoneScreenTemplate } from '../../atoms/base/PhoneScreenTemplate';
import {
  WelcomeTutorial,
  type WelcomeTutorialProps,
} from '../../organisms/identity/WelcomeTutorial';

export type TutorialScreenProps = WelcomeTutorialProps;

export function TutorialScreen(props: TutorialScreenProps) {
  return (
    <PhoneScreenTemplate
      subtitle="Conoce cómo te protege TAITA en 4 pasos rápidos."
      title="Bienvenido a TAITA"
    >
      <WelcomeTutorial {...props} />
    </PhoneScreenTemplate>
  );
}

