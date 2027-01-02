import assert from 'node:assert/strict';
import test from 'node:test';
import { InMemoryEventBus } from '../src/adapters/shared/InMemoryEventBus';
import {
  OtpCooldownError,
  OtpVerificationRegistry,
  RegenerateInviteCodeUseCase,
  RegisterUserUseCase,
  RequestSmsOtpUseCase,
  UpdateProfileUseCase,
  VerifySmsOtpUseCase,
} from '../src/application/identity';
import {
  DEFAULT_TRUSTED_INVITE_CODE,
  IdentityAuthorizationError,
  IdentityValidationError,
  InviteCode,
  type IdentityDomainEvent,
} from '../src/domain/identity';
import type { DomainEvent } from '../src/domain/shared/events';
import {
  IdentityEventBusAdapter,
  ProfileRepositoryAdapter,
  createDefaultIdentityStoragePort,
} from '../src/infrastructure/identity';
import { MockSmsOtpAdapter } from '../src/infrastructure/identity/MockSmsOtpAdapter';
import type { ISmsOtpPort } from '../src/ports/identity/ISmsOtpPort';

function createFixture(options: {
  readonly initialNowMs?: number;
  readonly seedDefaultCodes?: boolean;
  readonly otpRegistry?: OtpVerificationRegistry;
  readonly smsOtp?: ISmsOtpPort;
} = {}) {
  let currentNowMs = options.initialNowMs ?? 1_700_000_000_000;
  let seq = 0;
  let randSeed = 0.25;

  const runtime = {
    createId: () => `id-${++seq}`,
    nowMs: () => currentNowMs,
    now: () => new Date(currentNowMs).toISOString(),
    random: () => {
      randSeed = (randSeed + 0.137) % 1;
      return randSeed;
    },
  };

  const data = new Map<string, string>();
  const storage = createDefaultIdentityStoragePort({
    async getItem(key: string) {
      return data.get(key) ?? null;
    },
    async setItem(key: string, value: string) {
      data.set(key, value);
    },
    async removeItem(key: string) {
      data.delete(key);
    },
  });

  const profileRepository = new ProfileRepositoryAdapter(storage, {
    now: runtime.now,
    seedDefaultCodes: options.seedDefaultCodes ?? true,
  });
  const smsOtp = options.smsOtp ?? new MockSmsOtpAdapter('4821');
  const otpRegistry = options.otpRegistry ?? new OtpVerificationRegistry();
  const eventBus = new InMemoryEventBus();
  const identityEvents = new IdentityEventBusAdapter(eventBus);

  return {
    advanceMs(delta: number) {
      currentNowMs += delta;
    },
    profileRepository,
    smsOtp,
    otpRegistry,
    eventBus,
    identityEvents,
    runtime,
    requestOtp: new RequestSmsOtpUseCase(smsOtp, otpRegistry, runtime),
    verifyOtp: new VerifySmsOtpUseCase(smsOtp, otpRegistry, runtime),
    registerUser: new RegisterUserUseCase(profileRepository, otpRegistry, eventBus, runtime),
    regenerateCode: new RegenerateInviteCodeUseCase(
      profileRepository,
      identityEvents,
      runtime,
    ),
    updateProfile: new UpdateProfileUseCase(
      profileRepository,
      otpRegistry,
      eventBus,
      runtime,
    ),
  };
}

