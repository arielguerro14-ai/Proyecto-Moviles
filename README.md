# Proyecto Móviles

Base compartida para una aplicación móvil de acompañamiento y respuesta ante
emergencias. Este repositorio contiene una página inicial (`index.html`) y los
primeros contratos de dominio, adaptadores y componentes reutilizables de la app.

## Estructura

```text
src/
├── adapters/shared/          # Adaptadores en memoria y almacenamiento asíncrono
├── application/verification/ # Casos de uso de políticas, alertas, cámara y llamadas
├── domain/
│   ├── shared/               # Roles, estados y eventos de dominio
│   └── verification/
│       ├── entities/         # Solicitudes, verificaciones de cámara y videollamadas
│       ├── services/         # Decisiones de escalamiento de riesgo
│       └── value-objects/    # Niveles y políticas de riesgo
├── ports/
│   ├── shared/               # Contratos para eventos y almacenamiento
│   └── verification/         # Contratos para cámara, IA, llamadas, solicitudes y temporizadores
└── presentation/
    ├── atoms/base/           # Componentes y plantillas de interfaz
    └── theme/                # Tokens visuales
```

### Dominio y puertos

- `roles.ts` define `UserRole`, `EmergencyStatus` y `AlertKind`.
- `events.ts` define la unión discriminada `DomainEvent` para eventos como
  `SeniorCheckedIn`, `FallDetected`, `RiskPolicyUpdated`, `AutoWellbeingAlertFired`
  y `RescueConfirmed`.
- `verification/value-objects/RiskLevel.ts` define las políticas de riesgo bajo
  (2.5 g, 240 min, 20 min de gracia), medio (2.2 g, 120 min, 10 min) y alto
  (2.0 g, 45 min, 5 min), además de generar el mensaje automático y dar formato
  a la cuenta regresiva.
- `verification/entities` modela las solicitudes de bienestar, el resultado de
  la verificación por cámara y el estado de una videollamada.
- `verification/services/RiskEscalationDomainService.ts` evalúa el estado de la
  solicitud, el nivel de riesgo y el veredicto de IA para decidir si continúa
  el monitoreo, se inicia una videollamada, se avisa a la familia o se escala a SOS.
- `ports/verification` define los contratos de captura de cámara/galería/video,
  análisis de fotogramas, videollamada, tono de llamada y programación de
  verificaciones automáticas y sus tiempos de gracia. El scheduler recibe
  callbacks de vencimiento y permite cancelar tanto el chequeo como la gracia.
- `application/verification` contiene estos casos de uso:
  - `ChangeRiskPolicyUseCase` actualiza el nivel, reinicia el contador y publica
    `RiskPolicyUpdated` con el umbral g, el intervalo y la gracia.
  - `RunAutoCheckSchedulerUseCase` controla la cuenta regresiva, el ciclo
    automático, el período de gracia, `pause()`, `resume()` y `triggerNow()`.
    Al vencer la gracia, escala a aviso familiar, videollamada o SOS según la
    política; también reinicia el ciclo ante `SeniorCheckedIn` o una respuesta.
  - `SendWellbeingRequestUseCase` crea solicitudes manuales con mensaje editable
    y tipo de respuesta.
  - `RespondWellbeingUseCase` procesa respuestas escritas, foto/video con análisis
    automático de IA o una solicitud directa de videollamada.
  - `ValidateSeniorCameraUseCase` envía ambos fotogramas, la diferencia entre
    ellos y el nivel de riesgo; si falla el análisis, informa el error e intenta
    iniciar una videollamada de respaldo.
  - `ManageVideoCallUseCase` gestiona los estados de llamada, tono, silencio,
    cámara, rechazo y solicitud SOS.
- `IWellbeingRequestRepository` define la persistencia de solicitudes; los
  adaptadores concretos todavía deben implementarse.
- `IEventBusPort` e `IStoragePort` definen contratos independientes de la
  infraestructura. `InMemoryEventBus` publica eventos de forma asíncrona y
  permite cancelar suscripciones.
- `AsyncStorageAdapter` implementa el puerto de almacenamiento mediante una
  instancia inyectada con la interfaz `AsyncKeyValueStorage`; no importa ni instala
  una biblioteca de almacenamiento concreta.

### Presentación

Los componentes de `presentation/atoms/base` son `AppButton`, `AppText`,
`AppCard`, `AppInput`, `PhoneScreenTemplate` y `RoleTabTemplate`.
`presentation/theme/tokens.ts` centraliza colores, tipografías, tamaños,
espaciados y objetivos táctiles mínimos de 44 px (general) y 64 px (adulto mayor).

Las familias tipográficas configuradas en los tokens son Nunito, Atkinson
Hyperlegible e IBM Plex Mono. La aplicación deberá cargar esas fuentes mediante
la solución de fuentes que se elija para el proyecto.

## Estado y ejecución

Esta base todavía no incluye una configuración de aplicación React Native,
ni scripts de compilación de la aplicación. Para instalar las herramientas de
prueba y ejecutar las pruebas y la comprobación de tipos:

```sh
npm install
npm test
npm run typecheck
```

Al incorporar la aplicación React Native, se deberán añadir sus dependencias,
configurar la carga de fuentes y definir los comandos de compilación.
