const { app } = require('@azure/functions');
const { TableClient } = require('@azure/data-tables');
const { BlobServiceClient } = require('@azure/storage-blob');
const { preflight, json, requireUser, readJson } = require('../lib/http');
const { validateDraft, draftIds } = require('../lib/drafts');

app.http('saveDraft', {
  methods: ['POST', 'OPTIONS'],
  authLevel: 'anonymous', // access is checked with the user's Entra ID token
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') return preflight('POST');

    const { claims, response } = await requireUser(request, context);
    if (response) return response;

    const check = validateDraft(await readJson(request));
    if (!check.ok) return json(400, { error: check.error });
    const { sessionId, codeContent } = check.value;

    const connectionString = process.env.STORAGE_CONNECTION_STRING;
    if (!connectionString) {
      context.error('STORAGE_CONNECTION_STRING app setting is not configured');
      return json(500, { error: 'Drafts are not configured on the server' });
    }

    const { draftId, blobPath } = draftIds(sessionId);
    // The author's name comes from the verified token, not from the request body.
    const userId = claims.preferred_username || claims.name || 'anonymous';

    try {
      // Code goes to Blob Storage (no 64 KiB limit); the table row is the index.
      const containerClient = BlobServiceClient.fromConnectionString(connectionString).getContainerClient('drafts');
      await containerClient.createIfNotExists();
      await containerClient.getBlockBlobClient(blobPath).upload(codeContent, Buffer.byteLength(codeContent), {
        blobHTTPHeaders: { blobContentType: 'text/plain; charset=utf-8' },
      });

      const tableClient = TableClient.fromConnectionString(connectionString, 'CodeDrafts');
      await tableClient.createEntity({
        partitionKey: sessionId,
        rowKey: draftId,
        userId,
        blobPath,
        sizeBytes: Buffer.byteLength(codeContent),
        timestamp: new Date().toISOString(),
      });

      return json(200, { message: 'Draft saved', draftId });
    } catch (err) {
      context.error('saveDraft failed:', err.message);
      return json(500, { error: 'Could not save the draft. Please try again.' });
    }
  },
});
