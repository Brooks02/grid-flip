/* Puzzle composer. Pressing or painting always edits a single cell here.
 * The circuit editor shares exactly the same transition system with Play. */
(function (F, M, S) {
  'use strict';
  const { $, on, all, bind, btn, icon, segment, choose, toast, mini, graph } = F;
  const { zeros, range, equal } = M;
  const presets = {
    heart: ['0000000', '0110110', '1111111', '1111111', '0111110', '0011100', '0001000'],
    alien: [
      '001000100',
      '000101000',
      '001111100',
      '011111110',
      '110111011',
      '111111111',
      '101000101',
      '001101100',
      '000000000',
    ],
    star: ['0001000', '0011100', '1111111', '0111110', '0011100', '0110110', '0100010'],
    cat: [
      '010000010',
      '011000110',
      '011111110',
      '111111111',
      '110111011',
      '111101111',
      '011111110',
      '001111100',
      '000000000',
    ],
  };
  function stamp(key) {
    const a = presets[key];
    return {
      n: a.length,
      p: 2,
      rule: 'cross',
      start: zeros(a.length ** 2),
      target: [...a.join('')].map(Number),
    };
  }
  const restore = (key) => S.unpack(F.load(key, ''));
  let pixel = restore('flip-pixel-v2') || stamp('heart');
  let network = restore('flip-graph-v2') || graph.preset('dipper');
  let isGraph = F.load('flip-kind-v2', false) === true,
    part = 'target',
    tool = 'paint',
    selected = -1;
  let undo = [],
    redo = [],
    stroke = null,
    changed = [],
    pending = null;
  const get = () => (isGraph ? network : pixel);
  const put = (g) => {
    if (g.rule === 'graph') network = g;
    else pixel = g;
    isGraph = g.rule === 'graph';
  };
  function save() {
    F.save(isGraph ? 'flip-graph-v2' : 'flip-pixel-v2', S.pack(get()));
    F.save('flip-kind-v2', isGraph);
  }
  function snapshot() {
    return [S.pack(get()), part];
  }
  function restoreState([hash, side]) {
    const puzzle = S.unpack(hash);
    if (!puzzle) return;
    put(puzzle);
    part = side;
    selected = -1;
    tool = 'paint';
    changed = [];
    save();
    render();
  }
  function push() {
    const now = snapshot();
    if (undo.at(-1)?.[0] !== now[0]) undo.push(now);
    if (undo.length > 100) undo.shift();
    redo = [];
    changed = [];
  }
  function enter(opts) {
    if (opts?.puzzle) {
      push();
      put(S.unpack(S.pack(opts.puzzle)));
      part = opts.part || 'target';
      tool = 'paint';
      save();
    }
    selected = -1;
    render();
  }
  function leave() {
    stroke = null;
    clearTimeout(pending);
    selected = -1;
    save();
  }
  function render() {
    const g = get();
    $('make').innerHTML =
      '<div class="workspaceHead"><div><h1>造物台</h1><p class="copy">画一个目标，或自己决定哪些点互相影响。</p></div><div class="row">' +
      btn('importPuzzle', '导入题卡', 'load') +
      btn('useGame', '从掌机载入', 'pad') +
      '</div></div>' +
      '<div id="studio" class="workspace"><section class="panel sheet workBoard">' +
      '<div class="pair">' +
      segment('part', { start: '起点', target: '目标' }, part) +
      '<div class="row clickBars"><button id="undoPaint" class="squareBtn" aria-label="撤销编辑" title="撤销编辑">' +
      icon('undo') +
      '</button>' +
      '<button id="redoPaint" class="squareBtn" aria-label="恢复编辑" title="恢复编辑" style="scale:-1 1">' +
      icon('undo') +
      '</button></div></div>' +
      (isGraph
        ? segment(
            'graphMode',
            { paint: '涂色', add: '加点', wire: '连线', direct: '单向', move: '移动', erase: '删点' },
            tool,
          )
        : '') +
      '<div class="inset editSpace"><div id="surface"></div></div>' +
      '<div class="pair"><span id="studioNote"></span><div class="row clickBars">' +
      btn('wipe', '清空') +
      btn('fill', '填满') +
      btn('invert', '反相') +
      '</div></div></section>' +
      '<div class="panel sheet kit">' +
      segment(
        'kind',
        { grid: icon('grid') + '像素画', graph: icon('graph') + '星链' },
        isGraph ? 'graph' : 'grid',
      ) +
      (isGraph
        ? '<div class="section"><h3>星链模板</h3><div id="shapes">' +
          Object.entries(graph.types)
            .map(([k, n]) => '<button class="action" data-graph="' + k + '">' + n + '</button>')
            .join('') +
          '</div></div>'
        : '<div class="section"><div class="pair"><h3>画布与规则</h3><select id="makeSize" aria-label="画布尺寸">' +
          range(10)
            .map(
              (i) =>
                '<option ' +
                (g.n === i + 3 ? 'selected' : '') +
                ' value="' +
                (i + 3) +
                '">' +
                (i + 3) +
                ' × ' +
                (i + 3) +
                '</option>',
            )
            .join('') +
          '</select></div>' +
          segment('makeRule', { cross: '十字', moore: '九宫', torus: '环形' }, g.rule) +
          '</div>') +
      segment('makeP', { 2: '二态', 3: '三态' }, g.p) +
      (!isGraph
        ? '<div class="section"><div class="pair"><h3>图案印章</h3><span class="micro">自动调整画布尺寸</span></div><div class="stamps">' +
          Object.entries({ heart: '爱心', alien: '访客', cat: '小猫', star: '星星', glyph: '单字' })
            .map(([k, name]) => '<button data-stamp="' + k + '" class="action">' + name + '</button>')
            .join('') +
          '</div></div>'
        : '<p class="text">点击会改变自身和所有出边指向的节点。无箭头的连线可以双向传递。</p>') +
      '<div class="summary"><div class="pair" id="quality" role="status"></div><p class="micro" id="analysis"></p><div class="row" id="fixOps"></div></div>' +
      '<div class="mainActions">' +
      btn('tryPuzzle', '放入掌机', 'play', 'primary') +
      btn('sharePuzzle', '分享', 'share') +
      btn('shufflePuzzle', '换一题', 'dice') +
      '</div></div></div>';
    const kindButton = (kind) => {
      if (isGraph === (kind === 'graph')) return;
      push();
      isGraph = kind === 'graph';
      selected = -1;
      tool = 'paint';
      save();
      render();
    };
    choose('kind', kindButton);
    choose('part', (v) => {
      part = v;
      changed = [];
      selected = -1;
      refresh();
    });
    choose('makeP', (v) => {
      if (g.p === +v) return;
      push();
      g.p = +v;
      for (const side of ['start', 'target']) g[side] = g[side].map((x) => Math.min(x, g.p - 1));
      refresh();
    });
    if (isGraph) {
      choose('graphMode', (v) => {
        selected = -1;
        tool = v;
        surface();
        note();
      });
      bind('[data-graph]', (b) => {
        push();
        put(graph.preset(b.dataset.graph, g.p));
        selected = -1;
        part = 'target';
        tool = 'paint';
        save();
        render();
      });
    } else {
      choose('makeRule', (v) => {
        if (g.rule === v) return;
        push();
        g.rule = v;
        refresh();
      });
      $('makeSize').onchange = (e) => {
        push();
        resizeGrid(Number(e.target.value));
        refresh();
      };
      bind('[data-stamp]', (b) => {
        const k = b.dataset.stamp;
        if (k === 'glyph') {
          glyph();
          return;
        }
        push();
        const t = stamp(k);
        resizeGrid(t.n);
        get()[part] = t.target;
        save();
        render();
      });
    }
    on('undoPaint', () => {
      if (undo.length) {
        redo.push(snapshot());
        restoreState(undo.pop());
      }
    });
    on('redoPaint', () => {
      if (redo.length) {
        undo.push(snapshot());
        restoreState(redo.pop());
      }
    });
    for (const [id, fn] of [
      ['wipe', () => 0],
      ['fill', () => g.p - 1],
      ['invert', (v) => g.p - 1 - v],
    ]) {
      on(id, () => {
        push();
        g[part] = g[part].map(fn);
        refresh();
      });
    }
    on('tryPuzzle', () => F.play.openPuzzle(g));
    on('sharePuzzle', () => F.cards.share(g));
    on('importPuzzle', F.cards.importDialog);
    on('useGame', () => enter({ puzzle: F.play.current() }));
    on('shufflePuzzle', () => {
      push();
      const sys = graph.operator(g);
      for (let k = 0; k < 10; k++) {
        g.target = sys.project(
          range(sys.m).map(() => (Math.random() < 0.27 ? 1 : 0)),
          g.start,
        );
        if (!equal(g.start, g.target)) break;
      }
      if (equal(g.start, g.target)) g.target = sys.apply(g.start, 0);
      part = 'target';
      selected = -1;
      tool = 'paint';
      save();
      render();
    });
    refresh();
  }
  function resizeGrid(n) {
    const g = get();
    if (n === g.n) return;
    const delta = Math.floor((n - g.n) / 2);
    for (const side of ['start', 'target']) {
      const a = zeros(n * n);
      g[side].forEach((v, i) => {
        const x = (i % g.n) + delta,
          y = Math.floor(i / g.n) + delta;
        if (x >= 0 && x < n && y >= 0 && y < n) a[x + n * y] = v;
      });
      g[side] = a;
    }
    g.n = n;
  }
  function glyph() {
    F.dialog(
      '把一个字做成关卡',
      '<p>输入一个字或字母，用 12×12 像素描出来。笔画少的字更清楚。</p>' +
        '<input style="width:100%;text-align:center;font-size:26px;height:64px" type="text" maxlength="2" id="letter" aria-label="单字" value="光">' +
        btn('stampChar', '印到画布', 'pen', 'block primary'),
    );
    $('letter').select();
    on('stampChar', () => {
      const char = Array.from($('letter').value.trim())[0];
      if (!char) return;
      const c = document.createElement('canvas');
      c.width = c.height = 120;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = 'black';
      ctx.font = 'bold 111px "Microsoft YaHei",sans-serif';
      const box = ctx.measureText(char);
      ctx.fillText(
        char,
        (120 - box.actualBoundingBoxRight + box.actualBoundingBoxLeft) / 2,
        (120 + box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2,
      );
      const data = ctx.getImageData(0, 0, 120, 120).data;
      const arr = range(144).map((i) => {
        const x = (i % 12) * 10,
          y = Math.floor(i / 12) * 10;
        let a = 0;
        for (let j = y; j < y + 10; j++) for (let k = x; k < x + 10; k++) a += data[4 * (j * 120 + k) + 3];
        return a >= 25500 * 0.32 ? 1 : 0;
      });
      push();
      resizeGrid(12);
      get()[part] = arr;
      F.close();
      save();
      render();
    });
    $('letter').onkeydown = (e) => {
      if (e.key === 'Enter' && !e.isComposing) $('stampChar').click();
    };
  }
  function note() {
    const prefix = selected >= 0 ? '再点终点，再次连接可删除。' : '先选起点，再选终点。';
    $('studioNote').textContent = isGraph
      ? {
          paint: '点击节点改变状态。',
          add: '点击空白处添加，最多 32 个点。',
          move: '拖动节点，或先点节点再点空白处。',
          erase: '点选要删除的节点。',
          wire: prefix,
          direct: prefix,
        }[tool]
      : '点按或拖动涂格，' + (pixel.p === 2 ? '再点一次擦除。' : '按 0 → 1 → 2 循环。');
  }
  function refresh() {
    surface();
    note();
    analyze();
    save();
  }
  function analyze() {
    const g = get(),
      sys = graph.operator(g);
    const s = sys.solve(g.start, g.target),
      empty = equal(g.start, g.target);
    const verdict = empty ? '起点与目标相同' : s.ok ? '图案可达' : '图案不可达';
    $('quality').innerHTML =
      '<span class="' +
      (s.ok && !empty ? 'good' : 'bad') +
      '">' +
      verdict +
      '</span>' +
      '<span class="num">' +
      (s.ok && !empty ? F.describe(s) : '秩 ' + sys.rank + ' / ' + sys.m) +
      '</span>';
    $('analysis').textContent = empty
      ? '改动一个格子，或者点「换一题」生成可玩的目标。'
      : s.ok
        ? (sys.d
            ? '共有 ' + sys.denom.toLocaleString() + ' 种点击组合。'
            : '每种目标都有唯一的点击组合。') + (changed.length ? '已调整 ' + changed.length + ' 格。' : '')
        : '起点和目标违反了同一条不变量约束。可以改动目标，或查看原因。';
    $('fixOps').innerHTML =
      (!s.ok ? btn('repair', '修复目标', 'spark') : '') +
      btn('reason', s.ok ? '查看数学原理' : '查看证明', 'lab', 'link');
    if (!s.ok)
      on('repair', () => {
        const fixed = sys.playableRepair(g.start, g.target);
        push();
        g.target = fixed.board;
        changed = fixed.edits;
        part = 'target';
        selected = -1;
        tool = 'paint';
        save();
        render();
        toast((fixed.exact ? '保留挑战，最少改动 ' : '已改动 ') + changed.length + ' 格，撤销可恢复');
      });
    on('reason', () => F.proof(S.unpack(S.pack(g))));
    $('tryPuzzle').disabled = empty || !s.ok;
    $('tryPuzzle').title = empty ? '先画出不同的目标' : s.ok ? '开始挑战' : '请先修复目标';
    $('undoPaint').disabled = !undo.length;
    $('redoPaint').disabled = !redo.length;
    for (const b of all('#part button')) {
      const k = b.dataset.v;
      b.innerHTML = (isGraph ? '' : mini(g[k], g.n)) + (k === 'start' ? '起点' : '目标');
    }
  }
  function surface() {
    const g = get(),
      host = $('surface');
    host.onpointerdown = host.onpointermove = host.onpointerup = host.onpointercancel = host.onclick = null;
    if (isGraph) {
      host.innerHTML = graph.diagram(g, g[part], true);
      const box = host.firstElementChild;
      all('button', box).forEach((b, i) => {
        b.classList.toggle('selected', i === selected);
        b.classList.toggle('edited', changed.includes(i));
        b.firstElementChild.textContent = i + 1;
      });
      graphEdit(host, box, g);
      return;
    }
    host.innerHTML =
      '<div class="pixels" style="--k:' +
      g.n +
      ';--chasm:' +
      (g.n > 8 ? 3 : 5) +
      'px;--curve:' +
      Math.round(38 / g.n) +
      'px">' +
      g[part]
        .map(
          (v, i) =>
            '<button class="' +
            (changed.includes(i) ? 'edited' : '') +
            '" data-j="' +
            i +
            '" data-v="' +
            v +
            '" aria-label="' +
            F.locationOf(i, g.n) +
            '，状态 ' +
            v +
            '"></button>',
        )
        .join('') +
      '</div>';
    const cells = all('button', host);
    function paint(i) {
      if (!stroke || stroke.seen.has(i) || !cells[i]) return;
      stroke.seen.add(i);
      g[part][i] = stroke.v;
      cells[i].dataset.v = stroke.v;
      cells[i].setAttribute('aria-label', F.locationOf(i, g.n) + '，状态 ' + stroke.v);
    }
    host.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0 || !e.target.closest('button')) return;
      const i = +e.target.closest('button').dataset.j;
      push();
      cells.forEach((b) => b.classList.remove('edited'));
      stroke = { seen: new Set(), v: (g[part][i] + 1) % g.p };
      host.setPointerCapture(e.pointerId);
      paint(i);
    };
    host.onpointermove = (e) => {
      if (!stroke || !e.isPrimary) return;
      const b = document.elementFromPoint(e.clientX, e.clientY)?.closest('button[data-j]');
      if (b && host.contains(b)) paint(+b.dataset.j);
    };
    host.onpointerup = host.onpointercancel = () => {
      if (stroke) {
        stroke = null;
        analyze();
        save();
      }
    };
    host.onclick = (e) => {
      if (e.detail !== 0 || !e.target.closest('button')) return;
      const i = +e.target.closest('button').dataset.j;
      push();
      g[part][i] = (g[part][i] + 1) % g.p;
      refresh();
      all('button', host)[i].focus();
    };
  }
  function graphEdit(host, box, g) {
    let drag = null,
      skip = false;
    const coords = (e) => {
      const r = box.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top].map((v) =>
        Math.round(Math.max(65, Math.min(935, (v / r.width) * 1000))),
      );
    };
    const free = (xy, ignore = -1) =>
      g.points.every(
        ([x, y], j) =>
          j === ignore || Math.hypot(x - xy[0], y - xy[1]) > 2 * graph.radius(g.points.length) + 7,
      );
    host.onpointerdown = (e) => {
      if (tool !== 'move' || !e.target.closest('.node')) return;
      const i = +e.target.closest('.node').dataset.j;
      drag = { i, x: e.clientX, y: e.clientY, moved: false };
      host.setPointerCapture(e.pointerId);
    };
    host.onpointermove = (e) => {
      if (!drag) return;
      const pos = coords(e);
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 4 || !free(pos, drag.i)) return;
      if (!drag.moved) push();
      drag.moved = true;
      g.points[drag.i] = pos;
      const b = all('.node', box)[drag.i];
      b.style.left = pos[0] / 10 + '%';
      b.style.top = pos[1] / 10 + '%';
      box.firstElementChild.innerHTML = graph.lines(g);
    };
    host.onpointerup = host.onpointercancel = () => {
      if (!drag) return;
      const { i, moved } = drag;
      drag = null;
      selected = moved ? -1 : i;
      skip = true;
      setTimeout(() => {
        skip = false;
      }, 0);
      refresh();
    };
    host.onclick = (e) => {
      if (skip) return;
      const node = e.target.closest('.node'),
        i = node ? +node.dataset.j : -1;
      if (tool === 'move') {
        if (i >= 0) selected = i;
        else if (selected >= 0 && free(coords(e), selected)) {
          push();
          g.points[selected] = coords(e);
          selected = -1;
        }
      } else if (tool === 'add') {
        if (g.points.length >= 32) {
          toast('最多 32 个节点');
          return;
        }
        if (!free(coords(e))) {
          toast('离其他节点太近了');
          return;
        }
        push();
        g.points.push(coords(e));
        g.start.push(0);
        g.target.push(0);
      } else if (i < 0) {
        selected = -1;
      } else if (tool === 'paint') {
        push();
        g[part][i] = (g[part][i] + 1) % g.p;
      } else if (tool === 'erase') {
        if (g.points.length <= 2) {
          toast('至少保留两个点');
          return;
        }
        push();
        for (const arr of [g.points, g.start, g.target]) arr.splice(i, 1);
        g.edges = g.edges
          .filter((pair) => !pair.includes(i))
          .map((pair) => pair.map((v) => (v > i ? v - 1 : v)));
      } else if (selected < 0) {
        selected = i;
      } else if (selected === i) {
        selected = -1;
      } else {
        push();
        const from = selected;
        selected = -1;
        const ab = ([a, b]) => from === a && i === b,
          ba = ([a, b]) => from === b && i === a;
        const f = g.edges.some(ab),
          rev = g.edges.some(ba);
        if (tool === 'wire') {
          g.edges = g.edges.filter((e) => !ab(e) && !ba(e));
          if (!f || !rev) g.edges.push([from, i], [i, from]);
        } else if (f) g.edges = g.edges.filter((e) => !ab(e));
        else g.edges.push([from, i]);
      }
      refresh();
      if (e.detail === 0 && i >= 0) all('.node', host)[i]?.focus();
    };
  }
  F.make = { enter, leave };
})(Flip, FlipMath, GridSolver);
