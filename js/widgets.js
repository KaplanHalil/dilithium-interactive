/* Interactive widgets for the Dilithium explainer. Depends on window.Dilithium. */
(function () {
  'use strict';
  const D = window.Dilithium;
  const $ = (id) => document.getElementById(id);
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const fmt = (x) => x.toLocaleString('en-US');
  const redrawers = [];
  const TR = document.documentElement.lang === 'tr';
  const L = (en, tr) => (TR ? tr : en);

  /** Prepare a HiDPI canvas; logical size = original width/height attributes. */
  function ctx2d(cv) {
    if (!cv._W) { cv._W = cv.width; cv._H = cv.height; cv.style.aspectRatio = cv._W + ' / ' + cv._H; }
    const dpr = window.devicePixelRatio || 1;
    cv.width = cv._W * dpr; cv.height = cv._H * dpr;
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, cv._W, cv._H);
    c.font = '13px ' + (css('--sans') || 'sans-serif');
    return [c, cv._W, cv._H];
  }
  function line(c, x1, y1, x2, y2, color, w, dash) {
    c.save(); c.strokeStyle = color; c.lineWidth = w || 1; if (dash) c.setLineDash(dash);
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.restore();
  }
  function dot(c, x, y, r, color) { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI); c.fill(); }
  function arrow(c, x1, y1, x2, y2, color, w) {
    line(c, x1, y1, x2, y2, color, w || 2);
    const a = Math.atan2(y2 - y1, x2 - x1), s = 8;
    c.fillStyle = color; c.beginPath(); c.moveTo(x2, y2);
    c.lineTo(x2 - s * Math.cos(a - 0.4), y2 - s * Math.sin(a - 0.4));
    c.lineTo(x2 - s * Math.cos(a + 0.4), y2 - s * Math.sin(a + 0.4)); c.closePath(); c.fill();
  }
  function text(c, s, x, y, color, align, bold) {
    c.fillStyle = color || css('--text'); c.textAlign = align || 'left';
    c.font = (bold ? '600 ' : '') + '13px ' + (css('--sans') || 'sans-serif');
    c.fillText(s, x, y);
  }
  const randInt = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
  const cen = D.centered;

  // ================= 2. Ring multiplication =================
  function initRing() {
    const nSel = $('ring-n'), qIn = $('ring-q'), aIn = $('ring-a'), bIn = $('ring-b');
    const parse = (s, n, q) => {
      const v = s.trim().split(/[\s,]+/).filter(Boolean).map((x) => parseInt(x, 10) || 0);
      while (v.length < n) v.push(0);
      return v.slice(0, n).map((x) => ((x % q) + q) % q);
    };
    const polyStr = (v) => {
      const terms = v.map((x, i) => (x === 0 ? null : (i === 0 ? `${x}` : `${x === 1 ? '' : x}X${i === 1 ? '' : '^' + i}`))).filter(Boolean);
      return terms.length ? terms.join(' + ') : '0';
    };
    let step = -1; // -1 = show everything; otherwise index of the current term in step-through mode
    function render() {
      const n = +nSel.value, q = Math.max(3, +qIn.value || 17);
      const a = parse(aIn.value, n, q), b = parse(bIn.value, n, q);
      const g = $('ring-grid');
      g.style.gridTemplateColumns = `repeat(${n + 1}, minmax(52px, 1fr))`;
      let html = '<div class="hdr">a·b</div>';
      for (let j = 0; j < n; j++) html += `<div class="hdr">b${j}=${b[j]}</div>`;
      for (let i = 0; i < n; i++) {
        html += `<div class="hdr">a${i}=${a[i]}</div>`;
        for (let j = 0; j < n; j++) {
          const p = a[i] * b[j], k = i + j, idx = i * n + j;
          const st = step < 0 ? '' : idx === step ? ' cur' : idx > step ? ' pending' : '';
          if (k < n) html += `<div class="nowrap${st}" title="a${i}b${j} X^${k}">+${p}·X${k}</div>`;
          else html += `<div class="wrap${st}" title="a${i}b${j} X^${k} = −a${i}b${j} X^${k - n}">−${p}·X${k - n}</div>`;
        }
      }
      g.innerHTML = html;
      const raw = new Array(2 * n - 1).fill(0);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) raw[i + j] += a[i] * b[j];
      const c = D.schoolbook(a, b, q, n);
      $('ring-out').textContent =
        `a(X)        = ${polyStr(a)}\n` +
        `b(X)        = ${polyStr(b)}\n` +
        L(`a·b in Z[X] = ${polyStr(raw)}\n`, `a·b, Z[X]’te = ${polyStr(raw)}\n`) +
        L(`use X^${n} = −1  →  a·b mod (X^${n}+1, ${q}) = ${polyStr(c)}`, `X^${n} = −1 kullan  →  a·b mod (X^${n}+1, ${q}) = ${polyStr(c)}`);
      const log = $('ring-log');
      if (step < 0) { log.style.display = 'none'; return; }
      log.style.display = '';
      const i = Math.floor(step / n), j = step % n, k = i + j, p = a[i] * b[j];
      const acc = new Array(n).fill(0);
      for (let t = 0; t <= step; t++) {
        const ii = Math.floor(t / n), jj = t % n, kk = ii + jj, pp = a[ii] * b[jj];
        if (kk < n) acc[kk] += pp; else acc[kk - n] -= pp;
      }
      let msg = L(`Term ${step + 1} of ${n * n}:  a${i}·b${j} = ${a[i]}·${b[j]} = ${p},  and X^${i}·X^${j} = X^${k}\n`, `Terim ${step + 1} / ${n * n}:  a${i}·b${j} = ${a[i]}·${b[j]} = ${p},  ve X^${i}·X^${j} = X^${k}\n`);
      if (k < n) msg += L(`  X^${k} is a valid position (${k} < n = ${n})  →  ADD ${p} to coefficient ${k}.\n`, `  X^${k} geçerli bir konum (${k} < n = ${n})  →  ${p} değerini ${k}. katsayıya EKLE.\n`);
      else msg += L(`  X^${k} is too high (${k} ≥ n = ${n}).  X^${k} = X^${n}·X^${k - n} = (−1)·X^${k - n}\n  →  wrap to position ${k - n} and SUBTRACT ${p}.\n`, `  X^${k} çok yüksek (${k} ≥ n = ${n}).  X^${k} = X^${n}·X^${k - n} = (−1)·X^${k - n}\n  →  ${k - n}. konuma sar ve ${p} değerini ÇIKAR.\n`);
      msg += L(`Running total (before mod ${q}): [${acc.join(', ')}]\n`, `Ara toplam (mod ${q} öncesi): [${acc.join(', ')}]\n`);
      msg += L(`Running total (mod ${q}):        [${acc.map((x) => ((x % q) + q) % q).join(', ')}]`, `Ara toplam (mod ${q}):         [${acc.map((x) => ((x % q) + q) % q).join(', ')}]`);
      if (step === n * n - 1) msg += L('\nDone. This matches the final result below.', '\nBitti. Aşağıdaki nihai sonuçla aynı.');
      log.textContent = msg;
      $('ring-next').disabled = step >= n * n - 1;
    }
    [nSel, qIn, aIn, bIn].forEach((el) => el.addEventListener('input', () => { if (step >= 0) step = 0; render(); }));
    $('ring-rand').addEventListener('click', () => {
      const n = +nSel.value, q = +qIn.value || 17;
      aIn.value = Array.from({ length: n }, () => randInt(0, q - 1)).join(' ');
      bIn.value = Array.from({ length: n }, () => randInt(-1, 1)).map((x) => (x + q) % q).join(' ');
      if (step >= 0) step = 0;
      render();
    });
    $('ring-step').addEventListener('click', () => { step = 0; $('ring-next').disabled = false; $('ring-all').disabled = false; render(); });
    $('ring-next').addEventListener('click', () => { step++; render(); });
    $('ring-all').addEventListener('click', () => { step = -1; $('ring-next').disabled = true; $('ring-all').disabled = true; render(); });
    render();
  }

  // ================= 2b. Multiplication by X =================
  function initRotate() {
    const start = [1, 2, 3, 4];
    let v = start.slice(), power = 0;
    const sup = (k) => String(k).split('').map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('');
    const pos = ['1', 'X', 'X²', 'X³'];
    const str = (w) => w.map((x, i) => `${x < 0 ? '−' : '+'} ${Math.abs(x)}${i ? pos[i] : ''}`).join(' ').replace(/^\+ /, '').replace(/^− /, '−');
    function render(flashIdx) {
      $('rot-boxes').innerHTML = v.map((x, i) => `<div class="rot-box${x < 0 ? ' neg' : ''}${i === flashIdx ? ' flash' : ''}"><div class="v">${x}</div><div class="pos">${pos[i]}</div></div>`).join('');
      $('rot-power').textContent = L(`currently showing a(X)·X${power ? sup(power) : '⁰'}`, `şu an gösterilen: a(X)·X${power ? sup(power) : '⁰'}`);
      let note = `${'a(X)'.padEnd(10)} = ${str(start)}\n${('a(X)·X' + sup(power)).padEnd(10)} = ${str(v)}`;
      if (power > 0 && flashIdx === 0) note += L(`\nThe coefficient at X³ moved to X⁴ = −1, so it re-appeared at position 1 with its sign flipped.`, `\nX³’teki katsayı X⁴ = −1 konumuna geçti; bu yüzden 1 konumunda işareti ters dönmüş olarak yeniden belirdi.`);
      if (power % 8 === 4) note += L(`\n${power} presses: X⁴ = −1, so every coefficient is negated.`, `\n${power} basış: X⁴ = −1, yani her katsayının işareti değişti.`);
      if (power > 0 && power % 8 === 0) note += L(`\n${power} presses: X⁸ = (X⁴)² = 1, so we are back to the start. The "clock" has 2n = 8 positions.`, `\n${power} basış: X⁸ = (X⁴)² = 1, başa döndük. Bu "saatin" 2n = 8 konumu var.`);
      $('rot-out').textContent = note;
    }
    $('rot-x').addEventListener('click', () => { v = [-v[3], v[0], v[1], v[2]]; power++; render(0); });
    $('rot-reset').addEventListener('click', () => { v = start.slice(); power = 0; render(); });
    render();
  }

  // ================= 3. Lattice decoding =================
  function initLattice() {
    const cv = $('lat-canvas');
    let st = null;
    function newInstance() {
      const th = Math.random() * Math.PI;
      const L1 = randInt(46, 58), L2 = randInt(46, 58), skew = (Math.random() - 0.5) * 0.3;
      const good = [[L1 * Math.cos(th), L1 * Math.sin(th)], [L2 * Math.cos(th + Math.PI / 2 + skew), L2 * Math.sin(th + Math.PI / 2 + skew)]];
      // bad basis: unimodular transform U (det 1) with large entries, so both vectors are long and nearly parallel
      let U, bad;
      const gl = Math.min(L1, L2);
      do {
        U = [[1, 0], [0, 1]];
        for (let s = 0; s < 5; s++) {
          const k = [-2, -1, 1, 2][randInt(0, 3)];
          U = s % 2 === 0 ? [[U[0][0] + k * U[1][0], U[0][1] + k * U[1][1]], U[1]] : [U[0], [U[1][0] + k * U[0][0], U[1][1] + k * U[0][1]]];
        }
        bad = [0, 1].map((r) => [U[r][0] * good[0][0] + U[r][1] * good[1][0], U[r][0] * good[0][1] + U[r][1] * good[1][1]]);
      } while (Math.min(Math.hypot(...bad[0]), Math.hypot(...bad[1])) < 2.2 * gl || Math.max(Math.hypot(...bad[0]), Math.hypot(...bad[1])) > 6 * gl);
      const vi = randInt(-1, 1), vj = randInt(-1, 1);
      const v = [vi * good[0][0] + vj * good[1][0], vi * good[0][1] + vj * good[1][1]];
      const ang = Math.random() * 2 * Math.PI, rad = 0.75 + 0.25 * Math.random();
      st = { good, bad, U, v, eDir: [Math.cos(ang) * rad, Math.sin(ang) * rad] };
    }
    function babai(B, t) {
      const det = B[0][0] * B[1][1] - B[0][1] * B[1][0];
      // solve t = x*B0 + y*B1
      const x = (t[0] * B[1][1] - t[1] * B[1][0]) / det;
      const y = (B[0][0] * t[1] - B[0][1] * t[0]) / det;
      const rx = Math.round(x), ry = Math.round(y);
      return { p: [rx * B[0][0] + ry * B[1][0], rx * B[0][1] + ry * B[1][1]], coords: [x, y] };
    }
    function draw() {
      const [c, W, H] = ctx2d(cv);
      const ox = W / 2, oy = H / 2;
      const P = (p) => [ox + p[0], oy - p[1]];
      const { good, bad, v } = st;
      const minLen = Math.min(Math.hypot(...good[0]), Math.hypot(...good[1]));
      const noise = (+$('lat-noise').value / 100) * 0.62 * minLen;
      const e = [st.eDir[0] * noise, st.eDir[1] * noise];
      const t = [v[0] + e[0], v[1] + e[1]];
      const useGood = $('lat-basis').value === 'good';
      const B = useGood ? good : bad;
      const res = babai(B, t);
      // lattice points
      const muted = css('--muted');
      for (let i = -20; i <= 20; i++) for (let j = -20; j <= 20; j++) {
        const p = [i * good[0][0] + j * good[1][0], i * good[0][1] + j * good[1][1]];
        const [x, y] = P(p);
        if (x > -5 && x < W + 5 && y > -5 && y < H + 5) dot(c, x, y, 2.6, muted);
      }
      // rounding cell around v for chosen basis
      const cell = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([a, b]) => P([v[0] + a * B[0][0] + b * B[1][0], v[1] + a * B[0][1] + b * B[1][1]]));
      c.fillStyle = useGood ? 'rgba(26,138,74,0.14)' : 'rgba(178,107,0,0.14)';
      c.strokeStyle = useGood ? css('--good') : css('--warn');
      c.beginPath(); cell.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); c.stroke();
      // basis vectors from v
      const [vx, vy] = P(v);
      const accent = css('--accent');
      B.forEach((b, i) => { const [bx, by] = P([v[0] + b[0], v[1] + b[1]]); arrow(c, vx, vy, bx, by, accent, 2); text(c, 'b' + (i + 1), bx + 6, by - 4, accent, 'left', true); });
      // points
      dot(c, vx, vy, 6, css('--text'));
      text(c, L('v (secret)', 'v (gizli)'), vx - 10, vy + 20, css('--text'), 'right', true);
      const [tx, ty] = P(t);
      dot(c, tx, ty, 5, css('--bad'));
      text(c, 't = v + e', tx + 8, ty - 8, css('--bad'), 'left', true);
      const [rx, ry] = P(res.p);
      const ok = Math.hypot(res.p[0] - v[0], res.p[1] - v[1]) < 1e-6;
      c.strokeStyle = ok ? css('--good') : css('--bad'); c.lineWidth = 2.5;
      c.beginPath(); c.arc(rx, ry, 11, 0, 2 * Math.PI); c.stroke();
      text(c, L('Babai output', 'Babai sonucu'), rx + 14, ry + 22, ok ? css('--good') : css('--bad'), 'left', true);
      const lens = B.map((b) => Math.hypot(...b).toFixed(0));
      const cosang = Math.abs((B[0][0] * B[1][0] + B[0][1] * B[1][1]) / (Math.hypot(...B[0]) * Math.hypot(...B[1])));
      $('lat-out').textContent =
        `${L('basis', 'baz')}: ${useGood ? L('GOOD (short, near-orthogonal)', 'İYİ (kısa, neredeyse dik)') : L('BAD (same lattice, U = [[', 'KÖTÜ (aynı kafes, U = [[') + st.U[0] + '],[' + st.U[1] + ']], det U = 1)'}\n` +
        `|b1| = ${lens[0]}, |b2| = ${lens[1]}, |cos angle| = ${cosang.toFixed(3)}\n` +
        `${L('coordinates of t in this basis', 't’nin bu bazdaki koordinatları')}: (${res.coords[0].toFixed(2)}, ${res.coords[1].toFixed(2)})  →  ${L('rounded', 'yuvarlandı')}\n` +
        `|e| = ${Math.hypot(...e).toFixed(1)}   ${L('result', 'sonuç')}: ${ok ? L('✔ recovered v', '✔ v bulundu') : L('✘ wrong lattice point — t lies outside the rounding cell', '✘ yanlış kafes noktası — t yuvarlama hücresinin dışında')}`;
    }
    $('lat-new').addEventListener('click', () => { newInstance(); draw(); });
    $('lat-basis').addEventListener('change', draw);
    $('lat-noise').addEventListener('input', draw);
    newInstance(); draw();
    redrawers.push(draw);
  }

  // ================= 4. Rejection sampling =================
  function initReject() {
    const gIn = $('rej-gamma'), bIn = $('rej-beta'), dIn = $('rej-delta'), on = $('rej-on');
    let samples = null;
    function exactDist(gamma, beta, shift, rej) {
      const m = new Map();
      for (let y = -gamma; y <= gamma; y++) { const z = y + shift; if (!rej || Math.abs(z) <= gamma - beta) m.set(z, (m.get(z) || 0) + 1); }
      let tot = 0; m.forEach((x) => (tot += x)); m.forEach((x, k) => m.set(k, x / tot));
      return [m, tot / (2 * gamma + 1)];
    }
    function sample() {
      const gamma = +gIn.value, beta = +bIn.value, delta = +dIn.value, rej = on.checked;
      const N = 20000, A = new Map(), Bm = new Map();
      let accA = 0, accB = 0;
      for (let i = 0; i < N; i++) {
        const y1 = randInt(-gamma, gamma), y2 = randInt(-gamma, gamma);
        const z1 = y1 + delta, z2 = y2 - delta;
        if (!rej || Math.abs(z1) <= gamma - beta) { A.set(z1, (A.get(z1) || 0) + 1); accA++; }
        if (!rej || Math.abs(z2) <= gamma - beta) { Bm.set(z2, (Bm.get(z2) || 0) + 1); accB++; }
      }
      samples = { A, B: Bm, accA, accB, N, gamma, beta, delta, rej };
    }
    function draw() {
      const gamma = +gIn.value, beta = +bIn.value, delta = +dIn.value, rej = on.checked;
      $('rej-gamma-v').textContent = gamma; $('rej-beta-v').textContent = beta; $('rej-delta-v').textContent = delta;
      if (!samples || samples.gamma !== gamma || samples.beta !== beta || samples.delta !== delta || samples.rej !== rej) sample();
      const [c, W, H] = ctx2d(cv);
      const lo = -gamma - 25, hi = gamma + 25, pad = 30;
      const bw = (W - 2 * pad) / (hi - lo + 1);
      const X = (z) => pad + (z - lo) * bw;
      let maxC = 1;
      samples.A.forEach((v) => (maxC = Math.max(maxC, v))); samples.B.forEach((v) => (maxC = Math.max(maxC, v)));
      const base = H - 34, top = 14;
      const Y = (cnt) => base - (cnt / maxC) * (base - top);
      const ca = css('--c-a'), cb = css('--c-b');
      c.globalAlpha = 0.45;
      samples.A.forEach((cnt, z) => { c.fillStyle = ca; c.fillRect(X(z), Y(cnt), bw * 0.9, base - Y(cnt)); });
      c.globalAlpha = 1;
      // secret B drawn as a step outline so both distributions stay visible
      const zsB = [...samples.B.keys()].sort((a, b) => a - b);
      c.strokeStyle = cb; c.lineWidth = 2.2; c.beginPath();
      zsB.forEach((z, i) => {
        const y = Y(samples.B.get(z));
        if (i === 0 || zsB[i - 1] !== z - 1) { c.moveTo(X(z), base); c.lineTo(X(z), y); } else c.lineTo(X(z), y);
        c.lineTo(X(z + 1), y);
        if (i === zsB.length - 1 || zsB[i + 1] !== z + 1) c.lineTo(X(z + 1), base);
      });
      c.stroke();
      line(c, pad, base, W - pad, base, css('--border'), 1);
      const muted = css('--muted');
      [-(gamma - beta), gamma - beta + 1].forEach((z) => line(c, X(z), top - 6, X(z), base + 4, muted, 1.5, [5, 4]));
      [lo + 5, -gamma, 0, gamma, hi - 5].forEach((z) => { text(c, String(z), X(z) + bw / 2, base + 18, muted, 'center'); });
      text(c, 'z', W - pad, base + 18, muted, 'right');
      const [dA, pA] = exactDist(gamma, beta, delta, rej), [dB] = exactDist(gamma, beta, -delta, rej);
      let tv = 0; const keys = new Set([...dA.keys(), ...dB.keys()]);
      keys.forEach((k) => (tv += Math.abs((dA.get(k) || 0) - (dB.get(k) || 0))));
      tv /= 2;
      let msg = `${L('acceptance rate (exact)', 'kabul oranı (kesin)')}: ${(pA * 100).toFixed(1)}%   [${L('theory', 'teori')} (2(γ−β)+1)/(2γ+1) = ${(((2 * (gamma - beta) + 1) / (2 * gamma + 1)) * 100).toFixed(1)}%]\n`;
      msg += `${L("statistical distance between the two secrets' z-distributions (exact)", 'iki sırrın z-dağılımları arasındaki istatistiksel uzaklık (kesin)')}: ${tv.toFixed(4)}\n`;
      if (!rej) msg += L('→ Without rejection the two secrets are clearly distinguishable: z leaks the shift c·s₁.', '→ Rejection olmadan iki sır açıkça ayırt edilebiliyor: z, c·s₁ kaymasını sızdırıyor.');
      else if (delta > beta) msg += L('⚠ δ > β: the shift exceeds the bound the scheme was designed for, so the window is no longer fully covered and the leak returns. This is why β = τ·η must bound ‖c·s₁‖∞.', '⚠ δ > β: kayma, şemanın tasarlandığı sınırı aşıyor; pencere artık tamamen örtülmüyor ve sızıntı geri geliyor. β = τ·η’nın ‖c·s₁‖∞’u sınırlaması bu yüzden şart.');
      else msg += L('✔ With rejection and δ ≤ β, both outputs are exactly uniform on [−(γ−β), γ−β]: z is independent of the secret.', '✔ Rejection açıkken ve δ ≤ β iken iki çıktı da [−(γ−β), γ−β] üzerinde tam düzgün dağılımlı: z sırdan bağımsız.');
      $('rej-out').textContent = msg;
    }
    const cv = $('rej-canvas');
    [gIn, bIn, dIn, on].forEach((el) => el.addEventListener('input', draw));
    $('rej-run').addEventListener('click', () => { sample(); draw(); });
    draw();
    redrawers.push(draw);
  }

  // ================= 5. Rounding =================
  function drawBuckets(c, W, y, center, width, alphaLabel, marks, title) {
    // shows 3 buckets around 'center' (a bucket center), each of size width
    const pad = 30, span = 3 * width, lo = center - span / 2;
    const X = (v) => pad + ((v - lo) / span) * (W - 2 * pad);
    const muted = css('--muted');
    text(c, title, pad, y - 30, css('--text'), 'left', true);
    line(c, pad, y, W - pad, y, css('--border'), 2);
    for (let b = -1; b <= 1; b++) {
      const cc = center + b * width;
      line(c, X(cc - width / 2), y - 12, X(cc - width / 2), y + 12, muted, 1, [3, 3]);
      dot(c, X(cc), y, 3.5, muted);
      text(c, alphaLabel(b), X(cc), y + 26, muted, 'center');
    }
    line(c, X(center + 1.5 * width), y - 12, X(center + 1.5 * width), y + 12, muted, 1, [3, 3]);
    marks.forEach((m) => {
      const x = Math.max(pad, Math.min(W - pad, X(m.v)));
      dot(c, x, y, 6, m.color);
      if (m.label) text(c, m.label, x, y - 12, m.color, 'center', true);
      if (m.from !== undefined) arrow(c, X(m.from), y + 0.1, x, y + 0.1, m.color, 2);
    });
    return X;
  }
  function initRounding() {
    const rIn = $('rnd-r'), rn = $('rnd-rn'), g2Sel = $('rnd-g2'), cv = $('rnd-canvas');
    function draw() {
      const r = Math.max(0, Math.min(D.Q - 1, +rIn.value | 0)), g2 = +g2Sel.value;
      const [t1, t0] = D.power2Round(r);
      const [r1, r0] = D.decompose(r, g2);
      const [c, W] = ctx2d(cv);
      const acc = css('--accent'), orange = css('--c-b');
      drawBuckets(c, W, 55, t1 * 8192, 8192, (b) => `${t1 + b}·2¹³`, [{ v: r, color: acc, label: 'r', from: t1 * 8192 }], 'Power2Round (d = 13): r = r₁·2¹³ + r₀');
      const centerD = (r1 === 0 && r0 < 0 && r > D.Q / 2) ? D.Q - 1 : r1 * 2 * g2;
      drawBuckets(c, W, 135, centerD, 2 * g2, (b) => `${r1 + b}·2γ₂`, [{ v: r, color: orange, label: 'r', from: centerD }], 'Decompose (α = 2γ₂): r = r₁·2γ₂ + r₀');
      const m = (D.Q - 1) / (2 * g2);
      $('rnd-out').textContent =
        `r = ${fmt(r)}\n` +
        `Power2Round:  r₁ = ${t1}  (${L('fits in 10 bits', '10 bite sığar')}),  r₀ = ${t0}  ∈ (−4096, 4096]      ${L('check', 'kontrol')}: ${t1}·8192 + (${t0}) = ${fmt(t1 * 8192 + t0)}\n` +
        `Decompose:    r₁ = HighBits = ${r1}  ∈ {0,…,${m - 1}},  r₀ = LowBits = ${fmt(r0)}  ∈ [−γ₂, γ₂]` +
        (r - D.modpm(r, 2 * g2) === D.Q - 1 ? L(`\n  special case: r − r₀ = q − 1, so r₁ is set to 0 and r₀ decreased by 1 (keeps r₁ in range because 2γ₂ divides q−1)`, `\n  özel durum: r − r₀ = q − 1, bu yüzden r₁ = 0 yapılır ve r₀ bir azaltılır (2γ₂, q−1’i böldüğü için r₁ aralıkta kalır)`) : '');
    }
    rIn.addEventListener('input', () => { rn.value = rIn.value; draw(); });
    rn.addEventListener('input', () => { rIn.value = rn.value; draw(); });
    g2Sel.addEventListener('change', draw);
    draw();
    redrawers.push(draw);
  }

  // ================= 7. Hints =================
  function initHint() {
    const rIn = $('hint-r'), zIn = $('hint-z'), cv = $('hint-canvas');
    const g2 = (D.Q - 1) / 88;
    function draw() {
      const r = +rIn.value, z = +zIn.value;
      const hr = D.highBits(r, g2), hrz = D.highBits(r + z, g2);
      const h = D.makeHint(D.mod(z), r, g2);
      const uh = D.useHint(h, r, g2);
      const [c, W] = ctx2d(cv);
      drawBuckets(c, W, 70, hr * 2 * g2, 2 * g2, (b) => `${L('bucket', 'kova')} ${(hr + b + 44) % 44}`, [
        { v: r, color: css('--accent'), label: L('r (verifier knows)', 'r (doğrulayıcı bilir)') },
        { v: r + z, color: css('--c-b'), label: 'r + z', from: r }
      ], L('Buckets of width 2γ₂ = 190464 (ML-DSA-44)', '2γ₂ = 190464 genişliğinde kovalar (ML-DSA-44)'));
      $('hint-out').innerHTML =
        `HighBits(r) = ${hr}      HighBits(r + z) = ${hrz}      LowBits(r) = ${fmt(D.lowBits(r, g2))}\n` +
        `MakeHint(z, r) = <b>${h}</b>   (${h ? L('z pushed r into a neighbouring bucket', 'z, r’yi komşu kovaya itti') : L('same bucket, no hint needed', 'aynı kova, hint gerekmez')})\n` +
        `UseHint(${h}, r) = ${uh}   → ${uh === hrz ? '<span class="ok">' + L('matches HighBits(r + z) ✔', 'HighBits(r + z) ile eşleşiyor ✔') + '</span>' : '<span class="fail">' + L('mismatch', 'uyuşmazlık') + '</span>'}`;
    }
    rIn.addEventListener('input', draw); zIn.addEventListener('input', draw);
    $('hint-edge').addEventListener('click', () => {
      const b = randInt(1, 40);
      rIn.value = b * 2 * g2 + g2 - randInt(500, 20000);
      zIn.value = randInt(25000, 90000) * (Math.random() < 0.5 ? 1 : 1);
      draw();
    });
    draw();
    redrawers.push(draw);
  }

  // ================= 8. Live demo =================
  function initLive() {
    const S = { p: null, keys: null, signed: null, sig: null, msg: null };
    const btn = (id) => $(id);
    const tamperIds = ['live-verify', 'live-tamper-msg', 'live-tamper-z', 'live-tamper-h', 'live-tamper-big', 'live-reset'];
    const cloneSig = (s) => ({ ctilde: s.ctilde.slice(), z: s.z.map((p) => p.slice()), h: s.h.map((p) => p.slice()) });
    const coeffs = (poly, k) => poly.slice(0, k).map(cen).join(', ');

    btn('live-keygen').addEventListener('click', () => {
      const p = D.PARAMS[$('live-params').value];
      const t0 = performance.now();
      const keys = D.keyGen(p);
      const dt = performance.now() - t0;
      Object.assign(S, { p, keys, signed: null, sig: null });
      $('live-keys').textContent =
        `${p.name}: k = ${p.k}, ℓ = ${p.l}, η = ${p.eta}, τ = ${p.tau}, γ₁ = 2^${Math.log2(p.gamma1)}, γ₂ = ${p.gamma2}   (${L('keygen', 'anahtar üretimi')} ${dt.toFixed(1)} ms)\n` +
        `${L('ρ (seed of A)  ', 'ρ (A’nın tohumu)')} = ${D.hex(keys.pk.rho)}\n` +
        `A               = ${p.k}×${p.l} ${L('polynomials', 'polinom')} = ${p.k * 256}×${p.l * 256} ${L('integer matrix, regenerated from ρ', 'tam sayı matrisi, ρ’dan yeniden üretilir')}\n` +
        `s₁[0] ${L('first 16', 'ilk 16  ')}  = [${coeffs(keys.sk.s1[0], 16)}]   (‖s₁‖∞ = ${D.vinf(keys.sk.s1)} ≤ η)\n` +
        `s₂[0] ${L('first 16', 'ilk 16  ')}  = [${coeffs(keys.sk.s2[0], 16)}]\n` +
        `t[0]  ${L('first 6 ', 'ilk 6   ')}  = [${keys.sk.t[0].slice(0, 6).join(', ')}]   (${L('looks uniform mod q', 'mod q’da düzgün görünür')})\n` +
        `t₁[0] ${L('first 6 ', 'ilk 6   ')}  = [${keys.pk.t1[0].slice(0, 6).join(', ')}]   (${L('10-bit high parts, published', '10 bitlik yüksek kısımlar, yayımlanır')})\n` +
        `t₀[0] ${L('first 6 ', 'ilk 6   ')}  = [${keys.sk.t0[0].slice(0, 6).map(cen).join(', ')}]   (${L('13-bit low parts, kept secret for size', '13 bitlik düşük kısımlar, boyut için gizli tutulur')})\n` +
        `${L('official sizes', 'resmi boyutlar')}: pk ${p.pkBytes} B, sk ${p.skBytes} B, ${L('signature', 'imza')} ${p.sigBytes} B`;
      btn('live-sign').disabled = false;
      tamperIds.forEach((id) => (btn(id).disabled = true));
      $('live-attempts').querySelector('tbody').innerHTML = '';
      $('live-sig').innerHTML = '';
      $('live-verify-out').textContent = '—';
    });

    btn('live-sign').addEventListener('click', () => {
      const { p, keys } = S;
      const msg = $('live-msg').value;
      const t0 = performance.now();
      const res = D.sign(keys.sk, p, msg, { deterministic: $('live-det').checked });
      const dt = performance.now() - t0;
      S.signed = res; S.msg = msg; S.sig = cloneSig(res.sig);
      const b1 = p.gamma1 - p.beta, b2 = p.gamma2 - p.beta;
      const why = { z: `‖z‖∞ ≥ γ₁−β = ${fmt(b1)}`, r0: `‖r₀‖∞ ≥ γ₂−β = ${fmt(b2)}`, ct0: `‖ct₀‖∞ ≥ γ₂`, hint: `#h > ω = ${p.omega}` };
      const cell = (v, bound) => (v === undefined ? '<td class="num">—</td>' : `<td class="num ${bound !== undefined && v >= bound ? 'fail' : ''}">${fmt(v)}</td>`);
      $('live-attempts').querySelector('tbody').innerHTML = res.attempts.map((a, i) =>
        `<tr><td>${i + 1}</td><td>${a.kappa}</td>${cell(a.zNorm, b1)}${a.reason === 'z' ? '<td class="num">—</td>' : cell(a.r0Norm, b2)}${cell(a.ct0Norm, p.gamma2)}` +
        `<td class="num ${a.hintCount > p.omega ? 'fail' : ''}">${a.hintCount === undefined ? '—' : a.hintCount}</td>` +
        `<td>${a.ok ? '<span class="badge ok">' + L('accepted', 'kabul') + '</span>' : '<span class="badge fail">' + L('rejected', 'reddedildi') + ': ' + why[a.reason] + '</span>'}</td></tr>`).join('');
      const cgrid = res.c.map((x) => `<span class="${x === 1 ? 'p' : x === D.Q - 1 ? 'm' : ''}"></span>`).join('');
      $('live-sig').innerHTML =
        `<p style="font-size:.9rem">${L('Signed in', 'İmzalama süresi')} ${dt.toFixed(1)} ms, <b>${res.attempts.length}</b> ${L('attempt(s) (expected ≈ ', 'deneme (beklenen ≈ ')}${{ 'ML-DSA-44': '4.25', 'ML-DSA-65': '5.1', 'ML-DSA-87': '3.85' }[p.name]}).</p>` +
        `<dl class="kv"><dt>c̃</dt><dd>${D.hex(res.sig.ctilde)}</dd>` +
        `<dt>z[0] ${L('first 10', 'ilk 10')}</dt><dd>[${coeffs(res.sig.z[0], 10)}]  ‖z‖∞ = ${fmt(D.vinf(res.sig.z))} &lt; ${fmt(b1)}</dd>` +
        `<dt>${L('hint ones', 'hint birleri')}</dt><dd>${res.sig.h.flat().reduce((s, x) => s + x, 0)} / ${256 * p.k} (≤ ω = ${p.omega})</dd></dl>` +
        `<p style="font-size:.9rem;margin-bottom:4px">Challenge $c$ = SampleInBall(c̃): ${L(`${p.tau} non-zero coefficients out of 256`, `256 katsayıdan ${p.tau} tanesi sıfırdan farklı`)}</p>` +
        `<div class="cgrid">${cgrid}</div><div class="legend"><span><i style="background:var(--c-a)"></i>+1</span><span><i style="background:var(--c-b)"></i>−1</span><span><i style="background:var(--surface-2);border:1px solid var(--border)"></i>0</span></div>`;
      if (window.renderMathInElement) window.renderMathInElement($('live-sig'), katexOpts);
      tamperIds.forEach((id) => (btn(id).disabled = false));
      $('live-verify-out').textContent = L('Signature ready. Click Verify.', 'İmza hazır. Doğrula’ya tıkla.');
    });

    function doVerify(note) {
      const { p, keys } = S;
      const msg = $('live-msg').value;
      const t0 = performance.now();
      const v = D.verify(keys.pk, p, msg, S.sig);
      const dt = performance.now() - t0;
      const mark = (ok) => (ok ? '<span class="ok">✔</span>' : '<span class="fail">✘</span>');
      $('live-verify-out').innerHTML =
        (note ? `<b>${note}</b>\n` : '') +
        `${L('message', 'mesaj')}: "${msg.replace(/[<&]/g, (ch) => (ch === '<' ? '&lt;' : '&amp;'))}"\n` +
        `${mark(v.checks.zNorm.ok)} ‖z‖∞ = ${fmt(v.checks.zNorm.value)} &lt; γ₁−β = ${fmt(v.checks.zNorm.bound)}\n` +
        `${mark(v.checks.hints.ok)} #h = ${v.checks.hints.value} ≤ ω = ${v.checks.hints.bound}\n` +
        `${mark(v.checks.hash.ok)} H(μ ‖ w₁') = ${v.checks.hash.value}\n      c̃       = ${v.checks.hash.expected}\n` +
        `\n${L('Result', 'Sonuç')}: ${v.ok ? '<span class="badge ok">' + L('VALID', 'GEÇERLİ') + '</span>' : '<span class="badge fail">' + L('INVALID', 'GEÇERSİZ') + '</span>'}   (${dt.toFixed(1)} ms)`;
    }
    btn('live-verify').addEventListener('click', () => doVerify());
    btn('live-tamper-msg').addEventListener('click', () => {
      const m = $('live-msg').value;
      $('live-msg').value = m.length ? (m[0] === m[0].toUpperCase() ? m[0].toLowerCase() : m[0].toUpperCase()) + m.slice(1) : 'x';
      doVerify(L('Changed the case of the first character of the message.', 'Mesajın ilk harfinin büyük/küçük hâli değiştirildi.'));
    });
    btn('live-tamper-z').addEventListener('click', () => {
      const i = randInt(0, S.p.l - 1), j = randInt(0, 255);
      S.sig.z[i][j] = (S.sig.z[i][j] + 1) % D.Q;
      doVerify(L(`Added 1 to z[${i}][${j}] (z is still short, but A·z changes).`, `z[${i}][${j}] değerine 1 eklendi (z hâlâ kısa ama A·z değişiyor).`));
    });
    btn('live-tamper-h').addEventListener('click', () => {
      const i = randInt(0, S.p.k - 1), j = randInt(0, 255);
      S.sig.h[i][j] ^= 1;
      doVerify(L(`Flipped hint bit h[${i}][${j}].`, `h[${i}][${j}] hint biti ters çevrildi.`));
    });
    btn('live-tamper-big').addEventListener('click', () => {
      S.sig.z[0][0] = D.mod(S.p.gamma1);
      doVerify(L('Set z[0][0] = γ₁ (too large: a forger with a long z could easily satisfy the linear equation).', 'z[0][0] = γ₁ yapıldı (çok büyük: uzun z’ye izin verilseydi sahteci doğrusal denklemi kolayca sağlardı).'));
    });
    btn('live-reset').addEventListener('click', () => {
      S.sig = cloneSig(S.signed.sig); $('live-msg').value = S.msg; doVerify(L('Restored the original signature and message.', 'Orijinal imza ve mesaj geri yüklendi.'));
    });
  }

  // ================= 9. NTT =================
  function initNTT() {
    const lIn = $('ntt-logn'), cv = $('ntt-canvas');
    function draw() {
      const logn = +lIn.value, n = 1 << logn;
      $('ntt-n').textContent = n;
      const school = n * n, nttCost = 3 * (n / 2) * logn + n;
      const [c, W, H] = ctx2d(cv);
      const pad = 150, maxLog = 24;
      const bar = (y, val, color, label) => {
        const w = (Math.log2(val) / maxLog) * (W - pad - 90);
        c.fillStyle = color; c.fillRect(pad, y, w, 34);
        text(c, label, pad - 10, y + 22, css('--text'), 'right', true);
        text(c, fmt(val) + L(' mults', ' çarpma'), pad + w + 8, y + 22, css('--muted'));
      };
      bar(40, school, css('--c-b'), L('Schoolbook n²', 'Okul yöntemi n²'));
      bar(100, nttCost, css('--c-a'), L('3 NTT + pointwise', '3 NTT + noktasal'));
      text(c, L('log scale', 'log ölçek'), W - 20, H - 14, css('--muted'), 'right');
      $('ntt-out').textContent = L(`n = ${n}: schoolbook ${fmt(school)} vs NTT-based ${fmt(nttCost)} multiplications → ${(school / nttCost).toFixed(1)}× fewer`, `n = ${n}: okul yöntemi ${fmt(school)}, NTT tabanlı ${fmt(nttCost)} çarpma → ${(school / nttCost).toFixed(1)}× daha az`) +
        (n === 256 ? L('\nIn Dilithium, A is already in NTT form and s₁, t₀, s₂ are transformed once, so the real saving per product is even larger.', '\nDilithium’de A zaten NTT biçiminde, s₁, t₀, s₂ ise bir kez dönüştürülüyor; bu yüzden çarpım başına gerçek kazanç daha da büyük.') : '');
    }
    lIn.addEventListener('input', draw);
    $('ntt-bench').addEventListener('click', () => {
      const a = Array.from({ length: 256 }, () => randInt(0, D.Q - 1)), b = Array.from({ length: 256 }, () => randInt(0, D.Q - 1));
      const R = 100;
      let t0 = performance.now(); let r1; for (let i = 0; i < R; i++) r1 = D.schoolbook(a, b); const ts = (performance.now() - t0) / R;
      t0 = performance.now(); let r2; for (let i = 0; i < R; i++) r2 = D.pmul(a, b); const tn = (performance.now() - t0) / R;
      const same = r1.every((x, i) => x === r2[i]);
      $('ntt-out').textContent = L(`Benchmark (n = 256, q = 8380417, ${R} runs, plain JavaScript):\n`, `Ölçüm (n = 256, q = 8380417, ${R} tekrar, saf JavaScript):\n`) +
        L(`schoolbook: ${(ts * 1000).toFixed(0)} µs/mult\nNTT       : ${(tn * 1000).toFixed(0)} µs/mult  (${(ts / tn).toFixed(1)}× faster)\n`, `okul yöntemi: ${(ts * 1000).toFixed(0)} µs/çarpma\nNTT         : ${(tn * 1000).toFixed(0)} µs/çarpma  (${(ts / tn).toFixed(1)}× daha hızlı)\n`) +
        `${L('results identical', 'sonuçlar aynı')}: ${same ? '✔' : '✘'}`;
    });
    draw();
    redrawers.push(draw);
  }

  // ================= 11. Core-SVP cost =================
  function initCost() {
    const bIn = $('cost-b'), cv = $('cost-canvas');
    const sets = [['ML-DSA-44', 423], ['ML-DSA-65', 624], ['ML-DSA-87', 863]];
    function draw() {
      const b = +bIn.value;
      $('cost-bv').textContent = b;
      const [c, W, H] = ctx2d(cv);
      const PL = 50, R = 20, T = 16, B = 34;
      const X = (v) => PL + ((v - 100) / 900) * (W - PL - R);
      const Y = (v) => H - B - (v / 300) * (H - T - B);
      const muted = css('--muted');
      for (let y = 0; y <= 300; y += 50) { line(c, PL, Y(y), W - R, Y(y), css('--border'), 1); text(c, '2^' + y, PL - 6, Y(y) + 4, muted, 'right'); }
      for (let x = 100; x <= 1000; x += 100) text(c, String(x), X(x), H - B + 18, muted, 'center');
      text(c, L('BKZ block size b', 'BKZ blok boyutu b'), W - R, H - 4, muted, 'right');
      [[0.292, css('--c-a'), L('classical 2^{0.292b}', 'klasik 2^{0.292b}')], [0.265, css('--c-b'), L('quantum 2^{0.265b}', 'kuantum 2^{0.265b}')], [0.2075, css('--muted'), L('sieve memory 2^{0.2075b}', 'elek belleği 2^{0.2075b}')]].forEach(([k, col, lab], idx) => {
        line(c, X(100), Y(100 * k), X(1000), Y(1000 * k), col, 2.5, idx === 2 ? [6, 4] : null);
        text(c, lab, X(1000) - 4, Y(1000 * k) - 8 + idx * 0, col, 'right', true);
      });
      sets.forEach(([nm, bb]) => { line(c, X(bb), T, X(bb), H - B, muted, 1, [3, 3]); text(c, nm, X(bb) + 4, T + 12, muted, 'left'); });
      line(c, X(b), T, X(b), H - B, css('--text'), 1.5);
      dot(c, X(b), Y(0.292 * b), 5, css('--c-a')); dot(c, X(b), Y(0.265 * b), 5, css('--c-b'));
      const near = sets.reduce((a, s) => (Math.abs(s[1] - b) < Math.abs(a[1] - b) ? s : a));
      $('cost-out').textContent =
        L(`b = ${b}:  classical ≈ 2^${(0.292 * b).toFixed(1)},  quantum ≈ 2^${(0.265 * b).toFixed(1)},  sieve memory ≈ 2^${(0.2075 * b).toFixed(1)} vectors\n`, `b = ${b}:  klasik ≈ 2^${(0.292 * b).toFixed(1)},  kuantum ≈ 2^${(0.265 * b).toFixed(1)},  elek belleği ≈ 2^${(0.2075 * b).toFixed(1)} vektör\n`) +
        L(`closest parameter set: ${near[0]} (b ≈ ${near[1]} → 2^${(0.292 * near[1]).toFixed(0)} classical / 2^${(0.265 * near[1]).toFixed(0)} quantum Core-SVP)\n`, `en yakın parametre seti: ${near[0]} (b ≈ ${near[1]} → 2^${(0.292 * near[1]).toFixed(0)} klasik / 2^${(0.265 * near[1]).toFixed(0)} kuantum Core-SVP)\n`) +
        L('Core-SVP counts a single SVP call and ignores the many calls BKZ makes — a deliberately conservative lower bound.', 'Core-SVP tek bir SVP çağrısını sayar, BKZ’nin yaptığı çok sayıda çağrıyı yok sayar — bilerek muhafazakâr tutulmuş bir alt sınır.');
    }
    bIn.addEventListener('input', draw);
    draw();
    redrawers.push(draw);
  }

  // ================= 11. Fault attack =================
  function initFault() {
    $('fault-run').addEventListener('click', () => {
      const p = D.PARAMS['ML-DSA-44'];
      const m1 = $('fault-m1').value, m2 = $('fault-m2').value;
      if (m1 === m2) { $('fault-out').textContent = L('Use two different messages.', 'İki farklı mesaj kullan.'); return; }
      const { pk, sk } = D.keyGen(p);
      const pair = D.signPairSameY(sk, p, m1, m2);
      const v1 = D.verify(pk, p, m1, pair.sig1).ok, v2 = D.verify(pk, p, m2, pair.sig2).ok;
      const t0 = performance.now();
      const rec = D.recoverS1(p, pair.sig1, pair.sig2);
      const dt = performance.now() - t0;
      if (!rec.ok) { $('fault-out').textContent = L('c₁ − c₂ happened to be non-invertible; run again.', 'c₁ − c₂ tersinir çıkmadı; tekrar çalıştır.'); return; }
      let match = 0, total = 0;
      rec.s1.forEach((poly, i) => poly.forEach((x, j) => { total++; if (x === sk.s1[i][j]) match++; }));
      const show = (poly) => poly.slice(0, 16).map(cen).join(', ');
      const okSpan = (b) => (b ? '<span class="ok">' + L('valid ✔', 'geçerli ✔') + '</span>' : '<span class="fail">' + L('invalid', 'geçersiz') + '</span>');
      $('fault-out').innerHTML =
        L(`1. Faulty signer outputs σ₁ on "${m1.replace(/</g, '&lt;')}" → ${okSpan(v1)}\n`, `1. Hatalı imzalayıcı "${m1.replace(/</g, '&lt;')}" için σ₁ üretir → ${okSpan(v1)}\n`) +
        L(`   and σ₂ on "${m2.replace(/</g, '&lt;')}" → ${okSpan(v2)}   (same y, found after ${pair.tries} mask(s))\n`, `   ve "${m2.replace(/</g, '&lt;')}" için σ₂ üretir → ${okSpan(v2)}   (aynı y; ${pair.tries} maske denendi)\n`) +
        L(`2. Attacker recomputes c₁ = SampleInBall(c̃₁), c₂ = SampleInBall(c̃₂)\n`, `2. Saldırgan c₁ = SampleInBall(c̃₁), c₂ = SampleInBall(c̃₂) değerlerini hesaplar\n`) +
        `      c̃₁ = ${D.hex(pair.sig1.ctilde).slice(0, 32)}…\n      c̃₂ = ${D.hex(pair.sig2.ctilde).slice(0, 32)}…\n` +
        `3. z₁ − z₂ = (c₁ − c₂)·s₁  ⇒  s₁ = NTT⁻¹( NTT(z₁ − z₂) ∘ NTT(c₁ − c₂)⁻¹ )   [${dt.toFixed(1)} ms]\n\n` +
        L(`   recovered s₁[0][0..15] = [${show(rec.s1[0])}]\n`, `   bulunan s₁[0][0..15] = [${show(rec.s1[0])}]\n`) +
        L(`   true      s₁[0][0..15] = [${show(sk.s1[0])}]\n\n`, `   gerçek  s₁[0][0..15] = [${show(sk.s1[0])}]\n\n`) +
        L(`<b>${match} / ${total} coefficients of s₁ recovered correctly.</b> `, `<b>s₁’in ${match} / ${total} katsayısı doğru bulundu.</b> `) +
        (match === total ? '<span class="fail">' + L('Secret key compromised.', 'Gizli anahtar ele geçirildi.') + '</span>' : '');
    });
  }


  // ================= glossary tooltips =================
  function initGlossary() {
    const defs = new Map();
    document.querySelectorAll('dl.glossary dt').forEach((dt) => defs.set(dt.id.replace(/^g-/, ''), { term: dt.textContent, def: dt.nextElementSibling.textContent }));
    const tip = document.createElement('div');
    tip.id = 'term-tip'; tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
    let pinned = null;
    function show(el) {
      const d = defs.get(el.dataset.term);
      if (!d) return;
      tip.innerHTML = '';
      const b = document.createElement('b'); b.textContent = d.term; tip.appendChild(b);
      tip.appendChild(document.createTextNode(d.def));
      tip.classList.add('show');
      const r = el.getBoundingClientRect();
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = r.left + window.scrollX + r.width / 2 - tw / 2;
      left = Math.max(window.scrollX + 12, Math.min(left, window.scrollX + document.documentElement.clientWidth - tw - 12));
      let top = r.top + window.scrollY - th - 8;
      if (r.top - th - 8 < 0) top = r.bottom + window.scrollY + 8;
      tip.style.left = left + 'px'; tip.style.top = top + 'px';
    }
    const hide = () => { tip.classList.remove('show'); tip.style.left = '0px'; tip.style.top = '0px'; pinned = null; };
    document.querySelectorAll('.term[data-term]').forEach((el) => {
      if (!defs.has(el.dataset.term)) return;
      el.tabIndex = 0;
      el.addEventListener('mouseenter', () => show(el));
      el.addEventListener('mouseleave', () => { if (pinned !== el) hide(); });
      el.addEventListener('focus', () => show(el));
      el.addEventListener('blur', hide);
      el.addEventListener('click', (e) => { e.stopPropagation(); if (pinned === el) { hide(); } else { pinned = el; show(el); } });
    });
    document.addEventListener('click', hide);
    window.addEventListener('resize', hide);
  }

  // ================= global =================
  const katexOpts = {
    delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
    throwOnError: false
  };
  function initTheme() {
    $('themeBtn').addEventListener('click', () => {
      const root = document.documentElement;
      const cur = root.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      root.dataset.theme = cur === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('dil-theme', root.dataset.theme); } catch (e) { /* ignore */ }
      redrawers.forEach((f) => f());
    });
    try { const t = localStorage.getItem('dil-theme'); if (t) document.documentElement.dataset.theme = t; } catch (e) { /* ignore */ }
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => redrawers.forEach((f) => f()));
  }
  function initLang() {
    document.querySelectorAll('.lang-switch a[data-lang]').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      try { localStorage.setItem('dil-lang', a.dataset.lang); } catch (err) { /* ignore */ }
      location.href = a.getAttribute('href') + location.hash;
    }));
  }
  function initToc() {
    const links = [...document.querySelectorAll('nav.toc a')];
    const map = new Map(links.map((a) => [a.getAttribute('href').slice(1), a]));
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { links.forEach((l) => l.classList.remove('active')); const a = map.get(e.target.id); if (a) a.classList.add('active'); }
      });
    }, { rootMargin: '-20% 0px -70% 0px' });
    document.querySelectorAll('main section').forEach((s) => obs.observe(s));
  }

  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    if (window.renderMathInElement) window.renderMathInElement(document.body, katexOpts);
    initRing(); initRotate(); initLattice(); initReject(); initRounding(); initHint(); initLive(); initNTT(); initCost(); initFault(); initToc(); initGlossary(); initLang();
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => redrawers.forEach((f) => f()), 150); });
  });
})();
