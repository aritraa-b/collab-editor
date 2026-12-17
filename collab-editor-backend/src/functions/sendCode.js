const { app } = require('@azure/functions');

app.http('sendCode', {
  methods: ['POST', 'OPTIONS'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') {
      return {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': 'https://realtime-editor-aritra.netlify.app',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Allow-Credentials': 'true'
        }
      };
    }

    const { sessionId, codeContent, userId } = await request.json();
    const connectionString = process.env.AzureSignalRConnectionString;
    
    // Parse endpoint and key from connection string
    const endpointMatch = connectionString.match(/Endpoint=(https?:\/\/[^;]+)/);
    const keyMatch = connectionString.match(/AccessKey=([^;]+)/);
    
    const endpoint = endpointMatch[1];
    const accessKey = keyMatch[1];
    const hubName = 'default';

    // Generate JWT
    const crypto = require('crypto');
    const url = `${endpoint}/api/v1/hubs/${hubName}`;
    
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({
      aud: url,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600
    })).toString('base64url');
    
    const signature = crypto
      .createHmac('sha256', accessKey)
      .update(`${header}.${payload}`)
      .digest('base64url');
    
    const token = `${header}.${payload}.${signature}`;

    // Broadcast to all clients in the hub
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        target: 'ReceiveCode',
        arguments: [{ sessionId, codeContent, userId }]
      })
    });

    context.log('Broadcast status:', response.status);

    return {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': 'https://realtime-editor-aritra.netlify.app',
        'Access-Control-Allow-Credentials': 'true'
      },
      body: JSON.stringify({ success: true })
    };
  }
});