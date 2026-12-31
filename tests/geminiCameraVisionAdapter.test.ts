import assert from 'node:assert/strict';
import test from 'node:test';
import { GeminiCameraVisionAdapter } from '../src/infrastructure/verification/GeminiCameraVisionAdapter';

const payload = {
  frameA: 'data:image/jpeg;base64,/9j/AA==',
  frameB: 'data:image/jpeg;base64,/9j/AA==',
  frameDiffPercent: 5,
  riskLevel: 'alto' as const,
};

test('maps a successful camera-check response to the domain model', async () => {
  const adapter = new GeminiCameraVisionAdapter({
    fetcher: async () => new Response(JSON.stringify({
      verdict: 'atencion',
      confidence: 73,
      summary: 'Se observó un cambio de postura.',
      detectedChanges: ['Postura distinta'],
      recommendedAction: 'Iniciar una videollamada.',
      frameDiffPercent: 5,
    })),
  });

  assert.deepEqual(await adapter.analyzeFrames(payload), {
    verdict: 'atencion',
    confidence: 73,
    summary: 'Se observó un cambio de postura.',
    detectedChanges: ['Postura distinta'],
    recommendedAction: 'Iniciar una videollamada.',
    frameDiffPercent: 5,
  });
});

test('preserves HTTP status and API error text on failed requests', async () => {
  const adapter = new GeminiCameraVisionAdapter({
    fetcher: async () => new Response(JSON.stringify({
      error: 'Camera analysis provider failed.',
      detail: 'Service unavailable',
    }), { status: 502 }),
  });

  await assert.rejects(
    adapter.analyzeFrames(payload),
    /Camera analysis request failed \(502\): Camera analysis provider failed\.: Service unavailable/,
  );
});
