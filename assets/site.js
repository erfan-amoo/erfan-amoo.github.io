(() => {
  'use strict';

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Footer year */
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* Highlight the current section in the top navigation */
  const navLinks = Array.from(document.querySelectorAll('.top nav a[href^="#"]'));
  const linkById = new Map(navLinks.map((a) => [a.getAttribute('href').slice(1), a]));
  if ('IntersectionObserver' in window && navLinks.length) {
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        navLinks.forEach((a) => a.removeAttribute('aria-current'));
        const link = linkById.get(entry.target.id);
        if (link) link.setAttribute('aria-current', 'true');
      });
    }, { rootMargin: '-30% 0px -60% 0px' });
    ['top', ...linkById.keys()].forEach((id) => {
      const el = document.getElementById(id);
      if (el) spy.observe(el);
    });
  }

  /* Figure 1: Bayesian optimization on an illustrative objective */
  const host = document.getElementById('plot');
  if (!host) return;

  const statusEl = document.getElementById('status');
  const outN = document.getElementById('out-n');
  const outBest = document.getElementById('out-best');
  const outMax = document.getElementById('out-max');
  const btnNext = document.getElementById('btn-next');
  const btnReset = document.getElementById('btn-reset');

  // The hidden objective: a global peak, a lower local peak, and a little ripple.
  const objective = (x) =>
    Math.exp(-(((x - 0.73) / 0.105) ** 2)) +
    0.5 * Math.exp(-(((x - 0.27) / 0.13) ** 2)) +
    0.08 * Math.sin(17 * x);

  const GRID = 160;
  const grid = Float64Array.from({ length: GRID }, (_, i) => i / (GRID - 1));
  const truth = Array.from(grid, objective);
  const trueMax = Math.max(...truth);

  // Model settings (Gaussian process with a squared-exponential kernel).
  const LENGTH = 0.085;
  const SIGNAL_VAR = 0.2;
  const NOISE_SD = 0.03;
  const PRIOR_MEAN = 0.3;
  const BETA = 2; // how strongly the next point favours uncertain regions
  const MAX_POINTS = 40;
  const START_POINTS = [0.1, 0.5];

  const Y_MIN = -0.35;
  const Y_MAX = 1.3;

  const kernel = (a, b) => SIGNAL_VAR * Math.exp(-((a - b) ** 2) / (2 * LENGTH * LENGTH));

  function mulberry32(seed) {
    let a = seed;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  let rng = mulberry32(11);
  const gaussian = () => Math.sqrt(-2 * Math.log(rng() + 1e-12)) * Math.cos(2 * Math.PI * rng());

  let xs = [];
  let ys = [];
  let model = null;
  let nextIndex = 0;

  function fit() {
    const n = xs.length;
    const mu = new Float64Array(GRID);
    const sd = new Float64Array(GRID);
    if (!n) {
      mu.fill(PRIOR_MEAN);
      sd.fill(Math.sqrt(SIGNAL_VAR));
      return { mu, sd, acq: mu.map((m, g) => m + BETA * sd[g]) };
    }

    // Cholesky factor of K + noise
    const L = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let s = kernel(xs[i], xs[j]) + (i === j ? NOISE_SD * NOISE_SD + 1e-8 : 0);
        for (let p = 0; p < j; p++) s -= L[i][p] * L[j][p];
        L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-12)) : s / L[j][j];
      }
    }

    // alpha = K^-1 (y - prior mean)
    const z = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let s = ys[i] - PRIOR_MEAN;
      for (let p = 0; p < i; p++) s -= L[i][p] * z[p];
      z[i] = s / L[i][i];
    }
    const alpha = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = z[i];
      for (let p = i + 1; p < n; p++) s -= L[p][i] * alpha[p];
      alpha[i] = s / L[i][i];
    }

    const ks = new Float64Array(n);
    const v = new Float64Array(n);
    const acq = new Float64Array(GRID);
    for (let g = 0; g < GRID; g++) {
      let m = PRIOR_MEAN;
      for (let i = 0; i < n; i++) {
        ks[i] = kernel(grid[g], xs[i]);
        m += ks[i] * alpha[i];
      }
      for (let i = 0; i < n; i++) {
        let s = ks[i];
        for (let p = 0; p < i; p++) s -= L[i][p] * v[p];
        v[i] = s / L[i][i];
      }
      let variance = SIGNAL_VAR;
      for (let i = 0; i < n; i++) variance -= v[i] * v[i];
      mu[g] = m;
      sd[g] = Math.sqrt(Math.max(variance, 1e-9));
      acq[g] = m + BETA * sd[g];
    }
    return { mu, sd, acq };
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  let geometry = null;

  function render() {
    const width = Math.max(host.clientWidth, 280);
    const height = Math.round(clamp(width * 0.44, 300, 440));
    const padL = 6;
    const padR = 6;
    const padT = 26;
    const padB = 26;
    const inner = height - padT - padB;
    const mainH = Math.round(inner * 0.7);
    const acqTop = padT + mainH + 36;
    const acqH = height - padB - acqTop;
    geometry = { width, padL, padR };

    const X = (x) => padL + x * (width - padL - padR);
    const Y = (v) => padT + (1 - (clamp(v, Y_MIN, Y_MAX) - Y_MIN) / (Y_MAX - Y_MIN)) * mainH;
    const f1 = (n) => n.toFixed(1);

    const { mu, sd, acq } = model;

    let band = '';
    for (let g = 0; g < GRID; g++) band += `${g ? 'L' : 'M'}${f1(X(grid[g]))},${f1(Y(mu[g] + 1.96 * sd[g]))}`;
    for (let g = GRID - 1; g >= 0; g--) band += `L${f1(X(grid[g]))},${f1(Y(mu[g] - 1.96 * sd[g]))}`;
    band += 'Z';

    let mean = '';
    let real = '';
    for (let g = 0; g < GRID; g++) {
      mean += `${g ? 'L' : 'M'}${f1(X(grid[g]))},${f1(Y(mu[g]))}`;
      real += `${g ? 'L' : 'M'}${f1(X(grid[g]))},${f1(Y(truth[g]))}`;
    }

    let aMin = Infinity;
    let aMax = -Infinity;
    for (let g = 0; g < GRID; g++) {
      aMin = Math.min(aMin, acq[g]);
      aMax = Math.max(aMax, acq[g]);
    }
    const A = (v) => acqTop + (1 - (v - aMin) / (aMax - aMin + 1e-9)) * acqH;
    let acqLine = '';
    for (let g = 0; g < GRID; g++) acqLine += `${g ? 'L' : 'M'}${f1(X(grid[g]))},${f1(A(acq[g]))}`;
    const acqArea = `${acqLine}L${f1(X(1))},${f1(acqTop + acqH)}L${f1(X(0))},${f1(acqTop + acqH)}Z`;

    const dots = xs
      .map((x, i) => `<circle class="s-pt" cx="${f1(X(x))}" cy="${f1(Y(ys[i]))}" r="4.5"/>`)
      .join('');
    const nx = f1(X(grid[nextIndex]));

    host.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true" focusable="false">
        <text class="s-label" x="${padL}" y="14">Performance</text>
        <path class="s-band" d="${band}"/>
        <line class="s-axis" x1="${padL}" x2="${width - padR}" y1="${padT + mainH}" y2="${padT + mainH}"/>
        <path class="s-true" d="${real}"/>
        <path class="s-mean" d="${mean}"/>
        <line class="s-next" x1="${nx}" x2="${nx}" y1="${padT}" y2="${acqTop + acqH}"/>
        ${dots}
        <text class="s-label" x="${padL}" y="${acqTop - 12}">Where the model would look next</text>
        <path class="s-acq-fill" d="${acqArea}"/>
        <path class="s-acq" d="${acqLine}"/>
        <line class="s-axis" x1="${padL}" x2="${width - padR}" y1="${acqTop + acqH}" y2="${acqTop + acqH}"/>
        <text class="s-label" x="${width - padR}" y="${height - 6}" text-anchor="end">Parameter value</text>
      </svg>`;
  }

  function announce() {
    const n = xs.length;
    const best = Math.max(...ys);
    if (outN) outN.textContent = String(n);
    if (outBest) outBest.textContent = best.toFixed(2);
    if (outMax) outMax.textContent = trueMax.toFixed(2);
    if (statusEl) {
      statusEl.textContent =
        `${n} evaluations. Best value found so far ${best.toFixed(2)}. True maximum ${trueMax.toFixed(2)}.`;
    }
    if (btnNext) btnNext.disabled = n >= MAX_POINTS;
  }

  function update() {
    model = fit();
    let best = 0;
    for (let g = 1; g < GRID; g++) if (model.acq[g] > model.acq[best]) best = g;
    nextIndex = best;
    render();
    announce();
  }

  function evaluate(x) {
    if (xs.length >= MAX_POINTS) return;
    xs.push(x);
    ys.push(objective(x) + NOISE_SD * gaussian());
  }

  function evaluateNextBest() {
    evaluate(grid[nextIndex]);
    update();
  }

  let timer = null;
  function stopAutoplay() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function startOver() {
    stopAutoplay();
    rng = mulberry32(11);
    xs = [];
    ys = [];
    START_POINTS.forEach(evaluate);
    update();
  }

  function autoplay(steps) {
    if (reduceMotion) {
      for (let i = 0; i < steps; i++) {
        evaluate(grid[nextIndex]);
        model = fit();
        let best = 0;
        for (let g = 1; g < GRID; g++) if (model.acq[g] > model.acq[best]) best = g;
        nextIndex = best;
      }
      update();
      return;
    }
    let done = 0;
    const tick = () => {
      if (done++ >= steps) {
        timer = null;
        return;
      }
      evaluateNextBest();
      timer = setTimeout(tick, 850);
    };
    timer = setTimeout(tick, 700);
  }

  host.addEventListener('click', (event) => {
    if (!geometry) return;
    stopAutoplay();
    const rect = host.getBoundingClientRect();
    const usable = rect.width - geometry.padL - geometry.padR;
    const x = clamp((event.clientX - rect.left - geometry.padL) / usable, 0, 1);
    evaluate(x);
    update();
  });
  if (btnNext) btnNext.addEventListener('click', () => { stopAutoplay(); evaluateNextBest(); });
  if (btnReset) btnReset.addEventListener('click', startOver);

  let frame = 0;
  const redraw = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => model && render());
  };
  if ('ResizeObserver' in window) new ResizeObserver(redraw).observe(host);
  else window.addEventListener('resize', redraw);

  startOver();

  // Play the first few steps when the figure scrolls into view.
  const AUTOPLAY_STEPS = 6;
  if ('IntersectionObserver' in window) {
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        watch.disconnect();
        autoplay(AUTOPLAY_STEPS);
      }
    }, { threshold: 0.5 });
    watch.observe(host);
  } else {
    autoplay(AUTOPLAY_STEPS);
  }
})();
