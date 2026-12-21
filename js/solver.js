/**
 * FLIP LAB — GF(2) / GF(3) Linear Algebra Solver, Diagnostics & Pattern Generator
 * Supports cross (orthogonal), moore (8-neighbor), and torus (wrap-around) rules.
 */
(function (root) {
  'use strict';

  function mod(n, p) {
    return ((n % p) + p) % p;
  }

  function modInv(a, p) {
    const v = mod(a, p);
    if (p === 2) return v === 1 ? 1 : 0;
    if (p === 3) return v === 1 ? 1 : v === 2 ? 2 : 0;
    for (let x = 1; x < p; x++) {
      if ((v * x) % p === 1) return x;
    }
    return 0;
  }

  /**
   * Returns sorted unique indices affected when clicking cell `index`.
   * @param {number} index
   * @param {number} size
   * @param {'cross'|'moore'|'torus'} rule
   * @returns {number[]}
   */
  function getAffectedIndices(index, size, rule) {
    const total = size * size;
    if (index < 0 || index >= total) return [];
    const r = Math.floor(index / size);
    const c = index % size;
    const set = new Set([index]);

    if (rule === 'moore') {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            set.add(nr * size + nc);
          }
        }
      }
    } else if (rule === 'torus') {
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (const [dr, dc] of dirs) {
        set.add(mod(r + dr, size) * size + mod(c + dc, size));
      }
    } else {
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          set.add(nr * size + nc);
        }
      }
    }

    return Array.from(set).sort((a, b) => a - b);
  }

  function applyClick(board, index, size, rule, states) {
    const p = states === 3 ? 3 : 2;
    const next = board.slice();
    const affected = getAffectedIndices(index, size, rule);
    for (let i = 0; i < affected.length; i++) {
      next[affected[i]] = mod(next[affected[i]] + 1, p);
    }
    return next;
  }

  function applyClicks(board, clickCounts, size, rule, states) {
    const p = states === 3 ? 3 : 2;
    const next = board.slice();
    for (let i = 0; i < clickCounts.length; i++) {
      const cnt = mod(clickCounts[i], p);
      if (cnt === 0) continue;
      const affected = getAffectedIndices(i, size, rule);
      for (let j = 0; j < affected.length; j++) {
        next[affected[j]] = mod(next[affected[j]] + cnt, p);
      }
    }
    return next;
  }

  function buildAugmentedMatrix(board, target, size, rule, p) {
    const n = size * size;
    const mat = Array.from({ length: n }, () => new Array(n + 1).fill(0));

    for (let col = 0; col < n; col++) {
      const affected = getAffectedIndices(col, size, rule);
      for (let i = 0; i < affected.length; i++) {
        mat[affected[i]][col] = 1;
      }
    }

    for (let row = 0; row < n; row++) {
      const tVal = Array.isArray(target) ? target[row] : target;
      mat[row][n] = mod(tVal - board[row], p);
    }

    return mat;
  }

  /**
   * Solves A * x = (target - board) mod p via Gauss-Jordan elimination.
   * Returns { solvable, clicks, totalClicks, freeCount, rank, sizeN }.
   */
  function solveBoard(board, target, size, rule, states) {
    const p = states === 3 ? 3 : 2;
    const n = size * size;
    const mat = buildAugmentedMatrix(board, target, size, rule, p);

    const pivotColForRow = new Array(n).fill(-1);
    const isPivotCol = new Array(n).fill(false);
    let pivotRow = 0;

    for (let col = 0; col < n && pivotRow < n; col++) {
      let sel = -1;
      for (let r = pivotRow; r < n; r++) {
        if (mat[r][col] !== 0) {
          sel = r;
          break;
        }
      }
      if (sel === -1) continue;

      if (sel !== pivotRow) {
        const tmp = mat[sel];
        mat[sel] = mat[pivotRow];
        mat[pivotRow] = tmp;
      }

      const inv = modInv(mat[pivotRow][col], p);
      for (let c = col; c <= n; c++) {
        mat[pivotRow][c] = mod(mat[pivotRow][c] * inv, p);
      }

      for (let r = 0; r < n; r++) {
        if (r === pivotRow || mat[r][col] === 0) continue;
        const factor = mat[r][col];
        for (let c = col; c <= n; c++) {
          mat[r][c] = mod(mat[r][c] - factor * mat[pivotRow][c], p);
        }
      }

      pivotColForRow[pivotRow] = col;
      isPivotCol[col] = true;
      pivotRow++;
    }

    const rank = pivotRow;
    const nullity = n - rank;

    for (let r = pivotRow; r < n; r++) {
      if (mat[r][n] !== 0) {
        return {
          solvable: false,
          clicks: null,
          totalClicks: 0,
          freeCount: nullity,
          rank,
          sizeN: n,
        };
      }
    }

    const freeCols = [];
    for (let c = 0; c < n; c++) {
      if (!isPivotCol[c]) freeCols.push(c);
    }

    const particular = new Array(n).fill(0);
    for (let r = 0; r < pivotRow; r++) {
      particular[pivotColForRow[r]] = mat[r][n];
    }

    let best = particular;
    let bestSum = particular.reduce((a, b) => a + b, 0);

    const combos = Math.pow(p, freeCols.length);
    if (freeCols.length > 0 && combos <= 4096) {
      const candidate = new Array(n);
      const freeVals = new Array(freeCols.length).fill(0);

      for (let mask = 1; mask < combos; mask++) {
        let tmp = mask;
        for (let f = 0; f < freeCols.length; f++) {
          freeVals[f] = tmp % p;
          tmp = Math.floor(tmp / p);
        }

        for (let i = 0; i < n; i++) candidate[i] = 0;
        let currentSum = 0;
        for (let f = 0; f < freeCols.length; f++) {
          candidate[freeCols[f]] = freeVals[f];
          currentSum += freeVals[f];
        }

        for (let r = 0; r < pivotRow; r++) {
          const pc = pivotColForRow[r];
          let val = mat[r][n];
          for (let f = 0; f < freeCols.length; f++) {
            const fc = freeCols[f];
            if (mat[r][fc] !== 0 && freeVals[f] !== 0) {
              val -= mat[r][fc] * freeVals[f];
            }
          }
          val = mod(val, p);
          candidate[pc] = val;
          currentSum += val;
          if (currentSum >= bestSum) break;
        }

        if (currentSum < bestSum) {
          bestSum = currentSum;
          best = candidate.slice();
        }
      }
    }

    return {
      solvable: true,
      clicks: best,
      totalClicks: bestSum,
      freeCount: freeCols.length,
      rank,
      sizeN: n,
    };
  }

  /**
   * Computes algebraic properties of the linear operator A over GF(states).
   */
  function analyzeSystem(size, rule, states) {
    const p = states === 3 ? 3 : 2;
    const n = size * size;
    const zeros = new Array(n).fill(0);
    const res = solveBoard(zeros, zeros, size, rule, p);
    const nullity = n - res.rank;
    return {
      size,
      rule,
      states: p,
      sizeN: n,
      rank: res.rank,
      nullity,
      invertible: nullity === 0,
      reachableDenom: Math.pow(p, nullity),
    };
  }

  function isBoardSolved(board, target) {
    for (let i = 0; i < board.length; i++) {
      const tVal = Array.isArray(target) ? target[i] : target;
      if (board[i] !== tVal) return false;
    }
    return true;
  }

  function generateSolvablePuzzle(size, rule, states, targetValue, scrambleClicks) {
    const p = states === 3 ? 3 : 2;
    const n = size * size;
    const targetVal = mod(targetValue, p);
    const clicksGoal = Math.max(1, Math.min(scrambleClicks || 3, n * (p - 1)));

    for (let attempt = 0; attempt < 25; attempt++) {
      const board = new Array(n).fill(targetVal);
      const clickCounts = new Array(n).fill(0);

      let placed = 0;
      let guard = 0;
      while (placed < clicksGoal && guard < 200) {
        guard++;
        const idx = Math.floor(Math.random() * n);
        if (p === 2 && clickCounts[idx] >= 1) continue;
        if (p === 3 && clickCounts[idx] >= 2) continue;
        clickCounts[idx]++;
        placed++;
      }

      for (let idx = 0; idx < n; idx++) {
        const cnt = clickCounts[idx];
        if (cnt === 0) continue;
        const affected = getAffectedIndices(idx, size, rule);
        for (let j = 0; j < affected.length; j++) {
          board[affected[j]] = mod(board[affected[j]] - cnt, p);
        }
      }

      if (!isBoardSolved(board, targetVal)) {
        return board;
      }
    }

    const center = Math.floor(n / 2);
    const fallback = new Array(n).fill(targetVal);
    const affected = getAffectedIndices(center, size, rule);
    for (let i = 0; i < affected.length; i++) {
      fallback[affected[i]] = mod(fallback[affected[i]] - 1, p);
    }
    return fallback;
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

  /**
   * Returns 9 guaranteed-solvable target patterns starting from all-0.
   * Each item: { name, target: number[], optimal: number }
   */
  function getTargetPatterns(size, rule, states) {
    const p = states === 3 ? 3 : 2;
    const fillVal = p === 3 ? 2 : 1;
    const n = size * size;
    const zeros = new Array(n).fill(0);

    if (size === 3 && rule === 'cross') {
      return CLASSIC_3X3_PATTERNS.map((item) => {
        const target = item.bits.split('').map((ch) => (ch === '1' ? fillVal : 0));
        const sol = solveBoard(zeros, target, size, rule, p);
        return {
          name: item.name,
          target,
          optimal: sol.solvable ? sol.totalClicks : 0,
        };
      });
    }

    const names = [
      '星芒中心', '对角双印', '南北共振',
      '东西对称', '四角封印', '斜线脉冲',
      '菱形阵列', '五星聚能', '边界交错',
    ];
    const used = new Set();
    const out = [];

    for (let k = 0; k < 9; k++) {
      let clicks = buildSeededPattern(size, k, p === 3 ? 1 : 1);
      let target = applyClicks(zeros, clicks, size, rule, p);
      let key = target.join('');

      // Ensure non-zero and distinct patterns
      if (isBoardSolved(target, 0) || used.has(key)) {
        for (let alt = 0; alt < n; alt++) {
          const tweaked = clicks.slice();
          tweaked[alt] = mod(tweaked[alt] + 1, p);
          const cand = applyClicks(zeros, tweaked, size, rule, p);
          const cKey = cand.join('');
          if (!isBoardSolved(cand, 0) && !used.has(cKey)) {
            target = cand;
            key = cKey;
            break;
          }
        }
      }

      used.add(key);
      const sol = solveBoard(zeros, target, size, rule, p);
      out.push({
        name: names[k],
        target,
        optimal: sol.solvable ? sol.totalClicks : 0,
      });
    }

    return out;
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
  };

  root.GridSolver = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
