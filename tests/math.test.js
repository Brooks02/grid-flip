// Independent oracles: breadth-first search in board space and small-field
// enumeration, plus exact round trips on larger systems. No dependencies.
'use strict';
const assert = require('node:assert/strict');
const M = require('../js/engine');
const S = require('../js/solver');
const rng = M.seeded(0x42ac3);
const { grid, range, zeros } = M;
let samples = 0;
function bfs(sys) {
  const { m, p, cols } = sys;
  const dist = new Int16Array(p ** m).fill(-1),
    queue = [0];
  dist[0] = 0;
  for (let j = 0; j < queue.length; j++) {
    const u = queue[j];
    for (const col of cols) {
      let next = u;
      for (const i of col) {
        const unit = p ** i;
        next += Math.floor(u / unit) % p === p - 1 ? -(p - 1) * unit : unit;
      }
      if (dist[next] < 0) {
        dist[next] = dist[u] + 1;
        queue.push(next);
      }
    }
  }
  assert.equal(queue.length, p ** sys.rank);
  for (let v = 0; v < dist.length; v++) {
    const end = range(m).map((i) => Math.floor(v / p ** i) % p);
    const result = sys.solve(zeros(m), end);
    assert.equal(result.ok, dist[v] >= 0);
    if (result.ok) {
      assert.equal(result.steps, dist[v]);
      assert(result.exact);
      assert.deepEqual(sys.project(result.clicks), end);
    } else {
      assert.notEqual(M.dot(end, result.witness, p), 0);
      assert(cols.every((col) => col.reduce((s, i) => s + result.witness[i], 0) % p === 0));
    }
    samples++;
  }
}
for (const rule of S.rules)
  for (const p of [2, 3]) {
    bfs(grid(3, rule, p));
    bfs(grid(2, rule, p));
    bfs(M.system([[0, 1, 2], [0, 1, 2], [2, 3], [1, 3], [2]], p));
  }
bfs(grid(4, 'cross', 2));
console.log('BFS verified boards:', samples);
for (const n of range(12).map((i) => i + 1)) {
  for (const r of S.rules)
    for (const p of [2, 3]) {
      const s = grid(n, r, p);
      if (p === 2 && r === 'cross') assert.equal(s.d, [0, 0, 0, 4, 2, 0, 0, 0, 8, 0, 6, 0][n - 1]);
      for (const v of s.basis) assert.deepEqual(s.project(v), zeros(s.m));
      for (const w of s.checks)
        for (const col of s.cols) assert.equal(col.reduce((v, i) => v + w[i], 0) % p, 0);
      for (let t = 0; t < 5; t++) {
        const x = range(s.m).map(() => Math.floor(rng() * p)),
          v = range(s.m).map(() => Math.floor(rng() * p));
        const a = s.project(x, v);
        const res = s.solve(v, a);
        assert(res.ok);
        assert.deepEqual(s.project(res.clicks, v), a);
        assert.ok(res.exact, 'all supported square games must return minimum counts');
        assert(res.steps <= M.sum(x));
        if (s.d && t === 0) {
          const repair = s.repair(zeros(s.m), v);
          assert(s.solve(zeros(s.m), repair.board, true).ok);
        }
      }
      if (n >= 3) {
        const items = S.getTargetPatterns(n, r, p);
        assert.equal(new Set(items.map((s) => s.target.join(''))).size, 9);
        for (const a of items) assert(a.target.some(Boolean));
        assert(S.unpack(S.pack({ n, rule: r, p, start: zeros(n * n), target: items[1].target })));
      }
    }
}
for (const p of [2, 3]) {
  // Cross-check the separable Moore optimizer using a generic solver,
  // independently enumerating all affine combinations.
  const sys = grid(5, 'moore', p),
    plain = M.system(sys.cols, p);
  for (let i = 0; i < 30; i++) {
    const x = range(25).map(() => Math.floor(rng() * p));
    const v = sys.project(x);
    assert.equal(sys.solve(zeros(25), v).steps, plain.solve(zeros(25), v).steps);
  }
}
for (const rule of ['moore', 'torus']) {
  const s = grid(5, rule, 3);
  for (let i = 0; i < 25; i++) assert.equal(s.solve(zeros(25), s.apply(zeros(25), i)).steps, 1);
}
for (let i = 0; i < 365; i++) {
  const d = new Date(Date.UTC(2027, 0, i + 1)).toISOString().slice(0, 10);
  const game = S.daily(d);
  assert.deepEqual(game, S.daily(d));
  const result = grid(game.n, game.rule, game.p).solve(game.start, game.target);
  assert(result.exact && result.steps > 0);
}
assert(S.unpack('#state=' + btoa(JSON.stringify({ s: 3, r: 'cross', k: 2, b: '001100101' }))));
assert(!S.unpack('#state=' + btoa(JSON.stringify({ s: 3, r: 'cross', k: 2, b: '0011001!1' }))));
assert(!S.unpack('#flip=AAAA'));
console.log('72 grid configurations · 365 daily seeds · Moore optimizer · sharing passed');

