/* Learn a translation-shared local press response from nine observations.
 * Pure JS, Float64, full-batch binary cross entropy, tanh, Adam.
 * No calls out to a service. No inverse or true test outcome enters train(). */
(function (root) {
  'use strict';
  const M = root.FlipMath || require('./engine.js');
  const H = 16,
    D = 4 * H + 1;
  const sigmoid = (x) => 1 / (1 + Math.exp(-x));
  const offset = (v) => Math.max(-2, Math.min(2, v)) * 0.5;
  function features(j, i, n, wrap = false) {
    const dist = (d) => offset(wrap ? d - Math.round(d / n) * n : d);
    return [dist((i % n) - (j % n)), dist(Math.floor(i / n) - Math.floor(j / n))];
  }
  function forward(w, x, y, h) {
    let score = w[D - 1];
    for (let k = 0; k < H; k++) {
      const t = k * 4;
      const z = Math.tanh(w[t] * x + w[t + 1] * y + w[t + 2]);
      score += z * w[t + 3];
      if (h) h[k] = z;
    }
    return sigmoid(score);
  }
  function observe(rule, { wrap = false, extra = false } = {}) {
    const sys = M.grid(3, rule, 2);
    const data = M.range(9).flatMap((j) => {
      const after = sys.apply(M.zeros(9), j);
      return after.map((bit, i) => [...features(j, i, 3, wrap), bit]);
    });
    if (extra) {
      const after = M.grid(5, rule, 2).apply(M.zeros(25), 12);
      after.forEach((bit, i) => data.push([...features(12, i, 5, wrap), bit]));
    }
    return data;
  }
  function trainer(samples, seed = 2026) {
    const rng = M.seeded(seed),
      w = Float64Array.from(M.range(D), (_, i) => (rng() - 0.5) * (i % 4 === 3 ? 0.7 : 1.8));
    const a = new Float64Array(D),
      b = new Float64Array(D),
      g = new Float64Array(D),
      hidden = new Float64Array(H);
    let epoch = 0;
    function step() {
      g.fill(0);
      for (const [x, y, label] of samples) {
        const pred = forward(w, x, y, hidden),
          diff = (pred - label) / samples.length;
        g[D - 1] += diff;
        for (let k = 0; k < H; k++) {
          const t = 4 * k,
            z = hidden[k],
            s = diff * w[t + 3] * (1 - z * z);
          g[t] += s * x;
          g[t + 1] += s * y;
          g[t + 2] += s;
          g[t + 3] += diff * z;
        }
      }
      epoch++;
      const rate = (0.041 * Math.sqrt(1 - 0.999 ** epoch)) / (1 - 0.9 ** epoch);
      for (let i = 0; i < D; i++) {
        a[i] = 0.9 * a[i] + 0.1 * g[i];
        b[i] = 0.999 * b[i] + 0.001 * g[i] * g[i];
        w[i] -= (rate * a[i]) / (Math.sqrt(b[i]) + 1e-8);
      }
    }
    function metric() {
      let loss = 0,
        hits = 0;
      for (const [x, y, label] of samples) {
        const pred = forward(w, x, y);
        loss -= Math.log(Math.max(1e-15, label ? pred : 1 - pred));
        if (Number(pred >= 0.5) === label) hits++;
      }
      return { epoch, loss: loss / samples.length, hits, count: samples.length };
    }
    return {
      w,
      step,
      metric,
      get epoch() {
        return epoch;
      },
    };
  }
  function modelColumns(w, n, { wrap = false } = {}) {
    const ids = M.range(n * n);
    return ids.map((j) => ids.filter((i) => forward(w, ...features(j, i, n, wrap)) >= 0.5));
  }
  function evaluate(w, n, rule, opts = {}) {
    const truth = M.gridColumns(n, rule),
      guess = modelColumns(w, n, opts);
    const match = truth.map((c, i) => M.equal(c, guess[i]));
    return { n, truth, guess, match, correct: match.filter(Boolean).length, total: n * n };
  }
  // Neural inference supplies only an operator. Algebra plans in the learned
  // simulator. Only the real simulator judges whether the plan reached target.
  function testTarget(real, rng, k) {
    const target = real.project(M.range(real.m).map(() => Number(rng() < 0.38)));
    return target.some(Boolean) ? target : real.apply(M.zeros(real.m), k % real.m);
  }
  function benchmark(w, n, rule, seed = 1701, examples = 64, opts = {}) {
    const rng = M.seeded(seed),
      learned = M.system(modelColumns(w, n, opts), 2),
      real = M.grid(n, rule, 2);
    let hits = 0,
      failure = null;
    for (let k = 0; k < examples; k++) {
      const target = testTarget(real, rng, k);
      const plan = learned.solve(M.zeros(n * n), target, true);
      const actual = plan.ok ? real.project(plan.clicks) : null;
      if (actual && M.equal(actual, target)) hits++;
      else if (!failure) failure = { target, clicks: plan.clicks, actual };
    }
    return { n, seed, hits, examples, failure };
  }
  function report(t, rule, seed, curve, options = {}) {
    return {
      format: 'flip-lab-rule-1',
      rule,
      seed,
      options,
      trainingSizes: options.extra ? [3, 5] : [3],
      network: '2-16-1 tanh/sigmoid',
      weights: [...t.w],
      metric: t.metric(),
      curve,
      tests: [3, 5, 9].map((n) => {
        const { correct, total } = evaluate(t.w, n, rule, options);
        return { n, correct, total, rollout: benchmark(t.w, n, rule, 1701, 64, options) };
      }),
    };
  }
  const api = {
    observe,
    trainer,
    evaluate,
    benchmark,
    testTarget,
    report,
    modelColumns,
    forward,
    features,
  };
  root.FlipLearn = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
