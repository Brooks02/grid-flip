/* Integer 3-D geometry for a closed cube surface: join two cells exactly
 * when they share an edge, including the twelve seams between faces. */
(function (root) {
  'use strict';
  const M = root.FlipMath || require('./engine');
  const axes = [
    [
      [0, 0, 1],
      [1, 0, 0],
      [0, -1, 0],
    ],
    [
      [1, 0, 0],
      [0, 0, -1],
      [0, -1, 0],
    ],
    [
      [0, 0, -1],
      [-1, 0, 0],
      [0, -1, 0],
    ],
    [
      [-1, 0, 0],
      [0, 0, 1],
      [0, -1, 0],
    ],
    [
      [0, 1, 0],
      [1, 0, 0],
      [0, 0, 1],
    ],
    [
      [0, -1, 0],
      [1, 0, 0],
      [0, 0, -1],
    ],
  ];
  const net = [
    [1, 1],
    [2, 1],
    [3, 1],
    [0, 1],
    [1, 0],
    [1, 2],
  ];
  const names = ['前', '右', '后', '左', '上', '下'];
  function point(face, x, y, r = 1) {
    const [normal, u, v] = axes[face];
    return normal.map((a, k) => r * a + x * u[k] + y * v[k]);
  }
  function cube(n) {
    if (![2, 3, 4].includes(n)) throw new Error('Invalid face size');
    const m = 6 * n * n,
      adj = M.range(m).map((i) => [i]),
      edges = new Map();
    const cells = M.range(m).map((i) => {
      const f = Math.floor(i / (n * n)),
        c = i % n,
        r = Math.floor(i / n) % n;
      const v = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => point(f, 2 * c + 1 - n + a, 2 * r + 1 - n + b, n));
      for (let j = 0; j < 4; j++) {
        const label = [v[j].join(','), v[(j + 1) % 4].join(',')].sort().join('|');
        if (edges.has(label)) {
          const peer = edges.get(label);
          adj[i].push(peer);
          adj[peer].push(i);
          edges.delete(label);
        } else edges.set(label, i);
      }
      return { f, c, r, i, x: (2 * c + 1 - n) / n, y: (2 * r + 1 - n) / n };
    });
    if (edges.size || adj.some((a) => a.length !== 5)) throw new Error('Open seam');
    return { n, cells, sys: M.system(adj, 2) };
  }
  root.FlipSurface = { cube, axes, point, net, names };
  if (typeof module !== 'undefined') module.exports = root.FlipSurface;
})(globalThis);
