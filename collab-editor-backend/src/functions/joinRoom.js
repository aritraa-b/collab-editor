const { app } = require('@azure/functions');
const { preflight, json, requireUser, readJson } = require('../lib/http');
const { createClient, isValidRoomId } = require('../lib/signalr');

// Adds the caller's SignalR connection to its room's group, so it receives
// only that room's updates. Called after connecting and after each reconnect.
app.http('joinRoom', {
  methods: ['POST', 'OPTIONS'],
  authLevel: 'anonymous', // access is checked with the user's Entra ID token
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') return preflight('POST');

    const { response } = await requireUser(request, context);
    if (response) return response;

    const body = await readJson(request);
    if (!body) return json(400, { error: 'Request body must be JSON' });
    const { sessionId, connectionId } = body;
    if (!isValidRoomId(sessionId)) return json(400, { error: 'Invalid room code' });
    if (typeof connectionId !== 'string' || !connectionId || connectionId.length > 256) {
      return json(400, { error: 'Invalid connection id' });
    }

    try {
      await createClient().addToRoom(connectionId, sessionId);
      return json(200, { joined: sessionId });
    } catch (err) {
      context.error('joinRoom failed:', err.message);
      return json(502, { error: 'Could not join the room' });
    }
  },
});
