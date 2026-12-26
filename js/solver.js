/* Classic v1 API, deterministic campaigns, challenges and share payloads. */
(function (root) {
  'use strict';
  const M = root.FlipMath || require('./engine.js');
  const { mod, zeros, grid, range, equal } = M;
  function getAffectedIndices(index, size, rule) {
    return grid(size, rule, 2).cols[index]?.slice() || [];
  }
  function applyClick(board, index, size, rule, states) {
    return grid(size, rule, states).apply(board, index);
  }
  function applyClicks(board, clicks, size, rule, states) {
    return grid(size, rule, states).project(clicks, board);
  }
  function solveBoard(board, target, size, rule, states) {
    const sys = grid(size, rule, states);
    const sol = sys.solve(board, Array.isArray(target) ? target : zeros(sys.m).fill(target));
    return {
      solvable: sol.ok,
      clicks: sol.clicks,
      totalClicks: sol.steps ?? 0,
      exact: sol.exact,
      freeCount: sys.d,
      rank: sys.rank,
      sizeN: sys.m,
      witness: sol.witness,
    };
  }
  function analyzeSystem(size, rule, states) {
    const sys = grid(size, rule, states);
    return {
      size,
      rule,
      states,
      sizeN: sys.m,
      rank: sys.rank,
      nullity: sys.d,
      invertible: sys.d === 0,
      reachableDenom: Number(sys.denom),
    };
  }
  function isBoardSolved(board, target) {
    return Array.isArray(target) ? equal(board, target) : board.every((x) => x === target);
  }
  // Scramble by inverse clicks, also in ternary mode. A bounded retry chooses
  // a challenge with a verified minimum close to the requested difficulty.
  function generateSolvablePuzzle(size, rule, states, targetValue, scrambleClicks, rng = Math.random) {
    const sys = grid(size, rule, states),
      goal = zeros(sys.m).fill(targetValue);
    const wanted = Math.min(sys.m * (states - 1), Math.max(1, scrambleClicks || 3));
    let chosen,
      score = 0;
    for (let k = 0; k < 7; k++) {
      const pool = range(sys.m * (states - 1)).map((i) => i % sys.m);
      let start = goal.slice();
      for (let j = 0; j < wanted; j++) {
        const i = pool.splice(Math.floor(rng() * pool.length), 1)[0];
        start = sys.apply(start, i, -1);
      }
      if (equal(start, goal)) continue;
      const res = sys.solve(start, goal);
      if (res.steps > score) {
        score = res.steps;
        chosen = start;
      }
      if (!res.exact || score === wanted) break;
    }
    return chosen || sys.apply(goal, 0, -1);
  }
  function daily(date) {
    // All players use the same local calendar day, independent of settings.
    const seed = Number(date.replaceAll('-', ''));
    const rng = M.seeded(seed ^ 0xf11f);
    const n = [3, 4, 5, 4, 5, 3, 4][seed % 7];
    const rule = ['cross', 'cross', 'torus', 'moore', 'cross'][seed % 5];
    const p = seed % 6 === 0 ? 3 : 2;
    const target = zeros(n * n);
    const start = generateSolvablePuzzle(n, rule, p, 0, (n === 3 ? 4 : 5) + (seed % 4), rng);
    return { n, rule, p, target, start };
  }

  // 9 classic 3x3 target shapes (starting from all-0, fill with state = states - 1)
  const CLASSIC_3X3_PATTERNS = [
    { name: '十字星', bits: '010111010' },
    { name: '平行双轨', bits: '111000111' },
    { name: '斜向对角', bits: '100010001' },
    { name: '四角星芒', bits: '101000101' },
    { name: '中心孤点', bits: '000010000' },
    { name: 'U 型磁铁', bits: '101101111' },
    { name: '腰带横线', bits: '000111000' },
    { name: '中空方框', bits: '111101111' },
    { name: 'X 交叉', bits: '101010101' },
  ];

  // Symmetric click-seed builders for general (size, rule, states) campaigns
  function buildSeededPattern(size, seedIndex, fillVal) {
    const n = size * size;
    const clicks = new Array(n).fill(0);
    const mid = Math.floor(size / 2);
    const idx = (r, c) => r * size + c;
    const last = size - 1;

    switch (seedIndex) {
      case 0: // Center
        clicks[idx(mid, mid)] = 1;
        break;
      case 1: // Two opposite corners
        clicks[idx(0, 0)] = 1;
        clicks[idx(last, last)] = 1;
        break;
      case 2: // Top & bottom edge midpoints
        clicks[idx(0, mid)] = 1;
        clicks[idx(last, mid)] = 1;
        break;
      case 3: // Left & right edge midpoints
        clicks[idx(mid, 0)] = 1;
        clicks[idx(mid, last)] = 1;
        break;
      case 4: // Four corners
        clicks[idx(0, 0)] = 1;
        clicks[idx(0, last)] = 1;
        clicks[idx(last, 0)] = 1;
        clicks[idx(last, last)] = 1;
        break;
      case 5: // Diagonal
        for (let i = 0; i < size; i++) clicks[idx(i, i)] = 1;
        break;
      case 6: // Diamond / 4 edge mids
        clicks[idx(0, mid)] = 1;
        clicks[idx(last, mid)] = 1;
        clicks[idx(mid, 0)] = 1;
        clicks[idx(mid, last)] = 1;
        break;
      case 7: // Corners + center
        clicks[idx(0, 0)] = 1;
        clicks[idx(0, last)] = 1;
        clicks[idx(last, 0)] = 1;
        clicks[idx(last, last)] = 1;
        clicks[idx(mid, mid)] = 1;
        break;
      default: // Ring of alternating border cells
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if ((r + c) % 2 === 0 && (r === 0 || r === last || c === 0 || c === last)) {
              clicks[idx(r, c)] = fillVal;
            }
          }
        }
        break;
    }
    return clicks;
  }

  function getTargetPatterns(size, rule, states) {
    const sys = grid(size, rule, states),
      blank = zeros(sys.m),
      used = new Set();
    const names = [
      '星芒中心',
      '对角双印',
      '南北共振',
      '东西对称',
      '四角封印',
      '斜线脉冲',
      '菱形阵列',
      '五星聚能',
      '边界交错',
    ];
    const patterns = [];
    for (let k = 0; k < 9; k++) {
      const standard = size === 3 && rule === 'cross';
      const preset = CLASSIC_3X3_PATTERNS[k];
      const clicks = buildSeededPattern(size, k, 1);
      let target = standard ? [...preset.bits].map((x) => +x * (states - 1)) : sys.project(clicks);
      const taken = (t) => !t.some(Boolean) || used.has(t.join(''));
      if (taken(target)) {
        for (let j = 0; j < sys.m; j++) {
          const other = sys.apply(target, j);
          if (!taken(other)) {
            target = other;
            break;
          }
        }
      }
      if (taken(target)) continue;
      used.add(target.join(''));
      const solution = sys.solve(blank, target);
      if (solution.ok)
        patterns.push({
          name: standard ? preset.name : names[k],
          target,
          optimal: solution.exact ? solution.steps : null,
        });
    }
    return patterns;
  }

  // A share contains only the puzzle, never the private history or answer.
  const rules = ['cross', 'moore', 'torus'];
  function digits(s, m, p) {
    if (
      typeof s !== 'string' ||
      s.length !== m ||
      [...s].some((c) => !['0', '1', '2'].includes(c) || Number(c) >= p)
    )
      throw new Error('Invalid cell');
    return Array.from(s, Number);
  }
  function pack(a) {
    const obj = { v: 2, s: a.n, r: a.rule, k: a.p, b: a.start.join(''), t: a.target.join('') };
    if (a.rule === 'graph') {
      obj.g = a.points;
      obj.e = a.edges;
    }
    return (
      '#flip=' + btoa(JSON.stringify(obj)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
    );
  }
  // A short, versioned wire format for QR symbols. The full JSON puzzle
  // format stays available for old links and embedded PNG metadata.
  const cardRules = [...rules, 'graph'];
  function compact(a) {
    const graph = a.rule === 'graph',
      side = graph ? a.points.length : a.n;
    const data = [1, side, cardRules.indexOf(a.rule), a.p];
    function add(values, p) {
      const step = p === 2 ? 8 : 5;
      for (let i = 0; i < values.length; i += step) {
        let v = 0;
        for (let j = 0; j < step && i + j < values.length; j++) v += values[i + j] * p ** j;
        data.push(v);
      }
    }
    add(a.start.concat(a.target), a.p);
    if (graph) {
      for (const [x, y] of a.points) {
        const value = x * 1024 + y;
        data.push(value >>> 16, (value >>> 8) & 255, value & 255);
      }
      const adj = zeros(side * side);
      for (const [i, j] of a.edges) adj[i * side + j] = 1;
      // Sparse graphs fit better as ordered pairs. Payload length alone
      // distinguishes this representation from a complete adjacency bitmap.
      if (2 * a.edges.length < Math.ceil(adj.length / 8)) {
        adj.forEach((edge, k) => {
          if (edge) data.push(Math.floor(k / side), k % side);
        });
      } else add(adj, 2);
    }
    return (
      '#p=' +
      btoa(String.fromCharCode(...data))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replace(/=+$/, '')
    );
  }
  function unpackCompact(code) {
    const raw = atob(code.replaceAll('-', '+').replaceAll('_', '/'));
    let offset = 0;
    function take() {
      if (offset >= raw.length) throw Error('Truncated card');
      return raw.charCodeAt(offset++);
    }
    if (take() !== 1) return null;
    const side = take(),
      rule = cardRules[take()],
      p = take(),
      graph = rule === 'graph';
    if (!rule || ![2, 3].includes(p) || (graph ? side < 2 || side > 32 : side < 3 || side > 12))
      return null;
    const m = graph ? side : side * side;
    function read(size, base) {
      const step = base === 2 ? 8 : 5,
        values = [];
      while (values.length < size) {
        let v = take();
        for (let k = 0; k < step && values.length < size; k++) {
          values.push(v % base);
          v = Math.floor(v / base);
        }
        if (v) throw Error('Invalid digits');
      }
      return values;
    }
    const digits = read(2 * m, p);
    const puzzle = { n: graph ? 0 : side, p, rule, start: digits.slice(0, m), target: digits.slice(m) };
    if (graph) {
      puzzle.points = range(side).map(() => {
        const v = take() * 65536 + take() * 256 + take();
        return [Math.floor(v / 1024), v % 1024];
      });
      if (raw.length - offset < Math.ceil((m * m) / 8)) {
        puzzle.edges = [];
        while (offset < raw.length) {
          const i = take(),
            j = take();
          if (i >= m || j >= m || i === j) return null;
          puzzle.edges.push([i, j]);
        }
      } else puzzle.edges = read(m * m, 2).flatMap((x, i) => (x ? [[Math.floor(i / m), i % m]] : []));
    }
    if (offset !== raw.length || compact(puzzle) !== '#p=' + code) return null;
    return unpack(pack(puzzle));
  }
  function unpack(input) {
    if (typeof input !== 'string' || input.length > 16000) return null;
    const small = input.trim().match(/#p=([a-zA-Z0-9_-]{1,480})$/);
    if (small) {
      try {
        return unpackCompact(small[1]);
      } catch {
        return null;
      }
    }
    const found = input.trim().match(/#(flip|state)=([a-zA-Z0-9+/_=-]+)$/);
    if (!found) return null;
    try {
      const obj = JSON.parse(atob(found[2].replaceAll('-', '+').replaceAll('_', '/')));
      const { s: n, r: rule, k: p } = obj,
        legacy = found[1] === 'state';
      if (![2, 3].includes(p) || (!legacy && obj.v !== 2)) return null;
      let m,
        graph = {};
      if (rule === 'graph' && !legacy) {
        if (
          !Array.isArray(obj.g) ||
          obj.g.length < 2 ||
          obj.g.length > 32 ||
          !Array.isArray(obj.e) ||
          obj.e.length > 992
        )
          return null;
        m = obj.g.length;
        const pair = (v, l, h) =>
          Array.isArray(v) && v.length === 2 && v.every((x) => Number.isInteger(x) && x >= l && x <= h);
        if (
          !obj.g.every((t) => pair(t, 0, 1000)) ||
          !obj.e.every((t) => pair(t, 0, m - 1) && t[0] !== t[1])
        )
          return null;
        if (new Set(obj.e.map((t) => t.join(','))).size !== obj.e.length) return null;
        graph = { points: obj.g, edges: obj.e };
      } else {
        if (!rules.includes(rule) || !Number.isInteger(n) || n < 3 || n > 12) return null;
        m = n * n;
      }
      return {
        n: rule === 'graph' ? 0 : n,
        rule,
        p,
        start: digits(obj.b, m, p),
        target: legacy ? zeros(m).fill(p - 1) : digits(obj.t, m, p),
        ...(legacy ? { legacy: true } : {}),
        ...graph,
      };
    } catch {
      return null;
    }
  }

  const api = {
    mod,
    getAffectedIndices,
    applyClick,
    applyClicks,
    solveBoard,
    analyzeSystem,
    isBoardSolved,
    generateSolvablePuzzle,
    getTargetPatterns,
    daily,
    pack,
    compact,
    unpack,
    rules,
  };
  root.GridSolver = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
