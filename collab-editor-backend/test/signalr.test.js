const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');
const { parseConnectionString, restToken, groupName, isValidRoomId, createClient } = require('../src/lib/signalr');

const KEY = 'test-access-key-not-real';
const CONN = `Endpoint=https://example.service.signalr.net;AccessKey=${KEY};Version=1.0;`;

function recordingFetch(status = 202) {
  const calls = [];
  const impl = async (url, init) => { calls.push({ url, ...init }); return { ok: status < 300, status }; };
  return { calls, impl };
}

test('parses endpoint and key from the connection string', () => {
  assert.deepStrictEqual(parseConnectionString(CONN), { endpoint: 'https://example.service.signalr.net', accessKey: KEY });
  assert.throws(() => parseConnectionString(''), /missing or invalid/);
});

test('keeps the Port= setting, as the local SignalR emulator uses', () => {
  const local = `Endpoint=http://localhost;Port=8888;AccessKey=${KEY};Version=1.0;`;
  assert.deepStrictEqual(parseConnectionString(local), { endpoint: 'http://localhost:8888', accessKey: KEY });
});

test('rest token is a valid short-lived HS256 JWT for the given URL', () => {
  const token = restToken('https://x/api/v1/hubs/default/groups/room-A', KEY, 1000);
  const claims = jwt.verify(token, KEY, { algorithms: ['HS256'], clockTimestamp: 1100 });
  assert.strictEqual(claims.aud, 'https://x/api/v1/hubs/default/groups/room-A');
  assert.strictEqual(claims.exp - claims.iat, 300);
});

test('room ids: accepts lobby codes, rejects anything that could escape the group name', () => {
  for (const ok of ['AB12CD', 'default', 'team_1-x']) assert.ok(isValidRoomId(ok), ok);
  for (const bad of ['', 'a/b', '../x', 'a b', 'x'.repeat(33), 42, null]) assert.ok(!isValidRoomId(bad), String(bad));
  assert.strictEqual(groupName('AB12CD'), 'room-AB12CD');
});

test('sendToRoom posts to the room group only, excluding the sender', async () => {
  const f = recordingFetch();
  await createClient({ connectionString: CONN, fetchImpl: f.impl })
    .sendToRoom('AB12CD', 'ReceiveCode', [{ codeContent: 'x' }], 'conn/1');
  const [call] = f.calls;
  assert.strictEqual(call.method, 'POST');
  assert.strictEqual(call.url, 'https://example.service.signalr.net/api/v1/hubs/default/groups/room-AB12CD?excluded=conn%2F1');
  assert.deepStrictEqual(JSON.parse(call.body), { target: 'ReceiveCode', arguments: [{ codeContent: 'x' }] });
  // the token's audience is the URL without the query string
  const claims = jwt.decode(call.headers.Authorization.replace('Bearer ', ''));
  assert.strictEqual(claims.aud, 'https://example.service.signalr.net/api/v1/hubs/default/groups/room-AB12CD');
});

test('addToRoom puts the connection into the room group', async () => {
  const f = recordingFetch();
  await createClient({ connectionString: CONN, fetchImpl: f.impl }).addToRoom('abc', 'AB12CD');
  assert.strictEqual(f.calls[0].method, 'PUT');
  assert.strictEqual(f.calls[0].url, 'https://example.service.signalr.net/api/v1/hubs/default/groups/room-AB12CD/connections/abc');
});

test('a failed SignalR call is reported, not silently treated as success', async () => {
  const f = recordingFetch(500);
  await assert.rejects(
    createClient({ connectionString: CONN, fetchImpl: f.impl }).sendToRoom('A', 'ReceiveCode', []),
    /HTTP 500/,
  );
});
