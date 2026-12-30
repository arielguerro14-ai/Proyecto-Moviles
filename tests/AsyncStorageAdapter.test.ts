import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AsyncStorageAdapter,
  type AsyncKeyValueStorage,
} from '../src/adapters/shared/AsyncStorageAdapter';

class MemoryStorage implements AsyncKeyValueStorage {
  readonly values = new Map<string, string>();

  async getItem(key: string): Promise<string | null> {
    return this.values.get(key) ?? null;
  }

  async setItem(key: string, value: string): Promise<void> {
    this.values.set(key, value);
  }

  async removeItem(key: string): Promise<void> {
    this.values.delete(key);
  }
}

test('stores and reads JSON values and returns null for a missing key', async () => {
  const storage = new MemoryStorage();
  const adapter = new AsyncStorageAdapter(storage);
  const value = { name: 'Elena', active: true };

  await adapter.set('senior', value);

  assert.equal(storage.values.get('senior'), JSON.stringify(value));
  assert.deepEqual(await adapter.get<typeof value>('senior'), value);
  assert.equal(await adapter.get('missing'), null);
});

test('removes a stored value', async () => {
  const storage = new MemoryStorage();
  const adapter = new AsyncStorageAdapter(storage);
  await adapter.set('key', 'value');

  await adapter.remove('key');

  assert.equal(await adapter.get('key'), null);
});

test('rejects values JSON cannot serialize without writing them', async () => {
  const storage = new MemoryStorage();
  const adapter = new AsyncStorageAdapter(storage);

  await assert.rejects(adapter.set('unsupported', undefined), {
    name: 'TypeError',
    message: 'Value for key "unsupported" cannot be serialized to JSON.',
  });
  assert.equal(storage.values.has('unsupported'), false);
});

test('surfaces malformed stored JSON instead of returning a fallback', async () => {
  const storage = new MemoryStorage();
  const adapter = new AsyncStorageAdapter(storage);
  storage.values.set('corrupt', '{');

  await assert.rejects(adapter.get('corrupt'), SyntaxError);
});
