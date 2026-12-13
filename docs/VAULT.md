# Vault format, version 1

The vault holds your seeds (random keys), sites (phrase, seed chain, counter, policy) and locked
seed groups. It's stored encrypted in the browser. A backup file is the same encrypted file,
downloaded.

## Box

Every encrypted thing (the vault, each locked group, a backup) is a **box**:

```json
{
  "format": "walled-garden-box",
  "v": 1,
  "kind": "vault",                     // or "locked"
  "kdf": { "alg": "argon2id", "m": 131072, "t": 3, "p": 1, "salt": "<16 bytes, base64>" },
  "cipher": { "alg": "AES-256-GCM", "iv": "<12 bytes, base64>" },
  "ct": "<ciphertext and 16-byte tag, base64>"
}
```

Key schedule:

```
root = Argon2id(NFKC(passphrase), salt, m, t, p, 32 bytes)
kek  = HKDF-SHA-256(IKM = root, salt = none, info = "walled-garden/v1/vault-kek", 32 bytes)
flower = fingerprint(root)              # docs/DERIVATION.md §7
ct   = AES-256-GCM(kek, iv, plaintext, AAD = JSON([format, v, kind, alg, m, t, p, salt, cipher alg, iv]))
```

- **Header bound as AAD.** Changing the parameters, salt, IV or kind makes decryption fail, so an
  attacker can't quietly swap a box's parameters or reuse a ciphertext as something else.
- **A fresh random IV on every save.** The salt only changes when the passphrase changes.
- **Cost:** the default is 128 MiB with t=3, about 0.4 s on an M-series Mac and about 1 s on a
  typical laptop. We refuse to create or open anything below 64 MiB with t=2 (above OWASP's
  minimum) or above 1 GiB/t=20/p=4, so a hostile file can't exhaust memory. The parameters live in
  the header, so they can go up later without breaking old files.
- **Errors:** a wrong passphrase and a tampered file give the same error on purpose.
- **Argon2id implementation:** `@noble/hashes` (audited, pure JS, pinned by the RFC 9106 test
  vector). The brief suggested wasm. Noble was benchmarked fast enough (128 MiB with t=3 in about 0.4 s on
  Apple silicon), needs no new dependency, and has no wasm blob to audit or load under the CSP.
- **Passphrase normalization:** NFKC only. Case, spaces and punctuation are kept, because they're
  entropy. Passphrases must be at least 10 characters. The UI adds a strength meter.

## Vault contents (the decrypted JSON)

```json
{
  "v": 1,
  "seeds":  [{ "id", "name", "color", "emoji", "image"?, "createdAt", "backedUpAt"?, "key": "<32 bytes, base64>" }],
  "sites":  [{ "id", "phrase" (normalized), "chain": [seed ids], "counter", "policy", "note"?, "createdAt", "updatedAt" }],
  "locked": [{ "id", "name", "seeds": [cosmetic metadata only], "box": <kind "locked" box> }]
}
```

Everything is validated when the vault is opened. Images must be `data:image/…` URLs under 96 KB.
Policies are re-canonicalized and phrases must already be normalized.

## Locked seeds

`lockSeeds(name, seedIds, passphrase)` moves seeds out of the vault into a new **locked group**: a
`kind: "locked"` box with its own salt and its own passphrase, holding
`{ "v": 1, "seeds": [full records] }`. The main vault keeps only cosmetic metadata (name, color,
emoji), so the garden can show a closed bud. **The master passphrase alone can't derive any
password that uses a locked seed.**

Unlocking a group holds its keys in memory for the session. `relockGroup` and `relockAll` wipe
them, and so does `lock()` for the whole vault.

## Recovery

Losing every copy of a seed loses every password that uses it, so there are two independent ways
back:

1. **Backup file** (`exportBackup`): the sealed vault, under the master passphrase. Locked groups
   inside it stay sealed under their own passphrases. Restore it with `Vault.unlock(file,
   passphrase)`.
2. **24 words per seed** (`mnemonic(id)` / `importSeed(words)`): the seed's 32 bytes in BIP39
   English encoding (256 bits plus an 8-bit checksum). It's only the encoding: there's no BIP39
   PBKDF2 step and no wallet. Write the words on paper, and they bring the seed back on any device
   with no passphrase. Treat them like the seed itself. The site list (phrases, counters, policies)
   isn't in the words, so keep a backup file too, or remember your phrases. Counters start at 1.

Changing the master passphrase only re-encrypts the vault. **Every derived password stays the
same.** That fixes LessPass's and Spectre's biggest pain: changing the master there changes every
site password.

## Memory hygiene

Keys are kept as `Uint8Array` and overwritten on lock. The KEK is imported as a non-extractable
WebCrypto key and the raw bytes are wiped. Decrypted JSON bytes are wiped after parsing. JS strings
(base64 during parsing, derived passwords) can't be wiped. That limit is stated in THREAT_MODEL.md.
