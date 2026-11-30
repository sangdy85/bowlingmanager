// Synthetic fixtures only. No database, network, or production calls.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const repositoryRoot = path.resolve(__dirname, '..');

function loadKakaoAuth() {
  const filename = path.resolve(repositoryRoot, 'src/lib/kakao-auth.ts');
  const module = { exports: {} };
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  new Function('require', 'module', 'exports', compiled)(require, module, module.exports);
  return module.exports;
}

const { verifyKakaoAccessToken } = loadKakaoAuth();

function json(status, body) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function fakeKakao({ tokenInfo = json(200, { id: 42, app_id: 1234 }), me } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, auth: init.headers.Authorization });
    if (url.endsWith('/v1/user/access_token_info')) return tokenInfo;
    if (url.endsWith('/v2/user/me')) return me;
    throw new Error(`unexpected ${url}`);
  };
  return { calls, fetchImpl };
}

const verifiedMe = json(200, {
  id: 42,
  kakao_account: {
    email: 'bowler@example.com',
    is_email_valid: true,
    is_email_verified: true,
    profile: { nickname: '홍 길동' },
  },
});

test('accepts a token issued to this app with a verified email', async () => {
  const { calls, fetchImpl } = fakeKakao({ me: verifiedMe });
  const result = await verifyKakaoAccessToken('tok', { appId: '1234', fetchImpl });
  assert.deepEqual(result, { ok: true, profile: { kakaoId: '42', email: 'bowler@example.com', nickname: '홍 길동' } });
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.auth === 'Bearer tok'));
});

test('rejects a token issued to another Kakao app before reading the profile', async () => {
  const { calls, fetchImpl } = fakeKakao({ tokenInfo: json(200, { id: 42, app_id: 999 }), me: verifiedMe });
  const result = await verifyKakaoAccessToken('tok', { appId: '1234', fetchImpl });
  assert.deepEqual(result, { ok: false, reason: 'WRONG_APP' });
  assert.equal(calls.length, 1);
});

test('reports NOT_CONFIGURED without calling Kakao when no app id is set', async () => {
  const { calls, fetchImpl } = fakeKakao({ me: verifiedMe });
  const result = await verifyKakaoAccessToken('tok', { appId: null, fetchImpl });
  assert.deepEqual(result, { ok: false, reason: 'NOT_CONFIGURED' });
  assert.equal(calls.length, 0);
});

test('rejects an expired or invalid token', async () => {
  const { fetchImpl } = fakeKakao({ tokenInfo: json(401, { code: -401 }) });
  assert.deepEqual(await verifyKakaoAccessToken('tok', { appId: '1234', fetchImpl }), { ok: false, reason: 'INVALID_TOKEN' });
});

test('requires a valid, verified email because accounts are linked by email', async () => {
  for (const account of [
    {},
    { email: 'bowler@example.com', is_email_valid: true, is_email_verified: false },
    { email: 'bowler@example.com', is_email_valid: false, is_email_verified: true },
  ]) {
    const { fetchImpl } = fakeKakao({ me: json(200, { id: 42, kakao_account: account }) });
    assert.deepEqual(
      await verifyKakaoAccessToken('tok', { appId: '1234', fetchImpl }),
      { ok: false, reason: 'EMAIL_REQUIRED' },
    );
  }
});

test('rejects a profile whose id does not match the token', async () => {
  const { fetchImpl } = fakeKakao({
    me: json(200, { id: 7, kakao_account: { email: 'x@example.com', is_email_valid: true, is_email_verified: true } }),
  });
  assert.deepEqual(await verifyKakaoAccessToken('tok', { appId: '1234', fetchImpl }), { ok: false, reason: 'INVALID_TOKEN' });
});

test('maps Kakao outages and network failures to UPSTREAM_ERROR', async () => {
  const outage = fakeKakao({ tokenInfo: json(503, {}) });
  assert.deepEqual(await verifyKakaoAccessToken('tok', { appId: '1234', fetchImpl: outage.fetchImpl }), { ok: false, reason: 'UPSTREAM_ERROR' });
  const failing = async () => { throw new Error('ECONNRESET'); };
  assert.deepEqual(await verifyKakaoAccessToken('tok', { appId: '1234', fetchImpl: failing }), { ok: false, reason: 'UPSTREAM_ERROR' });
});
