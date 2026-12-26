/* FLIP LAB · reusable linear operator over GF(2) and GF(3).
 * A column holds the vertices affected by a press. No DOM, timers or randomness. */
(function (root) {
  'use strict';
  const zeros = (n) => Array(n).fill(0);
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const mod = (x, p) => ((x % p) + p) % p;
  const sum = (a) => a.reduce((s, x) => s + x, 0);
  const cost = (x) => sum(x);
  const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  function dot(a, b, p) {
    let s = 0;
    for (let j = 0; j < a.length; j++) s += a[j] * b[j];
    return s % p;
  }

  function gridColumns(n, rule) {
    if (!Number.isInteger(n) || n < 1 || n > 12 || !['cross', 'moore', 'torus'].includes(rule))
      throw new RangeError('Unsupported grid');
    return range(n * n).map((i) => {
      const row = Math.floor(i / n),
        col = i % n,
        cells = new Set();
      for (let y = -1; y <= 1; y++)
        for (let x = -1; x <= 1; x++) {
          if (rule !== 'moore' && y * x !== 0) continue;
          const r = row + y,
            c = col + x;
          if (rule === 'torus') cells.add(mod(r, n) * n + mod(c, n));
          else if (r >= 0 && c >= 0 && r < n && c < n) cells.add(r * n + c);
        }
      return [...cells].sort((a, b) => a - b);
    });
  }

  // R = E A. Zero rows of R give independent left-nullspace witnesses in E.
  function factor(cols, p) {
    const m = cols.length;
    const a = range(m).map((i) => {
      const row = new Uint8Array(2 * m);
      row[m + i] = 1;
      return row;
    });
    cols.forEach((rows, j) => {
      for (const i of rows) a[i][j] = 1;
    });
    const pivots = [],
      free = [];
    for (let j = 0; j < m; j++) {
      const k = pivots.length;
      let h = k;
      while (h < m && !a[h][j]) h++;
      if (h === m) {
        free.push(j);
        continue;
      }
      [a[k], a[h]] = [a[h], a[k]];
      const row = a[k];
      // In GF(3) 2 is its own inverse.
      if (row[j] === 2) for (let t = j; t < 2 * m; t++) row[t] = (row[t] * 2) % p;
      for (let r = 0; r < m; r++) {
        if (r === k || !a[r][j]) continue;
        const f = p - a[r][j],
          other = a[r];
        for (let t = j; t < 2 * m; t++) other[t] = (other[t] + f * row[t]) % p;
      }
      pivots.push(j);
    }
    const transform = a.map((row) => Array.from(row.subarray(m)));
    const basis = free.map((j) => {
      const v = zeros(m);
      v[j] = 1;
      pivots.forEach((c, i) => {
        v[c] = mod(-a[i][j], p);
      });
      return v;
    });
    return { transform, pivots, basis, checks: transform.slice(pivots.length) };
  }

  // Enumerate the affine fibre. Incremental cost updates touch only a basis
  // vector's support. Each recursive loop restores its input after p additions.
  function minimum(x, basis, p) {
    let best = x.slice(),
      bound = cost(x),
      c = bound;
    if (!basis.length || bound < 2) return best;
    const ops = basis
      .map((v) => v.flatMap((a, i) => (a ? [[i, a]] : [])))
      .sort((a, b) => b.length - a.length);
    function visit(d) {
      if (d === ops.length) {
        if (c < bound) {
          bound = c;
          best = x.slice();
        }
        return;
      }
      const op = ops[d];
      for (let a = 0; a < p; a++) {
        visit(d + 1);
        for (let k = 0; k < op.length; k++) {
          const i = op[k][0],
            v = (x[i] + op[k][1]) % p;
          c += v - x[i];
          x[i] = v;
        }
      }
    }
    visit(0);
    return best;
  }

  // For Moore neighbourhood A(X)=B X B^T. If n=2 mod 3, ker B is
  // spanned by u=(1,-1,0,...). Every solution has the form
  // X + u a^T + b u^T. Outside supp(u) each row/column optimizes
  // independently. On its square, fix the first b=0 (gauge), enumerate
  // the other b's, and independently minimize each column over a.
  function mooreMinimum(x, n, p) {
    const u = range(n).map((i) => [1, p - 1, 0][i % 3]);
    const I = range(n).filter((i) => u[i]),
      O = range(n).filter((i) => !u[i]);
    let fixed = x.slice();
    function optimizeStripe(indices) {
      let best = Infinity,
        arg = 0;
      for (let a = 0; a < p; a++) {
        let s = 0;
        for (let i = 0; i < n; i++) s += (x[indices[i]] + a * u[i]) % p;
        if (s < best) {
          best = s;
          arg = a;
        }
      }
      for (let i = 0; i < n; i++) fixed[indices[i]] = (x[indices[i]] + arg * u[i]) % p;
    }
    for (const i of O) {
      optimizeStripe(range(n).map((j) => i * n + j));
      optimizeStripe(range(n).map((j) => j * n + i));
    }
    const b = zeros(n),
      a = zeros(n),
      out = fixed.slice();
    let min = Infinity;
    for (let code = 0; code < p ** (I.length - 1); code++) {
      let v = code,
        total = 0;
      for (let k = 1; k < I.length; k++) {
        b[I[k]] = v % p;
        v = Math.floor(v / p);
      }
      for (const j of I) {
        let best = Infinity;
        for (let t = 0; t < p; t++) {
          let s = 0;
          for (const i of I) s += (x[i * n + j] + u[i] * t + b[i] * u[j]) % p;
          if (s < best) {
            best = s;
            a[j] = t;
          }
        }
        total += best;
        if (total >= min) break;
      }
      if (total < min) {
        min = total;
        for (const i of I)
          for (const j of I) out[i * n + j] = (x[i * n + j] + u[i] * a[j] + b[i] * u[j]) % p;
      }
    }
    return out;
  }

  // The 12×12 ternary torus has exactly 17 free directions. Its zero-effect
  // clicks split into two 3×12 stripes (six choices of trit each) and one
  // signed 3×3 pattern (five trits). See docs/math.md for the proof.
  let periodTables;
  function makePeriods() {
    const forward = new Uint16Array(729 * 9),
      transposed = new Uint8Array(729 * 9);
    const signed = new Uint8Array(243 * 9);
    function trits(code, count) {
      return range(count).map(() => {
        const digit = code % 3;
        code = Math.floor(code / 3);
        return digit;
      });
    }
    for (let code = 0; code < 729; code++) {
      // Given two adjacent columns of a stripe, each further column
      // follows from the cross rule. Column j+6 is minus column j.
      const stripe = trits(code, 6);
      for (let j = 2; j < 6; j++) {
        const total = stripe[3 * j - 3] + stripe[3 * j - 2] + stripe[3 * j - 1];
        for (let i = 0; i < 3; i++) stripe.push(mod(-stripe[3 * j - 6 + i] - total, 3));
      }
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          const k = i * 3 + j,
            b = stripe[3 * j + i] + 3 * stripe[3 * j + 9 + i];
          forward[code * 9 + k] = 81 * k + 9 * b;
          transposed[code * 9 + 3 * j + i] = b;
        }
    }
    for (let code = 0; code < 243; code++) {
      const [a, b, c, d, q] = trits(code, 5);
      // All row sums are q and all column sums are -q in GF(3).
      const h = [a, b, q - a - b, c, d, q - c - d, -q - a - c, -q - b - d, a + b + c + d];
      signed.set(
        h.map((v) => mod(v, 3)),
        code * 9,
      );
    }
    return { forward, transposed, signed };
  }
  function torus12Minimum(x, lower) {
    const { forward, transposed, signed } = (periodTables ??= makePeriods());
    const weights = new Uint8Array(729 * 3),
      floor = new Uint8Array(729);
    // Each of the nine interleaved 4×4 blocks depends on just two
    // stripe values per axis and one signed value.
    const wave = range(9).map((k) => [k % 3, Math.floor(k / 3), -(k % 3), -Math.floor(k / 3)]);
    function block(k, r, c, h, out) {
      const i = Math.floor(k / 3),
        j = k % 3;
      let sum = 0;
      for (let a = 0; a < 4; a++)
        for (let b = 0; b < 4; b++) {
          const pos = (i + a * 3) * 12 + j + b * 3;
          const y = (9 + x[pos] + wave[r][b] + wave[c][a] + ((i + j + a + b) % 2 ? -h : h)) % 3;
          if (out) out[pos] = y;
          sum += y;
        }
      return sum;
    }
    for (let v = 0; v < 729; v++) {
      const k = Math.floor(v / 81),
        r = Math.floor(v / 9) % 9,
        c = v % 9;
      for (let h = 0; h < 3; h++) weights[3 * v + h] = block(k, r, c, h);
      floor[v] = Math.min(weights[3 * v], weights[3 * v + 1], weights[3 * v + 2]);
    }
    let best = cost(x);
    const out = x.slice(),
      base = new Uint16Array(9);
    for (let i = 0; i < forward.length; i += 9) {
      for (let j = 0; j < transposed.length; j += 9) {
        let bound = 0;
        for (let k = 0; k < 9; k++) {
          const v = forward[i + k] + transposed[j + k];
          bound += floor[v];
          base[k] = v * 3;
        }
        if (bound >= best) continue;
        for (let t = 0; t < signed.length; t += 9) {
          let score = 0;
          for (let k = 0; k < 9; k++) {
            score += weights[base[k] + signed[t + k]];
            if (score >= best) break;
          }
          if (score >= best) continue;
          best = score;
          for (let k = 0; k < 9; k++) {
            const r = Math.floor(forward[i + k] / 9) % 9;
            block(k, r, transposed[j + k], signed[t + k], out);
          }
          if (best === lower) return out;
        }
      }
    }
    return out;
  }

  // In the larger binary games one press is a bit. Count an entire
  // 12×12 board in five words, toggling only the changed component.
  function binaryMinimum(x, basis) {
    const width = Math.ceil(x.length / 32);
    function bits(row) {
      const a = new Uint32Array(width);
      for (let i = 0; i < row.length; i++) if (row[i]) a[i >>> 5] |= 1 << (i & 31);
      return a;
    }
    function popcount(a) {
      a -= (a >>> 1) & 0x55555555;
      a = (a & 0x33333333) + ((a >>> 2) & 0x33333333);
      return (((a + (a >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
    }
    const current = bits(x),
      winner = current.slice(),
      b = basis.map(bits);
    let best = cost(x);
    for (let n = 1; n < 1 << b.length; n++) {
      const toggle = b[31 - Math.clz32(n & -n)];
      let count = 0;
      for (let i = 0; i < width; i++) {
        current[i] ^= toggle[i];
        count += popcount(current[i]);
      }
      if (count < best) {
        winner.set(current);
        best = count;
        if (best < 2) break;
      }
    }
    return range(x.length).map((i) => (winner[i >>> 5] >>> (i & 31)) & 1);
  }

  function makeSystem(columns, p, gridSpec = null) {
    const m = columns.length;
    if (![2, 3].includes(p) || !m || m > 144) throw new RangeError('Invalid operator');
    const cols = columns.map((col) => {
      if (col.some((i) => !Number.isInteger(i) || i < 0 || i >= m)) throw new RangeError('Invalid edge');
      return Array.from(new Set(col)).sort((a, b) => a - b);
    });
    const { transform, pivots, basis, checks } = factor(cols, p);
    const rank = pivots.length,
      d = m - rank;
    const denom = BigInt(p) ** BigInt(d);
    function apply(board, i, times = 1) {
      const y = board.slice();
      for (const j of cols[i]) y[j] = mod(y[j] + times, p);
      return y;
    }
    function project(x, board = zeros(m)) {
      const y = board.slice();
      for (let j = 0; j < m; j++) if (x[j]) for (const i of cols[j]) y[i] = mod(y[i] + x[j], p);
      return y;
    }
    function difference(start, end) {
      return start.map((x, i) => mod(end[i] - x, p));
    }
    function syndrome(v) {
      return checks.map((row) => dot(row, v, p));
    }
    function solve(start, end, fast = false) {
      const delta = difference(start, end),
        syn = syndrome(delta);
      const failure = syn.findIndex(Boolean);
      if (failure >= 0)
        return {
          ok: false,
          exact: false,
          clicks: null,
          steps: null,
          witness: checks[failure],
          failure,
          syn,
        };
      let x = zeros(m);
      pivots.forEach((j, i) => {
        x[j] = dot(transform[i], delta, p);
      });
      let exact = !d || cost(x) <= 1;
      if (!fast && !exact) {
        if (gridSpec?.rule === 'moore' && gridSpec.n % 3 === 2) {
          x = mooreMinimum(x, gridSpec.n, p);
          exact = true;
        } else if (gridSpec?.rule === 'torus' && gridSpec.n === 12 && p === 3) {
          x = torus12Minimum(x, Math.ceil(sum(delta) / 5));
          exact = true;
        } else if (p === 2 && d >= 7 && d <= 16) {
          x = binaryMinimum(x, basis);
          exact = true;
        } else if (denom <= 100000n) {
          x = minimum(x, basis, p);
          exact = true;
        } else {
          // A feasible route for large nullity. Never label this as optimal.
          for (const b of basis) {
            const trial = minimum(x.slice(), [b], p);
            if (cost(trial) < cost(x)) x = trial;
          }
          exact = cost(x) < 2;
        }
      }
      return { ok: true, exact, clicks: x, steps: cost(x), syn };
    }

    // Change a minimal number of target cells by BFS on syndromes when
    // tractable. For larger spaces check singles and pairs, then project.
    function repair(start, end) {
      const v = difference(start, end),
        s = syndrome(v);
      if (!s.some(Boolean)) return { board: end.slice(), edits: [], exact: true };
      const moves = [];
      for (let i = 0; i < m; i++)
        for (let t = 1; t < p; t++) {
          const delta = checks.map((r) => (t * r[i]) % p);
          if (delta.some(Boolean)) moves.push({ i, t, delta });
        }
      function found(list) {
        const board = end.slice();
        for (const { i, t } of list) board[i] = mod(board[i] - t, p);
        return { board, edits: range(m).filter((i) => end[i] !== board[i]), exact: true };
      }
      const packed = new Map(moves.map((e) => [e.delta.join(''), e]));
      const key = s.join('');
      if (packed.has(key)) return found([packed.get(key)]);
      for (const e of moves) {
        const rest = packed.get(difference(e.delta, s).join(''));
        if (rest) return found([e, rest]);
      }
      if (denom <= 4096n) {
        const q = [{ v: zeros(d), path: [] }],
          seen = new Set([zeros(d).join('')]);
        for (let k = 0; k < q.length; k++) {
          for (const e of packed.values()) {
            const w = q[k].v.map((x, i) => (x + e.delta[i]) % p),
              label = w.join('');
            if (seen.has(label)) continue;
            const path = q[k].path.concat(e);
            if (label === key) return found(path);
            seen.add(label);
            q.push({ v: w, path });
          }
        }
      }
      const x = zeros(m);
      pivots.forEach((j, i) => {
        x[j] = dot(transform[i], v, p);
      });
      const board = project(x, start);
      return { board, edits: range(m).filter((i) => end[i] !== board[i]), exact: false };
    }
    // In the editor a solution that just erases the puzzle is unhelpful.
    // If that is the closest repair, seek a playable one within two edits.
    // Otherwise pick the nearest nonzero move, and label the bound honestly.
    function playableRepair(start, end) {
      const base = repair(start, end);
      if (!equal(base.board, start) || !rank) return base;
      const items = [],
        wanted = syndrome(difference(start, end));
      const pack = new Map();
      for (let i = 0; i < m; i++)
        for (let t = 1; t < p; t++) {
          const delta = checks.map((row) => (t * row[i]) % p),
            item = { i, t, delta };
          const key = delta.join('');
          if (!pack.has(key)) pack.set(key, []);
          pack.get(key).push(item);
          items.push(item);
        }
      function applyEdits(list) {
        const board = end.slice();
        for (const { i, t } of list) board[i] = mod(board[i] - t, p);
        if (!equal(start, board)) return { board, edits: list.map((e) => e.i), exact: true };
      }
      for (const e of pack.get(wanted.join('')) || []) {
        const result = applyEdits([e]);
        if (result) return result;
      }
      for (const e of items) {
        const complement = difference(e.delta, wanted).join('');
        for (const f of pack.get(complement) || []) {
          if (f.i === e.i) continue;
          const result = applyEdits([e, f]);
          if (result) return result;
        }
      }
      let best;
      for (const { i, t } of items) {
        if (!cols[i].length) continue;
        const board = apply(start, i, t);
        const edits = range(m).filter((j) => board[j] !== end[j]);
        if (!best || edits.length < best.edits.length) best = { board, edits, exact: edits.length <= 3 };
      }
      return best;
    }
    return {
      m,
      p,
      cols,
      rank,
      d,
      denom,
      basis,
      checks,
      apply,
      project,
      difference,
      syndrome,
      solve,
      repair,
      playableRepair,
    };
  }

  const cache = new Map();
  function grid(n, rule = 'cross', p = 2) {
    const key = [n, rule, p].join(':');
    if (!cache.has(key)) {
      if (cache.size >= 12) cache.delete(cache.keys().next().value);
      cache.set(key, makeSystem(gridColumns(n, rule), p, { n, rule }));
    }
    return cache.get(key);
  }
  function seeded(seed) {
    let v = seed >>> 0;
    return () => {
      v = (Math.imul(v, 1664525) + 1013904223) >>> 0;
      return v / 4294967296;
    };
  }
  const api = {
    grid,
    gridColumns,
    system: (columns, p) => makeSystem(columns, p),
    range,
    zeros,
    mod,
    sum,
    equal,
    dot,
    seeded,
  };
  root.FlipMath = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
