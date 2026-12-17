// Validation and naming for saved drafts (pure, unit-tested).

const crypto = require('crypto');
const { isValidRoomId } = require('./signalr');

const MAX_DRAFT_BYTES = 100 * 1024;

/** Returns { ok: true, value } or { ok: false, error } for a save request body. */
function validateDraft(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Request body must be JSON' };
  const { sessionId, codeContent } = body;
  if (!isValidRoomId(sessionId)) return { ok: false, error: 'Invalid room code' };
  if (typeof codeContent !== 'string') return { ok: false, error: 'Code must be text' };
  if (Buffer.byteLength(codeContent) > MAX_DRAFT_BYTES) {
    return { ok: false, error: `Draft is larger than ${MAX_DRAFT_BYTES / 1024} KB` };
  }
  return { ok: true, value: { sessionId, codeContent } };
}

/**
 * Ids for a new draft. The code itself goes to Blob Storage, because a Table
 * Storage text property holds at most 64 KiB; the table row keeps metadata.
 */
function draftIds(sessionId, now = new Date()) {
  const draftId = `${sessionId}-draft-${now.getTime()}-${crypto.randomBytes(3).toString('hex')}`;
  return { draftId, blobPath: `${sessionId}/${draftId}.txt` };
}

module.exports = { MAX_DRAFT_BYTES, validateDraft, draftIds };
