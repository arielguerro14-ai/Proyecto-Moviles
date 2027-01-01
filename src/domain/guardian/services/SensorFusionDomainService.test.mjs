import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SensorFusionDomainService } from './SensorFusionDomainService.ts';
import { createSensorSuite } from '../entities/SensorSuite.ts';

const policy = { fallThresholdG: 2.5, inactivityMs: 240 * 60 * 1000 };
const normal = {
  timestampMs: 0, source: 'simulated', accelerometerG: 1, posture: 'Vertical',
  barometerDeltaM: 0, ambientLightLux: 100, proximity: 'Libre',
  microphoneDb: 30, microphoneScale: 'simulated', gps: null, batteryLevel: 80,
};
const fall = {
  ...normal, accelerometerG: 3.12, posture: 'Horizontal (Caída)',
  barometerDeltaM: -1.1, microphoneDb: 86,
};
const still = {
  ...normal, posture: 'Reposo', ambientLightLux: 2, proximity: 'En bolsillo / mesa',
};

test('detecta el escenario de caída simulado del proyecto', () => {
  const result = new SensorFusionDomainService().evaluate(createSensorSuite(fall), policy);
  assert.equal(result.possibleImpact, true);
  assert.equal(result.possibleFall, true);
});

test('un golpe aislado no confirma una posible caída multisensor', () => {
  const result = new SensorFusionDomainService().evaluate(
    createSensorSuite({ ...normal, accelerometerG: 3.12 }), policy,
  );
  assert.equal(result.possibleImpact, true);
  assert.equal(result.possibleFall, false);
});

test('adapta el umbral según la política de riesgo', () => {
  const sample = createSensorSuite({ ...fall, accelerometerG: 2.2 });
  const service = new SensorFusionDomainService();
  assert.equal(service.evaluate(sample, policy).possibleFall, false);
  assert.equal(service.evaluate(sample, { ...policy, fallThresholdG: 2.2 }).possibleFall, true);
});

test('no inventa datos de sensores ausentes ni confunde dBFS con dB SPL', () => {
  const service = new SensorFusionDomainService();
  const sample = createSensorSuite({ ...fall, barometerDeltaM: null });
  assert.equal(service.evaluate(sample, policy).missingFallEvidence, true);
  assert.equal(service.evaluate(sample, policy).possibleFall, false);
  const dbfs = createSensorSuite({ ...fall, source: 'device', microphoneDb: -3, microphoneScale: 'dBFS' });
  assert.equal(service.evaluate(dbfs, policy).possibleFall, false);
});

test('inactividad abre una comprobación y admite reinicio por check-in', () => {
  const service = new SensorFusionDomainService();
  const demoPolicy = { ...policy, inactivityMs: 2000 };
  assert.equal(service.evaluate(createSensorSuite(still), demoPolicy).inactivityCheck, false);
  assert.equal(service.evaluate(createSensorSuite({ ...still, timestampMs: 1000 }), demoPolicy).inactivityCheck, false);
  assert.equal(service.evaluate(createSensorSuite({ ...still, timestampMs: 2000 }), demoPolicy).inactivityCheck, true);
  service.resetInactivity();
  assert.equal(service.evaluate(createSensorSuite({ ...still, timestampMs: 2001 }), demoPolicy).inactivityCheck, false);
});

test('una interrupción larga del monitoreo no cuenta como inactividad continua', () => {
  const service = new SensorFusionDomainService();
  service.evaluate(createSensorSuite(still), policy);
  assert.equal(service.evaluate(createSensorSuite({ ...still, timestampMs: policy.inactivityMs }), policy).inactivityCheck, false);
});

test('detecta batería baja y conserva sólo 38 muestras', () => {
  const service = new SensorFusionDomainService();
  for (let timestampMs = 0; timestampMs < 45; timestampMs++) {
    service.evaluate(createSensorSuite({ ...normal, timestampMs }), policy);
  }
  const result = service.evaluate(createSensorSuite({ ...normal, timestampMs: 45, batteryLevel: 20 }), policy);
  assert.equal(result.lowBattery, true);
  assert.equal(result.gForceHistory.length, 38);
});
