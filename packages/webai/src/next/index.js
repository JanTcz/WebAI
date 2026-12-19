import http from 'node:http';
import { createWebai } from '../core.js';
import { BASE } from '../server.js';

export const DEFAULT_PORT = 4399;
const KEY = Symbol.for('@jantcz/webai/next');

/**
 * Next.js: `export default withWebai(nextConfig)` in next.config.mjs, plus
 * `<WebaiScript />` from `@jantcz/webai/next/script` in the root layout.
 * Only in `next dev`. Next.js has no hook for middleware of its own, so the
 * overlay's API runs on a small server beside it (`port`, default 4399, on
 * 127.0.0.1) and the page talks to it directly. Not through a rewrite: Next's
 * proxy passes on whatever Host and X-Forwarded-* the client sends and not its
 * address, so the server couldn't tell this machine from the network.
 *
 * @param {object | ((phase: string, ctx: object) => object | Promise<object>)} [nextConfig]
 * @param {import('../index').WebAiOptions & { port?: number }} [options]
 */
export function withWebai(nextConfig = {}, options = {}) {
  return async (phase, ctx) => {
    const config = typeof nextConfig === 'function' ? await nextConfig(phase, ctx) : nextConfig;
    if (phase !== 'phase-development-server') return config;
    const sidecar = await startSidecar(options.port ?? DEFAULT_PORT, options);
    const boot = `${sidecar.base}/boot.js`;
    // For <WebaiScript />: inlined into the page's bundle, and here for server rendering in this process.
    process.env.WEBAI_BOOT_URL = boot;
    return { ...config, env: { ...config.env, WEBAI_BOOT_URL: boot } };
  };
}

/**
 * Next.js loads its config in more than one process; the first one serves the
 * overlay, the others find the port taken by the same project and leave it to
 * that one. A port taken by anything else is an error, not a silent mix-up of
 * two projects.
 */
export async function startSidecar(port, options = {}) {
  globalThis[KEY] ??= new Promise((resolve, reject) => {
    // Fast Refresh shows the changes, no reload needed.
    const w = createWebai({ ...options, crossOrigin: true });
    const server = http.createServer((req, res) => w.middleware(req, res, () => {
      res.writeHead(404);
      res.end();
    }));
    server.once('error', async (err) => {
      w.dispose();
      if (err.code !== 'EADDRINUSE') return reject(err);
      const base = `http://127.0.0.1:${port}${BASE}`;
      const theirs = await fetch(`${base}/sidecar`, { signal: AbortSignal.timeout(2000) })
        .then((r) => r.json())
        .catch(() => null /* another program: the error says so */);
      if (theirs?.root === w.rootId) return resolve({ base, server: null, webai: null });
      reject(new Error(`[webai] Port ${port} is taken (${theirs ? 'webai of another project' : 'another program'}). Choose another: withWebai(config, { port }).`));
    });
    server.listen(port, '127.0.0.1', async () => {
      server.unref();
      w.client.base = `http://127.0.0.1:${server.address().port}${BASE}`;
      console.log(`[webai] ${await w.ready()}`);
      resolve({ base: w.client.base, server, webai: w });
    });
  });
  return globalThis[KEY];
}
