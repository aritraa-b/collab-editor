const { app, input } = require('@azure/functions');
const { preflight, json } = require('../lib/http');

const signalRInput = input.generic({
  type: 'signalRConnectionInfo',
  name: 'connectionInfo',
  hubName: 'default',
  connectionStringSetting: 'AzureSignalRConnectionString'
});

// Gives the browser a SignalR connection. It stays anonymous on purpose: a bare
// connection receives nothing, because messages only go to room groups and
// joining a room (joinRoom) requires a verified sign-in.
app.http('negotiate', {
  methods: ['GET', 'POST', 'OPTIONS'],
  authLevel: 'anonymous',
  extraInputs: [signalRInput],
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') return preflight('GET, POST');
    return json(200, context.extraInputs.get(signalRInput));
  }
});