// The closest reachable picture can be the blank starting picture.
// Compare the editor's result to a brute-force nontrivial oracle.
{
  const sys = grid(4),
    start = zeros(16),
    end = start.slice();
  end[1] = 1;
  assert.deepEqual(sys.repair(start, end).board, start);
  assert.equal(sys.playableRepair(start, end).edits.length, 2);
}
for (const p of [2, 3]) {
  for (const columns of [
    [[0, 1], [1, 0], [2], [0, 3]],
    [
      [0, 1, 2, 3],
      [0, 1, 2, 3],
      [0, 1, 2, 3],
      [0, 1, 2, 3],
    ],
    [[0], [1, 2], [1, 2], [3]],
  ]) {
    const sys = M.system(columns, p),
      m = sys.m,
      start = range(m).map((i) => i % p);
    const all = range(p ** m).map((k) => range(m).map((i) => Math.floor(k / p ** i) % p));
    const possible = all.map((a) => sys.project(a, start)).filter((b) => !M.equal(b, start));
    for (const end of all) {
      const result = sys.playableRepair(start, end);
      assert.ok(possible.some((b) => M.equal(b, result.board)));
      const actual = range(m).filter((i) => end[i] !== result.board[i]);
      assert.deepEqual(
        result.edits.slice().sort((a, b) => a - b),
        actual,
      );
      const min = Math.min(...possible.map((b) => b.filter((v, i) => v !== end[i]).length));
      if (result.exact) assert.equal(result.edits.length, min);
      if (min <= 2) assert.ok(result.exact);
    }
  }
}
console.log('✓ Playable repairs verified against nonempty reachable pictures');

// A separate polynomial calculation for ordinary rectangular boards.
// Check against the full button-by-button matrix without using a recurrence.
const Dimensions = require('../js/dimensions');
for (let rows = 1; rows <= 12; rows++)
  for (let cols = 1; cols <= 12; cols++) {
    const m = rows * cols;
    const ops = range(m).map((i) =>
      range(m).filter(
        (j) =>
          Math.abs((i % cols) - (j % cols)) + Math.abs(Math.floor(i / cols) - Math.floor(j / cols)) <= 1,
      ),
    );
    const rank = M.system(ops, 2).rank;
    assert.deepEqual(Dimensions.analyze(rows, cols), { rows, cols, cells: m, rank, free: m - rank });
  }
assert.equal(range(100).filter((i) => !Dimensions.nullity(i + 1)).length, 57);
assert.equal(Dimensions.nullity(2026), 0);
assert.equal(Dimensions.nullity(9999), 64);
assert.equal(Dimensions.nullity(10000), 0);
assert.throws(() => Dimensions.nullity(10001), RangeError);
assert.throws(() => Dimensions.nullity(0), RangeError);
// The 12×12 ternary case was also fully enumerated by torus-exhaustive.js.
{
  const s = grid(12, 'torus', 3),
    r = M.seeded(2026),
    x = range(144).map(() => Math.floor(r() * 3));
  assert.equal(s.solve(zeros(144), s.project(x)).steps, 89);
}
console.log('✓ 144 rectangles, large dimensions, and ternary 12×12 torus verified');
