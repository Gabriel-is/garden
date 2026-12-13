# Derivation spec, version 1

This document is normative. `src/core` (TypeScript) and `tools/reference.py` (an independent Python
reference written only from this spec, using only the standard library) must agree on every vector
in `test/vectors/v1.json`. CI checks both.

**Any change that alters an output is a new version.** It gets new labels (`v2`), a new vectors file
and a migration note. Version 1 output must never change.

## Notation

- `utf8(s)`: UTF-8 bytes of string `s`.
- `u8(n)`, `u32(n)`: unsigned integer, 1 or 4 bytes, big-endian.
- `lp(b)`: `u32(len(b)) || b` (length-prefixed bytes).
- `||`: concatenation.
- `HMAC(k, m)`: HMAC-SHA-256.
- `HKDF-Extract`, `HKDF-Expand`: RFC 5869 with SHA-256.

## 1. Seeds

A seed is **32 bytes from a CSPRNG** (`crypto.getRandomValues`). Seeds are never derived from
anything a person types. Name, color, emoji and image are cosmetic metadata and never enter the
derivation.

## 2. Phrase normalization

```
normalize(p) = collapse_ws( NFKC( lower( NFKC(p) ) ) )
```

- `NFKC`: Unicode normalization form KC, so full-width `ｇｍａｉｌ` becomes `gmail`.
- `lower`: Unicode default full lowercase mapping, independent of locale. That's JS
  `String.prototype.toLowerCase`, and Python `str.lower`.
- `collapse_ws`: replace each run of whitespace with a single U+0020, then strip whitespace at both
  ends. "Whitespace" is exactly this set, so implementations don't depend on their regex engine:
  U+0009–U+000D, U+0020, U+0085, U+00A0, U+1680, U+2000–U+200A, U+2028, U+2029, U+202F, U+205F,
  U+3000, U+FEFF.

The input must be valid Unicode (a string with an unpaired UTF-16 surrogate is rejected, not
replaced with U+FFFD). The result must be non-empty and at most 1024 UTF-8 bytes. Otherwise
derivation fails.

So `"  Gmail "`, `"GMAIL"`, `"ｇｍａｉｌ"` and `"gmail"` all give the same password, and so do
`"work  email"` and `"Work\temail"`.

Unicode case mapping and NFKC tables change slowly between Unicode versions. The vectors stick to
characters whose mappings have been stable for a long time. A phrase full of brand-new code points
is the one place where two engines on very different Unicode versions could disagree.

## 3. Chaining

A chain is an ordered list of one or more seeds `s_0 … s_n`.

```
k_0 = s_0
k_i = HMAC(key = s_i, msg = utf8("walled-garden/v1/chain") || k_{i-1})     for i ≥ 1
K   = k_n
```

The order matters: `[a, b]` and `[b, a]` give different keys. A chain of one seed is just that
seed.

**About the security of chaining:** a single seed already holds 256 bits of secret, which is all
SHA-256 can carry. Chaining does **not** make passwords meaningfully stronger. Its benefits are
practical. You need every seed in the chain, so one seed leaking out of a backup isn't enough.
Locked seeds can stand behind a second passphrase. And it fits how people think about their
gardens.

## 4. Policy

| Field | Values | Default |
|---|---|---|
| `length` | integer 4–128 | 32 |
| `lower`, `upper`, `digits`, `symbols` | `off` (0), `on` (1), `required` (2) | `required` |
| `symbolSet` | non-empty subset of ASCII punctuation `!"#$%&'()*+,-./:;<=>?@[\]^_\`{|}~` | all 32 |

Canonical form: `symbolSet` is deduplicated and sorted by code point. If `symbols` is `off`, it's
treated as the empty string. At least one class must be `on` or `required`, and the number of
`required` classes must be ≤ `length`.

The alphabet is the enabled classes in this fixed order: `a–z`, `A–Z`, `0–9`, then the canonical
symbol set.

## 5. Site password

Inputs: chain key `K`, normalized phrase `P`, counter `c` (integer 1 to 2³²−1, default 1), canonical
policy.

```
PRK  = HKDF-Extract(salt = utf8("walled-garden/v1"), IKM = K)
info = lp(utf8("walled-garden/v1/password"))
    || u32(c)
    || lp(utf8(P))
    || u8(length)
    || u8(lower) || u8(upper) || u8(digits) || u8(symbols)
    || lp(utf8(symbolSet))
S    = B_0 || B_1 || B_2 || …                 # read lazily, as many blocks as sampling needs
B_0  = HKDF-Expand(PRK, info, 8160)              # 255 × 32 bytes, the HKDF maximum
B_j  = HKDF-Expand(PRK, info || u32(j), 8160)    # j = 1 … 65535, continuation blocks
```

`info` is fully length-prefixed, so `info || u32(j)` can never equal the `info` of some other
request. Each block is a separate, domain-separated HKDF output.

The whole policy goes into `info`, so changing any part of it (length included) gives an unrelated
password. Two different lengths never share a prefix.

**Mapping with rejection sampling (no modulo bias).** Let `n` be the alphabet size and
`limit = 256 − (256 mod n)`. Read `S` one byte at a time:

```
loop:
    candidate = ""
    while len(candidate) < length:
        b = next byte of S            # running out of all 65536 blocks is an error
        if b < limit: candidate += alphabet[b mod n]
    if candidate contains ≥1 char of every required class: return candidate
    # otherwise throw the candidate away and keep reading S
```

Throwing away whole candidates gives a uniform distribution over every password that satisfies the
policy. Forcing one character per class into fixed positions would skew it.

How much of `S` gets used: with the default policy, one candidate almost always succeeds (about 46
bytes). The worst allowed policy is length 4, all four classes required and a **one-character**
symbol set. It passes about 1.03% of the time and uses about 4.06 bytes per try, so `B_0` alone runs
out with probability about 10⁻⁹, which is why continuation blocks exist. With 65536 blocks the
failure probability is below 10⁻⁵⁰⁰⁰⁰⁰. Every v1 vector so far is decided within `B_0`. The `stream`
vectors pin `B_1` directly.

## 6. Rotation

Bump the per-site counter. The seed stays the same, and so do the other sites.

## 7. Visual fingerprint

The fingerprint lets you spot a typo before you use the result. It works on 32 bytes of key
material: the Argon2id output of a passphrase (vault, step 3) or a seed.

```
F = HMAC(key = input, msg = utf8("walled-garden/v1/fingerprint"))
shape  = F[0] mod 16       # flower silhouette
hue    = F[1] mod 24       # ×15°
petals = 3 + F[2] mod 8    # 3–10
accent = F[3] mod 16       # center/accent glyph
```

That's about 15.6 bits, and bias doesn't matter here because it's for recognition only. Someone who
sees the fingerprint learns roughly 15.6 bits about a key that is computed with Argon2id. That
narrows an offline guess slightly but can't confirm it on its own. See THREAT_MODEL.md.
