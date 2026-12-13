import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { derivePassword } from '../src/core';
import { mnemonicToSeed } from '../src/vault';
import { createGarden, grow, PASS, plantSeed, revealed, unlock, watch } from './helpers';

test.describe('hardening', () => {
  test('ships a strict CSP and SRI, and makes no third-party requests', async ({ page, baseURL }) => {
    const origins = new Set<string>();
    page.on('request', (r) => origins.add(new URL(r.url()).origin));
    const problems = await watch(page);
    await page.goto('/');
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    expect(csp).toContain("script-src 'self'");
    expect(csp).toContain("default-src 'none'");
    expect(csp).not.toContain('unsafe');
    for (const el of await page.locator('script[src], link[rel="stylesheet"]').all()) {
      expect(await el.getAttribute('integrity')).toMatch(/^sha384-/);
    }
    expect(await page.locator('script:not([src])').count()).toBe(0);
    await createGarden(page);
    await plantSeed(page);
    await grow(page, 'example.com');
    expect([...origins]).toEqual([new URL(baseURL!).origin]);
    expect(await problems()).toEqual([]);
  });

  test('works offline once loaded', async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Create my garden' })).toBeVisible();
    await context.setOffline(false);
  });

  test('refuses weak and mismatched passphrases', async ({ page }) => {
    await page.goto('/');
    const err = page.getByRole('alert');
    await page.getByLabel('Master passphrase', { exact: true }).fill('password123');
    await page.getByLabel('Type it again').fill('password123');
    await page.getByRole('button', { name: 'Create my garden' }).click();
    await expect(err).toContainText('too easy to guess');
    await page.getByLabel('Master passphrase', { exact: true }).fill(PASS);
    await page.getByRole('button', { name: 'Create my garden' }).click();
    await expect(err).toContainText("don't match");
    await page.getByRole('button', { name: 'Suggest a passphrase' }).click();
    await expect(page.locator('.meter')).toHaveAttribute('data-score', '4');
    await expect(page.getByText("It's a toy, for now.")).toBeVisible();
  });
});

