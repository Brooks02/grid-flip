/* Connected components and exact distances on the 3x3 and 4x4 binary boards.
 * BFS over actual positions, independent of the field solver used in Play.
 * A coset translates the same search tree by XOR with its representative. */
(function (root) {
  'use strict';
  function universe(n) {
    if (![3, 4].includes(n)) throw new RangeError('Choose 3 or 4');
    const m = n * n,
      N = 2 ** m;
    const encode = (arr) => arr.reduce((v, x, i) => v | (x << i), 0);
    const decode = (v) => Array.from({ length: m }, (_, i) => (v >> i) & 1);
    const toggles = Array.from({ length: m }, (_, i) => {
      let mask = 1 << i;
      if (i % n > 0) mask |= 1 << (i - 1);
      if (i % n < n - 1) mask |= 1 << (i + 1);
      if (i >= n) mask |= 1 << (i - n);
      if (i < m - n) mask |= 1 << (i + n);
      return mask;
    });
    const parent = new Int32Array(N).fill(-1),
      move = new Int8Array(N).fill(-1),
      depth = new Int8Array(N).fill(-1);
    const nodes = [0],
      rings = [[0]];
    depth[0] = 0;
    for (let j = 0; j < nodes.length; j++) {
      const v = nodes[j],
        d = depth[v] + 1;
      toggles.forEach((mask, i) => {
        const w = v ^ mask;
        if (depth[w] !== -1) return;
        nodes.push(w);
        depth[w] = d;
        parent[w] = v;
        move[w] = i;
        (rings[d] ??= []).push(w);
      });
    }
    const component = new Int8Array(N).fill(-1),
      bases = [];
    for (let i = 0; i < N; i++)
      if (component[i] === -1) {
        const k = bases.length;
        bases.push(i);
        for (const x of nodes) component[x ^ i] = k;
      }
    function path(start, target) {
      let t = start ^ target;
      if (depth[t] === -1) return null;
      const history = [];
      while (t) {
        history.push({ v: t ^ start, i: move[t] });
        t = parent[t];
      }
      history.push({ v: start, i: -1 });
      return history.reverse();
    }
    // d(v,goal) = d(0,v XOR goal). A move is on some shortest
    // continuation precisely when it cuts that distance by one.
    function trace(start, target, moves) {
      let v = start;
      const min = depth[start ^ target];
      if (min < 0) return null;
      const list = [{ v, i: -1, left: min, extra: 0 }];
      for (const i of moves) {
        if (!Number.isInteger(i) || i < 0 || i >= m) return null;
        v ^= toggles[i];
        const left = depth[v ^ target];
        list.push({ v, i, left, extra: list.length + left - min });
      }
      if (v !== target) return null;
      return { list, min, firstDetour: list.findIndex((s) => s.extra > 0) };
    }
    return { n, m, N, toggles, nodes, depth, component, rings, bases, encode, decode, path, trace };
  }
  root.FlipSpace = { universe };
  if (typeof module !== 'undefined') module.exports = root.FlipSpace;
})(globalThis);
