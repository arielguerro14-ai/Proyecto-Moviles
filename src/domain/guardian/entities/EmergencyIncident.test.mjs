import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEmergencyIncident } from './EmergencyIncident.ts';

const sos = {
  id: 'incident-1',
  kind: 'sos_manual',
  headline: 'Solicitud de ayuda',
  detail: 'El adulto mayor presionó SOS',
  peakGForce: null,
  triggeredAt: '2026-12-29T15:00:00.000Z',
  coordinates: null,
};

test('una solicitud SOS puede registrarse sin GPS o acelerómetro', () => {
  const incident = createEmergencyIncident(sos);
  assert.equal(incident.kind, 'sos_manual');
  assert.equal(incident.coordinates, null);
  assert.equal(incident.peakGForce, null);
});

test('registra una posible caída con datos del impacto', () => {
  const incident = createEmergencyIncident({
    ...sos, kind: 'fall_detected', peakGForce: 3.12,
    coordinates: { latitude: -0.2, longitude: -78.5, accuracyMeters: 10 },
  });
  assert.equal(incident.peakGForce, 3.12);
  assert.equal(incident.coordinates.accuracyMeters, 10);
  assert.ok(Object.isFrozen(incident));
});

test('rechaza incidentes con datos inválidos', () => {
  assert.throws(() => createEmergencyIncident({ ...sos, id: '' }));
  assert.throws(() => createEmergencyIncident({ ...sos, triggeredAt: 'hoy' }), RangeError);
  assert.throws(() => createEmergencyIncident({ ...sos, peakGForce: -1 }), RangeError);
  assert.throws(() => createEmergencyIncident({
    ...sos, coordinates: { latitude: -91, longitude: 0, accuracyMeters: 10 },
  }), RangeError);
});