test('RequestSmsOtpUseCase and VerifySmsOtpUseCase enforce cooldown, attempts, verification TTL, and expiration', async () => {
  const fixture = createFixture({
    otpRegistry: new OtpVerificationRegistry({ verificationTtlMs: 60_000 }),
  });

  const missingCheck = await fixture.verifyOtp.execute({
    phone: '0991234567',
    code: '4821',
  });
  assert.equal(missingCheck.verified, false);
  assert.equal(missingCheck.failureReason, 'not_requested');

  const req = await fixture.requestOtp.execute({ phone: '099 123 4567' });
  assert.equal(req.normalizedPhone, '+593991234567');
  assert.equal(req.demoCodeHint, '4821');
  assert.equal(req.cooldownSeconds, 30);

  await assert.rejects(
    fixture.requestOtp.execute({ phone: '0991234567' }),
    (error) => error instanceof OtpCooldownError && error.remainingSeconds === 30,
  );

  const wrong = await fixture.verifyOtp.execute({ phone: '0991234567', code: '0000' });
  assert.equal(wrong.verified, false);
  assert.equal(wrong.failureReason, 'incorrect_code');
  assert.equal(wrong.remainingAttempts, 4);

  const verified = await fixture.verifyOtp.execute({ phone: '0991234567', code: '4821' });
  assert.equal(verified.verified, true);

  // Si expira el permiso de verificación sin registrarse, debe exigir nuevo SMS.
  fixture.advanceMs(65_000);
  await assert.rejects(
    fixture.registerUser.execute({
      role: 'senior',
      name: 'Don Manuel',
      phone: '0991234567',
      neighborhood: 'La Mariscal',
    }),
    (error) => error instanceof IdentityValidationError && error.code === 'PHONE_NOT_VERIFIED',
  );

  await fixture.requestOtp.execute({ phone: '0991234567' });
  fixture.advanceMs(6 * 60 * 1000);
  const expiredCheck = await fixture.verifyOtp.execute({ phone: '0991234567', code: '4821' });
  assert.equal(expiredCheck.verified, false);
  assert.equal(expiredCheck.failureReason, 'expired');
});

test('RequestSmsOtpUseCase and VerifySmsOtpUseCase serialize concurrent calls per phone', async () => {
  let sendCount = 0;
  let verifyCount = 0;
  const slowSms: ISmsOtpPort = {
    async sendCode() {
      sendCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 15));
    },
    async verifyCode(_phone, code) {
      verifyCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 15));
      return code.value === '4821';
    },
  };

  const fixture = createFixture({
    smsOtp: slowSms,
    otpRegistry: new OtpVerificationRegistry({ maxAttempts: 1 }),
  });

  const sendResults = await Promise.allSettled([
    fixture.requestOtp.execute({ phone: '0991234567' }),
    fixture.requestOtp.execute({ phone: '0991234567' }),
  ]);

  assert.equal(sendCount, 1);
  assert.equal(sendResults.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(
    sendResults.filter(
      (r) => r.status === 'rejected' && r.reason instanceof OtpCooldownError,
    ).length,
    1,
  );

  const [v1, v2] = await Promise.all([
    fixture.verifyOtp.execute({ phone: '0991234567', code: '0000' }),
    fixture.verifyOtp.execute({ phone: '0991234567', code: '4821' }),
  ]);
  assert.equal(verifyCount, 1);
  assert.equal(v1.verified, false);
  assert.equal(v1.failureReason, 'max_attempts');
  assert.equal(v2.verified, false);
  assert.equal(v2.failureReason, 'max_attempts');
});

test('RegisterUserUseCase enforces SMS verification, prevents revoked code reuse, and registers all three roles', async () => {
  const fixture = createFixture();
  const events: DomainEvent[] = [];
  fixture.eventBus.subscribe('UserRegistered', (event) => {
    events.push(event);
  });

  await assert.rejects(
    fixture.registerUser.execute({
      role: 'senior',
      name: 'Don Manuel',
      phone: '0991234567',
      neighborhood: 'La Mariscal',
    }),
    (error) => error instanceof IdentityValidationError && error.code === 'PHONE_NOT_VERIFIED',
  );

  await fixture.requestOtp.execute({ phone: '0991234567' });
  await fixture.verifyOtp.execute({ phone: '0991234567', code: '4821' });

  const senior = await fixture.registerUser.execute({
    role: 'senior',
    name: 'Don Manuel',
    phone: '0991234567',
    neighborhood: 'La Mariscal',
  });
  assert.equal(senior.role, 'senior');
  assert.match(senior.familyLinkCode, /^TAITA-\d{4}$/);

  // Si se revoca un TAITA-XXXX, no puede reactivarse en un registro posterior.
  await fixture.profileRepository.invalidateInviteCode(
    InviteCode.create(senior.familyLinkCode, 'family_link'),
  );
  await fixture.requestOtp.execute({ phone: '0987654321' });
  await fixture.verifyOtp.execute({ phone: '0987654321', code: '4821' });
  await assert.rejects(
    fixture.registerUser.execute({
      role: 'family',
      name: 'Sofía Paredes',
      phone: '0987654321',
      seniorName: 'Don Manuel',
      seniorNeighborhood: 'La Mariscal',
      familyLinkCode: senior.familyLinkCode,
    }),
    (error) => error instanceof IdentityValidationError && error.code === 'INVALID_INVITE_CODE',
  );

  const family = await fixture.registerUser.execute({
    role: 'family',
    name: 'Sofía Paredes',
    phone: '0987654321',
    relationship: 'Hija',
    seniorName: 'Don Manuel',
    seniorNeighborhood: 'La Mariscal',
  });
  assert.equal(family.role, 'family');
  assert.match(family.trustedInviteCode, /^CONF-\d{4}$/);

  await fixture.requestOtp.execute({ phone: '0971112233' });
  await fixture.verifyOtp.execute({ phone: '0971112233', code: '4821' });
  await assert.rejects(
    fixture.registerUser.execute({
      role: 'trusted',
      name: 'Carlos',
      phone: '0971112233',
      relation: 'Vecino',
      distanceMeters: 120,
      inviteCode: 'CONF-9999',
    }),
    (error) => error instanceof IdentityValidationError && error.code === 'INVALID_INVITE_CODE',
  );

  const trusted = await fixture.registerUser.execute({
    role: 'trusted',
    name: 'Carlos Mendoza',
    phone: '0971112233',
    relation: 'Vecino cercano',
    distanceMeters: 120,
    inviteCode: family.trustedInviteCode,
  });
  assert.equal(trusted.role, 'trusted');
  assert.equal(trusted.linkedInviteCode, family.trustedInviteCode);
  assert.equal(events.length, 3);
});

