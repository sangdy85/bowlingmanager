// Run: node --test tests/mobile-apple-sign-in.test.cjs
// Synthetic fixtures only. No Apple, database, or production calls.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { createRequire } = require('node:module');

function loadTs(relative, overrides = {}, cache = new Map()) {
  const filename = path.resolve(__dirname, '..', relative);
  if (cache.has(filename)) return cache.get(filename).exports;
  const module = { exports: {} };
  cache.set(filename, module);
  const nativeRequire = createRequire(filename);
  const localRequire = id => {
    if (Object.hasOwn(overrides, id)) return overrides[id];
    if (id.startsWith('@/')) return loadTs(`src/${id.slice(2)}.ts`, overrides, cache);
    return nativeRequire(id);
  };
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
  }).outputText;
  new Function('require', 'module', 'exports', compiled)(localRequire, module, module.exports);
  return module.exports;
}

const rawNonce = 'raw-nonce-0123456789abcdef';
const hashedNonce = crypto.createHash('sha256').update(rawNonce).digest('hex');

function loadVerifier(payload, { fail = false } = {}) {
  const calls = [];
  const verifier = loadTs('src/lib/mobile-api/apple-sign-in.ts', {
    jose: {
      createRemoteJWKSet: url => ({ url: String(url) }),
      jwtVerify: async (token, keys, options) => {
        calls.push({ token, keys, options });
        if (fail) throw new Error('bad signature');
        return { payload };
      },
    },
  });
  return { verifier, calls };
}

test('Apple identity tokens are verified against Apple keys, issuer, bundle id and nonce', async () => {
  const { verifier, calls } = loadVerifier({
    sub: 'apple-sub', email: 'Fixture@PrivateRelay.AppleID.com', email_verified: 'true', nonce: hashedNonce,
  });
  const identity = await verifier.verifyAppleIdentityToken('id-token', rawNonce);
  assert.deepEqual(identity, { subject: 'apple-sub', email: 'fixture@privaterelay.appleid.com' });
  assert.equal(calls[0].keys.url, 'https://appleid.apple.com/auth/keys');
  assert.deepEqual(calls[0].options, { issuer: 'https://appleid.apple.com', audience: 'kr.co.bowlingmanager.app' });
});

test('Apple identity tokens with a wrong nonce, no verified email, or a bad signature are rejected', async () => {
  for (const [payload, options] of [
    [{ sub: 's', email: 'a@example.test', email_verified: true, nonce: 'other' }, {}],
    [{ sub: 's', email: 'a@example.test', email_verified: false, nonce: hashedNonce }, {}],
    [{ sub: 's', nonce: hashedNonce }, {}],
    [{}, { fail: true }],
  ]) {
    const { verifier } = loadVerifier(payload, options);
    await assert.rejects(verifier.verifyAppleIdentityToken('id-token', rawNonce), verifier.AppleSignInError);
  }
});

test('Apple display names join family and given names without spaces', () => {
  const { verifier } = loadVerifier({});
  assert.equal(verifier.appleDisplayName('길동', '홍'), '홍길동');
  assert.equal(verifier.appleDisplayName(' John ', 'Smith'), 'SmithJohn');
  assert.equal(verifier.appleDisplayName(undefined, null), '사용자');
});

function loadRoute({ existingUser = null, verifyError = null } = {}) {
  const calls = { created: [], updated: [], issued: [] };
  class AppleSignInError extends Error {}
  const route = loadTs('src/app/api/mobile/v1/auth/apple/route.ts', {
    '@/lib/mobile-api/apple-sign-in': {
      AppleSignInError,
      appleDisplayName: (given, family) => `${family ?? ''}${given ?? ''}` || '사용자',
      verifyAppleIdentityToken: async (token, nonce) => {
        calls.verified = { token, nonce };
        if (verifyError === 'apple') throw new AppleSignInError('bad');
        return { subject: 'apple-sub', email: 'fixture@example.test' };
      },
    },
    '@/lib/prisma': {
      default: {
        user: {
          findUnique: async () => existingUser,
          create: async args => { calls.created.push(args); return { id: 'new-user', emailVerified: new Date() }; },
          update: async args => { calls.updated.push(args); },
        },
      },
      __esModule: true,
    },
    '@/lib/mobile-api/refresh-token': {
      issueMobileTokenPair: async userId => { calls.issued.push(userId); return { accessToken: 'a', refreshToken: 'r' }; },
    },
  });
  return { route, calls };
}

const post = body => new Request('https://example.test/api/mobile/v1/auth/apple', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

test('Apple login creates a verified user on first sign-in and issues mobile tokens', async () => {
  const { route, calls } = loadRoute();
  const response = await route.POST(post({ identityToken: 'id-token', nonce: rawNonce, givenName: '길동', familyName: '홍' }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { success: true, data: { accessToken: 'a', refreshToken: 'r' } });
  assert.deepEqual(calls.verified, { token: 'id-token', nonce: rawNonce });
  assert.equal(calls.created[0].data.email, 'fixture@example.test');
  assert.equal(calls.created[0].data.name, '홍길동');
  assert.equal(calls.created[0].data.password, null);
  assert.deepEqual(calls.issued, ['new-user']);
});

test('Apple login signs in an existing account with the same email', async () => {
  const { route, calls } = loadRoute({ existingUser: { id: 'user-1', emailVerified: null } });
  const response = await route.POST(post({ identityToken: 'id-token', nonce: rawNonce }));
  assert.equal(response.status, 200);
  assert.deepEqual(calls.created, []);
  assert.equal(calls.updated[0].where.id, 'user-1');
  assert.deepEqual(calls.issued, ['user-1']);
});

test('Apple login rejects malformed requests and unverifiable tokens without issuing tokens', async () => {
  const malformed = loadRoute();
  assert.equal((await malformed.route.POST(post({ identityToken: 'id-token', nonce: 'short' }))).status, 400);
  assert.equal((await malformed.route.POST(post({ nonce: rawNonce }))).status, 400);
  const invalid = loadRoute({ verifyError: 'apple' });
  const response = await invalid.route.POST(post({ identityToken: 'id-token', nonce: rawNonce }));
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, 'INVALID_APPLE_TOKEN');
  assert.deepEqual(invalid.calls.issued, []);
});
