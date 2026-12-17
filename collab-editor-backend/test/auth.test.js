const test = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { AuthError, bearerToken, verifyIdToken, userKey, resetKeyCache } = require('../src/lib/auth');

const CLIENT_ID = '00000000-0000-0000-0000-000000000001';
const ISSUER = 'https://login.example.test/v2.0';
const KID = 'test-key';

const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: KID, use: 'sig' };
const fakeFetch = async () => ({ ok: true, json: async () => ({ keys: [jwk] }) });
const opts = { clientId: CLIENT_ID, issuer: ISSUER, fetchImpl: fakeFetch, jwksUrl: 'https://keys.test' };

const sign = (claims = {}, signOpts = {}) => jwt.sign(
  { oid: 'user-1', ...claims },
  privateKey,
  { algorithm: 'RS256', keyid: KID, audience: CLIENT_ID, issuer: ISSUER, expiresIn: '5m', ...signOpts },
);

test.beforeEach(() => resetKeyCache());

test('accepts a valid token and returns its claims', async () => {
  const claims = await verifyIdToken(sign(), opts);
  assert.strictEqual(claims.oid, 'user-1');
});

test('rejects a missing token', async () => {
  await assert.rejects(verifyIdToken(null, opts), AuthError);
});

test('rejects a token for another app (wrong audience)', async () => {
  await assert.rejects(verifyIdToken(sign({}, { audience: 'other-app' }), opts), AuthError);
});

test('rejects a token from another issuer', async () => {
  await assert.rejects(verifyIdToken(sign({}, { issuer: 'https://evil.test' }), opts), AuthError);
});

test('rejects an expired token', async () => {
  await assert.rejects(verifyIdToken(sign({}, { expiresIn: -10 }), opts), AuthError);
});

test('rejects a token signed by a different key', async () => {
  const other = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
  const forged = jwt.sign({ oid: 'x' }, other, {
    algorithm: 'RS256', keyid: KID, audience: CLIENT_ID, issuer: ISSUER, expiresIn: '5m',
  });
  await assert.rejects(verifyIdToken(forged, opts), AuthError);
});

test('rejects an unsigned (alg: none) token', async () => {
  const unsigned = jwt.sign({ oid: 'x', aud: CLIENT_ID, iss: ISSUER }, null, { algorithm: 'none', keyid: KID });
  await assert.rejects(verifyIdToken(unsigned, opts), AuthError);
});

test('fails closed when the server has no client id configured', async () => {
  await assert.rejects(verifyIdToken(sign(), { ...opts, clientId: '' }), /ENTRA_CLIENT_ID/);
});

test('bearerToken reads the Authorization header', () => {
  const req = (value) => ({ headers: new Map(value ? [['authorization', value]] : []) });
  assert.strictEqual(bearerToken(req('Bearer abc.def.ghi')), 'abc.def.ghi');
  assert.strictEqual(bearerToken(req('Basic xyz')), null);
  assert.strictEqual(bearerToken(req(null)), null);
});

test('userKey is stable and does not expose the raw id', () => {
  const key = userKey({ oid: 'user-1' });
  assert.strictEqual(key, userKey({ oid: 'user-1' }));
  assert.notStrictEqual(key, userKey({ oid: 'user-2' }));
  assert.ok(!key.includes('user-1'));
});
