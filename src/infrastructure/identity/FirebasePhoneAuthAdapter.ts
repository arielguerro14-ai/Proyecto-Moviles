import { IdentityValidationError } from '../../domain/identity/errors/IdentityDomainError';
import type { OtpCode } from '../../domain/identity/value-objects/OtpCode';
import type { PhoneNumber } from '../../domain/identity/value-objects/PhoneNumber';
import type { ISmsOtpPort } from '../../ports/identity/ISmsOtpPort';

export interface FirebasePhoneConfirmation {
  confirm(verificationCode: string): Promise<unknown>;
}

export interface FirebasePhoneAuthDriver {
  signInWithPhoneNumber(phoneNumber: string): Promise<FirebasePhoneConfirmation>;
}

export interface HttpSmsOtpGatewayConfig {
  readonly sendEndpoint: string;
  readonly verifyEndpoint: string;
  readonly headers?: Readonly<Record<string, string>>;
  readonly fetchImpl?: typeof fetch;
  readonly timeoutMs?: number;
  readonly allowInsecureHttpForDev?: boolean;
}

export type FirebasePhoneAuthConfig =
  | {
      readonly mode: 'firebase_driver';
      readonly driver: FirebasePhoneAuthDriver;
      readonly timeoutMs?: number;
    }
  | {
      readonly mode: 'http_gateway';
      readonly gateway: HttpSmsOtpGatewayConfig;
    };

const DEFAULT_TIMEOUT_MS = 10_000;
const MIN_TIMEOUT_MS = 1_000;
const MAX_TIMEOUT_MS = 60_000;
const MAX_RESPONSE_BYTES = 65_536;

function isFirebaseDriver(
  value: FirebasePhoneAuthDriver | FirebasePhoneAuthConfig,
): value is FirebasePhoneAuthDriver {
  return 'signInWithPhoneNumber' in value;
}

function validateTimeoutMs(timeoutMs: number | undefined): number {
  const resolved = timeoutMs ?? DEFAULT_TIMEOUT_MS;
  if (
    !Number.isFinite(resolved)
    || !Number.isInteger(resolved)
    || resolved < MIN_TIMEOUT_MS
    || resolved > MAX_TIMEOUT_MS
  ) {
    throw new RangeError(
      `SMS timeoutMs must be an integer between ${MIN_TIMEOUT_MS} and ${MAX_TIMEOUT_MS}.`,
    );
  }
  return resolved;
}

function isLoopbackHost(hostname: string): boolean {
  const normalized = hostname.toLowerCase();
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '[::1]' || normalized === '::1';
}

function validateEndpointUrl(
  rawUrl: string,
  label: string,
  allowInsecureHttpForDev = false,
): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error(`${label} cannot be empty.`);
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${label} must be a valid URL.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error(`${label} must not embed credentials in the URL.`);
  }

  if (parsed.protocol === 'https:') {
    return parsed.toString();
  }

  if (
    parsed.protocol === 'http:'
    && (isLoopbackHost(parsed.hostname) || allowInsecureHttpForDev)
  ) {
    return parsed.toString();
  }

  throw new Error(`${label} must use HTTPS (HTTP is only allowed for localhost).`);
}

function extractErrorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

function sanitizeGatewayHeaders(
  headers?: Readonly<Record<string, string>>,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (headers) {
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() !== 'content-type') {
        result[key] = value;
      }
    }
  }
  result['Content-Type'] = 'application/json';
  return result;
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error('El servicio SMS tardó demasiado en responder.'));
    }, timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
  }
}

async function readBoundedResponseText(response: Response): Promise<string> {
  const contentLengthHeader = response.headers?.get('content-length');
  if (contentLengthHeader) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_RESPONSE_BYTES) {
      throw new Error('La respuesta del servicio SMS excedió el tamaño permitido.');
    }
  }

  const reader = response.body?.getReader?.();
  if (!reader) {
    const text = await response.text();
    if (text.length > MAX_RESPONSE_BYTES) {
      throw new Error('La respuesta del servicio SMS excedió el tamaño permitido.');
    }
    return text;
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('La respuesta del servicio SMS excedió el tamaño permitido.');
      }
      chunks.push(value);
    }
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

/**
 * Adaptador de verificación SMS compatible con Firebase Phone Auth o una pasarela HTTP HTTPS (Twilio Verify/REST).
 */
export class FirebasePhoneAuthAdapter implements ISmsOtpPort {
  private readonly config: FirebasePhoneAuthConfig;
  private readonly timeoutMs: number;
  private readonly pendingConfirmations = new Map<string, FirebasePhoneConfirmation>();

  constructor(driverOrConfig: FirebasePhoneAuthDriver | FirebasePhoneAuthConfig) {
    if (isFirebaseDriver(driverOrConfig)) {
      this.timeoutMs = validateTimeoutMs(undefined);
      this.config = {
        mode: 'firebase_driver',
        driver: driverOrConfig,
        timeoutMs: this.timeoutMs,
      };
      return;
    }

    if (driverOrConfig.mode === 'http_gateway') {
      const allowInsecure = driverOrConfig.gateway.allowInsecureHttpForDev === true;
      this.timeoutMs = validateTimeoutMs(driverOrConfig.gateway.timeoutMs);
      const sendEndpoint = validateEndpointUrl(
        driverOrConfig.gateway.sendEndpoint,
        'SMS sendEndpoint',
        allowInsecure,
      );
      const verifyEndpoint = validateEndpointUrl(
        driverOrConfig.gateway.verifyEndpoint,
        'SMS verifyEndpoint',
        allowInsecure,
      );
      this.config = {
        mode: 'http_gateway',
        gateway: {
          ...driverOrConfig.gateway,
          sendEndpoint,
          verifyEndpoint,
          timeoutMs: this.timeoutMs,
        },
      };
      return;
    }

    this.timeoutMs = validateTimeoutMs(driverOrConfig.timeoutMs);
    this.config = {
      ...driverOrConfig,
      timeoutMs: this.timeoutMs,
    };
  }

