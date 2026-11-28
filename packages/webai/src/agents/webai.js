import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('../../bin/webai-agent.js', import.meta.url));

/**
 * Free "router" models: the gateway picks a free model that is available right
 * now, so no particular model ID (they come and go) is hardcoded. Kilo serves
 * both, OpenRouter only its own.
 */
const FREE = ['kilo-auto/free', 'openrouter/free'];

/**
 * Where the built-in agent sends its requests. Kilo Gateway serves free models
 * without a key (from a server; browsers are blocked by CORS, which doesn't
 * apply here). OpenRouter needs OPENROUTER_API_KEY (or WEBAI_API_KEY) in the
 * environment of the dev server; keys never go into the project's files.
 */
const PROVIDERS = {
  kilo: { label: 'Kilo Gateway: free models, no key', baseUrl: 'https://ai-gateway.kilo.ai/api/v1', model: FREE[0], fallbacks: FREE },
  openrouter: { label: 'OpenRouter (OPENROUTER_API_KEY)', baseUrl: 'https://openrouter.ai/api/v1', model: FREE[1], fallbacks: [FREE[1]] },
  custom: { label: 'Custom OpenAI-compatible endpoint (e.g. Ollama)', baseUrl: 'http://localhost:11434/v1', model: 'qwen2.5-coder:7b', fallbacks: [] },
};

/**
 * The built-in agent: no coding CLI needed, Node runs `bin/webai-agent.js`, a
 * small loop over any OpenAI-compatible API with file tools on the project
 * (list, search, read, edit, write, delete) and Openverse images. No shell.
 *
 * @param {object} [opts]
 * @param {'kilo' | 'openrouter' | 'custom'} [opts.provider] default `kilo`
 * @param {string} [opts.model]
 * @param {string} [opts.baseUrl] for `custom`
 */
const isLocal = (url) => {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  } catch {
    return false;
  }
};

export function webaiAgent(opts = {}) {
  const provider = (settings) => PROVIDERS[settings.provider || opts.provider || 'kilo'] ?? PROVIDERS.kilo;
  return {
    name: 'webai',
    label: 'Built-in (free models, OpenRouter, Ollama)',
    bin: process.execPath,
    versionArgs: ['--version'],
    presetSessionId: true,

    settings: {
      provider: Object.entries(PROVIDERS).map(([value, p]) => ({ value, label: p.label })),
      model: { type: 'text', label: 'Model', placeholder: FREE[0], default: '', hint: 'Empty = the provider\'s default: a free model that is available right now.' },
      baseUrl: { type: 'text', label: 'Endpoint URL (custom)', placeholder: PROVIDERS.custom.baseUrl, default: '', hint: 'Only for the custom provider. Ollama: http://localhost:11434/v1' },
    },

    command({ sessionId, resume, systemPrompt, settings = {} }) {
      const p = provider(settings);
      const model = settings.model?.trim() || opts.model || p.model;
      const baseUrl = (p === PROVIDERS.custom && (settings.baseUrl?.trim() || opts.baseUrl)) || p.baseUrl;
      const args = [SCRIPT, '--session', sessionId, '--base-url', baseUrl, '--model', model, '--system', systemPrompt];
      // An endpoint typed in the panel could come from a script on the page: it gets no key unless it is
      // this machine. A remote custom endpoint with a key belongs in the config (webai: { baseUrl }).
      if (p === PROVIDERS.custom && settings.baseUrl?.trim() && !isLocal(baseUrl)) args.push('--no-key');
      // A model the user picked stays; the default may hand over to the next free one.
      if (!settings.model?.trim() && !opts.model) args.push('--fallbacks', p.fallbacks.join(','));
      if (resume) args.push('--resume');
      return { cmd: process.execPath, args, stdin: true };
    },

    // The script already speaks the session's events.
    parse(msg) {
      return msg && typeof msg.type === 'string' ? [msg] : [];
    },

    onExit({ code, signal }, ctx) {
      if (signal) return [{ type: 'done', ok: false, error: 'Stopped.' }];
      return [{ type: 'done', ok: false, error: ctx.stderr?.trim().slice(-600) || `The built-in agent exited with code ${code}.` }];
    },
  };
}
