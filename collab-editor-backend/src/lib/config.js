// Deployment-specific settings come from Function App application settings
// (or local.settings.json when running locally), not from the source code.

const DEFAULT_ORIGIN = 'https://realtime-editor-aritra.netlify.app';

function allowedOrigin(env = process.env) {
  return env.ALLOWED_ORIGIN || DEFAULT_ORIGIN;
}

/** Settings for the code runner. Throws if a required setting is missing. */
function runnerConfig(env = process.env) {
  const subscriptionId = env.AZURE_SUBSCRIPTION_ID;
  if (!subscriptionId) throw new Error('AZURE_SUBSCRIPTION_ID app setting is not configured');
  const maxRuns = Number.parseInt(env.MAX_CONCURRENT_RUNS || '3', 10);
  return {
    subscriptionId,
    resourceGroup: env.RUNNER_RESOURCE_GROUP || 'collab-editor-rg',
    location: env.RUNNER_LOCATION || 'centralindia',
    maxConcurrentRuns: Number.isInteger(maxRuns) && maxRuns > 0 ? maxRuns : 3,
  };
}

module.exports = { allowedOrigin, runnerConfig };
