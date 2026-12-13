// Run a TypeScript file from this repo through Vite's module loader (no extra dependencies).
//   node tools/run-ts.mjs tools/make-vault-fixture.ts
import { createServer } from 'vite';

const file = process.argv[2];
if (!file) throw new Error('usage: node tools/run-ts.mjs <file.ts>');
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
try {
  await server.ssrLoadModule('/' + file.replace(/^\.?\//, ''));
} finally {
  await server.close();
}
