const { app } = require('@azure/functions');
const { TableClient } = require('@azure/data-tables');
const { BlobServiceClient } = require('@azure/storage-blob');

app.http('saveDraft', {
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    const body = await request.json();
    const { sessionId, codeContent, userId } = body;
    const draftId = `${sessionId}-draft-${Date.now()}`;

    try {
      // Save to Table Storage
      const tableClient = TableClient.fromConnectionString(
        process.env.STORAGE_CONNECTION_STRING,
        'CodeDrafts'
      );
      await tableClient.createEntity({
        partitionKey: sessionId,
        rowKey: draftId,
        userId,
        codeContent,
        timestamp: new Date().toISOString()
      });

      // Save backup to Blob
      const blobClient = BlobServiceClient.fromConnectionString(
        process.env.STORAGE_CONNECTION_STRING
      );
      const containerClient = blobClient.getContainerClient('drafts');
      await containerClient.createIfNotExists();
      const blob = containerClient.getBlockBlobClient(`${sessionId}/${draftId}.txt`);
      await blob.upload(codeContent, Buffer.byteLength(codeContent));

      return { status: 200, body: JSON.stringify({ message: 'Draft saved', draftId }) };
    } catch (err) {
      return { status: 500, body: JSON.stringify({ error: err.message }) };
    }
  }
});