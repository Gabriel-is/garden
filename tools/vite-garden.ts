/**
 * Build-time hardening for the static app:
 *  - a strict Content-Security-Policy <meta> tag (static hosts like GitHub Pages can't set headers),
 *  - Subresource Integrity (sha384) on every script and stylesheet the page loads,
 *  - a generated service worker that precaches exactly the built files, for offline use.
 * Only applies to `vite build`. The dev server injects inline styles for hot reload, which this CSP
 * would block, so dev runs without it; the E2E tests run against the built output.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';

export const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'none'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "object-src 'none'",
  "require-trusted-types-for 'script'",
  "trusted-types garden",
].join('; ');

const sri = (buf: Buffer) => 'sha384-' + createHash('sha384').update(buf).digest('base64');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

/** Add integrity + crossorigin to every <script src> and <link rel=stylesheet|modulepreload href>. */
export function addIntegrity(html: string, read: (url: string) => Buffer): string {
  return html.replace(/<(script|link)\b([^>]*?)\s*\/?>/g, (tag, name: string, attrs: string) => {
    const isScript = name === 'script';
    const url = /\b(?:src|href)="([^"]+)"/.exec(attrs)?.[1];
    if (!url || /^(https?:)?\/\//.test(url) || /\bintegrity=/.test(attrs)) return tag;
    if (!isScript && !/\brel="(stylesheet|modulepreload)"/.test(attrs)) return tag;
    const extra = ` integrity="${sri(read(url))}"` + (/\bcrossorigin\b/.test(attrs) ? '' : ' crossorigin="anonymous"');
    return isScript ? `<script${attrs}${extra}>` : `<link${attrs}${extra}>`;
  });
}

export function serviceWorker(files: string[], version: string): string {
  return `// Generated at build time. Precaches the app so it works offline. Never caches anything else.
const CACHE = 'walled-garden-${version}';
const FILES = ${JSON.stringify(['./', ...files.map((f) => './' + f)], null, 2)};
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      // ignoreVary: module scripts send an Origin header and the precache requests didn't.
      const hit = await c.match(req, { ignoreSearch: true, ignoreVary: true });
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const shell = await c.match('./');
        if (shell) return shell;
      }
      return fetch(req);
    }),
  );
});
`;
}

export function garden(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'walled-garden-hardening',
    apply: 'build',
    configResolved(c) {
      config = c;
    },
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        const out = html.replace(/<meta charset="utf-8"\s*\/?>/i, (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
        if (!out.includes('http-equiv="Content-Security-Policy"')) throw new Error('could not inject the CSP: index.html needs <meta charset="utf-8">');
        return out;
      },
    },
    writeBundle() {
      const out = join(config.root, config.build.outDir);
      const indexPath = join(out, 'index.html');
      const read = (url: string) => readFileSync(join(out, url.replace(/^\.?\//, '')));
      const html = addIntegrity(readFileSync(indexPath, 'utf8'), read);
      if (!html.includes(`content="${CSP}"`)) throw new Error('the built index.html has no CSP');
      if (/<script(?![^>]*\bsrc=)[^>]*>/.test(html)) throw new Error('inline <script> found in index.html; the CSP forbids it');
      if (/\sstyle=|<style\b/.test(html)) throw new Error('inline style found in index.html; the CSP forbids it');
      writeFileSync(indexPath, html);
      const files = walk(out)
        .map((f) => relative(out, f).split(sep).join('/'))
        .filter((f) => f !== 'sw.js' && !f.endsWith('.map'))
        .sort();
      const version = createHash('sha256')
        .update(files.map((f) => f + ':' + createHash('sha256').update(readFileSync(join(out, f))).digest('hex')).join('\n'))
        .digest('hex')
        .slice(0, 16);
      writeFileSync(join(out, 'sw.js'), serviceWorker(files, version));
    },
  };
}
