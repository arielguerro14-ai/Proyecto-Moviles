import type { AlertKind } from '../../shared/roles';
import type { GpsReading } from './SensorSuite';

export type GuardianIncidentKind = Exclude<AlertKind, 'mass_alert'>;

export interface EmergencyIncident {
  readonly id: string;
  readonly kind: GuardianIncidentKind;
  readonly headline: string;
  readonly detail: string;
  readonly peakGForce: number | null;
  readonly triggeredAt: string;
  readonly coordinates: GpsReading | null;
}

export function createEmergencyIncident(input: EmergencyIncident): EmergencyIncident {
  if (!input.id.trim() || !input.headline.trim()) {
    throw new Error('El incidente necesita un identificador y un título.');
  }
  if (!Number.isFinite(Date.parse(input.triggeredAt))) {
    throw new RangeError('La fecha del incidente es inválida.');
  }
  if (input.peakGForce !== null &&
      (!Number.isFinite(input.peakGForce) || input.peakGForce < 0)) {
    throw new RangeError('El pico de aceleración es inválido.');
  }
  if (input.coordinates !== null) {
    const { latitude, longitude, accuracyMeters } = input.coordinates;
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180 ||
        !Number.isFinite(accuracyMeters) || accuracyMeters < 0) {
      throw new RangeError('Las coordenadas del incidente son inválidas.');
    }
  }

  return Object.freeze({
    ...input,
    coordinates: input.coordinates === null ? null : Object.freeze({ ...input.coordinates }),
  });
}