  async sendCode(phone: PhoneNumber): Promise<void> {
    if (this.config.mode === 'firebase_driver') {
      try {
        const confirmation = await withTimeout(
          this.config.driver.signInWithPhoneNumber(phone.value),
          this.timeoutMs,
        );
        this.pendingConfirmations.set(phone.value, confirmation);
      } catch (error) {
        const code = extractErrorCode(error);
        if (code === 'auth/too-many-requests' || code === 'auth/quota-exceeded') {
          throw new IdentityValidationError(
            'OTP_COOLDOWN',
            'Se alcanzó el límite temporal de envíos SMS. Intenta nuevamente en unos minutos.',
          );
        }
        if (code === 'auth/invalid-phone-number') {
          throw new IdentityValidationError(
            'INVALID_PHONE_NUMBER',
            'El servicio SMS rechazó el número celular ingresado.',
          );
        }
        throw new Error('No se pudo enviar el código SMS. Intenta nuevamente.');
      }
      return;
    }

    const payload = await this.postJson(this.config.gateway.sendEndpoint, {
      phone: phone.value,
    });
    if (payload.status >= 400) {
      if (payload.status === 429) {
        throw new IdentityValidationError(
          'OTP_COOLDOWN',
          'Se alcanzó el límite temporal de envíos SMS. Intenta en unos minutos.',
        );
      }
      throw new Error(`No se pudo enviar el código SMS (HTTP ${payload.status}).`);
    }
  }

  async verifyCode(phone: PhoneNumber, code: OtpCode): Promise<boolean> {
    if (this.config.mode === 'firebase_driver') {
      const confirmation = this.pendingConfirmations.get(phone.value);
      if (!confirmation) {
        return false;
      }

      try {
        await withTimeout(confirmation.confirm(code.value), this.timeoutMs);
        this.pendingConfirmations.delete(phone.value);
        return true;
      } catch (error) {
        const errorCode = extractErrorCode(error);
        if (errorCode === 'auth/invalid-verification-code') {
          return false;
        }
        if (errorCode === 'auth/code-expired' || errorCode === 'auth/session-expired') {
          this.pendingConfirmations.delete(phone.value);
          throw new IdentityValidationError(
            'OTP_EXPIRED',
            'El código SMS expiró. Solicita un nuevo código.',
          );
        }
        if (errorCode === 'auth/too-many-requests') {
          throw new IdentityValidationError(
            'OTP_MAX_ATTEMPTS',
            'Demasiados intentos fallidos en el servicio SMS. Solicita un código nuevo.',
          );
        }
        throw new Error('No se pudo verificar el código SMS. Intenta nuevamente.');
      }
    }

    const payload = await this.postJson(this.config.gateway.verifyEndpoint, {
      phone: phone.value,
      code: code.value,
    });

    if (payload.status === 410) {
      throw new IdentityValidationError(
        'OTP_EXPIRED',
        'El código SMS expiró. Solicita un nuevo código.',
      );
    }
    if (payload.status === 429) {
      throw new IdentityValidationError(
        'OTP_MAX_ATTEMPTS',
        'Demasiados intentos fallidos. Solicita un nuevo código.',
      );
    }
    if (payload.status === 401 || payload.status === 422) {
      return false;
    }
    if (payload.status >= 400) {
      throw new Error(`No se pudo verificar el código SMS (HTTP ${payload.status}).`);
    }

    return payload.verified === true;
  }

  private async postJson(
    endpoint: string,
    body: Readonly<Record<string, unknown>>,
  ): Promise<{
    readonly status: number;
    readonly verified?: boolean;
  }> {
    if (this.config.mode !== 'http_gateway') {
      throw new Error('Invalid adapter mode for HTTP gateway call.');
    }

    const fetchFn = this.config.gateway.fetchImpl ?? globalThis.fetch;
    if (!fetchFn) {
      throw new Error('Fetch implementation is required for HttpSmsOtpGateway.');
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetchFn(endpoint, {
        method: 'POST',
        headers: sanitizeGatewayHeaders(this.config.gateway.headers),
        body: JSON.stringify(body),
        redirect: 'error',
        signal: controller.signal,
      });

      const text = await readBoundedResponseText(response);
      let verified: boolean | undefined;
      if (text.trim()) {
        try {
          const json = JSON.parse(text) as unknown;
          if (typeof json === 'object' && json !== null && 'verified' in json) {
            const candidate = (json as { verified?: unknown }).verified;
            if (typeof candidate === 'boolean') {
              verified = candidate;
            }
          }
        } catch {
          verified = undefined;
        }
      }

      return {
        status: response.status,
        verified,
      };
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw new Error('El servicio SMS tardó demasiado en responder.');
      }
      if (error instanceof Error && error.message.includes('excedió el tamaño')) {
        throw error;
      }
      throw new Error('No se pudo conectar con el servicio SMS.');
    } finally {
      clearTimeout(timer);
    }
  }
}
