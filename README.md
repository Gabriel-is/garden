# Walled Garden

A deterministic password generator that runs entirely in your browser. A **seed** (a random 256-bit
secret with a name, color and emoji) plus a short phrase like `gmail` always gives the same strong
password. There is nothing to sync and no password database.

Work in progress. The core crypto library and the encrypted vault are done.
[docs/DERIVATION.md](docs/DERIVATION.md) and [docs/VAULT.md](docs/VAULT.md) are the specs, [THREAT_MODEL.md](THREAT_MODEL.md) covers what it protects, and [SECURITY.md](SECURITY.md)
covers reporting issues and checking the vectors.

```bash
npm ci
npm run check   # typecheck, tests, and the independent Python reference vs. the vectors
```

See [AUDIT.md](AUDIT.md) for how the original Firebase prototype was reviewed and
why it's being rebuilt.

## License

AGPL-3.0. See [LICENSE](LICENSE).
