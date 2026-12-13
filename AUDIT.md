# Audit of the Firebase prototype

Date: 2026-12-12. Scope: every file on `main` up to commit `22917c9`. The prototype is still in git
history, so nothing here is lost. To look at it, run `git checkout 22917c9`.

## What the prototype was

It was a Next.js 15 app (shadcn/ui, Tailwind, TanStack Query) scaffolded in Firebase Studio
(`.idx/dev.nix`, `docs/blueprint.md`). Its working name was "Passphrase Fortress". You signed up
with an email and a password, created "seeds", typed a phrase, and got a 24 to 36 character
password.

Firebase appeared only in `package.json` (`firebase`, `@tanstack-query-firebase/react`). **No
source file imported it.** All state lived in `localStorage` through `src/lib/authService.ts`, which
played the part of a backend.

## Findings

Severity is how much each finding would matter if the code shipped.

| # | Severity | Finding | Where |
|---|----------|---------|-------|
| 1 | Critical | **Seeds are not secret keys.** A seed's "salt" is `sha512` of email, timestamp, user agent, browser, a mock IP, GPS lat/long/accuracy, security-question answers and one `randomUUID()`. Only the UUID (122 bits) adds real entropy. Everything else is guessable or fingerprinting data. | `authService.generateComplexSaltFromComponents` |
| 2 | Critical | **The raw seed inputs are stored in plaintext.** `debug_seedComponents` keeps the GPS position, user agent, answers and the full pre-hash string next to the seed, unencrypted, in `localStorage`. | `authService.addSeed` |
| 3 | Critical | **Nothing is encrypted at rest.** Seeds, salts and user records are plain JSON in `localStorage`. Anything that can read the origin's storage (an extension, XSS, a disk image) gets every password. | `authService` |
| 4 | High | **The password function is weak.** `sha256(phrase + salt)` is a single unkeyed hash with no domain separation, so `("ab","c…")` and `("a","bc…")` collide. Characters are picked with `byte % 88`, which is modulo-biased. Bytes are reused cyclically once the length passes 32 (`hash[i % 32]`), so a 36-character password repeats its first 4 bytes. Length comes from `phrase.length % 13`. There is no normalization, so `"Gmail "` and `"gmail"` give different passwords. No character classes are guaranteed. | `src/ai/flows/password-generator.ts` |
| 5 | High | **Account and vault passwords are hashed with plain unsalted SHA-256.** `hashPassword` is fast and unsalted, so it falls to rainbow tables and GPU cracking. The "vault" was only a UI gate: vaulted seeds were not encrypted under the vault password. | `authService.hashPassword`, `setVaultPassword` |
| 6 | High | **Fake 2FA.** The TOTP secret comes from `Math.random()`, and the codes are never really verified. | `authService.generateMockTOTPSecret` |
| 7 | Medium | **Uses Next.js server actions in an app meant to be offline.** `'use server'` flows need a server, so they can't run in a static, offline PWA. They also send the phrase and salt over the network to compute a password. | `src/ai/flows/*` |
| 8 | Medium | **Asks for geolocation.** Seed creation requests high-accuracy GPS. It adds no real entropy and leaks privacy-sensitive data into storage. | `CreateNewSeedDialog`, `CreateSeedProfileDialog` |
| 9 | Medium | **Email verification and recovery are simulated.** Tokens are printed to the console. Recovery depends on an account that only exists in one browser's `localStorage`, so clearing site data loses every seed with no way back. | `authService`, `verify-*` pages |
| 10 | Low | **Large dependency surface for a password tool.** It pulls in about 35 runtime dependencies (Radix, recharts, react-day-picker, date-fns…), most unused. Every one is supply-chain risk for code that handles secrets. | `package.json` |
| 11 | Low | **`.mcp.json` was committed.** It pointed at private infrastructure and doesn't belong in a public repo. It's now untracked and gitignored. It was also removed from git history before the repo went public. | `.mcp.json` |

## Keep or scrap

**Keep (the ideas):**
- The concept: named, colorful seeds with an emoji, plus a short phrase, give a stable password.
- Seed personality: the adjective/noun/emoji lists that make names like "Quantum Fern 🌿" are good
  and fit the garden theme. They're kept in [`legacy/word-lists.ts`](legacy/word-lists.ts) for the
  UI milestone. They use `Math.random()`, which is fine for cosmetic names, but they will switch
  to `crypto.getRandomValues` anyway.
- The "locked seed behind a second passphrase" idea (the prototype's vault). It comes back as real
  encryption.
- AGPL-3.0 license, git history.

**Scrap:**
- Accounts, email, fake 2FA, recovery email. With no server there is no account. The master
  passphrase plus an encrypted backup replace all of it.
- Fingerprint-based seed material and the security-question "entropy" ritual. Seeds become 256
  bits from `crypto.getRandomValues`.
- `sha256(phrase+salt)` and modulo mapping. HKDF-SHA-256 with rejection sampling replaces them.
- Next.js, server actions, shadcn/ui, Firebase, TanStack Query, recharts and the rest.
- Firebase Studio scaffolding (`.idx/`, `docs/blueprint.md`, `.modified`).

## New direction (one PR per step)

1. **This PR:** audit, remove Firebase and the prototype app.
2. Core crypto library (`src/core`) with fixed test vectors, property tests and CI.
3. Vault: Argon2id-encrypted storage, locked seeds, encrypted backup, BIP39 mnemonic per seed.
4. Garden UI: static offline PWA, strict CSP, plants that bloom.
5. README, demo GIF, GitHub Pages.

The stack is Vite + TypeScript with no UI framework and very few runtime dependencies. Each one is
pinned and justified in `SECURITY.md`.

## Lessons from prior art

| | LessPass | Spectre (Master Password) | Walled Garden |
|---|---|---|---|
| Secret | Master password only | Name + master password | Random 256-bit seed (not memorized) |
| Weak spot | A weak master password means every password can be cracked offline from one leaked site password | Same: security is the master password's entropy; the user's name is the salt | The seed is full-entropy, so one leaked site password gives an attacker nothing to brute-force |
| Rotation | Counter | Counter | Counter per site |
| Site rules | Per-site options the user must remember | Fixed templates, which some sites reject | Per-site policy stored in the encrypted vault |
| Recovery | Re-type master password | Re-type name + master password | Encrypted backup file **and** a 24-word mnemonic per seed |
| Changing the master password | Changes every password | Changes every password | Only re-encrypts the vault; derived passwords stay the same |

The trade-off is that a random seed has to be backed up, because it can't be re-typed from memory.
That's why recovery is a first-class feature here rather than an afterthought.
