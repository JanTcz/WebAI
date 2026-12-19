import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAgents } from './agents/index.js';
import { consoleLogger } from './config.js';
import { injectHtml, SRC_ATTR } from './html.js';
import { htmlTransformer } from './inject.js';
import { loopbackUrl, removeEndpoint, writeEndpoint } from './mcp/endpoint.js';
import { BASE, createMiddleware, createProxyMiddleware, json, loopbackOrigin, pageAllowed, routeOf } from './server.js';
import { AgentSession, describeAgents } from './session.js';

const CLIENT_FILE = fileURLToPath(new URL('./client/overlay.js', import.meta.url));

/** The tag that starts the overlay on a page. */
export const BOOT_TAG = `<script type="module" src="${BASE}/boot.js"></script>`;

/**
 * webai for any dev server: the agents' session, the overlay's HTTP API and
 * the overlay's script, as one connect middleware. The framework plugins
 * (`/astro`, `/vite`, `/next`) and the `webai` CLI are thin layers over it.
 *
 * @param {import('./index').CreateWebaiOptions} [options]
 */
export function createWebai(options = {}) {
  const root = path.resolve(options.root ?? process.cwd());
  const token = randomBytes(24).toString('hex');
  const stateDir = options.stateDir ?? '.webai';
  const bridge = options.bridge ?? process.env.WEBAI_BRIDGE ?? null;
  const allowRemote = options.allowRemote ?? false;
  // Next.js: the page is on another port and talks to this server directly (see next/index.js).
  const crossOrigin = options.crossOrigin ?? false;
  const allowedHosts = options.allowedHosts ?? [];
  const guard = { allowRemote, crossOrigin, allowedHosts };
  let logger = options.logger ?? consoleLogger;
  const log = { info: (m) => logger.info(m), warn: (m) => logger.warn(m), error: (m) => (logger.error ?? logger.warn)(m) };

  /** What the page's `start()` gets. `reload`: reload after the agent's changes (no hot reload). */
  const client = {
    base: BASE,
    token,
    srcAttr: SRC_ATTR,
    triggers: options.triggers ?? ['shift-click'],
    fab: options.fab ?? true,
    chat: options.chat ?? true,
    reload: options.reload ?? false,
  };

  let session = null;
  let api;
  // Token for `webai mcp` (a local process, not the page); `mcp: false` turns the tools off.
  const mcpToken = options.mcp === false || bridge ? null : randomBytes(24).toString('hex');
  const stateFolder = path.resolve(root, stateDir);
  if (bridge) {
    // Dev server in a container, agents on the host (logins, ~/.claude, skills).
    api = createProxyMiddleware({ token, bridge, root, stateDir, allowedHosts });
  } else {
    // "Other" from another machine on the network = arbitrary command on this one: never editable from the panel.
    const agents = resolveAgents(allowRemote ? { ...options, custom: { ...options.custom, editable: false } } : options);
    // The page's address is only known once a page loads: then `webai mcp` can find us.
    const onOrigin = (origin) => {
      try {
        // With an absolute base (Next.js sidecar) the tools talk to this server, not to the page's.
        const url = /^https?:/.test(client.base) ? new URL(client.base).origin : loopbackUrl(origin);
        if (mcpToken) writeEndpoint(stateFolder, { url, token: mcpToken });
      } catch (err) {
        log.warn(`webai: MCP endpoint not written: ${err.message}`);
      }
    };
    session = new AgentSession({ root, agents, stateDir, logger: log, onOrigin });
    api = createMiddleware(session, token, { ...guard, mcpToken });
  }

  // `client.base` may become absolute (Next.js sets it once its sidecar listens), so built per request.
  const boot = () => `import { start } from '${client.base}/client.js';\nstart(${JSON.stringify(client)});\n`;
  const script = (res, body) => {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(body);
  };
  // Which project this server belongs to, for a second process that finds the port taken.
  const rootId = createHash('sha256').update(root).digest('hex').slice(0, 16);

  /** API and scripts under `/__webai/`; everything else goes on to `next`. */
  const middleware = (req, res, next) => {
    const route = routeOf(req);
    if (route != null && crossOrigin) {
      // CORS for pages on this machine only; the API checks the rest (token, Host, address).
      if (req.headers.origin && loopbackOrigin(req)) {
        res.setHeader('Access-Control-Allow-Origin', req.headers.origin);
        res.setHeader('Vary', 'Origin');
      }
      if (req.method === 'OPTIONS') {
        if (!res.hasHeader('Access-Control-Allow-Origin')) return json(res, 403, { error: 'forbidden' });
        res.writeHead(204, {
          'Access-Control-Allow-Methods': 'GET, POST',
          'Access-Control-Allow-Headers': 'Content-Type, X-WebAI-Token, Last-Event-ID',
          'Access-Control-Max-Age': '600',
        });
        return res.end();
      }
      // A local process (no Origin) asking whether this port serves the same project.
      if (route === '/sidecar' && !req.headers.origin && !req.headers['sec-fetch-site']) return json(res, 200, { root: rootId });
    }
    if (req.method === 'GET' && route === '/client.js') return script(res, fs.readFileSync(CLIENT_FILE));
    if (req.method === 'GET' && route === '/boot.js') {
      // It carries the token: only for this site's own pages.
      if (!pageAllowed(req, guard)) return json(res, 403, { error: 'forbidden' });
      return script(res, boot());
    }
    return api(req, res, next);
  };

  return {
    root,
    rootId,
    token,
    client,
    session,
    middleware,
    /** Middleware that adds the overlay to every HTML page the next handlers send. */
    injector: htmlTransformer((html) => injectHtml(html, BOOT_TAG)),
    setLogger(next) {
      logger = next;
    },
    /** Detects the agents; resolves to a line for the terminal. */
    async ready() {
      const how = client.triggers.join(' / ');
      if (!bridge) {
        await session.detect();
        return `AI overlay active: ${how} on a page element. Agents: ${describeAgents(session)}.`;
      }
      const state = await fetch(new URL(`${BASE}/health`, bridge), { signal: AbortSignal.timeout(1500) })
        .then((r) => r.json())
        .catch(() => null /* not running: the message says so */);
      return `AI overlay active: ${how} on a page element. Agents via bridge ${bridge}`
        + (state ? `: ${state.agents}.` : ', which is not running yet (on the host: npx @jantcz/webai bridge).');
    },
    dispose() {
      session?.dispose();
      if (mcpToken) removeEndpoint(stateFolder, mcpToken);
    },
  };
}
