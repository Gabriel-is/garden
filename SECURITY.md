# Security policy

## Reporting a vulnerability

Please **don't open a public issue.** Use GitHub's private vulnerability reporting (Security tab →
"Report a vulnerability"). We'll acknowledge within 7 days. If the report is valid, expect a fix
or a mitigation plan within 30 days.

Cryptographic findings are especially welcome: derivation, sampling, normalization, and the vault
format once it lands.

## Design documents

- [docs/DERIVATION.md](docs/DERIVATION.md) is the normative derivation spec, v1.
- [docs/VAULT.md](docs/VAULT.md) is the encrypted vault, locked seed and backup format, v1.
- [THREAT_MODEL.md](THREAT_MODEL.md) covers what is and isn't protected.
- [AUDIT.md](AUDIT.md) is the review of the original prototype and why it was replaced.

## Verifying the crypto yourself

`test/vectors/v1.json` holds fixed vectors. Two independent implementations must agree with them:

```bash
npm ci && npm test                                         # TypeScript (src/core)
python3 -I tools/reference.py --check test/vectors/v1.json  # Python, stdlib only
```

`test/vectors/vault-v1.json` is a committed vault file (with locked seeds) that every future
version must still open, giving the same passwords.

v1 output never changes. Any change that would alter a password is a new derivation version.

## Dependencies

Runtime dependencies are kept to a minimum and pinned exactly. Each one must justify its place:

| Package | Why | Notes |
|---|---|---|
| `@noble/hashes` | SHA-256, HMAC, HKDF, Argon2id | Audited, no dependencies. Pinned by RFC 5869 and RFC 9106 test vectors |
| `@scure/bip39` | 24-word seed backups | Audited, by the same author, depends only on `@noble/hashes`. Pinned by the BIP39 reference vectors |

AES-256-GCM comes from WebCrypto (built into the browser), not from a package.

Dev dependencies (`typescript`, `vitest`, `fast-check`, `@types/node`, `vite`, `@playwright/test`)
never reach the shipped app. Vite only bundles our code and the two runtime packages above. The
built app is about 117 KB of JavaScript (43 KB gzipped) with no other third-party code.

## The web app

See the UI section of [THREAT_MODEL.md](THREAT_MODEL.md): strict CSP with Trusted Types, SRI, no
third-party requests, clipboard auto-clear, idle auto-lock. To check a deployed copy, build the same
commit locally and compare:

```bash
npm ci && npm run build
diff -r dist/ path/to/downloaded-copy/   # or compare the sha384 hashes in dist/index.html
```
CI installs with `--ignore-scripts` and runs `npm audit signatures`. GitHub Actions are pinned by
commit SHA.

## Supported versions

Only the latest release on `main` is supported until 1.0.
