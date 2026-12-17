const crypto = require('crypto');
const { app } = require('@azure/functions');
const { ContainerInstanceManagementClient } = require('@azure/arm-containerinstance');
const { DefaultAzureCredential } = require('@azure/identity');
const { userKey } = require('../lib/auth');
const { runnerConfig } = require('../lib/config');
const { preflight, json, requireUser, readJson } = require('../lib/http');
const { validateRunRequest, containerSpec } = require('../lib/runner');

const RUNNER_PREFIX = 'runner-';
const POLL_INTERVAL_MS = 5000;
const MAX_POLLS = 12; // about 60 seconds of run time

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Counts runner containers that still exist, using Azure itself as the shared
// state so the limits hold across every Function App instance.
async function activeRuns(client, resourceGroup, ownerKey) {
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
  methods: ['POST', 'OPTIONS'],
  authLevel: 'anonymous', // access is checked below with the user's Entra ID token
  handler: async (request, context) => {
    if (request.method === 'OPTIONS') return preflight('POST');

    const { claims, response } = await requireUser(request, context);
    if (response) return response;

    let config;
    try {
      config = runnerConfig();
    } catch (err) {
      context.error(err.message);
      return json(500, { error: 'Code running is not configured on the server' });
    }
    const { subscriptionId, resourceGroup, location, maxConcurrentRuns } = config;

    const check = validateRunRequest(await readJson(request));
    if (!check.ok) return json(400, { error: check.error });
    const { code, language, stdin } = check.value;

    const owner = userKey(claims);
    const client = new ContainerInstanceManagementClient(new DefaultAzureCredential(), subscriptionId);

    let runs;
    try {
      runs = await activeRuns(client, resourceGroup, owner);
    } catch (err) {
      context.error('Could not check active runs:', err.message);
      return json(503, { error: 'The runner is unavailable. Try again later.' });
    }
    if (runs.mine > 0) return json(429, { error: 'You already have code running. Wait for it to finish.' });
    if (runs.total >= maxConcurrentRuns) return json(429, { error: 'The runner is busy. Try again in a minute.' });

    const containerName = `${RUNNER_PREFIX}${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const spec = containerSpec(language, code, stdin);
    let created = false;

    try {
      await client.containerGroups.beginCreateOrUpdateAndWait(resourceGroup, containerName, {
        location,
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
