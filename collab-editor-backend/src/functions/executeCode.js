const crypto = require('crypto');
const { app } = require('@azure/functions');
const { ContainerInstanceManagementClient } = require('@azure/arm-containerinstance');
const { DefaultAzureCredential } = require('@azure/identity');
const { AuthError, bearerToken, verifyIdToken, userKey } = require('../lib/auth');
const { validateRunRequest, containerSpec } = require('../lib/runner');

const subscriptionId = '776eb59a-587b-4e60-9157-7ae021c32fef';
const resourceGroup = 'collab-editor-rg';
const RUNNER_PREFIX = 'runner-';
const MAX_CONCURRENT_RUNS = Number(process.env.MAX_CONCURRENT_RUNS || 3);
const POLL_INTERVAL_MS = 5000;
const MAX_POLLS = 12; // about 60 seconds of run time

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));
const json = (status, body) => ({
  status,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

// Counts runner containers that still exist, using Azure itself as the shared
// state so the limits hold across every Function App instance.
async function activeRuns(client, ownerKey) {
  let total = 0;
  let mine = 0;
  for await (const group of client.containerGroups.listByResourceGroup(resourceGroup)) {
    if (!group.name || !group.name.startsWith(RUNNER_PREFIX)) continue;
    total++;
    if (group.tags && group.tags.owner === ownerKey) mine++;
  }
  return { total, mine };
}

app.http('executeCode', {
  methods: ['POST'],
  authLevel: 'anonymous', // access is checked below with the user's Entra ID token
  handler: async (request, context) => {
    let claims;
    try {
      claims = await verifyIdToken(bearerToken(request));
    } catch (err) {
      if (err instanceof AuthError) return json(401, { error: err.message });
      context.error('Auth configuration error:', err.message);
      return json(500, { error: 'Server is not configured for sign-in' });
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: 'Request body must be JSON' });
    }
    const check = validateRunRequest(body);
    if (!check.ok) return json(400, { error: check.error });
    const { code, language, stdin } = check.value;

    const owner = userKey(claims);
    const client = new ContainerInstanceManagementClient(new DefaultAzureCredential(), subscriptionId);

    let runs;
    try {
      runs = await activeRuns(client, owner);
    } catch (err) {
      context.error('Could not check active runs:', err.message);
      return json(503, { error: 'The runner is unavailable. Try again later.' });
    }
    if (runs.mine > 0) return json(429, { error: 'You already have code running. Wait for it to finish.' });
    if (runs.total >= MAX_CONCURRENT_RUNS) return json(429, { error: 'The runner is busy. Try again in a minute.' });

    const containerName = `${RUNNER_PREFIX}${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const spec = containerSpec(language, code, stdin);
    let created = false;

    try {
      await client.containerGroups.beginCreateOrUpdateAndWait(resourceGroup, containerName, {
        location: 'centralindia',
        osType: 'Linux',
        restartPolicy: 'Never',
        tags: { owner },
        containers: [{
          name: containerName,
          image: spec.image,
          command: spec.command,
          resources: { requests: { cpu: 0.5, memoryInGB: 0.5 } },
        }],
      });
      created = true;

      // Wait until the program finishes ("Terminated"), not just while "Running":
      // a container that is still pulling its image reports "Waiting".
      let state;
      for (let poll = 0; poll < MAX_POLLS && state !== 'Terminated'; poll++) {
        await sleep(POLL_INTERVAL_MS);
        const group = await client.containerGroups.get(resourceGroup, containerName);
        state = group.containers[0].instanceView?.currentState?.state;
      }

      const logs = await client.containers.listLogs(resourceGroup, containerName, containerName);
      const timedOut = state !== 'Terminated';
      return json(200, {
        output: (logs.content || 'No output') + (timedOut ? '\n[Stopped: time limit of 60 seconds reached]' : ''),
      });
    } catch (err) {
      context.error('Run failed:', err.message);
      return json(500, { error: 'Could not run the code. Please try again.' });
    } finally {
      // Always remove the container, and wait for Azure to accept the delete
      // so it is not lost when the function returns (orphans keep costing money).
      try {
        await client.containerGroups.beginDelete(resourceGroup, containerName);
      } catch (err) {
        if (created) context.error('Cleanup failed for', containerName, err.message);
      }
    }
  },
});
