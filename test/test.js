// Run with: node test/test.js
const assert = require('assert');
const nodeCrypto = require('crypto');
const K = require('../js/keccak.js');
const D = require('../js/dilithium.js');

// 1. SHAKE against Node's OpenSSL implementation
for (const len of [0, 1, 135, 136, 137, 167, 168, 169, 500]) {
  const msg = nodeCrypto.randomBytes(len);
  for (const [name, fn] of [['shake128', K.shake128], ['shake256', K.shake256]]) {
    const ref = nodeCrypto.createHash(name, { outputLength: 400 }).update(msg).digest('hex');
    assert.strictEqual(D.hex(fn(new Uint8Array(msg), 400)), ref, `${name} len=${len}`);
  }
}
console.log('SHAKE128/256 match OpenSSL');

// 2. NTT multiplication == schoolbook negacyclic multiplication
for (let t = 0; t < 5; t++) {
  const a = Array.from({ length: 256 }, () => Math.floor(Math.random() * D.Q));
  const b = Array.from({ length: 256 }, () => Math.floor(Math.random() * D.Q));
  assert.deepStrictEqual(D.pmul(a, b), D.schoolbook(a, b));
  assert.deepStrictEqual(D.invntt(D.ntt(a)), a);
}
console.log('NTT multiplication == schoolbook');

// 3. Rounding identities
const g2s = [(D.Q - 1) / 88, (D.Q - 1) / 32];
for (let t = 0; t < 20000; t++) {
  const r = Math.floor(Math.random() * D.Q);
  const [a1, a0] = D.power2Round(r);
  assert.strictEqual(D.mod(a1 * 8192 + a0), r);
  for (const g2 of g2s) {
    const [r1, r0] = D.decompose(r, g2);
    assert.strictEqual(D.mod(r1 * 2 * g2 + r0), r);
    const z = Math.floor(Math.random() * (2 * g2 + 1)) - g2;
    const h = D.makeHint(D.mod(z), r, g2);
    assert.strictEqual(D.useHint(h, r, g2), D.highBits(r + z, g2));
  }
}
console.log('Power2Round / Decompose / Hint identities hold');

// 4. Sign / verify round trips for all parameter sets
for (const name of Object.keys(D.PARAMS)) {
  const p = D.PARAMS[name];
  let attempts = 0;
  const rounds = name === 'ML-DSA-44' ? 10 : 3;
  const t0 = Date.now();
  for (let i = 0; i < rounds; i++) {
    const { pk, sk } = D.keyGen(p);
    const msg = 'hello ' + i;
    const s = D.sign(sk, p, msg, { deterministic: i % 2 === 0 });
    attempts += s.attempts.length;
    assert.ok(D.verify(pk, p, msg, s.sig).ok, 'valid sig must verify');
    assert.ok(!D.verify(pk, p, msg + '!', s.sig).ok, 'wrong message must fail');
    const z2 = s.sig.z.map((q) => q.slice()); z2[0][0] = (z2[0][0] + 1) % D.Q;
    assert.ok(!D.verify(pk, p, msg, { ...s.sig, z: z2 }).ok, 'tampered z must fail');
  }
  console.log(`${name}: ${rounds} round trips OK, avg attempts ${(attempts / rounds).toFixed(2)}, ${((Date.now() - t0) / rounds).toFixed(0)} ms/round`);
}

// 5. Nonce-reuse attack recovers s1
{
  const p = D.PARAMS['ML-DSA-44'];
  const { pk, sk } = D.keyGen(p);
  const pair = D.signPairSameY(sk, p, 'msg A', 'msg B');
  assert.ok(D.verify(pk, p, 'msg A', pair.sig1).ok && D.verify(pk, p, 'msg B', pair.sig2).ok);
  const rec = D.recoverS1(p, pair.sig1, pair.sig2);
  assert.ok(rec.ok);
  assert.deepStrictEqual(rec.s1, sk.s1);
  console.log(`Nonce-reuse attack recovered s1 (pair found after ${pair.tries} tries)`);
}
console.log('ALL TESTS PASSED');
