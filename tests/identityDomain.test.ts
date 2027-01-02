import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_MAX_OTP_ATTEMPTS,
  DEFAULT_OTP_RESEND_COOLDOWN_MS,
  DEFAULT_OTP_TTL_MS,
  DEFAULT_SENIOR_LINK_CODE,
  DEFAULT_TRUSTED_INVITE_CODE,
  IdentityValidationError,
  InviteCode,
  OtpChallenge,
  OtpCode,
  PhoneNumber,
  applyFamilyProfilePatch,
  applySeniorProfilePatch,
  createFamilyAccount,
  createSeniorAccount,
  createTrustedAccount,
} from '../src/domain/identity';

test('PhoneNumber normalizes Ecuador local, prefixed, and international numbers to E.164', () => {
  const local = PhoneNumber.create('099 123 4567');
  assert.equal(local.value, '+593991234567');
  assert.equal(local.formatted, '+593 99 123 4567');

  assert.equal(PhoneNumber.create('991234567').value, '+593991234567');
  assert.equal(PhoneNumber.create('593991234567').value, '+593991234567');
  assert.equal(PhoneNumber.create('+593 (099) 123-4567').value, '+593991234567');
  assert.equal(PhoneNumber.create('+34 612 345 678').value, '+34612345678');
  assert.equal(local.equals(PhoneNumber.create('099-123-4567')), true);
});

test('PhoneNumber rejects short, oversized, non-mobile Ecuador, or non-numeric inputs', () => {
  for (const invalid of [
    '',
    '12345',
    '+59322554433',
    '099abc4567',
    '+0123456789',
    '0'.repeat(40),
  ]) {
    assert.throws(
      () => PhoneNumber.create(invalid),
      (error) => error instanceof IdentityValidationError && error.code === 'INVALID_PHONE_NUMBER',
    );
    assert.equal(PhoneNumber.isValid(invalid), false);
  }
});

test('OtpCode enforces exactly 4 digits and matches safely', () => {
  const code = OtpCode.create(' 4821 ');
  assert.equal(code.value, '4821');
  assert.equal(code.matches('4821'), true);
  assert.equal(code.matches(OtpCode.create('4821')), true);
  assert.equal(code.matches('4822'), false);
  assert.equal(code.matches('482'), false);

  for (const invalid of ['', '123', '12345', '48a1', '1'.repeat(20)]) {
    assert.throws(
      () => OtpCode.create(invalid),
      (error) => error instanceof IdentityValidationError && error.code === 'INVALID_OTP_CODE',
    );
  }

  assert.equal(OtpCode.generate(() => 0.0042).value, '0042');
  assert.match(OtpCode.generate().value, /^\d{4}$/);
});

test('OtpChallenge enforces cooldown, attempt limit, expiration, single-use replay, and finite clock', () => {
  const phone = PhoneNumber.create('0991234567');
  const startMs = 1_000_000;

  assert.throws(
    () => OtpChallenge.issue({ phone, issuedAtMs: Number.NaN }),
    RangeError,
  );

  let challenge = OtpChallenge.issue({
    phone,
    issuedAtMs: startMs,
    expectedCode: OtpCode.create('4821'),
  });

  assert.equal(challenge.canResend(startMs + 10_000), false);
  assert.equal(challenge.remainingCooldownSeconds(startMs + 10_000), 20);
  assert.equal(
    challenge.canResend(startMs + DEFAULT_OTP_RESEND_COOLDOWN_MS),
    true,
  );

  for (let attempt = 1; attempt <= DEFAULT_MAX_OTP_ATTEMPTS; attempt += 1) {
    const res = challenge.verifyAttempt(OtpCode.create('0000'), startMs + attempt * 100);
    assert.equal(res.verified, false);
    assert.equal(res.challenge.verifiedAtMs, null);
    challenge = res.challenge;
    assert.equal(challenge.remainingAttempts, DEFAULT_MAX_OTP_ATTEMPTS - attempt);
  }

  assert.throws(
    () => challenge.verifyAttempt(OtpCode.create('4821'), startMs + 2000),
    (error) => error instanceof IdentityValidationError && error.code === 'OTP_MAX_ATTEMPTS',
  );

  const fresh = OtpChallenge.issue({
    phone,
    issuedAtMs: startMs,
    expectedCode: OtpCode.create('4821'),
  });
  assert.throws(
    () => fresh.verifyAttempt(OtpCode.create('4821'), startMs + DEFAULT_OTP_TTL_MS),
    (error) => error instanceof IdentityValidationError && error.code === 'OTP_EXPIRED',
  );

  const success = fresh.verifyAttempt(OtpCode.create('4821'), startMs + 5000);
  assert.equal(success.verified, true);
  assert.equal(success.challenge.isVerified, true);

  // Replay sobre un desafío ya verificado debe rechazarse.
  assert.throws(
    () => success.challenge.verifyAttempt(OtpCode.create('4821'), startMs + 5100),
    (error) => error instanceof IdentityValidationError && error.code === 'OTP_EXPIRED',
  );
});

