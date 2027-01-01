import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSensorSuite } from './SensorSuite.ts';

const empty = {
  timestampMs: 1000,
  source: 'device',
  accelerometerG: 1,
  posture: null,
  barometerDeltaM: null,
  ambientLightLux: null,
  proximity: null,
  microphoneDb: null,
  microphoneScale: null,
  gps: null,
  batteryLevel: null,
};

test('admite sensores no disponibles sin inventar valores', () => {
  const sample = createSensorSuite(empty);
  assert.equal(sample.accelerometerG, 1);
  assert.equal(sample.barometerDeltaM, null);
  assert.equal(sample.gps, null);
});

test('modela la caída simulada de la presentación', () => {
  const sample = createSensorSuite({
    ...empty,
    source: 'simulated',
    accelerometerG: 3.12,
    posture: 'Horizontal (Caída)',
    barometerDeltaM: -1.1,
    ambientLightLux: 30,
    proximity: 'Libre',
    microphoneDb: 86,
    microphoneScale: 'simulated',
    batteryLevel: 20,
  });
  assert.equal(sample.microphoneDb, 86);
  assert.equal(sample.batteryLevel, 20);
  assert.equal(sample.source, 'simulated');
});

test('conserva el cero como una lectura válida', () => {
  const sample = createSensorSuite({ ...empty, batteryLevel: 0, ambientLightLux: 0 });
  assert.equal(sample.batteryLevel, 0);
  assert.equal(sample.ambientLightLux, 0);
});

test('rechaza coordenadas, valores y escalas inválidas', () => {
  assert.throws(() => createSensorSuite({ ...empty, batteryLevel: 101 }), RangeError);
  assert.throws(() => createSensorSuite({ ...empty, ambientLightLux: -1 }), RangeError);
  assert.throws(() => createSensorSuite({ ...empty, microphoneDb: 86 }), RangeError);
  assert.throws(() => createSensorSuite({
    ...empty, microphoneDb: 86, microphoneScale: 'simulated',
  }), RangeError);
  assert.throws(() => createSensorSuite({
    ...empty, gps: { latitude: 91, longitude: -78, accuracyMeters: 10 },
  }), RangeError);
});