test('RegenerateInviteCodeUseCase requires authenticated family, revokes all prior CONF-XXXX codes, and emits event', async () => {
  const fixture = createFixture();
  const regeneratedEvents: IdentityDomainEvent[] = [];
  fixture.identityEvents.subscribe('InvitationCodeRegenerated', (event) => {
    regeneratedEvents.push(event);
  });

  // Sin sesión activa debe fallar cerrado.
  await assert.rejects(
    fixture.regenerateCode.execute(),
    (error) =>
      error instanceof IdentityAuthorizationError && error.code === 'INVITE_CODE_UNAUTHORIZED',
  );

  await fixture.requestOtp.execute({ phone: '0987654321' });
  await fixture.verifyOtp.execute({ phone: '0987654321', code: '4821' });
  const family = await fixture.registerUser.execute({
    role: 'family',
    name: 'Sofía Paredes',
    phone: '0987654321',
    seniorName: 'Don Manuel',
    seniorNeighborhood: 'La Mariscal',
  });
  if (family.role !== 'family') {
    assert.fail('Expected family account');
  }
  const firstCode = family.trustedInviteCode;

  const result = await fixture.regenerateCode.execute();
  assert.notEqual(result.newCode, firstCode);
  assert.equal(result.previousCode, firstCode);
  assert.equal(regeneratedEvents.length, 1);

  const currentAccount = await fixture.profileRepository.getCurrentAccount();
  assert.equal(currentAccount?.role, 'family');
  if (currentAccount?.role === 'family') {
    assert.equal(currentAccount.trustedInviteCode, result.newCode);
  }

  // Tanto el código anterior como el código semilla CONF-3910 deben quedar revocados.
  await fixture.requestOtp.execute({ phone: '0971112233' });
  await fixture.verifyOtp.execute({ phone: '0971112233', code: '4821' });
  for (const oldCode of [firstCode, DEFAULT_TRUSTED_INVITE_CODE]) {
    await assert.rejects(
      fixture.registerUser.execute({
        role: 'trusted',
        name: 'Carlos',
        phone: '0971112233',
        relation: 'Vecino',
        distanceMeters: 85,
        inviteCode: oldCode,
      }),
      (error) => error instanceof IdentityValidationError && error.code === 'INVALID_INVITE_CODE',
    );
  }

  const trusted = await fixture.registerUser.execute({
    role: 'trusted',
    name: 'Carlos Mendoza',
    phone: '0971112233',
    relation: 'Vecino',
    distanceMeters: 85,
    inviteCode: result.newCode,
  });
  assert.equal(trusted.role, 'trusted');

  // El rol trusted no puede renovar códigos.
  await assert.rejects(
    fixture.regenerateCode.execute(),
    (error) =>
      error instanceof IdentityAuthorizationError && error.code === 'INVITE_CODE_UNAUTHORIZED',
  );
});

