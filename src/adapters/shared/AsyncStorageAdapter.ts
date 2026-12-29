import type { IStoragePort } from '../../ports/shared/IStoragePort';

export interface AsyncKeyValueStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export class AsyncStorageAdapter implements IStoragePort {
  constructor(private readonly storage: AsyncKeyValueStorage) {}

  async get<TValue>(key: string): Promise<TValue | null> {
    const serializedValue = await this.storage.getItem(key);
    if (serializedValue === null) {
      return null;
    }

    return JSON.parse(serializedValue) as TValue;
  }

  async set<TValue>(key: string, value: TValue): Promise<void> {
    await this.storage.setItem(key, JSON.stringify(value));
  }

  async remove(key: string): Promise<void> {
    await this.storage.removeItem(key);
  }
}
