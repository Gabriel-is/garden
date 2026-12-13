# Threat model

Walled Garden turns a **seed** (256 random bits) plus a site **phrase** into a password, on your own
device, with no server. This document says what that protects against and what it doesn't. The
derivation itself is specified in [docs/DERIVATION.md](docs/DERIVATION.md).

Status: the core library, the vault ([docs/VAULT.md](docs/VAULT.md)) and the garden UI are done.
The UI has its own section below.

## Assets

| Asset | Why it matters |
|---|---|
| Seeds | Anyone with a seed and a phrase can rebuild that site's password. Losing every copy loses every password. |
| Master and lock passphrases (step 3) | They protect the seeds at rest. |
| Derived passwords | The thing you actually paste into sites. |
| Site list (phrases, counters, policies) | Not secret on their own, but they reveal which services you use. |

## Adversaries and what happens

**A1. A website leaks one of your passwords** (the most common real-world case).
The attacker gets `derivePassword(seed, "gmail")` and wants your other passwords. They would have
to brute-force a 256-bit seed through HKDF, which can't be done. *This is the main improvement over
LessPass and Spectre.* There, the only secret is a memorized master password, so one leaked site
password allows an offline dictionary attack on the master and on every site.

**A2. Someone has a copy of your encrypted vault or backup.**
They have to guess the master passphrase through Argon2id (128 MiB, t=3 by default, never below 64
MiB/t=2). Each guess costs about a second of laptop time and 128 MiB of RAM. Security comes down to
passphrase strength times that cost. Locked seeds need a second guess against their own
salt and passphrase. The header is bound as AES-GCM associated data, so the attacker can't lower
the cost parameters of your file and wait for you to re-save it, and can't swap ciphertexts between
files. Passphrases must be 10+ characters. Use a few random words.

**A2b. Someone has your 24 words for a seed.** That's the seed itself, so treat the paper like the
seed. They'd still need to guess your site phrases, but phrases like `gmail` are easy to guess.

**A3. Someone sees your screen over your shoulder.** The fingerprint flower reveals about 15.6 bits
of a key derived with Argon2id. That isn't enough to verify a guess by itself, but it narrows an
offline search of a stolen vault by about 2¹⁵. Derived passwords are hidden by default.
Animations never depend on password or key bytes.

**A4. A malicious extension, XSS, or a compromised device.** Out of scope. Code running in the page
or on the device while the vault is unlocked can read anything the app can. We keep this surface
small (no third-party scripts, strict CSP, SRI, pinned dependencies, few of them) but can't defend
against it.

**A5. A supply-chain attack on dependencies or the hosting.** We keep runtime dependencies to a
minimum and pin them exactly. The core depends only on `@noble/hashes`, which is audited and has no
dependencies of its own. CI verifies npm registry signatures. Pin the release you trust or run it
locally. A compromised GitHub Pages deploy could serve bad code. See SECURITY.md for checking a
release.

**A6. You lose your seeds.** This is the biggest risk for any deterministic manager that uses
random seeds. Mitigations: an encrypted backup file, 24 words per seed on paper, and a
`backedUpAt` mark on every seed, so the UI can nag about any seed that has never been backed up.

## Properties the core guarantees (tested)

- **Deterministic.** The same seed chain, phrase, counter and policy always give the same password
  (fixed vectors, checked by two independent implementations).
- **Independent outputs.** Changing the seed, any seed in a chain, chain order, phrase, counter, or
  any policy field gives an unrelated password. Different lengths never share a prefix.
- **No bias.** Characters are uniform over the policy's alphabet (rejection sampling,
  chi-square tested). Passwords are uniform over all strings that satisfy the required classes.
- **Policy compliance.** Every output has the exact length, only allowed characters, and at least
  one of each required class (property-tested).
- **Normalization.** Case, surrounding whitespace, whitespace runs and Unicode compatibility forms
  don't change the result.

## Known limits, stated plainly

- **Chaining adds almost no entropy.** One seed is already 256 bits. Chaining is for obfuscation,
  splitting secrets across places, and memorability, not strength.
- **Rotating a password means bumping a counter**, and the counter has to be remembered (it's
  stored in the vault). If you lose your site list, you'll have to try counters 1, 2, 3…
- **Passphrase typos at creation.** Decryption catches typos at unlock. At creation, the passphrase
  is typed twice and the fingerprint flower is shown so you can recognize it later.
- **JavaScript can't guarantee secrets are erased from memory.** We overwrite the buffers we own,
  but the engine may have made copies, and strings can't be erased at all.
- **A deterministic password can't be changed without changing an input.** If a site forces a
  password change, bump the counter.

## The garden UI (the web app)

The app is a static, offline PWA built with Vite and TypeScript, with no UI framework. It runs
only in your browser. Nothing is sent anywhere: there is no server, no account and no analytics.

### What the page is allowed to do

