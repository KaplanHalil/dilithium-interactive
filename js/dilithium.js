/*
 * Educational ML-DSA (Dilithium) implementation.
 *
 * Arithmetic, parameters, sampling (ExpandA, ExpandS, ExpandMask, SampleInBall),
 * Power2Round / Decompose / MakeHint / UseHint and the sign / verify logic follow
 * FIPS 204. Byte encodings of keys and signatures are SIMPLIFIED (no bit packing),
 * so outputs are NOT interoperable with real ML-DSA test vectors.
 * NOT constant time. NOT for real use.
 */
(function (root) {
  'use strict';
  const K = (typeof module !== 'undefined' && module.exports) ? require('./keccak.js') : root.Keccak;

  const Q = 8380417;
  const N = 256;
  const D = 13;
  const ROOT = 1753; // primitive 512-th root of unity mod Q
  const N_INV = 8347681; // 256^{-1} mod Q

  const PARAMS = {
    'ML-DSA-44': { name: 'ML-DSA-44', k: 4, l: 4, eta: 2, tau: 39, beta: 78, gamma1: 1 << 17, gamma2: (Q - 1) / 88, omega: 80, lambda: 128, pkBytes: 1312, skBytes: 2560, sigBytes: 2420, nistLevel: 2 },
    'ML-DSA-65': { name: 'ML-DSA-65', k: 6, l: 5, eta: 4, tau: 49, beta: 196, gamma1: 1 << 19, gamma2: (Q - 1) / 32, omega: 55, lambda: 192, pkBytes: 1952, skBytes: 4032, sigBytes: 3309, nistLevel: 3 },
    'ML-DSA-87': { name: 'ML-DSA-87', k: 8, l: 7, eta: 2, tau: 60, beta: 120, gamma1: 1 << 19, gamma2: (Q - 1) / 32, omega: 75, lambda: 256, pkBytes: 2592, skBytes: 4896, sigBytes: 4627, nistLevel: 5 }
  };

  // ---------- modular helpers ----------
  const mod = (a) => ((a % Q) + Q) % Q;
  const mulmod = (a, b) => (a * b) % Q; // a,b in [0,Q): product < 2^47, exact in doubles
  function powmod(b, e) {
    let r = 1; b = mod(b);
    while (e > 0) { if (e & 1) r = mulmod(r, b); b = mulmod(b, b); e = Math.floor(e / 2); }
    return r;
  }
  const centered = (a) => { a = mod(a); return a > (Q - 1) / 2 ? a - Q : a; };
  /** a mod± alpha, result in (-alpha/2, alpha/2] */
  function modpm(a, alpha) {
    let x = ((a % alpha) + alpha) % alpha;
    if (x > alpha / 2) x -= alpha;
    return x;
  }

  // ---------- NTT ----------
  function brv8(x) { let r = 0; for (let i = 0; i < 8; i++) { r = (r << 1) | (x & 1); x >>= 1; } return r; }
  const ZETAS = new Array(256);
  for (let k = 0; k < 256; k++) ZETAS[k] = powmod(ROOT, brv8(k));

  function ntt(a0) {
    const a = a0.slice();
    let k = 0;
    for (let len = 128; len >= 1; len >>= 1) {
      for (let start = 0; start < N; start += 2 * len) {
        const z = ZETAS[++k];
        for (let j = start; j < start + len; j++) {
          const t = mulmod(z, a[j + len]);
          a[j + len] = (a[j] - t + Q) % Q;
          a[j] = (a[j] + t) % Q;
        }
      }
    }
    return a;
  }
  function invntt(a0) {
    const a = a0.slice();
    let k = 256;
    for (let len = 1; len < N; len <<= 1) {
      for (let start = 0; start < N; start += 2 * len) {
        const z = Q - ZETAS[--k];
        for (let j = start; j < start + len; j++) {
          const t = a[j];
          a[j] = (t + a[j + len]) % Q;
          a[j + len] = mulmod(z, (t - a[j + len] + Q) % Q);
        }
      }
    }
    for (let j = 0; j < N; j++) a[j] = mulmod(N_INV, a[j]);
    return a;
  }

  // ---------- polynomial helpers (coefficients stored in [0,Q)) ----------
  const zero = () => new Array(N).fill(0);
  const padd = (a, b) => a.map((x, i) => (x + b[i]) % Q);
  const psub = (a, b) => a.map((x, i) => (x - b[i] + Q) % Q);
  const pmulPointwise = (a, b) => a.map((x, i) => mulmod(x, b[i]));
  const pmul = (a, b) => invntt(pmulPointwise(ntt(a), ntt(b)));
  const pinf = (a) => a.reduce((m, x) => Math.max(m, Math.abs(centered(x))), 0);
  const vinf = (v) => v.reduce((m, p) => Math.max(m, pinf(p)), 0);
  const vadd = (u, v) => u.map((p, i) => padd(p, v[i]));
  const vsub = (u, v) => u.map((p, i) => psub(p, v[i]));
  const vntt = (v) => v.map(ntt);
  const vinvntt = (v) => v.map(invntt);
  /** c (poly) times vector v, in normal domain */
  const scalarVec = (c, v) => { const ch = ntt(c); return v.map((p) => invntt(pmulPointwise(ch, ntt(p)))); };
  /** Ahat (NTT domain k x l) times vector vhat (NTT domain) -> NTT domain */
  function matVec(Ahat, vhat) {
    return Ahat.map((row) => {
      let acc = zero();
      row.forEach((a, j) => { acc = padd(acc, pmulPointwise(a, vhat[j])); });
      return acc;
    });
  }

  /** Schoolbook negacyclic multiplication (for teaching / testing). */
  function schoolbook(a, b, q, n) {
    q = q || Q; n = n || a.length;
    const c = new Array(n).fill(0);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const prod = (a[i] * b[j]) % q;
      if (i + j < n) c[i + j] = (c[i + j] + prod) % q;
      else c[i + j - n] = (c[i + j - n] - prod + q) % q;
    }
    return c;
  }

  // ---------- rounding ----------
  function power2Round(r) {
    const rp = mod(r);
    const r0 = modpm(rp, 1 << D);
    return [(rp - r0) / (1 << D), r0];
  }
  function decompose(r, gamma2) {
    const rp = mod(r);
    let r0 = modpm(rp, 2 * gamma2);
    let r1;
    if (rp - r0 === Q - 1) { r1 = 0; r0 = r0 - 1; } else { r1 = (rp - r0) / (2 * gamma2); }
    return [r1, r0];
  }
  const highBits = (r, g2) => decompose(r, g2)[0];
  const lowBits = (r, g2) => decompose(r, g2)[1];
  const makeHint = (z, r, g2) => (highBits(r, g2) !== highBits(r + z, g2) ? 1 : 0);
  function useHint(h, r, g2) {
    const m = (Q - 1) / (2 * g2);
    const [r1, r0] = decompose(r, g2);
    if (h === 1 && r0 > 0) return (r1 + 1) % m;
    if (h === 1 && r0 <= 0) return (r1 - 1 + m) % m;
    return r1;
  }

  // ---------- byte helpers ----------
  const concat = (...arrs) => {
    const len = arrs.reduce((s, a) => s + a.length, 0);
    const out = new Uint8Array(len); let o = 0;
    arrs.forEach((a) => { out.set(a, o); o += a.length; });
    return out;
  };
  const u8 = (...xs) => Uint8Array.from(xs);
  const utf8 = (s) => new TextEncoder().encode(s);
  const hex = (b) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  function randomBytes(n) {
    const b = new Uint8Array(n);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(b);
    else require('crypto').randomFillSync(b);
    return b;
  }

  // ---------- sampling (FIPS 204 Alg. 30-34 style) ----------
  function rejNTTPoly(seed) {
    const rd = K.shake128Reader(seed);
    const a = [];
    while (a.length < N) {
      const b = rd.read(3);
      const z = b[0] | (b[1] << 8) | ((b[2] & 0x7f) << 16);
      if (z < Q) a.push(z);
    }
    return a;
  }
  function expandA(rho, p) {
    const A = [];
    for (let r = 0; r < p.k; r++) {
      A.push([]);
      for (let s = 0; s < p.l; s++) A[r].push(rejNTTPoly(concat(rho, u8(s, r))));
    }
    return A; // NTT domain
  }
  function coeffFromHalfByte(b, eta) {
    if (eta === 2 && b < 15) return 2 - (b % 5);
    if (eta === 4 && b < 9) return 4 - b;
    return null;
  }
  function rejBoundedPoly(seed, eta) {
    const rd = K.shake256Reader(seed);
    const a = [];
    while (a.length < N) {
      const z = rd.read(1)[0];
      const z0 = coeffFromHalfByte(z & 15, eta);
      const z1 = coeffFromHalfByte(z >> 4, eta);
      if (z0 !== null) a.push(mod(z0));
      if (z1 !== null && a.length < N) a.push(mod(z1));
    }
    return a;
  }
  function expandS(rhoP, p) {
    const s1 = [], s2 = [];
    for (let r = 0; r < p.l; r++) s1.push(rejBoundedPoly(concat(rhoP, u8(r & 255, r >> 8)), p.eta));
    for (let r = 0; r < p.k; r++) s2.push(rejBoundedPoly(concat(rhoP, u8((r + p.l) & 255, (r + p.l) >> 8)), p.eta));
    return [s1, s2];
  }
  function expandMask(rhoPP, kappa, p) {
    const c = p.gamma1 === (1 << 17) ? 18 : 20;
    const y = [];
    for (let r = 0; r < p.l; r++) {
      const idx = kappa + r;
      const v = K.shake256(concat(rhoPP, u8(idx & 255, idx >> 8)), 32 * c);
      const poly = [];
      let acc = 0, bits = 0, pos = 0;
      for (let i = 0; i < N; i++) {
        while (bits < c) { acc += v[pos++] * Math.pow(2, bits); bits += 8; }
        const t = acc % (1 << c);
        acc = Math.floor(acc / (1 << c)); bits -= c;
        poly.push(mod(p.gamma1 - t));
      }
      y.push(poly);
    }
    return y;
  }
  function sampleInBall(ctilde, tau) {
    const rd = K.shake256Reader(ctilde);
    const s = rd.read(8);
    const c = zero();
    let bit = 0;
    for (let i = N - tau; i < N; i++) {
      let j = rd.read(1)[0];
      while (j > i) j = rd.read(1)[0];
      c[i] = c[j];
      const sign = (s[bit >> 3] >> (bit & 7)) & 1;
      c[j] = sign ? Q - 1 : 1;
      bit++;
    }
    return c;
  }

  // ---------- encodings (simplified) ----------
  function encodePk(rho, t1) {
    const out = [...rho];
    t1.forEach((p) => p.forEach((x) => out.push(x & 255, x >> 8)));
    return Uint8Array.from(out);
  }
  const encodeW1 = (w1) => Uint8Array.from(w1.flat());
  const formatMessage = (msg) => concat(u8(0, 0), typeof msg === 'string' ? utf8(msg) : msg); // pure ML-DSA, empty context

  // ---------- KeyGen / Sign / Verify ----------
  function keyGen(p, xi) {
    xi = xi || randomBytes(32);
    const seed = K.shake256(concat(xi, u8(p.k, p.l)), 128);
    const rho = seed.slice(0, 32), rhoP = seed.slice(32, 96), Kseed = seed.slice(96, 128);
    const Ahat = expandA(rho, p);
    const [s1, s2] = expandS(rhoP, p);
    const t = vadd(vinvntt(matVec(Ahat, vntt(s1))), s2);
    const t1 = t.map((poly) => poly.map((x) => power2Round(x)[0]));
    const t0 = t.map((poly) => poly.map((x) => mod(power2Round(x)[1])));
    const pkBytes = encodePk(rho, t1);
    const tr = K.shake256(pkBytes, 64);
    return {
      params: p,
      pk: { rho, t1, Ahat, tr },
      sk: { rho, K: Kseed, tr, s1, s2, t0, Ahat, t }
    };
  }

  /**
   * One signing attempt for mask y. Returns {ok, reason, ...}.
   */
  function signAttempt(sk, p, mu, y, kappa) {
    const w = vinvntt(matVec(sk.Ahat, vntt(y)));
    const w1 = w.map((poly) => poly.map((x) => highBits(x, p.gamma2)));
    const ctilde = K.shake256(concat(mu, encodeW1(w1)), p.lambda / 4);
    const c = sampleInBall(ctilde, p.tau);
    const cs1 = scalarVec(c, sk.s1);
    const cs2 = scalarVec(c, sk.s2);
    const z = vadd(y, cs1);
    const wcs2 = vsub(w, cs2);
    const r0 = wcs2.map((poly) => poly.map((x) => lowBits(x, p.gamma2)));
    const zNorm = vinf(z);
    const r0Norm = r0.reduce((m, poly) => poly.reduce((mm, x) => Math.max(mm, Math.abs(x)), m), 0);
    const info = { kappa, zNorm, r0Norm, ctilde, c, z, y, w, w1 };
    if (zNorm >= p.gamma1 - p.beta) return { ok: false, reason: 'z', ...info };
    if (r0Norm >= p.gamma2 - p.beta) return { ok: false, reason: 'r0', ...info };
    const ct0 = scalarVec(c, sk.t0);
    const ct0Norm = vinf(ct0);
    const target = vadd(wcs2, ct0);
    const h = ct0.map((poly, i) => poly.map((x, j) => makeHint(mod(-x), target[i][j], p.gamma2)));
    const hintCount = h.flat().reduce((s, x) => s + x, 0);
    Object.assign(info, { ct0Norm, hintCount, h });
    if (ct0Norm >= p.gamma2) return { ok: false, reason: 'ct0', ...info };
    if (hintCount > p.omega) return { ok: false, reason: 'hint', ...info };
    return { ok: true, reason: null, ...info };
  }

  function computeMu(tr, msg) { return K.shake256(concat(tr, formatMessage(msg)), 64); }

  function sign(sk, p, msg, opts) {
    opts = opts || {};
    const rnd = opts.deterministic ? new Uint8Array(32) : randomBytes(32);
    const mu = computeMu(sk.tr, msg);
    const rhoPP = K.shake256(concat(sk.K, rnd, mu), 64);
    const attempts = [];
    for (let kappa = 0; kappa < 1000 * p.l; kappa += p.l) {
      const y = expandMask(rhoPP, kappa, p);
      const res = signAttempt(sk, p, mu, y, kappa);
      attempts.push({ kappa, ok: res.ok, reason: res.reason, zNorm: res.zNorm, r0Norm: res.r0Norm, ct0Norm: res.ct0Norm, hintCount: res.hintCount });
      if (res.ok) {
        return { sig: { ctilde: res.ctilde, z: res.z, h: res.h }, attempts, mu, c: res.c, y: res.y, w1: res.w1 };
      }
    }
    throw new Error('signing failed');
  }

  function verify(pk, p, msg, sig) {
    const out = { ok: false, checks: {} };
    const hintCount = sig.h.flat().reduce((s, x) => s + x, 0);
    const zNorm = vinf(sig.z);
    out.checks.zNorm = { value: zNorm, bound: p.gamma1 - p.beta, ok: zNorm < p.gamma1 - p.beta };
    out.checks.hints = { value: hintCount, bound: p.omega, ok: hintCount <= p.omega };
    const mu = computeMu(pk.tr, msg);
    const c = sampleInBall(sig.ctilde, p.tau);
    const Az = vinvntt(matVec(pk.Ahat, vntt(sig.z)));
    const t1d = pk.t1.map((poly) => poly.map((x) => mod(x * (1 << D))));
    const wApprox = vsub(Az, scalarVec(c, t1d));
    const w1p = wApprox.map((poly, i) => poly.map((x, j) => useHint(sig.h[i][j], x, p.gamma2)));
    const ctilde2 = K.shake256(concat(mu, encodeW1(w1p)), p.lambda / 4);
    const hashOk = hex(ctilde2) === hex(sig.ctilde);
    out.checks.hash = { value: hex(ctilde2), expected: hex(sig.ctilde), ok: hashOk };
    out.w1p = w1p;
    out.ok = out.checks.zNorm.ok && out.checks.hints.ok && hashOk;
    return out;
  }

  /**
   * Fault / nonce-reuse simulation: sign two different messages with the SAME mask y
   * (as happens when a fault hits the deterministic derivation, or the RNG repeats).
   * Returns two valid signatures.
   */
  function signPairSameY(sk, p, msg1, msg2) {
    const mu1 = computeMu(sk.tr, msg1), mu2 = computeMu(sk.tr, msg2);
    const rhoPP = randomBytes(64);
    for (let kappa = 0; kappa < 2000 * p.l; kappa += p.l) {
      const y = expandMask(rhoPP, kappa, p);
      const a = signAttempt(sk, p, mu1, y, kappa);
      if (!a.ok) continue;
      const b = signAttempt(sk, p, mu2, y, kappa);
      if (!b.ok) continue;
      return { sig1: { ctilde: a.ctilde, z: a.z, h: a.h }, sig2: { ctilde: b.ctilde, z: b.z, h: b.h }, tries: kappa / p.l + 1 };
    }
    throw new Error('no pair found');
  }

  /** Attacker side: recover s1 from two signatures that share y.  z1 - z2 = (c1 - c2) s1. */
  function recoverS1(p, sig1, sig2) {
    const c1 = sampleInBall(sig1.ctilde, p.tau), c2 = sampleInBall(sig2.ctilde, p.tau);
    const dcHat = ntt(psub(c1, c2));
    if (dcHat.some((x) => x === 0)) return { ok: false, reason: 'c1 - c2 not invertible' };
    const inv = dcHat.map((x) => powmod(x, Q - 2));
    const s1 = sig1.z.map((z1, i) => invntt(pmulPointwise(ntt(psub(z1, sig2.z[i])), inv)));
    return { ok: true, s1 };
  }

  const Dilithium = {
    Q, N, D, ROOT, PARAMS, ZETAS,
    mod, mulmod, powmod, centered, modpm,
    ntt, invntt, pmul, schoolbook, padd, psub, pinf, vinf,
    power2Round, decompose, highBits, lowBits, makeHint, useHint,
    expandA, expandS, expandMask, sampleInBall,
    keyGen, sign, verify, signAttempt, computeMu, signPairSameY, recoverS1,
    hex, utf8, randomBytes
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Dilithium;
  else root.Dilithium = Dilithium;
})(typeof window !== 'undefined' ? window : globalThis);
