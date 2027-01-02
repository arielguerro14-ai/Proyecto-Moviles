import assert from 'node:assert/strict';
import test from 'node:test';
import { AsyncStorageAdapter, type AsyncKeyValueStorage } from '../src/adapters/shared/AsyncStorageAdapter';
import { InMemoryEventBus } from '../src/adapters/shared/InMemoryEventBus';
import {
  DEFAULT_SENIOR_LINK_CODE,
  DEFAULT_TRUSTED_INVITE_CODE,
  IdentityValidationError,
  InviteCode,
  OtpCode,
  PhoneNumber,
  createSeniorAccount,
} from '../src/domain/identity';
import type { DomainEvent } from '../src/domain/shared/events';
import {
  ClipboardAdapter,
  FirebasePhoneAuthAdapter,
  IdentityEventBusAdapter,
  InMemoryClipboardAdapter,
  ProfileRepositoryAdapter,
  createDefaultKeyValueStorage,
} from '../src/infrastructure/identity';
import { MockSmsOtpAdapter } from '../src/infrastructure/identity/MockSmsOtpAdapter';

class MemoryAsyncStorage implements AsyncKeyValueStorage {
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

test('MockSmsOtpAdapter validates per phone and consumes code after verification', async () => {
  const sms = new MockSmsOtpAdapter('4821');
  const phoneA = PhoneNumber.create('0991234567');
  const phoneB = PhoneNumber.create('0987654321');
  const code = OtpCode.create('4821');

  assert.equal(await sms.verifyCode(phoneA, code), false);

  await sms.sendCode(phoneA);
  assert.equal(sms.hasPendingCode(phoneA), true);
  assert.equal(await sms.verifyCode(phoneB, code), false);
  assert.equal(await sms.verifyCode(phoneA, OtpCode.create('1111')), false);
  assert.equal(await sms.verifyCode(phoneA, code), true);
  assert.equal(sms.hasPendingCode(phoneA), false);
  assert.equal(await sms.verifyCode(phoneA, code), false);
});

test('FirebasePhoneAuthAdapter supports native driver mode and maps Firebase errors without leaking internals', async () => {
  let lastPhoneSent = '';
  const adapter = new FirebasePhoneAuthAdapter({
    async signInWithPhoneNumber(phoneNumber: string) {
      lastPhoneSent = phoneNumber;
      return {
        async confirm(code: string) {
          if (code === '0000') {
            throw Object.assign(new Error('invalid'), { code: 'auth/invalid-verification-code' });
          }
          if (code === '9999') {
            throw Object.assign(new Error('expired'), { code: 'auth/code-expired' });
          }
          return { uid: 'firebase-user-1' };
        },
      };
    },
  });

  const phone = PhoneNumber.create('0991234567');
  await adapter.sendCode(phone);
  assert.equal(lastPhoneSent, '+593991234567');

  assert.equal(await adapter.verifyCode(phone, OtpCode.create('0000')), false);
  assert.equal(await adapter.verifyCode(phone, OtpCode.create('4821')), true);
  assert.equal(await adapter.verifyCode(phone, OtpCode.create('4821')), false);

  await adapter.sendCode(phone);
  await assert.rejects(
    adapter.verifyCode(phone, OtpCode.create('9999')),
    (error) => error instanceof IdentityValidationError && error.code === 'OTP_EXPIRED',
  );
});

test('FirebasePhoneAuthAdapter enforces HTTPS, safe timeouts, redirect error mode, and status mapping', async () => {
  assert.throws(
    () =>
      new FirebasePhoneAuthAdapter({
        mode: 'http_gateway',
        gateway: {
          sendEndpoint: 'http://api.taita.test/otp/send',
          verifyEndpoint: 'https://api.taita.test/otp/verify',
        },
      }),
    /HTTPS/,
  );

  assert.throws(
    () =>
      new FirebasePhoneAuthAdapter({
        mode: 'http_gateway',
        gateway: {
          sendEndpoint: 'https://user:pass@api.taita.test/otp/send',
          verifyEndpoint: 'https://api.taita.test/otp/verify',
        },
      }),
    /credentials/,
  );

  assert.throws(
    () =>
      new FirebasePhoneAuthAdapter({
        mode: 'http_gateway',
        gateway: {
          sendEndpoint: 'https://api.taita.test/otp/send',
          verifyEndpoint: 'https://api.taita.test/otp/verify',
          timeoutMs: Number.NaN,
        },
      }),
    RangeError,
  );

  const calls: Array<{ url: string; redirect: string | undefined; contentType: string | undefined }> = [];
  const adapter = new FirebasePhoneAuthAdapter({
    mode: 'http_gateway',
    gateway: {
      sendEndpoint: 'https://api.taita.test/otp/send',
      verifyEndpoint: 'https://api.taita.test/otp/verify',
      headers: {
        'content-type': 'text/plain',
        Authorization: 'Bearer test-token',
      },
      async fetchImpl(input, init) {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        calls.push({
          url: String(input),
          redirect: init?.redirect,
          contentType: headers['Content-Type'],
        });
        if (String(input).endsWith('/send')) {
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
        const payload = JSON.parse(String(init?.body ?? '{}')) as { code?: string };
        if (payload.code === '9999') {
          return new Response('expired-secret-debug-trace', { status: 410 });
        }
        if (payload.code === '8888') {
          return new Response('too-many-secret-trace', { status: 429 });
        }
        if (payload.code === '7777') {
          return new Response('bad-request', { status: 400 });
        }
        return new Response(
          JSON.stringify({ verified: payload.code === '4821' }),
          { status: payload.code === '4821' ? 200 : 401 },
        );
      },
    },
  });

  const phone = PhoneNumber.create('0991234567');
  await adapter.sendCode(phone);
  assert.equal(calls[0].redirect, 'error');
  assert.equal(calls[0].contentType, 'application/json');

  assert.equal(await adapter.verifyCode(phone, OtpCode.create('1234')), false);
  assert.equal(await adapter.verifyCode(phone, OtpCode.create('4821')), true);

  await assert.rejects(
    adapter.verifyCode(phone, OtpCode.create('9999')),
    (error) =>
      error instanceof IdentityValidationError
      && error.code === 'OTP_EXPIRED'
      && !error.message.includes('secret-debug-trace'),
  );
  await assert.rejects(
    adapter.verifyCode(phone, OtpCode.create('8888')),
    (error) => error instanceof IdentityValidationError && error.code === 'OTP_MAX_ATTEMPTS',
  );
  await assert.rejects(
    adapter.verifyCode(phone, OtpCode.create('7777')),
    /HTTP 400/,
  );
});

test('ProfileRepositoryAdapter fails closed without seeded demo codes by default and rejects tampered storage', async () => {
  const backing = new MemoryAsyncStorage();
  const prodRepo = new ProfileRepositoryAdapter(new AsyncStorageAdapter(backing));

  const defaultTrusted = InviteCode.create(DEFAULT_TRUSTED_INVITE_CODE, 'trusted_invite');
  assert.equal(await prodRepo.validateInviteCode(defaultTrusted), false);

  // Sesión manipulada con rol no permitido debe rechazarse al leer.
  backing.values.set(
    'taita.identity.currentAccount',
    JSON.stringify({
      id: 'fake-1',
      role: 'admin',
      name: 'Intruder',
      phone: '+593991234567',
      phoneFormatted: '+593 99 123 4567',
      phoneVerified: true,
      createdAt: '2027-01-02T12:00:00.000Z',
      updatedAt: '2027-01-02T12:00:00.000Z',
    }),
  );
  assert.equal(await prodRepo.getCurrentAccount(), null);

  // Sesión corrupta no debe lanzar excepción no controlada.
  backing.values.set('taita.identity.currentAccount', '{corrupt');
  assert.equal(await prodRepo.getCurrentAccount(), null);
});

test('ProfileRepositoryAdapter persists valid session, prevents reactivating revoked codes, and preserves creator', async () => {
  const backing = new MemoryAsyncStorage();
  const repo1 = new ProfileRepositoryAdapter(new AsyncStorageAdapter(backing), {
    seedDefaultCodes: true,
  });

  assert.equal(await repo1.isTutorialCompleted(), false);
  await repo1.setTutorialCompleted(true);

  const defaultTrusted = InviteCode.create(DEFAULT_TRUSTED_INVITE_CODE, 'trusted_invite');
  const defaultSenior = InviteCode.create(DEFAULT_SENIOR_LINK_CODE, 'family_link');
  assert.equal(await repo1.validateInviteCode(defaultTrusted), true);
  assert.equal(await repo1.validateInviteCode(defaultSenior), true);

  const account = createSeniorAccount({
    id: 'senior-1',
    name: 'Don Manuel',
    phone: '0991234567',
    phoneVerified: true,
    neighborhood: 'La Mariscal',
    familyLinkCode: DEFAULT_SENIOR_LINK_CODE,
    now: '2027-01-02T12:00:00.000Z',
  });
  await repo1.saveAccount(account);
  await repo1.invalidateInviteCode(defaultTrusted);

  await assert.rejects(
    repo1.saveInviteCode(defaultTrusted, { createdByUserId: 'attacker' }),
    (error) => error instanceof IdentityValidationError && error.code === 'INVALID_INVITE_CODE',
  );

  const repo2 = new ProfileRepositoryAdapter(new AsyncStorageAdapter(backing));
  assert.equal(await repo2.isTutorialCompleted(), true);
  assert.deepEqual(await repo2.getCurrentAccount(), account);
  assert.equal(await repo2.validateInviteCode(defaultTrusted), false);

  await repo2.clearSession();
  assert.equal(await repo2.getCurrentAccount(), null);
});

test('createDefaultKeyValueStorage avoids split-brain when webStorage writes fail', async () => {
  const backing = new Map<string, string>([['k', 'old']]);
  const storage = createDefaultKeyValueStorage({
    getItem: (key) => backing.get(key) ?? null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  });

  await storage.setItem('k', 'new');
  assert.equal(await storage.getItem('k'), 'new');

  await storage.removeItem('k');
  assert.equal(await storage.getItem('k'), null);
});

test('ClipboardAdapter delegates to injected driver and handles empty/failing calls', async () => {
  let copied = '';
  const adapter = new ClipboardAdapter({
    async setStringAsync(text: string) {
      copied = text;
      return true;
    },
  });

  assert.equal(await adapter.copyText(''), false);
  assert.equal(await adapter.copyText('CONF-3910'), true);
  assert.equal(copied, 'CONF-3910');

  const failingAdapter = new ClipboardAdapter({
    async setStringAsync() {
      throw new Error('clipboard unavailable');
    },
  });
  assert.equal(await failingAdapter.copyText('CONF-3910'), false);

  const mem = new InMemoryClipboardAdapter();
  assert.equal(await mem.copyText('TAITA-7842'), true);
  assert.equal(mem.lastCopiedText, 'TAITA-7842');
});

test('IdentityEventBusAdapter forwards shared events and dispatches local regeneration events', async () => {
  const sharedBus = new InMemoryEventBus();
  const identityBus = new IdentityEventBusAdapter(sharedBus);
  const sharedEvents: DomainEvent[] = [];
  const regenEvents: string[] = [];

  sharedBus.subscribe('UserRegistered', (event) => {
    sharedEvents.push(event);
  });
  identityBus.subscribe('InvitationCodeRegenerated', (event) => {
    regenEvents.push(event.newCode);
  });

  await identityBus.publish({
    type: 'UserRegistered',
    eventId: 'e1',
    occurredAt: '2027-01-02T12:00:00.000Z',
    userId: 'u1',
    role: 'family',
  });
  await identityBus.publish({
    type: 'InvitationCodeRegenerated',
    eventId: 'e2',
    occurredAt: '2027-01-02T12:01:00.000Z',
    previousCode: 'CONF-3910',
    newCode: 'CONF-7741',
    regeneratedBy: 'u1',
  });

  assert.equal(sharedEvents.length, 1);
  assert.deepEqual(regenEvents, ['CONF-7741']);
});
