// Optional, intentionally slow audit of one difficult 12×12 ternary case.
// This makes no use of the stripe structure. Start with a known click board
// and enumerate every solution by adding each free pattern 0, 1 or 2 times.
'use strict';
const assert = require('node:assert/strict');
const M = require('../js/engine');
const s = M.grid(12, 'torus', 3);
const seed = Number(process.argv[2] || 2026);
const rng = M.seeded(seed),
  x = M.range(144).map(() => Math.floor(rng() * 3));
const target = s.project(x);
const result = s.solve(M.zeros(144), target);
assert.equal(s.basis.length, 17);
assert.deepEqual(s.project(result.clicks), target);
const ops = s.basis
  .map((row) => {
    assert.deepEqual(s.project(row), M.zeros(144));
    return Uint16Array.from(row.flatMap((v, i) => (v ? [i, v] : [])));
  })
  .sort((a, b) => b.length - a.length);
let count = 0,
  min = Infinity,
  tied = 0;
function tryEveryMove(k, total) {
  if (k === ops.length) {
    count++;
    if (total < min) {
      min = total;
      tied = 1;
    } else if (total === min) tied++;
    return;
  }
  const op = ops[k];
  for (let f = 0; f < 3; f++) {
    tryEveryMove(k + 1, total);
    for (let j = 0; j < op.length; j += 2) {
      const i = op[j],
        old = x[i];
      x[i] = (old + op[j + 1]) % 3;
      total += x[i] - old;
    }
  }
}
console.log('Fast result for seed', seed, ':', result.steps, 'steps. Checking all 3^17 boards...');
console.time('Exhaustive search');
tryEveryMove(0, M.sum(x));
console.timeEnd('Exhaustive search');
assert.equal(count, 3 ** 17);
assert.equal(result.steps, min);
assert(result.exact);
console.log({ seed, count, min, tied });
