/*
 * Minimal Keccak-f[1600] / SHAKE128 / SHAKE256 (FIPS 202) in plain JavaScript.
 * Uses BigInt lanes for clarity rather than speed. Works in the browser
 * (window.Keccak) and in Node (module.exports).
 */
(function (root) {
  'use strict';
  const MASK = (1n << 64n) - 1n;
  const RC = [
    '0x0000000000000001', '0x0000000000008082', '0x800000000000808a', '0x8000000080008000',
    '0x000000000000808b', '0x0000000080000001', '0x8000000080008081', '0x8000000000008009',
    '0x000000000000008a', '0x0000000000000088', '0x0000000080008009', '0x000000008000000a',
    '0x000000008000808b', '0x800000000000008b', '0x8000000000008089', '0x8000000000008003',
    '0x8000000000008002', '0x8000000000000080', '0x000000000000800a', '0x800000008000000a',
    '0x8000000080008081', '0x8000000000008080', '0x0000000080000001', '0x8000000080008008'
  ].map(BigInt);
  const ROTC = [1, 3, 6, 10, 15, 21, 28, 36, 45, 55, 2, 14, 27, 41, 56, 8, 25, 43, 62, 18, 39, 61, 20, 44].map(BigInt);
  const PILN = [10, 7, 11, 17, 18, 3, 5, 16, 8, 21, 24, 4, 15, 23, 19, 13, 12, 2, 20, 14, 22, 9, 6, 1];

  function rotl(x, n) {
    return ((x << n) | (x >> (64n - n))) & MASK;
  }

  function keccakF(s) {
    const bc = new Array(5);
    for (let r = 0; r < 24; r++) {
      // theta
      for (let i = 0; i < 5; i++) bc[i] = s[i] ^ s[i + 5] ^ s[i + 10] ^ s[i + 15] ^ s[i + 20];
      for (let i = 0; i < 5; i++) {
        const t = bc[(i + 4) % 5] ^ rotl(bc[(i + 1) % 5], 1n);
        for (let j = 0; j < 25; j += 5) s[j + i] ^= t;
      }
      // rho + pi
      let t = s[1];
      for (let i = 0; i < 24; i++) {
        const j = PILN[i];
        const tmp = s[j];
        s[j] = rotl(t, ROTC[i]);
        t = tmp;
      }
      // chi
      for (let j = 0; j < 25; j += 5) {
        for (let i = 0; i < 5; i++) bc[i] = s[j + i];
        for (let i = 0; i < 5; i++) s[j + i] ^= (bc[(i + 1) % 5] ^ MASK) & bc[(i + 2) % 5];
      }
      // iota
      s[0] ^= RC[r];
    }
  }

  /** Returns an XOF reader {read(n) -> Uint8Array} for SHAKE with given rate (bytes). */
  function xof(rate, input) {
    const s = new Array(25).fill(0n);
    const len = input.length;
    const blocks = Math.floor(len / rate) + 1;
    const padded = new Uint8Array(blocks * rate);
    padded.set(input);
    padded[len] ^= 0x1f;
    padded[padded.length - 1] ^= 0x80;
    for (let b = 0; b < blocks; b++) {
      for (let i = 0; i < rate / 8; i++) {
        let lane = 0n;
        for (let k = 7; k >= 0; k--) lane = (lane << 8n) | BigInt(padded[b * rate + 8 * i + k]);
        s[i] ^= lane;
      }
      keccakF(s);
    }
    const buf = new Uint8Array(rate);
    let pos = rate;
    let first = true;
    function refill() {
      if (!first) keccakF(s);
      first = false;
      for (let i = 0; i < rate / 8; i++) {
        let lane = s[i];
        for (let k = 0; k < 8; k++) {
          buf[8 * i + k] = Number(lane & 0xffn);
          lane >>= 8n;
        }
      }
      pos = 0;
    }
    return {
      read(n) {
        const out = new Uint8Array(n);
        for (let i = 0; i < n; i++) {
          if (pos === rate) refill();
          out[i] = buf[pos++];
        }
        return out;
      }
    };
  }

  const Keccak = {
    shake128Reader: (input) => xof(168, input),
    shake256Reader: (input) => xof(136, input),
    shake128: (input, n) => xof(168, input).read(n),
    shake256: (input, n) => xof(136, input).read(n)
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Keccak;
  else root.Keccak = Keccak;
})(typeof window !== 'undefined' ? window : globalThis);
