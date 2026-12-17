const { app } = require('@azure/functions');
const { ContainerInstanceManagementClient } = require('@azure/arm-containerinstance');
const { DefaultAzureCredential } = require('@azure/identity');

const subscriptionId = '776eb59a-587b-4e60-9157-7ae021c32fef';
const resourceGroup = 'collab-editor-rg';

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

app.http('executeCode', {
  methods: ['POST'],
  authLevel: 'anonymous',
  handler: async (request, context) => {
    const { code, language, stdin } = await request.json();

    const languageConfig = {
      javascript: {
        image: 'node:18-alpine',
        command: (code, stdin) => {
          if (stdin) {
            const escaped = stdin.replace(/'/g, "'\\''");
            return ['sh', '-c', `echo '${escaped}' | node -e '${code.replace(/'/g, "'\\''")}'`];
          }
          return ['node', '-e', code];
        }
      },
      python: {
        image: 'python:3.11-alpine',
        command: (code, stdin) => {
          if (stdin) {
            const escapedStdin = stdin.replace(/'/g, "'\\''");
            const escapedCode = code.replace(/'/g, "'\\''");
            return ['sh', '-c', `echo '${escapedStdin}' | python -c '${escapedCode}'`];
          }
          return ['python', '-c', code];
        }
      },
      cpp: {
        image: 'frolvlad/alpine-gxx',
        command: (code, stdin) => {
          const escaped = code.replace(/'/g, "'\\''");
          if (stdin) {
            const escapedStdin = stdin.replace(/'/g, "'\\''");
            return ['sh', '-c', `echo '${escaped}' > main.cpp && g++ main.cpp -o main && echo '${escapedStdin}' | ./main`];
          }
          return ['sh', '-c', `echo '${escaped}' > main.cpp && g++ main.cpp -o main && ./main`];
        }
      }
    };

    if (!languageConfig[language]) {
      return { status: 400, body: JSON.stringify({ error: 'Unsupported language' }) };
    }

    const containerName = `runner-${Date.now()}`;
    const config = languageConfig[language];

    try {
      const credential = new DefaultAzureCredential();
      const client = new ContainerInstanceManagementClient(credential, subscriptionId);

      await client.containerGroups.beginCreateOrUpdateAndWait(
        resourceGroup, containerName,
        {
          location: 'centralindia',
          osType: 'Linux',
          restartPolicy: 'Never',
          containers: [{
            name: containerName,
            image: config.image,
            command: config.command(code, stdin),
            resources: { requests: { cpu: 0.5, memoryInGB: 0.5 } }
          }]
        }
      );

      let state = 'Running';
      let attempts = 0;
      while (state === 'Running' && attempts < 12) {
        await sleep(5000);
        const group = await client.containerGroups.get(resourceGroup, containerName);
        state = group.containers[0].instanceView?.currentState?.state || 'Running';
        attempts++;
      }

      const logs = await client.containers.listLogs(resourceGroup, containerName, containerName);
      client.containerGroups.beginDelete(resourceGroup, containerName);

      return {
        status: 200,
        body: JSON.stringify({ output: logs.content || 'No output' })
      };

    } catch (err) {
      context.log.error('Error:', err.message);
      try {
        const credential = new DefaultAzureCredential();
        const client = new ContainerInstanceManagementClient(credential, subscriptionId);
        await client.containerGroups.beginDelete(resourceGroup, containerName);
      } catch {}
      return { status: 500, body: JSON.stringify({ error: err.message }) };
    }
  }
});