import assert from 'node:assert/strict';
import test from 'node:test';
import * as jpeg from 'jpeg-js';
import { FrameDiffAdapter } from '../src/infrastructure/verification/FrameDiffAdapter';

function createFrame(
  width: number,
  height: number,
  color: readonly [number, number, number],
): string {
  const pixels = new Uint8Array(width * height * 4);
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index] = color[0];
    pixels[index + 1] = color[1];
    pixels[index + 2] = color[2];
    pixels[index + 3] = 255;
  }
  const encoded = jpeg.encode({ data: pixels, width, height }, 100);
  return `data:image/jpeg;base64,${encoded.data.toString('base64')}`;
}

test('calculates zero difference for matching frames and a positive value for changed pixels', () => {
  const adapter = new FrameDiffAdapter();
  const darkFrame = createFrame(2, 2, [0, 0, 0]);
  const lightFrame = createFrame(2, 2, [255, 255, 255]);

  assert.equal(adapter.calculateDiffPercent(darkFrame, darkFrame), 0);
  assert.ok(adapter.calculateDiffPercent(darkFrame, lightFrame) > 0);
});

test('rejects frames with incompatible dimensions', () => {
  const adapter = new FrameDiffAdapter();

  assert.throws(
    () => adapter.calculateDiffPercent(
      createFrame(1, 1, [0, 0, 0]),
      createFrame(2, 1, [0, 0, 0]),
    ),
    /matching dimensions/,
  );
});
