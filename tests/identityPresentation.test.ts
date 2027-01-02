import assert from 'node:assert/strict';
import Module from 'node:module';
import test from 'node:test';
import React from 'react';
import {
  DEFAULT_SENIOR_LINK_CODE,
  DEFAULT_TRUSTED_INVITE_CODE,
  createFamilyAccount,
  createSeniorAccount,
  createTrustedAccount,
} from '../src/domain/identity';
import { InMemoryClipboardAdapter } from '../src/infrastructure/identity';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { renderToStaticMarkup } = require('react-dom/server') as {
  readonly renderToStaticMarkup: (element: React.ReactElement) => string;
};

interface ModuleWithLoad {
  _load(request: string, parent: unknown, isMain: boolean): unknown;
}

function loadIdentityUiWithReactNativeWeb() {
  const mod = Module as unknown as ModuleWithLoad;
  const originalLoad = mod._load;

  mod._load = function patchedLoad(request: string, parent: unknown, isMain: boolean) {
    if (request === 'react-native') {
      return originalLoad.call(this, 'react-native-web', parent, isMain);
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const atoms = require('../src/presentation/atoms/identity') as typeof import('../src/presentation/atoms/identity');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const molecules = require('../src/presentation/molecules/identity') as typeof import('../src/presentation/molecules/identity');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const organisms = require('../src/presentation/organisms/identity') as typeof import('../src/presentation/organisms/identity');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const screens = require('../src/presentation/screens/identity') as typeof import('../src/presentation/screens/identity');
    return { atoms, molecules, organisms, screens };
  } finally {
    mod._load = originalLoad;
  }
}

const { atoms, molecules, organisms, screens } = loadIdentityUiWithReactNativeWeb();

const noopRequestOtp = async () => ({
  normalizedPhone: '+593991234567',
  formattedPhone: '+593 99 123 4567',
  cooldownSeconds: 30,
  expiresAt: '2027-01-02T13:05:00.000Z',
  demoCodeHint: '4821',
});

const noopVerifyOtp = async () => ({
  verified: true,
  normalizedPhone: '+593991234567',
  formattedPhone: '+593 99 123 4567',
  remainingAttempts: 5,
  message: 'Número celular verificado correctamente.',
});

test('Identity UI exports complete Atomic Design surface and organism aliases', () => {
  assert.equal(typeof atoms.OtpDigitBox, 'object');
  assert.equal(typeof atoms.RoleBadge, 'function');
  assert.equal(typeof molecules.PhoneSmsAuthMolecule, 'function');
  assert.equal(typeof molecules.InviteCodeCard, 'function');
  assert.equal(typeof molecules.TutorialStepDots, 'function');
  assert.equal(organisms.WelcomeTutorial, organisms.WelcomeTutorialOrganism);
  assert.equal(organisms.RoleSelection, organisms.RoleSelectionOrganism);
  assert.equal(organisms.RegistrationForm, organisms.RegistrationFormOrganism);
  assert.equal(organisms.ProfileEditor, organisms.ProfileEditorOrganism);
  assert.equal(typeof screens.TutorialScreen, 'function');
  assert.equal(typeof screens.RegistrationScreen, 'function');
  assert.equal(typeof screens.M1IdentityFlowScreen, 'function');
});

test('WelcomeTutorial exposes the exact 4 steps and renders initial and final controls', () => {
  assert.equal(organisms.TUTORIAL_STEPS.length, 4);
  assert.deepEqual(
    organisms.TUTORIAL_STEPS.map((step) => `${step.stepNumber} ${step.title}`),
    [
      '01 Sensores del teléfono',
      '02 Círculo privado',
      '03 Privacidad y ECU-911',
      '04 Sin falsas alarmas',
    ],
  );

  const stepOneHtml = renderToStaticMarkup(
    React.createElement(screens.TutorialScreen, {
      initialStep: 0,
      onComplete: () => {},
    }),
  );
  assert.match(stepOneHtml, /Sensores del teléfono/);
  assert.match(stepOneHtml, /Paso 1 de 4/);
  assert.match(stepOneHtml, /Omitir/);
  assert.match(stepOneHtml, /Siguiente/);

  const stepFourHtml = renderToStaticMarkup(
    React.createElement(organisms.WelcomeTutorial, {
      initialStep: 3,
      onComplete: () => {},
    }),
  );
  assert.match(stepFourHtml, /Sin falsas alarmas/);
  assert.match(stepFourHtml, /Paso 4 de 4/);
  assert.match(stepFourHtml, /Anterior/);
  assert.match(stepFourHtml, /Comenzar registro/);
});

test('RoleSelection and RegistrationForm render role-specific flows without leaking seeded codes', () => {
  const selectionHtml = renderToStaticMarkup(
    React.createElement(screens.RegistrationScreen, {
      onRequestOtp: noopRequestOtp,
      onVerifyOtp: noopVerifyOtp,
      onRegister: async () => {
        throw new Error('not called');
      },
      onOpenTutorial: () => {},
    }),
  );
  assert.match(selectionHtml, /Adulto mayor/);
  assert.match(selectionHtml, /Familiar/);
  assert.match(selectionHtml, /Persona de confianza/);
  assert.match(selectionHtml, /Ver tutorial de 4 pasos/);

  const trustedFormHtml = renderToStaticMarkup(
    React.createElement(organisms.RegistrationForm, {
      role: 'trusted',
      onRequestOtp: noopRequestOtp,
      onVerifyOtp: noopVerifyOtp,
      onSubmit: async () => {
        throw new Error('not called');
      },
    }),
  );
  assert.match(trustedFormHtml, /Enviar SMS/);
  assert.match(trustedFormHtml, /Distancia aproximada/);
  assert.match(trustedFormHtml, /Código de invitación CONF-XXXX/);
  assert.equal(trustedFormHtml.includes('CONF-3910'), false);

  const seniorFormHtml = renderToStaticMarkup(
    React.createElement(organisms.RegistrationForm, {
      role: 'senior',
      onRequestOtp: noopRequestOtp,
      onVerifyOtp: noopVerifyOtp,
      onSubmit: async () => {
        throw new Error('not called');
      },
    }),
  );
  assert.match(seniorFormHtml, /Nombre corto/);
  assert.match(seniorFormHtml, /Barrio o sector/);
  assert.equal(seniorFormHtml.includes('TAITA-7842'), false);
});

test('InviteCodeCard, ProfileEditor, RegistrationScreen summary, and M1IdentityFlowScreen fail-closed guard render cleanly', () => {
  const clipboard = new InMemoryClipboardAdapter();
  const cardHtml = renderToStaticMarkup(
    React.createElement(molecules.InviteCodeCard, {
      code: DEFAULT_TRUSTED_INVITE_CODE,
      clipboard,
      onRegenerate: () => {},
    }),
  );
  assert.match(cardHtml, /CONF-3910/);
  assert.match(cardHtml, /Copiar código/);
  assert.match(cardHtml, /Renovar/);

  const now = '2027-01-02T12:00:00.000Z';
  const family = createFamilyAccount({
    id: 'fam-1',
    name: 'Sofía Paredes',
    phone: '0987654321',
    phoneVerified: true,
    relationship: 'Hija',
    seniorId: 'sen-1',
    seniorName: 'Don Manuel',
    seniorNeighborhood: 'La Mariscal',
    familyLinkCode: DEFAULT_SENIOR_LINK_CODE,
    trustedInviteCode: DEFAULT_TRUSTED_INVITE_CODE,
    now,
  });

  const summaryHtml = renderToStaticMarkup(
    React.createElement(screens.RegistrationScreen, {
      registeredAccount: family,
      clipboard,
      onRequestOtp: noopRequestOtp,
      onVerifyOtp: noopVerifyOtp,
      onRegister: async () => family,
      onRegenerateInviteCode: async () => ({
        previousCode: DEFAULT_TRUSTED_INVITE_CODE,
        newCode: 'CONF-7741',
        occurredAt: now,
      }),
      onContinue: () => {},
    }),
  );
  assert.match(summaryHtml, /Cuenta lista en TAITA/);
  assert.match(summaryHtml, /Sofía Paredes/);
  assert.match(summaryHtml, /CONF-3910/);
  assert.match(summaryHtml, /Ir a mi panel/);

  const senior = createSeniorAccount({
    id: 'sen-1',
    name: 'Don Manuel',
    phone: '0991234567',
    phoneVerified: true,
    neighborhood: 'La Mariscal',
    familyLinkCode: DEFAULT_SENIOR_LINK_CODE,
    now,
  });
  const editorHtml = renderToStaticMarkup(
    React.createElement(organisms.ProfileEditor, {
      account: senior,
      onRequestOtp: noopRequestOtp,
      onVerifyOtp: noopVerifyOtp,
      onUpdateProfile: async () => ({ account: senior, updatedSeniorFields: [] }),
    }),
  );
  assert.match(editorHtml, /Editar perfil/);
  assert.match(editorHtml, /Don Manuel/);
  assert.match(editorHtml, /La Mariscal/);
  assert.match(editorHtml, /Guardar cambios/);

  const trusted = createTrustedAccount({
    id: 'tru-1',
    name: 'Carlos Mendoza',
    phone: '0971112233',
    phoneVerified: true,
    relation: 'Vecino cercano',
    distanceMeters: 120,
    linkedInviteCode: DEFAULT_TRUSTED_INVITE_CODE,
    now,
  });
  assert.equal(trusted.role, 'trusted');

  const prodWithoutSmsHtml = renderToStaticMarkup(
    React.createElement(screens.M1IdentityFlowScreen, {
      allowDemoMode: false,
    }),
  );
  assert.match(prodWithoutSmsHtml, /Configuración requerida/);
  assert.match(prodWithoutSmsHtml, /proveedor SMS OTP/);

  const devFlowHtml = renderToStaticMarkup(
    React.createElement(screens.M1IdentityFlowScreen, {
      allowDemoMode: true,
    }),
  );
  assert.match(devFlowHtml, /Cargando sesión/);
});
