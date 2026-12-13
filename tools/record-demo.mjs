// Record the README demo: drives the production build with Playwright, then turns the video into a
// GIF with ffmpeg. Needs ffmpeg on PATH and `npm run build` first.
//   npx vite preview --port 4173 &   node tools/record-demo.mjs
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromiumPath } from './chromium.mjs';

const URL = process.env.DEMO_URL ?? 'http://localhost:4173/';
const OUT = new globalThis.URL('../docs/demo.gif', import.meta.url).pathname;
const size = { width: 1100, height: 760 };
const dir = mkdtempSync(join(tmpdir(), 'garden-demo-'));

const browser = await chromium.launch({ executablePath: chromiumPath() });
const ctx = await browser.newContext({ viewport: size, recordVideo: { dir, size }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const pause = (ms) => page.waitForTimeout(ms);
const type = async (locator, text) => {
  await locator.click();
  await page.keyboard.type(text, { delay: 45 });
};

await page.goto(URL);
await pause(900);
await page.getByRole('button', { name: 'Suggest a passphrase' }).click();
await pause(1600);
await page.getByRole('button', { name: 'Create my garden' }).click();
await page.getByRole('heading', { name: 'Meet your flower' }).waitFor();
await pause(2600);
await page.getByRole('button', { name: 'Continue' }).click();
await pause(900);

for (const name of ['Quantum Fern', 'Velvet Comet', 'Amber Owl']) {
  await page.getByRole('button', { name: 'Plant a seed' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Plant a seed' });
  await sheet.getByLabel('Seed name').fill(name);
  await pause(500);
  await sheet.getByRole('button', { name: 'Plant seed' }).click();
  await page.waitForFunction(() => !document.querySelector('dialog'));
  await pause(700);
}

await type(page.getByLabel('Site or phrase'), 'github.com');
await page.keyboard.press('Enter');
await pause(1400);
await page.locator('.result').getByRole('button', { name: 'Show password' }).click();
await pause(1500);
await page.locator('.result').getByRole('button', { name: 'Hide password' }).click();
await page.locator('.result').getByRole('button', { name: 'Copy' }).click();
await pause(1800);

await page.locator('.chip', { hasText: 'Velvet Comet' }).click();
await page.locator('.chip', { hasText: 'Quantum Fern' }).click();
await pause(600);
await page.getByLabel('Site or phrase').fill('');
await type(page.getByLabel('Site or phrase'), 'mail.proton.me');
await page.keyboard.press('Enter');
await pause(900);
await page.locator('.result').getByRole('button', { name: 'Copy' }).click();
await pause(1600);

await page.getByRole('button', { name: 'Lock', exact: true }).click();
await pause(1500);

await ctx.close();
await browser.close();

const video = join(dir, readdirSync(dir).find((f) => f.endsWith('.webm')));
const filters = 'fps=8,scale=720:-1:flags=lanczos';
const palette = join(dir, 'palette.png');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.6', '-i', video, '-vf', `${filters},palettegen=stats_mode=diff:max_colors=128`, palette]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.6', '-i', video, '-i', palette, '-lavfi', `${filters}[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, OUT]);
rmSync(dir, { recursive: true, force: true });
console.log('wrote', OUT);
