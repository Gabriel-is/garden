# Threat model

Walled Garden turns a **seed** (256 random bits) plus a site **phrase** into a password, on your own
device, with no server. This document says what that protects against and what it doesn't. The
derivation itself is specified in [docs/DERIVATION.md](docs/DERIVATION.md).

Status: the core library is done. The vault (step 3) and the UI (step 4) will add their own sections
as they land.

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

**A2. Someone has a copy of your encrypted vault or backup** (step 3).
They have to guess the master passphrase through Argon2id. Security comes down to passphrase
strength times Argon2id cost. Locked seeds need a second guess against their own Argon2id salt.
Use a long passphrase. The UI will show strength and refuse weak ones.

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
random seeds. Mitigations (step 3): an encrypted backup export, a 24-word mnemonic per seed, and
prompts to back up after a seed is created.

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
- **JavaScript can't guarantee secrets are erased from memory.** We overwrite the buffers we own,
  but the engine may have made copies, and strings can't be erased at all.
- **A deterministic password can't be changed without changing an input.** If a site forces a
  password change, bump the counter.
