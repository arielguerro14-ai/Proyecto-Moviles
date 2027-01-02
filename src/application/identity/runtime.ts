export interface IdentityUseCaseRuntime {
  readonly createId?: () => string;
  readonly now?: () => string;
  readonly nowMs?: () => number;
  readonly random?: () => number;
}

export interface ResolvedIdentityRuntime {
  readonly createId: () => string;
  readonly now: () => string;
  readonly nowMs: () => number;
  readonly random: () => number;
}

function defaultSecureRandomFraction(): number {
  const cryptoObj = (globalThis as {
    crypto?: { getRandomValues?: (array: Uint32Array) => Uint32Array };
  }).crypto;
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    cryptoObj.getRandomValues(buffer);
    return buffer[0] / 4_294_967_296;
  }
  return Math.random();
}

function defaultSecureId(nowMs: number, sequence: number): string {
  const cryptoObj = (globalThis as {
    crypto?: {
      randomUUID?: () => string;
      getRandomValues?: (array: Uint32Array) => Uint32Array;
    };
  }).crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === 'function') {
    return `identity-${cryptoObj.randomUUID()}`;
  }
  if (cryptoObj && typeof cryptoObj.getRandomValues === 'function') {
    const buffer = new Uint32Array(2);
    cryptoObj.getRandomValues(buffer);
    return `identity-${nowMs.toString(36)}-${buffer[0].toString(36)}${buffer[1].toString(36)}`;
  }
  return `identity-${nowMs.toString(36)}-${sequence.toString(36)}`;
}

export function resolveIdentityRuntime(
  runtime: IdentityUseCaseRuntime = {},
): ResolvedIdentityRuntime {
  let sequence = 0;
  const resolvedNowMs = runtime.nowMs ?? (() => Date.now());
  const resolvedNow = runtime.now ?? (() => new Date(resolvedNowMs()).toISOString());

  return {
    createId: runtime.createId ?? (() => {
      sequence += 1;
      return defaultSecureId(resolvedNowMs(), sequence);
    }),
    now: resolvedNow,
    nowMs: resolvedNowMs,
    random: runtime.random ?? defaultSecureRandomFraction,
  };
}
