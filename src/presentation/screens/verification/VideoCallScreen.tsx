import { PhoneScreenTemplate } from '../../atoms/base/PhoneScreenTemplate';
import {
  VideoCallOverlay,
  type VideoCallOverlayProps,
} from '../../organisms/verification/VideoCallOverlay';

export function VideoCallScreen(props: VideoCallOverlayProps) {
  return (
    <PhoneScreenTemplate
      title="Videollamada"
      subtitle={props.role === 'senior'
        ? 'Contesta o pide ayuda si no puedes hablar.'
        : 'Controles de llamada y protocolo de emergencia.'}
    >
      <VideoCallOverlay {...props} />
    </PhoneScreenTemplate>
  );
}
