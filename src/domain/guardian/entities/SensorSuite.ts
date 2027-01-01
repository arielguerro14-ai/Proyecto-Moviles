export type Posture = 'Vertical' | 'Horizontal (Caída)' | 'Reposo';
export type Proximity = 'Libre' | 'En bolsillo / mesa';
export type MicrophoneScale = 'dBFS' | 'dB_SPL' | 'simulated';

export interface GpsReading {
  readonly latitude: number;
  readonly longitude: number;
  readonly accuracyMeters: number;
}

// null indica que la lectura no está disponible o falta permiso.
// La batería es un recurso adicional, separado de los siete sensores.
export interface SensorSuite {
  readonly timestampMs: number;
  readonly source: 'device' | 'simulated';
  readonly accelerometerG: number | null;
  readonly posture: Posture | null;
  readonly barometerDeltaM: number | null;
  readonly ambientLightLux: number | null;
  readonly proximity: Proximity | null;
  readonly microphoneDb: number | null;
  readonly microphoneScale: MicrophoneScale | null;
  readonly gps: GpsReading | null;
  readonly batteryLevel: number | null;
}

function validateNumber(
  name: string,
  value: number | null,
  min = -Infinity,
  max = Infinity,
): void {
  if (value !== null && (!Number.isFinite(value) || value < min || value > max)) {
    throw new RangeError('Lectura inválida: ' + name);
  }
}

export function createSensorSuite(readings: SensorSuite): SensorSuite {
  validateNumber('hora', readings.timestampMs, 0);
  validateNumber('acelerómetro', readings.accelerometerG, 0);
  validateNumber('barómetro', readings.barometerDeltaM);
  validateNumber('luz ambiental', readings.ambientLightLux, 0);
  validateNumber('micrófono', readings.microphoneDb);
  validateNumber('batería', readings.batteryLevel, 0, 100);

  if ((readings.microphoneDb === null) !== (readings.microphoneScale === null)) {
    throw new RangeError('La lectura del micrófono debe indicar su escala.');
  }
  if (readings.source === 'device' && readings.microphoneScale === 'simulated') {
    throw new RangeError('Una lectura simulada debe identificarse como tal.');
  }

  if (readings.gps !== null) {
    validateNumber('latitud', readings.gps.latitude, -90, 90);
    validateNumber('longitud', readings.gps.longitude, -180, 180);
    validateNumber('precisión GPS', readings.gps.accuracyMeters, 0);
  }

  return Object.freeze({
    ...readings,
    gps: readings.gps === null ? null : Object.freeze({ ...readings.gps }),
  });
}
