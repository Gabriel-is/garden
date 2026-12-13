# Walled Garden

**Use it at [garden.tobe.you](https://garden.tobe.you).** A deterministic password generator that runs entirely in your browser. A **seed** (a random 256-bit
secret with a name, color and emoji) plus a short phrase like `github.com` always grows the same
strong password. There is no server, no account and no password database to sync or leak.

> **It's a toy, for now.** It's new and hasn't had an outside security audit. There are no
> accounts by design: your garden lives only in this browser, so keep a backup, and don't make it
> the only home for passwords you can't afford to lose.

<p align="center"><img src="docs/demo.gif" width="720" alt="Creating a garden: a fingerprint flower appears, three seeds are planted as flowers, and passwords for github.com and mail.proton.me are grown, revealed and copied, then the garden locks."></p>

## Why it's different

- **A leaked password reveals nothing about the others.** Each password comes from a 256-bit
  random seed through HKDF-SHA-256, not from a memorized master password. With LessPass or
  Spectre, one leaked password allows an offline attack on your master password, and through it
  on every site.
- **Changing your master passphrase changes no passwords.** The passphrase only encrypts the
  vault on your device (Argon2id + AES-256-GCM). Seeds and passwords stay the same.
- **Recovery that doesn't depend on this device.** There's an encrypted backup file, and
  **24 words per seed** you can write on paper. The garden nags about every seed you haven't
  backed up yet.
- **Locked beds.** Put some seeds behind a second passphrase. The master passphrase alone can't
  grow their passwords.
- **You can tell it's your garden.** A fingerprint flower grows from your passphrase. You see it
  when you create the garden and every time you unlock. If it looks different, you typed
  something else.

## Using it

1. **Create a garden** with a master passphrase. The strength meter is strict, and "Suggest a
   passphrase" gives you 6 random words.
2. **Plant a seed.** Each seed is a plant with its own name, color, emoji, and optionally an image.
3. **Grow a password.** Type a site name and pick a seed (or several, in order). The password is
   hidden by default. **Copy** puts it on the clipboard, clears the clipboard 20 seconds later,
   and remembers the site.
4. **Back it up.** Download the backup file, and write down each seed's 24 words.
5. Per-site rules: length (default 32), which character classes, which symbols, and a version
   number to bump when a site makes you change your password.

The garden locks itself after a few idle minutes (you choose how many), or when you close the tab.
It's a website: there's nothing to download, and it keeps working offline once loaded.

## Security

- [THREAT_MODEL.md](THREAT_MODEL.md) covers what it protects against and what it doesn't,
  including the web app: strict CSP with Trusted Types, SRI, no third-party code or requests,
  clipboard auto-clear, idle lock.
- [docs/DERIVATION.md](docs/DERIVATION.md) is the derivation spec (v1, frozen) and
  [docs/VAULT.md](docs/VAULT.md) is the encrypted vault format.
- [SECURITY.md](SECURITY.md) covers reporting vulnerabilities, checking the test vectors with the
  independent Python implementation, and checking a deployed copy against a local build.
- [AUDIT.md](AUDIT.md) is the review of the original Firebase prototype and why it was rebuilt.

Runtime dependencies: just `@noble/hashes` and `@scure/bip39` (both audited, pinned exactly).
AES-GCM comes from the browser's WebCrypto.

## Development

```bash
npm ci
npm run dev       # local dev server (runs without the CSP, which Vite's hot reload can't work under)
npm run check     # typecheck, unit tests, Python reference vs. the vectors, production build
npm run e2e       # Playwright end-to-end tests against the production build (--trace off)
npm run preview   # serve the production build at http://localhost:4173
```

`node tools/record-demo.mjs` re-records `docs/demo.gif`. Run `npm run build` first, keep
`npm run preview` running, and have ffmpeg installed.

Deployment: [garden.tobe.you](https://garden.tobe.you) is served by Vercel from `main`. `vercel.json`
sets the build and adds real HTTP security headers on top of the meta CSP: the same CSP plus
`frame-ancestors 'none'`, HSTS, `nosniff`, `no-referrer`, and a locked-down Permissions-Policy.
`.github/workflows/pages.yml` can publish a mirror to GitHub Pages instead, but only when run by
hand (Settings → Pages → Source: GitHub Actions). It runs the full test gate first.

## License

AGPL-3.0. See [LICENSE](LICENSE).
