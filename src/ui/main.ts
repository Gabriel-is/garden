import './styles.css';
import { boot, lockNow } from './app';

// The CSP is delivered in a <meta> tag (static hosting can't set headers), and meta CSP can't use
// frame-ancestors. So refuse to run inside a frame, which blocks clickjacking.
if (window.top !== window.self) {
  document.body.textContent = 'Walled Garden refuses to run inside a frame.';
  throw new Error('framed');
}

// Wipe keys when the page goes away (also covers the back-forward cache).
addEventListener('pagehide', () => lockNow('hidden'));

interface TrustedTypesLike {
  createPolicy(name: string, rules: { createScriptURL: (url: string) => string }): { createScriptURL(url: string): unknown };
}

/**
 * The CSP requires Trusted Types, and the only policy it allows is "garden", whose one job is to
 * approve the service worker URL. Any other script URL is refused.
 */
function serviceWorkerUrl(): string {
  const tt = (globalThis as { trustedTypes?: TrustedTypesLike }).trustedTypes;
  if (!tt) return './sw.js';
  const policy = tt.createPolicy('garden', {
    createScriptURL: (url) => {
      if (url !== './sw.js') throw new TypeError(`script URL not allowed: ${url}`);
      return url;
    },
  });
  return policy.createScriptURL('./sw.js') as string;
}

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => {
    navigator.serviceWorker.register(serviceWorkerUrl(), { scope: './' }).catch(() => {
      /* offline support is a bonus; the app works without it */
    });
  });
}

void boot();