test('RegenerateInviteCodeUseCase preserves active code when invite space is exhausted', async () => {
  const fixture = createFixture({ seedDefaultCodes: true });
  await fixture.requestOtp.execute({ phone: '0987654321' });
  await fixture.verifyOtp.execute({ phone: '0987654321', code: '4821' });
  const family = await fixture.registerUser.execute({
    role: 'family',
    name: 'Sofía Paredes',
    phone: '0987654321',
    seniorName: 'Don Manuel',
    seniorNeighborhood: 'La Mariscal',
  });
  if (family.role !== 'family') {
    assert.fail('Expected family account');
  }

  const allCodes = Array.from({ length: 10_000 }, (_, i) => ({
    code: `CONF-${String(i).padStart(4, '0')}`,
    kind: 'trusted_invite' as const,
    active: `CONF-${String(i).padStart(4, '0')}` === family.trustedInviteCode,
    createdAt: '2027-01-02T12:00:00.000Z',
  }));

  const exhaustedRepo = {
    ...fixture.profileRepository,
    getCurrentAccount: () => fixture.profileRepository.getCurrentAccount(),
    listInviteCodes: async () => allCodes,
    invalidateInviteCode: (code: InviteCode) => fixture.profileRepository.invalidateInviteCode(code),
    saveInviteCode: (code: InviteCode) => fixture.profileRepository.saveInviteCode(code),
    saveAccount: (acc: typeof family) => fixture.profileRepository.saveAccount(acc),
  };

  const exhaustedUseCase = new RegenerateInviteCodeUseCase(
    exhaustedRepo as unknown as ProfileRepositoryAdapter,
    fixture.identityEvents,
    fixture.runtime,
  );

  await assert.rejects(
    exhaustedUseCase.execute(),
    (error) => error instanceof IdentityValidationError && error.code === 'INVITE_CODE_EXHAUSTED',
  );

  assert.equal(
    await fixture.profileRepository.validateInviteCode(
      InviteCode.create(family.trustedInviteCode, 'trusted_invite'),
    ),
    true,
  );
});

test('UpdateProfileUseCase prevents partial writes on validation errors and emits SeniorProfileUpdated', async () => {
  const fixture = createFixture();
  const updatedEvents: Extract<DomainEvent, { type: 'SeniorProfileUpdated' }>[] = [];
  fixture.eventBus.subscribe('SeniorProfileUpdated', (event) => {
    updatedEvents.push(event);
  });

  await fixture.requestOtp.execute({ phone: '0987654321' });
  await fixture.verifyOtp.execute({ phone: '0987654321', code: '4821' });
  await fixture.registerUser.execute({
    role: 'family',
    name: 'Sofía Paredes',
    phone: '0987654321',
    seniorName: 'Don Manuel',
    seniorNeighborhood: 'La Mariscal',
  });

  // Patch con nombre válido y seniorPhone inválido no debe persistir parcialmente.
  await assert.rejects(
    fixture.updateProfile.execute({
      name: 'Sofía Nuevo Nombre',
      seniorPhone: '123',
    }),
    (error) => error instanceof IdentityValidationError && error.code === 'INVALID_PHONE_NUMBER',
  );

  const afterFailure = await fixture.profileRepository.getCurrentAccount();
  assert.equal(afterFailure?.name, 'Sofía Paredes');
  assert.equal(updatedEvents.length, 0);

  const validUpdate = await fixture.updateProfile.execute({
    seniorName: 'Don Manuelito',
    seniorNeighborhood: 'La Floresta',
  });
  assert.deepEqual(validUpdate.updatedSeniorFields, ['name', 'neighborhood']);
  assert.equal(updatedEvents.length, 1);

  await assert.rejects(
    fixture.updateProfile.execute({ phone: '0999998888' }),
    (error) => error instanceof IdentityValidationError && error.code === 'PHONE_NOT_VERIFIED',
  );

  await fixture.requestOtp.execute({ phone: '0999998888' });
  await fixture.verifyOtp.execute({ phone: '0999998888', code: '4821' });
  const phoneChanged = await fixture.updateProfile.execute({ phone: '0999998888' });
  assert.equal(phoneChanged.account.phone, '+593999998888');
});
