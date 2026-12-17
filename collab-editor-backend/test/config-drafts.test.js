const test = require('node:test');
const assert = require('node:assert');
const { allowedOrigin, runnerConfig } = require('../src/lib/config');
const { MAX_DRAFT_BYTES, validateDraft, draftIds } = require('../src/lib/drafts');

test('runner config fails closed without a subscription id', () => {
  assert.throws(() => runnerConfig({}), /AZURE_SUBSCRIPTION_ID/);
});

test('runner config uses defaults and overrides', () => {
  assert.deepStrictEqual(runnerConfig({ AZURE_SUBSCRIPTION_ID: 'sub' }), {
    subscriptionId: 'sub', resourceGroup: 'collab-editor-rg', location: 'centralindia', maxConcurrentRuns: 3,
  });
  const custom = runnerConfig({
    AZURE_SUBSCRIPTION_ID: 'sub', RUNNER_RESOURCE_GROUP: 'rg', RUNNER_LOCATION: 'westeurope', MAX_CONCURRENT_RUNS: '5',
  });
  assert.strictEqual(custom.resourceGroup, 'rg');
  assert.strictEqual(custom.location, 'westeurope');
  assert.strictEqual(custom.maxConcurrentRuns, 5);
});

test('a bad MAX_CONCURRENT_RUNS falls back to 3 instead of disabling the limit', () => {
  for (const bad of ['0', '-2', 'lots', '']) {
    assert.strictEqual(runnerConfig({ AZURE_SUBSCRIPTION_ID: 's', MAX_CONCURRENT_RUNS: bad }).maxConcurrentRuns, 3, bad);
  }
});

test('allowed origin defaults to the Netlify site and can be overridden', () => {
  assert.strictEqual(allowedOrigin({}), 'https://realtime-editor-aritra.netlify.app');
  assert.strictEqual(allowedOrigin({ ALLOWED_ORIGIN: 'http://localhost:3000' }), 'http://localhost:3000');
});

test('drafts: accepts normal code and empty files', () => {
  assert.deepStrictEqual(validateDraft({ sessionId: 'AB12CD', codeContent: 'x' }),
    { ok: true, value: { sessionId: 'AB12CD', codeContent: 'x' } });
  assert.strictEqual(validateDraft({ sessionId: 'AB12CD', codeContent: '' }).ok, true);
});

test('drafts: rejects bad rooms, non-text and oversized code', () => {
  assert.strictEqual(validateDraft({ sessionId: '../x', codeContent: 'x' }).ok, false);
  assert.strictEqual(validateDraft({ sessionId: 'A', codeContent: 5 }).ok, false);
  assert.strictEqual(validateDraft({ sessionId: 'A', codeContent: 'x'.repeat(MAX_DRAFT_BYTES + 1) }).ok, false);
  assert.strictEqual(validateDraft(null).ok, false);
});

test('draft ids are unique and stay inside the room folder', () => {
  const now = new Date(0);
  const a = draftIds('AB12CD', now);
  const b = draftIds('AB12CD', now);
  assert.notStrictEqual(a.draftId, b.draftId);
  assert.ok(a.blobPath.startsWith('AB12CD/AB12CD-draft-0-'));
  assert.ok(a.blobPath.endsWith('.txt'));
});