test('InviteCode validates TAITA-XXXX and CONF-XXXX kinds and generates non-repeating codes', () => {
  const familyCode = InviteCode.create('  taita-7842 ', 'family_link');
  assert.equal(familyCode.value, DEFAULT_SENIOR_LINK_CODE);
  assert.equal(familyCode.kind, 'family_link');

  const trustedCode = InviteCode.create('conf-3910', 'trusted_invite');
  assert.equal(trustedCode.value, DEFAULT_TRUSTED_INVITE_CODE);
  assert.equal(trustedCode.kind, 'trusted_invite');

  assert.throws(
    () => InviteCode.create('TAITA-7842', 'trusted_invite'),
    (error) => error instanceof IdentityValidationError && error.code === 'INVALID_INVITE_CODE',
  );
  assert.throws(
    () => InviteCode.create('BAD-1234'),
    (error) => error instanceof IdentityValidationError && error.code === 'INVALID_INVITE_CODE',
  );

  const generated = InviteCode.generateUnique(
    'trusted_invite',
    ['CONF-1234'],
    () => 0.1234,
  );
  assert.notEqual(generated.value, 'CONF-1234');
  assert.match(generated.value, /^CONF-\d{4}$/);

  const allCodes = Array.from({ length: 10_000 }, (_, i) => `CONF-${String(i).padStart(4, '0')}`);
  assert.throws(
    () => InviteCode.generateUnique('trusted_invite', allCodes, () => 0),
    (error) => error instanceof IdentityValidationError && error.code === 'INVITE_CODE_EXHAUSTED',
  );
});

test('UserAccount constructors and patches validate invariants and sanitize control characters', () => {
  const now = '2027-01-02T12:00:00.000Z';

  assert.throws(
    () => createSeniorAccount({
      id: 's1',
      name: 'Don Manuel',
      phone: '0991234567',
      phoneVerified: false,
      neighborhood: 'La Mariscal',
      familyLinkCode: DEFAULT_SENIOR_LINK_CODE,
      now,
    }),
    (error) => error instanceof IdentityValidationError && error.code === 'PHONE_NOT_VERIFIED',
  );

  assert.throws(
    () => createSeniorAccount({
      id: 's-bidi',
      name: 'Don\u202EManuel',
      phone: '0991234567',
      phoneVerified: true,
      neighborhood: 'La Mariscal',
      familyLinkCode: DEFAULT_SENIOR_LINK_CODE,
      now,
    }),
    (error) => error instanceof IdentityValidationError && error.code === 'INVALID_ACCOUNT_DATA',
  );

  const senior = createSeniorAccount({
    id: 's1',
    name: 'Don Manuel',
    phone: '0991234567',
    phoneVerified: true,
    neighborhood: 'La Mariscal',
    familyLinkCode: DEFAULT_SENIOR_LINK_CODE,
    now,
  });
  assert.equal(senior.phone, '+593991234567');

  const seniorPatched = applySeniorProfilePatch(
    senior,
    { name: 'Don Manuel P.', neighborhood: 'La Floresta' },
    '2027-01-02T12:05:00.000Z',
  );
  assert.deepEqual(seniorPatched.updatedFields, ['name', 'neighborhood']);
  assert.equal(seniorPatched.account.name, 'Don Manuel P.');

  const family = createFamilyAccount({
    id: 'f1',
    name: 'Sofía Paredes',
    phone: '0987654321',
    phoneVerified: true,
    seniorId: 's1',
    seniorName: 'Don Manuel',
    seniorNeighborhood: 'La Mariscal',
    familyLinkCode: DEFAULT_SENIOR_LINK_CODE,
    trustedInviteCode: DEFAULT_TRUSTED_INVITE_CODE,
    now,
  });
  const familyUpdated = applyFamilyProfilePatch(
    family,
    { relationship: 'Hija', seniorNeighborhood: 'González Suárez' },
    '2027-01-02T12:10:00.000Z',
  );
  assert.equal(familyUpdated.relationship, 'Hija');
  assert.equal(familyUpdated.seniorProfile.neighborhood, 'González Suárez');

  const trusted = createTrustedAccount({
    id: 't1',
    name: 'Carlos Mendoza',
    phone: '0971112233',
    phoneVerified: true,
    relation: 'Vecino cercano',
    distanceMeters: 120,
    linkedInviteCode: DEFAULT_TRUSTED_INVITE_CODE,
    now,
  });
  assert.equal(trusted.distanceMeters, 120);

  assert.throws(
    () => createTrustedAccount({
      id: 't2',
      name: 'Carlos',
      phone: '0971112233',
      phoneVerified: true,
      relation: 'Vecino',
      distanceMeters: 0,
      linkedInviteCode: DEFAULT_TRUSTED_INVITE_CODE,
      now,
    }),
    (error) => error instanceof IdentityValidationError && error.code === 'INVALID_ACCOUNT_DATA',
  );
});
