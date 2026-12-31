import { PhoneScreenTemplate } from '../../atoms/base/PhoneScreenTemplate';
import {
  CameraCheckPanel,
  type CameraCheckPanelProps,
} from '../../organisms/verification/CameraCheckPanel';

export function VerifyTabScreen(props: CameraCheckPanelProps) {
  return (
    <PhoneScreenTemplate
      title="Verificar"
      subtitle="Revisa el estado, responde alertas y administra las verificaciones."
    >
      <CameraCheckPanel {...props} />
    </PhoneScreenTemplate>
  );
}
