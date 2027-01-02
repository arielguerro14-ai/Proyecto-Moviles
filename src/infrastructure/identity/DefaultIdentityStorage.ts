import {
  AsyncStorageAdapter,
  type AsyncKeyValueStorage,
} from '../../adapters/shared/AsyncStorageAdapter';
import type { IStoragePort } from '../../ports/shared/IStoragePort';

interface WebStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getAvailableWebStorage(): WebStorageLike | null {
  try {
    const candidate = (globalThis as { localStorage?: WebStorageLike }).localStorage;
    if (
      candidate
      && typeof candidate.getItem === 'function'
      && typeof candidate.setItem === 'function'
      && typeof candidate.removeItem === 'function'
    ) {
      return candidate;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Almacén clave-valor por defecto: usa localStorage en web y Map en memoria en entornos nativos/test,
 * evitando split-brain si una escritura en localStorage falla por cuota o modo restringido.
 */
export function createDefaultKeyValueStorage(
  webStorageOverride?: WebStorageLike | null,
): AsyncKeyValueStorage {
  const memory = new Map<string, string>();
  const fallbackKeys = new Set<string>();
  const webStorage = webStorageOverride === undefined
    ? getAvailableWebStorage()
    : webStorageOverride;

  return {
    async getItem(key: string): Promise<string | null> {
      if (fallbackKeys.has(key)) {
        return memory.get(key) ?? null;
      }
      if (webStorage) {
        try {
          return webStorage.getItem(key);
        } catch {
          fallbackKeys.add(key);
          return memory.get(key) ?? null;
        }
      }
      return memory.get(key) ?? null;
    },
    async setItem(key: string, value: string): Promise<void> {
      memory.set(key, value);
      if (webStorage) {
        try {
          webStorage.setItem(key, value);
          fallbackKeys.delete(key);
          return;
        } catch {
          fallbackKeys.add(key);
          return;
        }
      }
    },
    async removeItem(key: string): Promise<void> {
      memory.delete(key);
      if (webStorage) {
        try {
          webStorage.removeItem(key);
          fallbackKeys.delete(key);
          return;
        } catch {
          fallbackKeys.add(key);
          return;
        }
      }
    },
  };
}

export function createDefaultIdentityStoragePort(
  storage?: AsyncKeyValueStorage,
): IStoragePort {
  return new AsyncStorageAdapter(storage ?? createDefaultKeyValueStorage());
}
