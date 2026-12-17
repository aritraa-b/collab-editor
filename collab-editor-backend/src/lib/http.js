// Shared HTTP helpers: CORS for the Netlify frontend, JSON responses and auth.

const { AuthError, bearerToken, verifyIdToken } = require('./auth');
const { allowedOrigin } = require('./config');

const corsHeaders = () => ({
  'Access-Control-Allow-Origin': allowedOrigin(),
  'Access-Control-Allow-Credentials': 'true',
});

function preflight(methods) {
  return {
    status: 204,
    headers: {
      ...corsHeaders(),
      'Access-Control-Allow-Methods': `${methods}, OPTIONS`,
      // X-Requested-With is sent by the SignalR client during negotiate
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With',
    },
  };
}

function json(status, body) {
  return { status, headers: { ...corsHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

/** Returns { claims } for a signed-in caller, or { response } to send back instead. */
async function requireUser(request, context) {
  try {
    return { claims: await verifyIdToken(bearerToken(request)) };
  } catch (err) {
    if (err instanceof AuthError) return { response: json(401, { error: err.message }) };
    context.error('Auth configuration error:', err.message);
    return { response: json(500, { error: 'Server is not configured for sign-in' }) };
  }
}

async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  }
}

module.exports = { preflight, json, requireUser, readJson };
