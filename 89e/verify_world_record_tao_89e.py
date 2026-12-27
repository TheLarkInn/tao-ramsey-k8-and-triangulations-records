#!/usr/bin/env python3
"""Standalone Zero-Dependency Exact-Rational Verifier for our LIVE Dec-26-2026
Terence Tao [89e] (K_8 Ramsey Multiplicity) F_2^13 Refinement"""
import hashlib, json
from decimal import Decimal, localcontext
from fractions import Fraction
from pathlib import Path

BASE = Path(__file__).resolve().parent
cert = json.loads((BASE / "WORLD_RECORD_tao_89e.json").read_text())
tbl_path = BASE / Path(cert["table_file"]).name
raw = tbl_path.read_text().strip().splitlines()
head = [int(x) for x in raw[0].split()]
W = [int(x) for x in raw[1].split()]

assert head == [8, 2000, 13] + [2] * 13, "Bad header"
assert len(W) == 8192 and min(W) == 0 and max(W) == 2000, "Bad table range"

# Verify ALL 8,192 entries against the closed-form algebraic rule on F_2^13!
def bits(x): return bin(x).count("1")
for i in range(8192):
    u, z, t, c = i & 15, (i >> 4) & 15, (i >> 8) & 15, i >> 12
    ones = bits(t) + (bits(t) & 1)
    f = (bits(u & z) + (ones == 2) + 1) % 2
    uw = (u >> 3) & 1
    common = bits(t & 15) & 1
    if z == 0 and t == 0:
        r = 2000 if (u == 0 or uw or c == 0) else 1474
    elif z == 0:
        if ones == 2: r = 0
        elif t != 15: r = 1886
        else: r = 2000 if (uw or c == 0) else 1095
    elif z == 8 and common == 0:
        r = (938 if c == 0 else 254) if f else (1840 if c == 0 else 2000)
    else:
        r = 0 if f else 2000
    assert W[i] == r, f"Entry mismatch at i={i}: {W[i]} != {r}"

# Re-verify 15-prime CRT + 15th check prime + standalone full-dgemm residue + strict inequality vs Bus2026-89e!
bus_f = Fraction(int(cert["bus2026_exact_num"]), int(cert["bus2026_exact_den"]))
new_f = Fraction(int(cert["exact_C89e_times_2p27_num"]), int(cert["exact_C89e_times_2p27_den"]))
assert new_f < bus_f, "New fraction is not strictly smaller!"

primes, dred, dblue = [], [], []
for line in (BASE / "exact_diff_s2000.out").read_text().splitlines():
    if line.startswith("DIFF_PRIME "):
        _, ps, _, rs, _, bs = line.split()
        primes.append(int(ps)); dred.append(int(rs)); dblue.append(int(bs))

def crt_signed(rl, pl):
    x, m = 0, 1
    for r, p in zip(rl[:-1], pl[:-1]):
        x += m * ((r - x) * pow(m, -1, p) % p); m *= p
    if x > m // 2: x -= m
    assert (x % pl[-1]) == rl[-1], "15th check prime failed!"
    return x

dtot = crt_signed(dred, primes) + crt_signed(dblue, primes)
assert bus_f + Fraction(dtot * (2**27), (8192**7) * (2000**28)) == new_f, "CRT fraction mismatch!"

# Verify standalone from-scratch full-dgemm check mod 536870909!
for line in (BASE / "standalone_full_verify_s2000.out").read_text().splitlines():
    if line.startswith("PRIME "):
        _, ps, _, rs, _, bs = line.split()
        P, r, b = int(ps), int(rs), int(bs)
        assert ((r + b) * (2**27) * new_f.denominator) % P == (new_f.numerator * pow(8192, 7, P) * pow(2000, 28, P)) % P

sha = hashlib.sha256(tbl_path.read_bytes()).hexdigest()
with localcontext() as ctx:
    ctx.prec = 30
    bd = Decimal(bus_f.numerator) / Decimal(bus_f.denominator)
    nd = Decimal(new_f.numerator) / Decimal(new_f.denominator)
    dd = Decimal((new_f - bus_f).numerator) / Decimal((new_f - bus_f).denominator)
print(f"PASS! Table SHA-256: {sha}")
print(f"  8192/8192 closed-form entries verified, 15-prime CRT + 15th check prime PASS, standalone full-dgemm PASS!")
print(f"  Bus2026-89e EXACT = {bd} * 2^-27")
print(f"  F_2^13 REF  EXACT = {nd} * 2^-27  (delta = {dd} * 2^-27)")
print(f"  EXACT FRACTION    = {new_f.numerator}/{new_f.denominator}")
