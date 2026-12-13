import { expect, type Page } from '@playwright/test';

export const PASS = 'orbit-velvet-candle-meadow-thunder-plum';

/** Record CSP violations and page errors so every test can assert there were none. */
export async function watch(page: Page): Promise<() => Promise<string[]>> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) => w.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  return async () => [...errors, ...(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp ?? []))];
}

export async function createGarden(page: Page, pass = PASS): Promise<string> {
  await page.goto('/');
  await page.getByLabel('Master passphrase', { exact: true }).fill(pass);
  await page.getByLabel('Type it again').fill(pass);
  await page.getByRole('button', { name: 'Create my garden' }).click();
  await expect(page.getByRole('heading', { name: 'Meet your flower' })).toBeVisible({ timeout: 30_000 });
  const flower = (await page.locator('.flower-stage svg.flower').getAttribute('data-flower'))!;
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('heading', { name: 'Your garden', includeHidden: true })).toBeAttached();
  return flower;
}

export async function plantSeed(page: Page, name?: string): Promise<string> {
  await page.getByRole('button', { name: 'Plant a seed' }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Plant a seed' });
  if (name) await sheet.getByLabel('Seed name').fill(name);
  const finalName = await sheet.getByLabel('Seed name').inputValue();
  await sheet.getByRole('button', { name: 'Plant seed' }).click();
  await expect(sheet).toBeHidden();
  return finalName;
}

export async function grow(page: Page, phrase: string): Promise<void> {
  await page.getByLabel('Site or phrase').fill(phrase);
  await page.getByLabel('Site or phrase').press('Enter');
  await expect(page.locator('.result')).toBeVisible();
}

export async function revealed(page: Page): Promise<string> {
  const result = page.locator('.result');
  const show = result.getByRole('button', { name: 'Show password' });
  if (await show.isVisible()) await show.click();
  const text = (await result.locator('.secret-text').textContent())!;
  await result.getByRole('button', { name: 'Hide password' }).click();
  return text;
}

export async function unlock(page: Page, pass = PASS): Promise<string> {
  await page.getByLabel('Master passphrase', { exact: true }).fill(pass);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible({ timeout: 30_000 });
  const flower = (await page.locator('.flower-stage svg.flower').getAttribute('data-flower'))!;
  await page.getByRole('button', { name: 'Enter the garden' }).click();
  await expect(page.getByRole('heading', { name: 'Your garden', includeHidden: true })).toBeAttached();
  return flower;
}
