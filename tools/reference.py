#!/usr/bin/env python3
"""Independent reference implementation of docs/DERIVATION.md (v1). Standard library only.

    python3 -I tools/reference.py --check test/vectors/v1.json   # verify every vector
    python3 -I tools/reference.py --write test/vectors/v1.json   # (re)compute expected outputs

Written from the spec, not ported from the TypeScript, so the two can catch each other's bugs.
"""
import hashlib
import hmac
import json
import re
import sys
import unicodedata

H = hashlib.sha256
WS = "\u0009-\u000d \u0085   -     　﻿"
WS_RUN = re.compile(f"[{WS}]+")
LOWER = "abcdefghijklmnopqrstuvwxyz"
UPPER = LOWER.upper()
DIGITS = "0123456789"
SYMBOLS = "".join(chr(c) for c in range(0x21, 0x7F) if not chr(c).isalnum())
RULES = {"off": 0, "on": 1, "required": 2}
SECTIONS = ("normalize", "chain", "password", "fingerprint", "stream")
DEFAULT = {"length": 32, "lower": "required", "upper": "required", "digits": "required",
           "symbols": "required", "symbolSet": SYMBOLS}


def lp(b: bytes) -> bytes:
    return len(b).to_bytes(4, "big") + b


def hkdf_extract(salt: bytes, ikm: bytes) -> bytes:
    return hmac.new(salt, ikm, H).digest()


def hkdf_expand(prk: bytes, info: bytes, length: int) -> bytes:
    out, t, i = b"", b"", 1
    while len(out) < length:
        t = hmac.new(prk, t + info + bytes([i]), H).digest()
        out += t
        i += 1
    return out[:length]


def normalize(p: str) -> str:
    p.encode("utf-8")  # raises on unpaired surrogates, as the spec requires
    s = unicodedata.normalize("NFKC", unicodedata.normalize("NFKC", p).lower())
    s = WS_RUN.sub(" ", s).strip(" ")
    if not s or len(s.encode()) > 1024:
        raise ValueError("bad phrase")
    return s


def policy(p: dict) -> dict:
    q = {**DEFAULT, **p}
    assert 4 <= q["length"] <= 128
    q["symbolSet"] = "" if q["symbols"] == "off" else "".join(sorted(set(q["symbolSet"])))
    assert all(c in SYMBOLS for c in q["symbolSet"])
    return q


def chain(seeds: list) -> bytes:
    k = seeds[0]
    for s in seeds[1:]:
        k = hmac.new(s, b"walled-garden/v1/chain" + k, H).digest()
    return k


def prk_info(seeds: list, phrase: str, counter: int, q: dict):
    prk = hkdf_extract(b"walled-garden/v1", chain(seeds))
    info = (lp(b"walled-garden/v1/password") + counter.to_bytes(4, "big") + lp(normalize(phrase).encode())
            + bytes([q["length"], RULES[q["lower"]], RULES[q["upper"]], RULES[q["digits"]],
                     RULES[q["symbols"]]]) + lp(q["symbolSet"].encode()))
    return prk, info


def block(prk: bytes, info: bytes, j: int) -> bytes:
    return hkdf_expand(prk, info if j == 0 else info + j.to_bytes(4, "big"), 8160)


def stream(prk: bytes, info: bytes):
    for j in range(65536):
        yield from block(prk, info, j)


def derive(seeds: list, phrase: str, counter: int, pol: dict) -> str:
    q = policy(pol)
    prk, info = prk_info(seeds, phrase, counter, q)
    sets = {"lower": LOWER, "upper": UPPER, "digits": DIGITS, "symbols": q["symbolSet"]}
    order = ["lower", "upper", "digits", "symbols"]
    alpha = "".join(sets[c] for c in order if q[c] != "off")
    req = [sets[c] for c in order if q[c] == "required"]
    n = len(alpha)
    limit = 256 - 256 % n
    it = stream(prk, info)
    while True:
        cand = []
        while len(cand) < q["length"]:
            b = next(it)  # StopIteration = exhausted
            if b < limit:
                cand.append(alpha[b % n])
        if all(any(c in s for c in cand) for s in req):
            return "".join(cand)


def fingerprint(key: bytes) -> dict:
    f = hmac.new(key, b"walled-garden/v1/fingerprint", H).digest()
    return {"shape": f[0] % 16, "hue": f[1] % 24, "petals": 3 + f[2] % 8, "accent": f[3] % 16}


def compute(doc: dict) -> dict:
    seeds = {k: bytes.fromhex(v) for k, v in doc["seeds"].items()}
    for v in doc["normalize"]:
        v["expected"] = normalize(v["input"])
    for v in doc["chain"]:
        v["expected"] = chain([seeds[s] for s in v["seeds"]]).hex()
    for v in doc["password"]:
        v["expected"] = derive([seeds[s] for s in v["seeds"]], v["phrase"], v.get("counter", 1),
                               v.get("policy", {}))
    for v in doc["fingerprint"]:
        v["expected"] = fingerprint(seeds[v["seed"]])
    for v in doc["stream"]:
        prk, info = prk_info([seeds[s] for s in v["seeds"]], v["phrase"], v.get("counter", 1),
                             policy(v.get("policy", {})))
        v["expected"] = block(prk, info, v["block"])[v["offset"]:v["offset"] + v["bytes"]].hex()
    return doc


def main() -> int:
    mode, path = sys.argv[1], sys.argv[2]
    with open(path, encoding="utf-8") as fh:
        doc = json.load(fh)
    original = json.dumps(doc, sort_keys=True)
    computed = compute(json.loads(original))
    if mode == "--write":
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(computed, fh, ensure_ascii=False, indent=2)
            fh.write("\n")
        print(f"wrote {path}")
        return 0
    if json.dumps(computed, sort_keys=True) != original:
        a, b = json.loads(original), computed
        for sec in SECTIONS:
            for x, y in zip(a[sec], b[sec]):
                if x != y:
                    print(f"MISMATCH in {sec}: {x.get('name', x)}\n  file: {x.get('expected')}\n  ref:  {y['expected']}")
        return 1
    n = sum(len(doc[s]) for s in SECTIONS)
    print(f"reference implementation agrees with all {n} vectors in {path}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