test('create, plant, grow and copy: the password is exactly the v1 derivation', async ({ page }) => {
  await page.clock.install();
  const problems = await watch(page);
  await createGarden(page);
  await expect(page.getByRole('heading', { name: 'Plant your first seed' })).toBeVisible();
  const name = await plantSeed(page, 'Quantum Fern');
  expect(name).toBe('Quantum Fern');
  await expect(page.locator('.nag')).toContainText('1 seed never backed up');

  await grow(page, '  GitHub.com ');
  const result = page.locator('.result');
  await expect(result.locator('.result-phrase')).toHaveText('github.com');
  // Hidden by default, with a fixed-length mask that doesn't reveal the real length.
  await expect(result.locator('.secret-text')).toHaveText('•'.repeat(12));
  const pw = await revealed(page);
  expect(pw).toHaveLength(32);
  await expect(result.locator('.secret-text')).toHaveText('•'.repeat(12));

  // Cross-check against the core library, using the seed's 24-word backup.
  await page.locator('.plant-tile[data-seed]').first().click();
  const sheet = page.getByRole('dialog', { name: 'Quantum Fern' });
  await sheet.getByRole('button', { name: 'Show the 24 words' }).click();
  const words = await sheet.locator('ol.words li').allTextContents();
  expect(words).toHaveLength(24);
  expect(pw).toBe(derivePassword({ seeds: [mnemonicToSeed(words)], phrase: 'github.com', counter: 1 }));
  await sheet.getByRole('button', { name: 'I wrote them down' }).click();
  await expect(page.locator('.nag')).toBeHidden();
  await sheet.getByRole('button', { name: 'Close' }).click();

  // Copy puts it on the clipboard, saves the site, and clears the clipboard after about 20 s.
  await result.getByRole('button', { name: 'Copy' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(pw);
  await expect(page.locator('.site-list .site')).toHaveCount(1);
  await page.clock.fastForward(21_000);
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('');
  expect(await problems()).toEqual([]);
});

test('idle auto-lock wipes the session; unlocking shows the same flower and keeps everything', async ({ page }) => {
  await page.clock.install();
  const flower = await createGarden(page);
  await plantSeed(page, 'Lunar Moss');
  await grow(page, 'mail');
  const pw = await revealed(page);
  await page.locator('.result').getByRole('button', { name: 'Save site' }).click();

  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByLabel('Lock after this long without activity').selectOption('1');
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: 'Close' }).click();

  await page.clock.fastForward('01:05');
  await expect(page.getByText('Locked after 1 minute without activity.')).toBeVisible();
  await expect(page.locator('.result')).toHaveCount(0);
  await expect(page.locator('.plant-tile')).toHaveCount(0);

  await page.getByLabel('Master passphrase', { exact: true }).fill('not the passphrase at all');
  await page.getByRole('button', { name: 'Unlock' }).click();
  await expect(page.getByRole('alert')).toHaveText("That passphrase didn't open this garden.");

  expect(await unlock(page)).toBe(flower);
  await expect(page.locator('.site-list .site')).toHaveCount(1);
  await page.locator('.site-main').click();
  expect(await revealed(page)).toBe(pw);

  await page.getByRole('button', { name: 'Lock', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Unlock' })).toBeVisible();
});

test('backup file restores the same passwords on a fresh device', async ({ page, browser }) => {
  await createGarden(page);
  await plantSeed(page, 'Amber Owl');
  await grow(page, 'bank.example');
  const pw = await revealed(page);
  await page.locator('.result').getByRole('button', { name: 'Save site' }).click();

  await page.locator('.nag').getByRole('button', { name: 'Back up now' }).click();
  const dl = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download backup file' }).click();
  const file = await (await dl).path();
  await expect(page.locator('.nag')).toBeHidden();
  const backup = JSON.parse(readFileSync(file, 'utf8'));
  expect(backup.format).toBe('walled-garden-box');
  expect(JSON.stringify(backup)).not.toContain('bank.example');

  const fresh = await browser.newContext();
  const p2 = await fresh.newPage();
  await p2.goto('/');
  await p2.getByRole('button', { name: 'I have a backup file' }).click();
  await p2.getByLabel('Backup file').setInputFiles(file);
  await p2.getByLabel('Master passphrase of that backup').fill('wrong wrong wrong');
  await p2.getByRole('button', { name: 'Restore' }).click();
  await expect(p2.getByRole('alert')).toHaveText("That passphrase didn't open this backup.");
  await p2.getByLabel('Master passphrase of that backup').fill(PASS);
  await p2.getByRole('button', { name: 'Restore' }).click();
  await p2.getByRole('button', { name: 'Enter the garden' }).click();
  await p2.locator('.site-main').click();
  expect(await revealed(p2)).toBe(pw);
  await fresh.close();
});

test('24 words bring a seed back in a brand-new garden', async ({ page, browser }) => {
  await createGarden(page);
  await plantSeed(page, 'Velvet Comet');
  await grow(page, 'notes');
  const pw = await revealed(page);
  await page.locator('.plant-tile[data-seed]').first().click();
  await page.getByRole('button', { name: 'Show the 24 words' }).click();
  const words = await page.locator('ol.words li').allTextContents();

  const fresh = await browser.newContext();
  const p2 = await fresh.newPage();
  await createGarden(p2, 'another-garden-entirely-with-six-words');
  await p2.getByRole('button', { name: 'Plant a seed' }).first().click();
  await p2.getByRole('tab', { name: 'From 24 words' }).click();
  await p2.getByLabel('Your 24 words').fill(words.join(' '));
  await p2.getByRole('button', { name: 'Restore seed' }).click();
  await expect(p2.getByRole('dialog')).toHaveCount(0);
  await expect(p2.locator('.nag')).toBeHidden();
  await grow(p2, 'notes');
  expect(await revealed(p2)).toBe(pw);
  await fresh.close();
});

test('locked beds: a second passphrase, closed buds, and relock on lock', async ({ page }) => {
  await createGarden(page);
  await plantSeed(page, 'Open Fern');
  await plantSeed(page, 'Secret Rose');
  await page.locator('.plant-tile', { hasText: 'Secret Rose' }).click();
  await page.getByRole('button', { name: 'Lock behind a second passphrase' }).click();
  const sheet = page.getByRole('dialog', { name: 'Lock seeds in a bed' });
  await sheet.getByLabel('Name of the bed').fill('Vault bed');
  await sheet.getByLabel('Passphrase for this bed').fill('quiet-harbor-lantern-maple-frost-ember');
  await sheet.getByLabel('Type it again').fill('quiet-harbor-lantern-maple-frost-ember');
  await sheet.getByRole('button', { name: 'Lock seeds' }).click();
  await expect(sheet).toBeHidden({ timeout: 30_000 });
  await expect(page.locator('.bud-tile')).toHaveCount(1);
  await expect(page.locator('.bud-tile')).toContainText('Vault bed');

  // Choose only the locked seed and grow: it asks to unlock first.
  await page.getByLabel('Site or phrase').fill('hidden.example');
  await page.locator('.chip', { hasText: 'Secret Rose' }).click();
  await page.locator('.chip', { hasText: 'Open Fern' }).click();
  await page.getByLabel('Site or phrase').press('Enter');
  await expect(page.locator('.locked-result')).toContainText('Vault bed');
  await page.locator('.locked-result').getByRole('button', { name: 'Unlock it' }).click();
  const unlockSheet = page.getByRole('dialog', { name: 'Unlock “Vault bed”' });
  await unlockSheet.getByLabel('Passphrase for this bed').fill('quiet-harbor-lantern-maple-frost-ember');
  await unlockSheet.getByRole('button', { name: 'Unlock' }).click();
  await expect(unlockSheet).toBeHidden({ timeout: 30_000 });
  await expect(page.locator('.bed')).toHaveCount(1);
  const pw = await revealed(page);
  expect(pw).toHaveLength(32);

  // Locking the garden relocks the bed.
  await page.getByRole('button', { name: 'Lock', exact: true }).click();
  await unlock(page);
  await expect(page.locator('.bud-tile')).toHaveCount(1);
});

test('policy editor and rotation', async ({ page }) => {
  await createGarden(page);
  await plantSeed(page);
  await grow(page, 'bank pin');
  await page.locator('.policy-details summary').click();
  await page.getByRole('button', { name: 'PIN', exact: true }).click();
  const pin = await revealed(page);
  expect(pin).toMatch(/^\d{6}$/);
  await page.locator('.result').getByRole('button', { name: 'Save site' }).click();
  await expect(page.locator('.site-meta')).toContainText('6 · 1');

  await page.getByRole('button', { name: 'Edit bank pin' }).click();
  const sheet = page.getByRole('dialog', { name: 'bank pin' });
  await sheet.getByRole('button', { name: 'New password' }).click();
  await expect(sheet.getByLabel('Version')).toHaveValue('2');
  await sheet.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('dialog', { name: 'Change this password?' }).getByRole('button', { name: 'Change it' }).click();
  await expect(page.locator('.site-meta')).toContainText('v2');
  await page.locator('.site-main').click();
  const next = await revealed(page);
  expect(next).toMatch(/^\d{6}$/);
  expect(next).not.toBe(pin);
});

test.describe('reduced motion', () => {
  test.use({ reducedMotion: 'reduce' });
  test('animations are switched off', async ({ page }) => {
    await createGarden(page);
    await plantSeed(page);
    const d = await page.locator('.plant .sway').first().evaluate((el) => getComputedStyle(el).animationDuration);
    expect(parseFloat(d)).toBeLessThanOrEqual(0.001);
  });
});

test('a save in one tab locks other unlocked tabs, so a stale tab cannot overwrite it', async ({ page, context }) => {
  await createGarden(page);
  await plantSeed(page, 'First Seed');
  const other = await context.newPage();
  await other.goto('/');
  await unlock(other);
  await expect(other.locator('.plant-tile[data-seed]')).toHaveCount(1);

  await plantSeed(page, 'Second Seed');
  await expect(other.getByText('The garden changed in another tab')).toBeVisible();
  await unlock(other);
  await expect(other.locator('.plant-tile[data-seed]')).toHaveCount(2);
});

test.describe('phone layout', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('icon-only topbar buttons keep their names and the page never scrolls sideways', async ({ page }) => {
    await createGarden(page);
    await plantSeed(page);
    for (const name of ['Settings', 'Lock']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Backup, 1 seed not backed up' })).toBeVisible();
    await grow(page, 'github.com');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  });
});
