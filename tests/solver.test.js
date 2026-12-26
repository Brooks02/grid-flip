/**
 * Formal unit test suite for js/solver.js
 * Run: node tests/solver.test.js
 */
'use strict';

const assert = require('assert');
const S = require('../js/solver.js');

function test(name, fn) {
  fn();
  console.log(`  PASS  ${name}`);
}

function verifyForward(start, target, size, rule, states, clicks) {
  const end = S.applyClicks(start, clicks, size, rule, states);
  return S.isBoardSolved(end, target);
}

console.log('Running FLIP LAB solver tests...\n');

test('3x3 cross 2-state classic all-0 -> all-1 optimal is 5 clicks (corners + center)', () => {
  const res = S.solveBoard(Array(9).fill(0), 1, 3, 'cross', 2);
  assert.strictEqual(res.solvable, true);
  assert.strictEqual(res.totalClicks, 5);
  assert.strictEqual(res.rank, 9);
  assert.strictEqual(res.freeCount, 0);
  assert.deepStrictEqual(res.clicks, [1, 0, 1, 0, 1, 0, 1, 0, 1]);
  assert.strictEqual(verifyForward(Array(9).fill(0), 1, 3, 'cross', 2, res.clicks), true);
});

test('analyzeSystem matches known GF(2) cross-rule ranks (3x3=9, 4x4=12, 5x5=23)', () => {
  const a3 = S.analyzeSystem(3, 'cross', 2);
  const a4 = S.analyzeSystem(4, 'cross', 2);
  const a5 = S.analyzeSystem(5, 'cross', 2);
  assert.strictEqual(a3.rank, 9);
  assert.strictEqual(a3.nullity, 0);
  assert.strictEqual(a3.invertible, true);
  assert.strictEqual(a4.rank, 12);
  assert.strictEqual(a4.nullity, 4);
  assert.strictEqual(a4.reachableDenom, 16);
  assert.strictEqual(a5.rank, 23);
  assert.strictEqual(a5.nullity, 2);
  assert.strictEqual(a5.reachableDenom, 4);
});

test('4x4 and 5x5 cross 2-state all-0 -> all-1 solve and verify forward', () => {
  for (const size of [4, 5]) {
    const start = Array(size * size).fill(0);
    const res = S.solveBoard(start, 1, size, 'cross', 2);
    assert.strictEqual(res.solvable, true);
    assert.strictEqual(verifyForward(start, 1, size, 'cross', 2, res.clicks), true);
  }
});

test('3x3 moore and torus rules solve cleanly', () => {
  for (const rule of ['moore', 'torus']) {
    for (const states of [2, 3]) {
      const target = states - 1;
      const start = Array(9).fill(0);
      const res = S.solveBoard(start, target, 3, rule, states);
      assert.strictEqual(res.solvable, true);
      assert.strictEqual(verifyForward(start, target, 3, rule, states, res.clicks), true);
    }
  }
});

test('3x3 cross 3-state handles both target=1 and target=2', () => {
  for (const target of [1, 2]) {
    const start = Array(9).fill(0);
    const res = S.solveBoard(start, target, 3, 'cross', 3);
    assert.strictEqual(res.solvable, true);
    assert.strictEqual(verifyForward(start, target, 3, 'cross', 3, res.clicks), true);
  }
});

test('unsolvable 4x4 cross 2-state single-cell board is detected', () => {
  const b = Array(16).fill(0);
  b[0] = 1;
  const res = S.solveBoard(b, 0, 4, 'cross', 2);
  assert.strictEqual(res.solvable, false);
  assert.strictEqual(res.clicks, null);
});

test('all 9 target patterns are solvable across sizes, rules and states', () => {
  const configs = [
    { size: 3, rule: 'cross', states: 2 },
    { size: 3, rule: 'cross', states: 3 },
    { size: 3, rule: 'moore', states: 2 },
    { size: 3, rule: 'torus', states: 2 },
    { size: 4, rule: 'cross', states: 2 },
    { size: 5, rule: 'cross', states: 2 },
  ];
  for (const cfg of configs) {
    const patterns = S.getTargetPatterns(cfg.size, cfg.rule, cfg.states);
    assert.strictEqual(patterns.length, 9);
    const start = Array(cfg.size * cfg.size).fill(0);
    for (const p of patterns) {
      const res = S.solveBoard(start, p.target, cfg.size, cfg.rule, cfg.states);
      assert.strictEqual(
        res.solvable,
        true,
        `${cfg.size}x${cfg.size} ${cfg.rule} ${cfg.states} pattern ${p.name} must be solvable`,
      );
      assert.strictEqual(verifyForward(start, p.target, cfg.size, cfg.rule, cfg.states, res.clicks), true);
      assert.strictEqual(p.optimal, res.totalClicks);
    }
  }
});

test('generateSolvablePuzzle always creates non-solved solvable puzzles', () => {
  const configs = [
    { size: 3, rule: 'cross', states: 2, target: 0, scramble: 4 },
    { size: 4, rule: 'cross', states: 2, target: 0, scramble: 6 },
    { size: 5, rule: 'torus', states: 2, target: 0, scramble: 6 },
    { size: 3, rule: 'moore', states: 3, target: 0, scramble: 4 },
  ];
  for (const cfg of configs) {
    for (let t = 0; t < 5; t++) {
      const b = S.generateSolvablePuzzle(cfg.size, cfg.rule, cfg.states, cfg.target, cfg.scramble);
      assert.strictEqual(S.isBoardSolved(b, cfg.target), false);
      const res = S.solveBoard(b, cfg.target, cfg.size, cfg.rule, cfg.states);
      assert.strictEqual(res.solvable, true);
      assert.strictEqual(verifyForward(b, cfg.target, cfg.size, cfg.rule, cfg.states, res.clicks), true);
    }
  }
});

// Keep a single CI entry point, including the regression tests above.
if (require.main === module) {
  require('./math.test.js');
  require('./experiments.test.js');
  console.log('\nALL TESTS PASSED.');
}
