import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import express from 'express';
import {
  createCameraCheckRouter,
  type CameraCheckInput,
  type CameraCheckModel,
  type CameraCheckResult,
} from '../server/cameraCheckRoute';

const image = 'data:image/jpeg;base64,/9j/AA==';

class FakeCameraCheckModel implements CameraCheckModel {
  input: CameraCheckInput | null = null;

  async analyze(input: CameraCheckInput): Promise<CameraCheckResult> {
    this.input = input;
    return {
      verdict: 'bien',
      confidence: 91,
      summary: 'La imagen no muestra señales evidentes de emergencia.',
      detectedChanges: ['La postura se mantiene estable.'],
      recommendedAction: 'Continuar el monitoreo.',
      frameDiffPercent: input.frameDiffPercent,
    };
  }
}

async function withApi(
  run: (url: string, model: FakeCameraCheckModel) => Promise<void>,
): Promise<void> {
  const model = new FakeCameraCheckModel();
  const app = express();
  app.use(createCameraCheckRouter(model));
  const server = app.listen(0);
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');

  try {
    await run(`http://127.0.0.1:${address.port}/api/ai/camera-check`, model);
  } finally {
    server.close();
    await once(server, 'close');
  }
}

test('validates image MIME and forwards accepted camera data to the model', async () => {
  await withApi(async (url, model) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        frameA: image,
        frameB: image,
        frameDiffPercent: 4.5,
        riskLevel: 'medio',
      }),
    });

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), {
      verdict: 'bien',
      confidence: 91,
      summary: 'La imagen no muestra señales evidentes de emergencia.',
      detectedChanges: ['La postura se mantiene estable.'],
      recommendedAction: 'Continuar el monitoreo.',
      frameDiffPercent: 4.5,
    });
    assert.equal(model.input?.riskLevel, 'medio');
  });
});

test('rejects a MIME type that does not match the encoded image bytes', async () => {
  await withApi(async (url, model) => {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        frameA: image.replace('image/jpeg', 'image/png'),
        frameB: image,
        frameDiffPercent: 0,
        riskLevel: 'bajo',
      }),
    });

    assert.equal(response.status, 400);
    assert.equal(model.input, null);
  });
});
