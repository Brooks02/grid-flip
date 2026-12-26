/* Binary, open-boundary cross boards only. A bit in a BigInt is one
 * polynomial coefficient. No board or square matrix needs to be allocated.
 * See docs/math.md for the row-chasing proof. */
(function (root) {
  'use strict';
  const degree = (poly) => poly.toString(2).length - 1;
  function polynomial(n, shifted) {
    let prev = 0n,
      current = 1n;
    for (let i = 0; i < n; i++) {
      const next = (current << 1n) ^ prev ^ (shifted ? current : 0n);
      prev = current;
      current = next;
    }
    return current;
  }
  function nullity(rows, cols = rows) {
    for (const value of [rows, cols]) {
      if (!Number.isInteger(value) || value < 1 || value > 10000)
        throw new RangeError('Dimensions must be 1–10000');
    }
    let a = polynomial(rows, true),
      b = polynomial(cols, false);
    let s = rows,
      t = cols;
    while (a !== 0n && b !== 0n) {
      if (s < t) {
        [a, b] = [b, a];
        [s, t] = [t, s];
      }
      a ^= b << BigInt(s - t);
      s = degree(a);
    }
    return a === 0n ? t : s;
  }
  function analyze(rows, cols = rows) {
    const free = nullity(rows, cols),
      cells = rows * cols;
    return { rows, cols, cells, rank: cells - free, free };
  }
  const api = { analyze, nullity };
  root.FlipDimensions = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
