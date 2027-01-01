import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GForce } from './GForce.ts';

test('calcula la magnitud de los tres ejes', () => {
  assert.equal(GForce.fromAxes(3, 4, 0).value, 5);
  assert.equal(GForce.fromAxes(-3, -4, 0).value, 5);
});

test('un teléfono quieto con gravedad se clasifica como normal', () => {
  assert.equal(GForce.fromAxes(0, 0, 1).classify(), 'normal');
});

test('los valores cercanos a cero no se confunden con una caída confirmada', () => {
  assert.equal(GForce.fromMagnitude(0.05).classify(), 'near_zero');
  assert.equal(GForce.fromMagnitude(0.051).classify(), 'normal');
});

test('el umbral de impacto es inclusivo y se puede ajustar según el riesgo', () => {
  assert.equal(GForce.fromMagnitude(2.5).classify(), 'impact');
  assert.equal(GForce.fromMagnitude(2.49).classify(), 'normal');
  assert.equal(GForce.fromMagnitude(2.2).classify(2.2), 'impact');
  assert.equal(GForce.fromMagnitude(2).classify(2), 'impact');
  assert.equal(GForce.fromMagnitude(3.12).classify(), 'impact');
});

test('rechaza datos y umbrales inválidos', () => {
  assert.throws(() => GForce.fromAxes(NaN, 0, 1), RangeError);
  assert.throws(() => GForce.fromMagnitude(-1), RangeError);
  assert.throws(() => GForce.fromMagnitude(Infinity), RangeError);
  assert.throws(() => GForce.fromMagnitude(1).classify(0.05), RangeError);
});
