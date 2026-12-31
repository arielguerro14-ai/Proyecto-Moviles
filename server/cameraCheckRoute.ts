import { GoogleGenAI, Type } from '@google/genai';
import express, { type ErrorRequestHandler, type Request, type Response } from 'express';

const MAX_FRAME_BYTES = 4 * 1024 * 1024;
const MAX_BODY_BYTES = '12mb';
const MODEL_ID = 'gemini-2.5-flash';
const RISK_LEVELS = new Set(['bajo', 'medio', 'alto']);
const IMAGE_DATA_URL = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/i;

export interface CameraCheckInput {
  readonly frameA: string;
  readonly frameB: string;
  readonly frameDiffPercent: number;
  readonly riskLevel: 'bajo' | 'medio' | 'alto';
}

export interface CameraCheckResult {
  readonly verdict: 'bien' | 'atencion' | 'emergencia';
  readonly confidence: number;
  readonly summary: string;
  readonly detectedChanges: readonly string[];
  readonly recommendedAction: string;
  readonly frameDiffPercent: number;
}

export interface CameraCheckModel {
  analyze(input: CameraCheckInput): Promise<CameraCheckResult>;
}

class GeminiCameraCheckModel implements CameraCheckModel {
  private readonly client: GoogleGenAI;

  constructor(apiKey: string) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async analyze(input: CameraCheckInput): Promise<CameraCheckResult> {
    const frameA = parseImageData(input.frameA, 'frameA');
    const frameB = parseImageData(input.frameB, 'frameB');
    const response = await this.client.models.generateContent({
      model: MODEL_ID,
      contents: [{
        role: 'user',
        parts: [
          {
            text:
              `Evalúa con cautela el bienestar de una persona mayor. Nivel de riesgo: ${input.riskLevel}. ` +
              `Diferencia visual calculada localmente: ${input.frameDiffPercent}%. ` +
              'Responde solo con el esquema solicitado. No infieras una emergencia únicamente por falta de visibilidad.',
          },
          { inlineData: { mimeType: frameA.mimeType, data: frameA.data } },
          { inlineData: { mimeType: frameB.mimeType, data: frameB.data } },
        ],
      }],
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verdict: { type: Type.STRING, enum: ['bien', 'atencion', 'emergencia'] },
            confidence: { type: Type.INTEGER },
            summary: { type: Type.STRING },
            detectedChanges: { type: Type.ARRAY, items: { type: Type.STRING } },
            recommendedAction: { type: Type.STRING },
          },
          required: [
            'verdict',
            'confidence',
            'summary',
            'detectedChanges',
            'recommendedAction',
          ],
        },
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error('The camera analysis model returned no content.');
    }

    const parsed: unknown = JSON.parse(text);
    if (!isCameraCheckResult(parsed)) {
      throw new Error('The camera analysis model returned invalid structured content.');
    }
    return { ...parsed, frameDiffPercent: input.frameDiffPercent };
  }
}

export function createCameraCheckRouter(
  model: CameraCheckModel = createDefaultModel(),
): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: MAX_BODY_BYTES }));
  router.post('/api/ai/camera-check', async (request: Request, response: Response) => {
    const input = validateInput(request.body);
    if (!input) {
      response.status(400).json({
        error: 'Invalid request. Provide two supported base64 image data URLs, a valid riskLevel, and frameDiffPercent from 0 to 100.',
      });
      return;
    }

    try {
      response.json(await model.analyze(input));
    } catch {
      response.status(502).json({ error: 'Camera analysis provider failed.' });
    }
  });
  router.use(createJsonErrorHandler());
  return router;
}

function createDefaultModel(): CameraCheckModel {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey?.trim()) {
    throw new Error('GEMINI_API_KEY must be configured on the server.');
  }
  return new GeminiCameraCheckModel(apiKey);
}

function validateInput(value: unknown): CameraCheckInput | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const input = value as Record<string, unknown>;
  if (
    typeof input.frameA !== 'string' ||
    typeof input.frameB !== 'string' ||
    typeof input.frameDiffPercent !== 'number' ||
    !Number.isFinite(input.frameDiffPercent) ||
    input.frameDiffPercent < 0 ||
    input.frameDiffPercent > 100 ||
    typeof input.riskLevel !== 'string' ||
    !RISK_LEVELS.has(input.riskLevel)
  ) {
    return null;
  }
  try {
    parseImageData(input.frameA, 'frameA');
    parseImageData(input.frameB, 'frameB');
  } catch {
    return null;
  }
  return {
    frameA: input.frameA,
    frameB: input.frameB,
    frameDiffPercent: input.frameDiffPercent,
    riskLevel: input.riskLevel as CameraCheckInput['riskLevel'],
  };
}

function parseImageData(
  value: string,
  fieldName: string,
): Readonly<{ mimeType: string; data: string }> {
  const match = IMAGE_DATA_URL.exec(value);
  if (!match?.[1] || !match[2]) {
    throw new Error(`${fieldName} must be a JPEG, PNG, or WebP base64 data URL.`);
  }
  const mimeType = match[1].toLowerCase().replace('jpg', 'jpeg');
  const base64 = match[2];
  const bytes = Buffer.from(base64, 'base64');
  if (
    bytes.length === 0 ||
    bytes.length > MAX_FRAME_BYTES ||
    bytes.toString('base64').replace(/=+$/, '') !== base64.replace(/=+$/, '') ||
    !matchesMimeType(bytes, mimeType)
  ) {
    throw new Error(`${fieldName} exceeds the image size limit or has invalid base64/MIME data.`);
  }
  return { mimeType, data: base64 };
}

function matchesMimeType(bytes: Buffer, mimeType: string): boolean {
  if (mimeType === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return bytes.length >= 8 &&
      bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (mimeType === 'image/webp') {
    return bytes.length >= 12 &&
      bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP';
  }
  return false;
}

function isCameraCheckResult(value: unknown): value is Omit<CameraCheckResult, 'frameDiffPercent'> {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const result = value as Record<string, unknown>;
  return (
    (result.verdict === 'bien' ||
      result.verdict === 'atencion' ||
      result.verdict === 'emergencia') &&
    typeof result.confidence === 'number' &&
    Number.isInteger(result.confidence) &&
    result.confidence >= 0 &&
    result.confidence <= 100 &&
    typeof result.summary === 'string' &&
    Array.isArray(result.detectedChanges) &&
    result.detectedChanges.every((change) => typeof change === 'string') &&
    typeof result.recommendedAction === 'string'
  );
}

function createJsonErrorHandler(): ErrorRequestHandler {
  return (error: unknown, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    if (
      error &&
      typeof error === 'object' &&
      'type' in error &&
      error.type === 'entity.too.large'
    ) {
      response.status(413).json({ error: 'Request exceeds the 12 MB size limit.' });
      return;
    }
    if (error instanceof SyntaxError) {
      response.status(400).json({ error: 'Request body must contain valid JSON.' });
      return;
    }
    next(error);
  };
}
