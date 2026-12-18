// Minimal client for the Azure SignalR Service REST API (serverless mode).
// Messages go to a per-room group, so a room's code only reaches that room.

const crypto = require('crypto');

const HUB = 'default';
const ROOM_ID = /^[A-Za-z0-9_-]{1,32}$/;
const MAX_CODE_BYTES = 100 * 1024; // SignalR messages are capped at 1 MB; keep well under it

function parseConnectionString(connectionString) {
  const endpoint = /Endpoint=(https?:\/\/[^;]+)/i.exec(connectionString || '');
  const accessKey = /AccessKey=([^;]+)/i.exec(connectionString || '');
  if (!endpoint || !accessKey) throw new Error('AzureSignalRConnectionString is missing or invalid');
  // Optional Port= (used by the local SignalR emulator and custom endpoints).
  const port = /(?:^|;)\s*Port=(\d+)/i.exec(connectionString);
  const url = new URL(endpoint[1]);
  if (port) url.port = port[1];
  return { endpoint: url.origin + url.pathname.replace(/\/$/, ''), accessKey: accessKey[1] };
}

// Short-lived HS256 token for one REST URL, signed with the SignalR access key.
function restToken(audience, accessKey, nowSeconds = Math.floor(Date.now() / 1000)) {
  const encode = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({ aud: audience, iat: nowSeconds, exp: nowSeconds + 300 });
  const signature = crypto.createHmac('sha256', accessKey).update(`${header}.${payload}`).digest('base64url');
  return `${header}.${payload}.${signature}`;
}

const groupName = (roomId) => `room-${roomId}`;

function isValidRoomId(roomId) {
  return typeof roomId === 'string' && ROOM_ID.test(roomId);
}

function createClient({ connectionString = process.env.AzureSignalRConnectionString, fetchImpl = fetch } = {}) {
  const { endpoint, accessKey } = parseConnectionString(connectionString);
  const base = `${endpoint}/api/v1/hubs/${HUB}`;

  async function call(method, path, body) {
    const url = `${base}${path}`;
    const audience = url.split('?')[0];
    const res = await fetchImpl(url, {
      method,
      headers: {
        Authorization: `Bearer ${restToken(audience, accessKey)}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw new Error(`SignalR ${method} ${path.split('?')[0]} failed with HTTP ${res.status}`);
  }

  return {
    addToRoom(connectionId, roomId) {
      const group = encodeURIComponent(groupName(roomId));
      return call('PUT', `/groups/${group}/connections/${encodeURIComponent(connectionId)}`);
    },
    sendToRoom(roomId, target, args, excludeConnectionId) {
      const group = encodeURIComponent(groupName(roomId));
      const exclude = excludeConnectionId ? `?excluded=${encodeURIComponent(excludeConnectionId)}` : '';
      return call('POST', `/groups/${group}${exclude}`, { target, arguments: args });
    },
  };
}

module.exports = { MAX_CODE_BYTES, parseConnectionString, restToken, groupName, isValidRoomId, createClient };
