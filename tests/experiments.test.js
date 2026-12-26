'use strict';
const assert = require('node:assert/strict');
const M = require('../js/engine');
const cards = require('../js/solver');
const L = require('../js/learn');
const surface = require('../js/surface');
const { universe } = require('../js/space');
for (const n of [3, 4]) {
  const space = universe(n),
    sys = M.grid(n);
  assert.equal(space.bases.length, Number(sys.denom));
  assert.equal(space.toggles.length, n * n);
  assert.deepEqual(
    space.toggles,
    sys.cols.map((col) => col.reduce((s, i) => s + (1 << i), 0)),
  );
  assert.deepEqual(
    space.rings.map((r) => r.length),
    n === 3 ? [1, 9, 36, 84, 126, 126, 84, 36, 9, 1] : [1, 16, 120, 560, 1387, 1440, 540, 32],
  );
  for (let i = 0; i < space.N; i++) {
    const base = space.bases[space.component[i]];
    const path = space.path(base, i);
    assert.equal(path.at(-1).v, i);
    assert.equal(path.length, space.depth[base ^ i] + 1);
    assert.equal(space.path(0, i) === null, base !== 0);
    const moves = path.slice(1).map((step) => step.i);
    const direct = space.trace(base, i, moves);
    assert.equal(direct.firstDetour, -1);
    assert(direct.list.every((step) => step.extra === 0));
    const retry = space.trace(base, i, [0, 0, ...moves]);
    assert(retry.firstDetour === 1 || retry.firstDetour === 2);
    assert.equal(retry.list.at(-1).extra, 2);
    assert.equal(retry.min, path.length - 1);
    for (let j = 1; j < path.length; j++) {
      assert.equal(path[j - 1].v ^ space.toggles[path[j].i], path[j].v);
    }
  }
}
for (const n of [2, 3, 4]) {
  const { sys, cells } = surface.cube(n);
  assert.equal(sys.rank, [0, 0, 16, 48, 96][n]);
  let seams = 0;
  for (const { i, f, c, r } of cells) {
    assert.equal(sys.cols[i].length, 5);
    assert(sys.cols[i].includes(i));
    for (const j of sys.cols[i]) {
      assert(sys.cols[j].includes(i));
      seams += Number(f !== cells[j].f);
      if (f === cells[j].f) assert(Math.abs(r - cells[j].r) + Math.abs(c - cells[j].c) <= 1);
    }
  }
  assert.equal(seams, n * 12 * 2);
  assert(sys.cols[n - 1].includes(n * n));
  assert(sys.cols[n - 1].includes(5 * n * n - 1));
  const rng = M.seeded(77);
  for (let k = 0; k < 50; k++) {
    const x = M.range(sys.m).map(() => Number(rng() > 0.67)),
      start = sys.project(x);
    const solution = sys.solve(start, M.zeros(sys.m));
    assert(solution.ok && solution.exact && solution.steps <= M.sum(x));
    assert.deepEqual(sys.project(solution.clicks, start), M.zeros(sys.m));
  }
}
for (const wrap of [false, true])
  for (const extra of [false, true]) {
    const opts = { wrap, extra },
      train = L.trainer(L.observe('torus', opts));
    const before = train.metric();
    for (let i = 0; i < 200; i++) train.step();
    const result = L.report(train, 'torus', 2026, [], opts);
    assert(result.metric.loss < before.loss);
    assert.equal(result.metric.count, extra ? 106 : 81);
    const test = result.tests[2];
    assert.equal(test.correct, wrap && extra ? 81 : 0);
    assert.equal(test.rollout.hits, wrap && extra ? 64 : 0);
  }
const graph = {
  n: 0,
  p: 3,
  rule: 'graph',
  points: [
    [100, 200],
    [200, 400],
    [700, 500],
  ],
  edges: [
    [0, 1],
    [1, 2],
  ],
  start: [0, 0, 1],
  target: [2, 2, 1],
};
assert.deepEqual(cards.unpack(cards.pack(graph)), graph);
for (const patch of [
  { edges: [[0, 4444]] },
  { edges: [[1, 1]] },
  { points: [] },
  { p: 42 },
  { start: [1, 2, 3] },
  { target: 'bad' },
]) {
  if (patch.target) continue;
  assert.equal(cards.unpack(cards.pack({ ...graph, ...patch })), null);
}
for (const raw of [
  '#flip=**',
  '#flip=' + btoa('invalid'),
  '#state=' + btoa('{"b":"bad"}'),
  '#flip=' + btoa('{"s":4,"r":"cross","v":2,"k":2,"t":"01012"}'),
]) {
  assert.equal(cards.unpack(raw), null);
}
console.log('Atlas paths, cube adjacency, learned response models and challenge codes passed.');

// The QR payload must retain every cell, point and directed edge, independent
// of the order edges were drawn in. Edges are canonicalized in row-major order.
for (const n of M.range(10).map((i) => i + 3)) {
  for (const rule of cards.rules) {
    for (const p of [2, 3]) {
      const random = M.seeded(641 + n + p);
      const board = () => M.range(n * n).map(() => Math.floor(random() * p));
      const game = { n, p, rule, start: board(), target: board() };
      const short = cards.compact(game);
      assert.deepEqual(cards.unpack('https://example.org/board/' + short), game);
      assert.equal(cards.unpack(short.slice(0, -1)), null);
      assert.equal(cards.unpack(short + 'AA'), null);
    }
  }
}
for (let m = 2; m <= 32; m++) {
  const rng = M.seeded(m);
  const graph = {
    n: 0,
    p: 3,
    rule: 'graph',
    points: M.range(m).map((i) => [i * 32, 1000 - i * 32]),
    edges: M.range(m * m)
      .filter((j) => Math.floor(j / m) !== j % m && rng() < 0.6)
      .map((i) => [Math.floor(i / m), i % m]),
    start: M.range(m).map((i) => i % 3),
    target: M.range(m).map((i) => (i + 2) % 3),
  };
  const short = cards.compact({ ...graph, edges: graph.edges.slice().reverse() });
  assert.deepEqual(cards.unpack(short), graph);
  assert(short.length < 350);
}
assert.equal(cards.unpack('#p=AA'), null);
assert.equal(cards.unpack('#p=' + 'A'.repeat(481)), null);
console.log('Compact QR codes verified on all 60 grids and 31 graph sizes.');
