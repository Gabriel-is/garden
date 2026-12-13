# Security policy

## Reporting a vulnerability

Please **don't open a public issue.** Use GitHub's private vulnerability reporting (Security tab →
"Report a vulnerability"). We'll acknowledge within 7 days. If the report is valid, expect a fix
or a mitigation plan within 30 days.

Cryptographic findings are especially welcome: derivation, sampling, normalization, and the vault
format once it lands.

## Design documents

- [docs/DERIVATION.md](docs/DERIVATION.md) is the normative derivation spec, v1.
- [THREAT_MODEL.md](THREAT_MODEL.md) covers what is and isn't protected.
- [AUDIT.md](AUDIT.md) is the review of the original prototype and why it was replaced.

## Verifying the crypto yourself

`test/vectors/v1.json` holds fixed vectors. Two independent implementations must agree with them:

```bash
npm ci && npm test                                         # TypeScript (src/core)
python3 -I tools/reference.py --check test/vectors/v1.json  # Python, stdlib only
```

v1 output never changes. Any change that would alter a password is a new derivation version.

## Dependencies

Runtime dependencies are kept to a minimum and pinned exactly. Each one must justify its place:

| Package | Why | Notes |
|---|---|---|
| `@noble/hashes` | SHA-256, HMAC, HKDF | Audited, no dependencies, synchronous (so derivation needs no async plumbing) |

Dev dependencies (`typescript`, `vitest`, `fast-check`, `@types/node`) never reach the shipped app.
CI installs with `--ignore-scripts` and runs `npm audit signatures`. GitHub Actions are pinned by
commit SHA.

## Supported versions

Only the latest release on `main` is supported until 1.0.
