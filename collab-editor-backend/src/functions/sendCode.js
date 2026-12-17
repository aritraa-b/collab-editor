const { app } = require('@azure/functions');
const { preflight, json, requireUser, readJson } = require('../lib/http');
const { createClient, isValidRoomId, MAX_CODE_BYTES } = require('../lib/signalr');

// Sends an edit to everyone else in the same room (not to every connected user).
app.http('sendCode', {
  methods: ['POST', 'OPTIONS'],
  authLevel: 'anonymous', // access is checked with the user's Entra ID token
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') return preflight('POST');

    const { claims, response } = await requireUser(request, context);
    if (response) return response;

    const body = await readJson(request);
    if (!body) return json(400, { error: 'Request body must be JSON' });
    const { sessionId, codeContent, connectionId } = body;
    if (!isValidRoomId(sessionId)) return json(400, { error: 'Invalid room code' });
    if (typeof codeContent !== 'string' || Buffer.byteLength(codeContent) > MAX_CODE_BYTES) {
      return json(400, { error: `Code must be text up to ${MAX_CODE_BYTES / 1024} KB` });
    }

    // The author's name comes from the verified token, not from the request body.
    const userId = claims.preferred_username || claims.name || 'anonymous';

    try {
      await createClient().sendToRoom(
        sessionId,
        'ReceiveCode',
        [{ sessionId, codeContent, userId }],
        typeof connectionId === 'string' ? connectionId : undefined,
      );
      return json(200, { success: true });
    } catch (err) {
      context.error('sendCode failed:', err.message);
      return json(502, { error: 'Could not send the update' });
    }
  },
});
