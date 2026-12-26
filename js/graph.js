/* Directed graphs. An undirected connection is stored as a reciprocal pair.
 * Geometry is deliberately independent of topology. */
(function (F, M) {
  'use strict';
  const { range, zeros, system } = M;
  function columns(graph) {
    const c = range(graph.points.length).map((i) => [i]);
    for (const [a, b] of graph.edges) c[a].push(b);
    return c;
  }
  function operator(puzzle) {
    return puzzle.rule === 'graph'
      ? system(columns(puzzle), puzzle.p)
      : M.grid(puzzle.n, puzzle.rule, puzzle.p);
  }
  const types = {
    dipper: '北斗',
    orbit: '星环',
    cube: '立方体',
    heart: '心跳',
    arrow: '单向回路',
    tree: '星树',
  };
  function preset(type, p = 2) {
    let points = [],
      pairs = [];
    const polar = (n, r, offset = 0) =>
      range(n).map((i) => [
        Math.round(500 + r * Math.sin((2 * Math.PI * (i + offset)) / n)),
        Math.round(500 - r * Math.cos((2 * Math.PI * (i + offset)) / n)),
      ]);
    switch (type) {
      case 'dipper':
        points = [
          [87, 717],
          [212, 530],
          [382, 486],
          [508, 365],
          [776, 287],
          [897, 539],
          [643, 628],
        ];
        pairs = [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 4],
          [4, 5],
          [5, 6],
          [6, 3],
        ];
        break;
      case 'cube':
        points = [
          [138, 247],
          [678, 247],
          [678, 812],
          [138, 812],
          [340, 90],
          [870, 90],
          [870, 654],
          [340, 654],
        ];
        for (let i = 0; i < 4; i++) pairs.push([i, (i + 1) % 4], [i + 4, ((i + 1) % 4) + 4], [i, i + 4]);
        break;
      case 'heart':
        points = [
          [500, 282],
          [323, 114],
          [120, 220],
          [104, 467],
          [285, 668],
          [500, 880],
          [715, 668],
          [896, 467],
          [880, 220],
          [677, 114],
        ];
        pairs = range(10).map((i) => [i, (i + 1) % 10]);
        break;
      case 'tree':
        points = [
          [500, 85],
          [271, 307],
          [729, 307],
          [119, 543],
          [361, 543],
          [633, 543],
          [876, 543],
          [95, 824],
          [368, 824],
          [628, 824],
          [898, 824],
        ];
        pairs = [
          [0, 1],
          [0, 2],
          [1, 3],
          [1, 4],
          [2, 5],
          [2, 6],
          [3, 7],
          [4, 8],
          [5, 9],
          [6, 10],
        ];
        break;
      default:
        points = polar(8, 384);
        points.push([500, 500]);
        pairs = range(8).map((i) => [i, (i + 1) % 8]);
        pairs.push([0, 8], [8, 4], [2, 8], [8, 6]);
    }
    const edges =
      type === 'arrow'
        ? pairs
        : pairs.flatMap(([a, b]) => [
            [a, b],
            [b, a],
          ]);
    const g = { points, edges, n: 0, rule: 'graph', p, start: zeros(points.length) };
    const sys = operator(g);
    g.target = sys.project(range(sys.m).map((i) => (i % 3 === 1 || i === 0 ? 1 : 0)));
    if (!g.target.some(Boolean)) g.target = sys.apply(g.start, 0);
    return g;
  }
  const radius = (m) => (m <= 10 ? 56 : m <= 16 ? 47 : 36);
  const pos = (v) => v / 10 + '%';
  function lines(g, active = -1) {
    const m = g.points.length,
      r = radius(m);
    const edges = new Set(g.edges.map((e) => e.join(',')));
    let html = '';
    for (const [a, b] of g.edges) {
      const pair = edges.has([b, a].join(','));
      if (pair && b < a) continue;
      const [x, y] = g.points[a],
        [X, Y] = g.points[b];
      const theta = Math.atan2(Y - y, X - x),
        dx = Math.cos(theta),
        dy = Math.sin(theta);
      const tx = X - dx * (r + 7),
        ty = Y - dy * (r + 7);
      const lit = a === active || (pair && b === active);
      html +=
        '<g class="' +
        (lit ? 'sending' : '') +
        '"><path d="M' +
        x +
        ' ' +
        y +
        ' L' +
        (pair ? X : tx) +
        ' ' +
        (pair ? Y : ty) +
        '"/>';
      if (!pair)
        html +=
          '<polygon points="0 0,-34 -18,-34 18" transform="translate(' +
          tx +
          ' ' +
          ty +
          ') rotate(' +
          (theta * 180) / Math.PI +
          ')"/>';
      html += '</g>';
    }
    return html;
  }
  function diagram(g, values, interactive = false) {
    const d = pos(2 * radius(g.points.length));
    return (
      '<div class="nodes"><svg viewBox="0 0 1000 1000" aria-hidden="true">' +
      lines(g) +
      '</svg>' +
      g.points
        .map(([x, y], i) => {
          const tag = interactive ? 'button' : 'i';
          return (
            '<' +
            tag +
            ' class="node" data-j="' +
            i +
            '" data-v="' +
            values[i] +
            '" style="left:' +
            pos(x) +
            ';top:' +
            pos(y) +
            ';width:' +
            d +
            '" aria-label="节点 ' +
            (i + 1) +
            '，状态 ' +
            values[i] +
            '"><span></span></' +
            tag +
            '>'
          );
        })
        .join('') +
      '</div>'
    );
  }
  F.graph = { operator, diagram, preset, types, lines, radius };
})(Flip, FlipMath);
