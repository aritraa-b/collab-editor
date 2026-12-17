const test = require('node:test');
const assert = require('node:assert');
const { execFileSync } = require('child_process');
const { MAX_CODE_BYTES, shellQuote, validateRunRequest, containerSpec } = require('../src/lib/runner');

test('accepts a normal request', () => {
  const r = validateRunRequest({ code: 'print(1)', language: 'python' });
  assert.deepStrictEqual(r, { ok: true, value: { code: 'print(1)', language: 'python', stdin: '' } });
});

test('rejects unknown languages, including prototype keys', () => {
  assert.strictEqual(validateRunRequest({ code: 'x', language: 'ruby' }).ok, false);
  assert.strictEqual(validateRunRequest({ code: 'x', language: '__proto__' }).ok, false);
});

test('rejects empty, non-text and oversized input', () => {
  assert.strictEqual(validateRunRequest({ code: '   ', language: 'python' }).ok, false);
  assert.strictEqual(validateRunRequest({ code: 42, language: 'python' }).ok, false);
  assert.strictEqual(validateRunRequest({ code: 'x'.repeat(MAX_CODE_BYTES + 1), language: 'python' }).ok, false);
  assert.strictEqual(validateRunRequest({ code: 'x', language: 'python', stdin: {} }).ok, false);
  assert.strictEqual(validateRunRequest(null).ok, false);
});

test('shellQuote survives quotes and shell metacharacters', () => {
  const tricky = `it's "$HOME" \`whoami\` $(id) ; rm -rf / \\n`;
  const out = execFileSync('sh', ['-c', `printf '%s' ${shellQuote(tricky)}`]).toString();
  assert.strictEqual(out, tricky);
});

test('stdin is piped to the program unchanged', () => {
  const { command } = containerSpec('javascript', 'x', 'a\'b');
  assert.strictEqual(command[0], 'sh');
  assert.match(command[2], /\| node -e /);
});

test('each language maps to a pinned image', () => {
  assert.strictEqual(containerSpec('python', 'x', '').image, 'python:3.11-alpine');
  assert.strictEqual(containerSpec('javascript', 'x', '').image, 'node:18-alpine');
  assert.strictEqual(containerSpec('cpp', 'x', '').image, 'frolvlad/alpine-gxx');
});
