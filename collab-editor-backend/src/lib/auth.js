// Server-side check of the Microsoft Entra ID token the frontend sends.
// The frontend's login alone is not enough: anyone can call the Function URL
// directly, so every protected endpoint must verify the token itself.

const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// Tenant that issues tokens for personal Microsoft accounts ("consumers").
const MSA_CONSUMER_TENANT = '9188040d-6c67-4c5b-b112-36a304b66dad';
const DEFAULT_ISSUER = `https://login.microsoftonline.com/${MSA_CONSUMER_TENANT}/v2.0`;
const DEFAULT_JWKS_URL = 'https://login.microsoftonline.com/consumers/discovery/v2.0/keys';
const JWKS_CACHE_MS = 6 * 60 * 60 * 1000;

class AuthError extends Error {
  constructor(message) {
    super(message);
    this.status = 401;
  }
}

let jwksCache = { keys: [], fetchedAt: 0 };

async function fetchKeys(jwksUrl, fetchImpl) {
  const res = await fetchImpl(jwksUrl);
  if (!res.ok) throw new Error(`Could not load signing keys (HTTP ${res.status})`);
  const body = await res.json();
  jwksCache = { keys: body.keys || [], fetchedAt: Date.now() };
}

async function getSigningKey(kid, { jwksUrl = DEFAULT_JWKS_URL, fetchImpl = fetch } = {}) {
  const stale = Date.now() - jwksCache.fetchedAt > JWKS_CACHE_MS;
  let jwk = jwksCache.keys.find(k => k.kid === kid);
  if (!jwk || stale) {
    // Microsoft rotates keys, so an unknown kid means "refresh once", not "reject".
    await fetchKeys(jwksUrl, fetchImpl);
    jwk = jwksCache.keys.find(k => k.kid === kid);
  }
  if (!jwk) throw new AuthError('Token signed with an unknown key');
  return crypto.createPublicKey({ key: jwk, format: 'jwk' });
}

function bearerToken(request) {
  const header = request.headers.get('authorization') || '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1] : null;
}

/**
 * Verifies an Entra ID token and returns its claims.
 * Throws AuthError (status 401) for a missing or invalid token,
 * and a plain Error when the server itself is misconfigured.
 */
async function verifyIdToken(token, options = {}) {
  const clientId = options.clientId ?? process.env.ENTRA_CLIENT_ID;
  const issuer = options.issuer ?? process.env.ENTRA_ISSUER ?? DEFAULT_ISSUER;
  if (!clientId) throw new Error('ENTRA_CLIENT_ID app setting is not configured');
  if (!token) throw new AuthError('Sign in required');

  const decoded = jwt.decode(token, { complete: true });
  if (!decoded || !decoded.header || !decoded.header.kid) {
    throw new AuthError('Malformed token');
  }

  const key = await getSigningKey(decoded.header.kid, options);
  try {
    return jwt.verify(token, key, { algorithms: ['RS256'], audience: clientId, issuer });
  } catch (err) {
    throw new AuthError(`Invalid token: ${err.message}`);
  }
}

/** Stable, non-reversible id for a signed-in user (safe to store in resource tags). */
function userKey(claims) {
  const id = claims.oid || claims.sub;
  return crypto.createHash('sha256').update(String(id)).digest('hex').slice(0, 16);
}

function resetKeyCache() {
  jwksCache = { keys: [], fetchedAt: 0 };
}

module.exports = { AuthError, bearerToken, verifyIdToken, userKey, resetKeyCache };
