// Pure helpers for executeCode: request validation and container commands.
// Kept free of Azure SDK calls so they can be unit-tested.

const MAX_CODE_BYTES = 20 * 1024;
const MAX_STDIN_BYTES = 5 * 1024;

// Wraps a value in single quotes for `sh -c`, escaping embedded single quotes.
const shellQuote = (value) => `'${String(value).replace(/'/g, "'\\''")}'`;

const LANGUAGES = {
  javascript: {
    image: 'node:18-alpine',
    command: (code, stdin) => stdin
      ? ['sh', '-c', `printf '%s' ${shellQuote(stdin)} | node -e ${shellQuote(code)}`]
      : ['node', '-e', code],
  },
  python: {
    image: 'python:3.11-alpine',
    command: (code, stdin) => stdin
      ? ['sh', '-c', `printf '%s' ${shellQuote(stdin)} | python -c ${shellQuote(code)}`]
      : ['python', '-c', code],
  },
  cpp: {
    image: 'frolvlad/alpine-gxx',
    command: (code, stdin) => {
      const build = `printf '%s' ${shellQuote(code)} > main.cpp && g++ main.cpp -o main`;
      return ['sh', '-c', stdin
        ? `${build} && printf '%s' ${shellQuote(stdin)} | ./main`
        : `${build} && ./main`];
    },
  },
};

/** Returns { ok: true, value } or { ok: false, error } for a run request body. */
function validateRunRequest(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Request body must be JSON' };
  const { code, language, stdin = '' } = body;
  if (!Object.prototype.hasOwnProperty.call(LANGUAGES, language)) {
    return { ok: false, error: 'Unsupported language' };
  }
  if (typeof code !== 'string' || code.trim() === '') {
    return { ok: false, error: 'Code is required' };
  }
  if (typeof stdin !== 'string') return { ok: false, error: 'stdin must be text' };
  if (Buffer.byteLength(code) > MAX_CODE_BYTES) {
    return { ok: false, error: `Code is larger than ${MAX_CODE_BYTES / 1024} KB` };
  }
  if (Buffer.byteLength(stdin) > MAX_STDIN_BYTES) {
    return { ok: false, error: `stdin is larger than ${MAX_STDIN_BYTES / 1024} KB` };
  }
  return { ok: true, value: { code, language, stdin } };
}

function containerSpec(language, code, stdin) {
  const { image, command } = LANGUAGES[language];
  return { image, command: command(code, stdin) };
}

module.exports = { MAX_CODE_BYTES, MAX_STDIN_BYTES, shellQuote, validateRunRequest, containerSpec };
