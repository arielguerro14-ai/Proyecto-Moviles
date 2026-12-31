export interface UseCaseRuntime {
  readonly createId?: () => string;
  readonly now?: () => string;
}

export interface ResolvedUseCaseRuntime {
  readonly createId: () => string;
  readonly now: () => string;
}

export function resolveUseCaseRuntime(
  runtime: UseCaseRuntime = {},
): ResolvedUseCaseRuntime {
  let sequence = 0;

  return {
    createId: runtime.createId ?? (() => {
      sequence += 1;
      return `verification-${Date.now().toString(36)}-${sequence.toString(36)}`;
    }),
    now: runtime.now ?? (() => new Date().toISOString()),
  };
}