- **Content-Security-Policy**, set in a `<meta>` tag because static hosts can't set headers:
  `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:;
  font-src 'none'; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none';
  object-src 'none'; require-trusted-types-for 'script'; trusted-types garden`. That means no inline
  script, no inline style attributes, no `eval`, and no third-party origin of any kind.
- **Trusted Types** are required for script sinks. The only policy, `garden`, approves exactly one
  URL: `./sw.js`. The code never uses `innerHTML`. Every element is built with `createElement`
  and `textContent`, so seed names, phrases and notes can't become markup.
- **Subresource Integrity** (sha384) on the script and stylesheet, added at build time. The build
  fails if `index.html` contains inline script or style.
- **No third-party scripts, fonts, images or analytics.** It uses system fonts, and icons are inline
  SVG built in code. The E2E suite checks that every request goes to the app's own origin.
- **One writer at a time.** When one tab saves, any other unlocked tab of the garden locks itself,
  so a stale tab can't overwrite newer data. A change still waiting to be saved is sealed before the
  keys are wiped on lock.
- **No framing.** A meta CSP can't set `frame-ancestors`, so the app refuses to run if
  `window.top !== window.self`, which blocks clickjacking. The hosted copy at garden.tobe.you
  also sends the CSP as an HTTP header with `frame-ancestors 'none'`, plus `X-Frame-Options: DENY`,
  HSTS and `nosniff` (`vercel.json`).
- **Its own origin.** garden.tobe.you is a separate origin from the rest of tobe.you, so no other
  page there can read the garden's IndexedDB.
- **Offline.** A generated service worker precaches exactly the built files and answers only
  same-origin GET requests. It never caches anything else.

### Secrets on screen and in memory

- **Passwords are hidden by default.** The mask is always 12 dots, whatever the real length, so a
  glance doesn't even reveal that. A revealed password hides itself again after 30 seconds.
- **Copy, then auto-clear.** Copying writes the password to the clipboard and overwrites it with an
  empty string 20 seconds later. Browsers only allow clipboard writes while the page has focus, so
  if the page isn't focused at that moment, the clear happens as soon as it is. Locking the garden
  clears a copy that's still inside its 20-second window right away (when the browser allows a
  clipboard write at that moment). Clipboard managers and OS clipboard history can still keep a
  copy, and we can't prevent that.
- **Idle auto-lock** (5 minutes by default, 1 to 30 in Settings) calls `vault.relockAll()` and
  `vault.lock()`, which wipe the seed keys and the keys of any unlocked beds. It also drops every
  derived password from the page. The garden also locks on `pagehide` (closing the tab, navigating
  away, or entering the back-forward cache). The check runs every second, and when the tab becomes
  visible again, so a sleeping laptop locks on wake.
- **Passphrase fields are hidden by default.** They use `autocomplete="new-password"` or
  `"current-password"` so password managers behave, with spellcheck and autocorrect off.

### Animations and the fingerprint flower

- **Animations never depend on secret bytes.** The bloom on derivation is the same animation every
  time. Plants are drawn only from cosmetic, user-chosen metadata (color, emoji, image) and from
  the seed's random public id, which has nothing to do with its key. Nothing visual depends on a
  derived password, including its length.
- **The fingerprint flower** is drawn from `Vault.fingerprint` (shape, hue, petal count, accent):
  about 15.6 bits of an Argon2id-derived value (see A3). It's shown when you create the garden, so
  you notice a mistyped passphrase, and every time you unlock, so you recognize your own garden. It's
  also described in words for screen readers. Someone who sees your flower and has your encrypted
  vault saves about 2¹⁵ guesses. That's real but small next to Argon2id's cost per guess.
- **prefers-reduced-motion** turns every animation and transition off.

### Storage and backup

- **IndexedDB holds only the sealed vault box** (ciphertext, from `vault.seal()`) and one
  non-secret setting (the auto-lock minutes). The app asks for persistent storage so the browser
  doesn't evict it.
- **Backups:** you can download the encrypted backup file, or show the 24 words for each seed.
  Seeds without `backedUpAt` show a nag banner and a badge until they're backed up. Showing the
  words comes with a warning not to take a screenshot. Restoring a backup on a device that already
  has a garden asks for confirmation first.
- **Passphrase strength:** the meter is a deliberately pessimistic estimate (character and
  dictionary-word models, common-password and sequence penalties). New master and bed passphrases
  must reach "Fair" (40 bits or more) and 10 or more characters. "Suggest a passphrase" picks 6
  random BIP39 words (66 bits) with `crypto.getRandomValues`. Seed names and colors also come from
  `crypto.getRandomValues` (the prototype used `Math.random`).

### What the UI can't protect against

- A malicious browser extension, injected code, or a compromised device or browser (A4).
- **A compromised host or deploy.** SRI protects the script against a CDN that tampers with it,
  but not against someone who can change `index.html` itself, because the hashes live there. To be
  sure, build from a tagged commit and serve it yourself, or compare the deployed files with a
  local build (`npm ci && npm run build`).
- **Screen recording, shoulder surfing while a password is revealed, keyloggers.**
