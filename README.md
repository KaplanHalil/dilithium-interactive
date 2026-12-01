# Dilithium Interactive

An interactive, browser-based explanation of **CRYSTALS-Dilithium / ML-DSA (FIPS 204)** —
how it works, why it is secure, and how it is attacked.

**Live site:** https://kaplanhalil.github.io/dilithium-interactive/ (English) · https://kaplanhalil.github.io/dilithium-interactive/tr.html (Türkçe)

The page has an English / Türkçe switch at the top of the side menu; the choice is remembered.
`index.html` is the English page and `tr.html` the Turkish one (same structure and element ids). Widget output strings in
`js/widgets.js` use `L(en, tr)` and follow the page's `lang` attribute.

## What's inside

| Section | Interactive widget |
|---|---|
| The ring R_q = Z_q[X]/(X^256+1) | negacyclic multiplication playground |
| MLWE & MSIS | 2-D lattice: Babai decoding with a good vs. bad basis |
| Fiat–Shamir with aborts | rejection sampling histogram (watch the leak disappear) |
| Key generation | Power2Round / Decompose on a single coefficient |
| Verification & hints | MakeHint / UseHint on a number line |
| Glossary | hover/tap any dotted term for a plain-language definition |
| Live demo | real-size ML-DSA-44/65/87 KeyGen → Sign → Verify, with rejected attempts and tampering |
| NTT | schoolbook vs NTT cost and an in-browser benchmark |
| Attacks | Core-SVP cost vs. BKZ block size; nonce-reuse / fault attack that recovers s₁ |

## Implementation notes

`js/dilithium.js` re-implements the FIPS 204 arithmetic with the real parameters
(q = 8380417, n = 256, SHAKE128/256, ExpandA/S/Mask, SampleInBall, NTT, Power2Round,
Decompose, MakeHint/UseHint). Key and signature **byte encodings are simplified**, so outputs
do not match official test vectors. It is not constant-time and is **for education only**.

`js/keccak.js` is a small BigInt-based Keccak/SHAKE implementation.

No build step: open `index.html` directly or serve the folder (`python3 -m http.server`).

## Tests

```sh
node test/test.js
```

Checks SHAKE against OpenSSL, NTT multiplication against schoolbook, rounding/hint identities,
sign/verify round-trips for all three parameter sets, tampering rejection, and the nonce-reuse attack.
