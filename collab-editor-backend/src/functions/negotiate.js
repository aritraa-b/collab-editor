const { app, input } = require('@azure/functions');

const signalRInput = input.generic({
  type: 'signalRConnectionInfo',
  name: 'connectionInfo',
  hubName: 'default',
  connectionStringSetting: 'AzureSignalRConnectionString'
});

app.http('negotiate', {
  methods: ['GET', 'POST', 'OPTIONS'],
  authLevel: 'anonymous',
  extraInputs: [signalRInput],
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') {
      return {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': 'https://realtime-editor-aritra.netlify.app',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, x-requested-with',
          'Access-Control-Allow-Credentials': 'true'
        }
      };
    }

    const connectionInfo = context.extraInputs.get(signalRInput);
    return {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': 'https://realtime-editor-aritra.netlify.app',
        'Access-Control-Allow-Credentials': 'true'
      },
      body: JSON.stringify(connectionInfo)
    };
  }
});