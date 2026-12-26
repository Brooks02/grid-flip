/* Proof viewer and matrix inspector share a live puzzle. */
(function (F, M, S) {
  'use strict';
  const { $, on, all, bind, btn, icon, segment, choose, mini, graph, toast } = F;
  let tab = 'proof',
    puz = null,
    sys,
    start,
    target,
    check,
    edit = false,
    flashed = [],
    last = -1,
    combo,
    hover = -1;
  const copy = (p) => S.unpack(S.pack(p));
  const preset = () => {
    const a = M.zeros(16);
    a[1] = 1;
    return { n: 4, rule: 'cross', p: 2, start: M.zeros(16), target: a };
  };
  function reset(p) {
    puz = copy(p);
    sys = graph.operator(puz);
    start = puz.start.slice();
    target = puz.target.slice();
    chooseCheck();
    last = -1;
    flashed = [];
    edit = false;
    hover = -1;
    combo = M.zeros(sys.m);
  }
  function chooseCheck() {
    const sol = sys.solve(start, target, true);
    const special = [...'0110100110010110'].map(Number);
    const use =
      puz.n === 4 &&
      puz.p === 2 &&
      puz.rule === 'cross' &&
      M.dot(start, special, 2) !== M.dot(target, special, 2);
    check = use ? special : sol.witness || sys.checks[0] || null;
  }
  const puzzle = () => ({ ...puz, start: start.slice(), target: target.slice() });
  function label() {
    return (
      (puz.n ? puz.n + ' × ' + puz.n : sys.m + ' 个节点') +
      ' · ' +
      F.names[puz.rule] +
      ' · ' +
      puz.p +
      ' 态'
    );
  }
  function badge(b) {
    return puz.n ? mini(b, puz.n) : graph.diagram(puz, b);
  }
  function enter(opts) {
    if (opts?.puzzle) {
      reset(opts.puzzle);
      tab = 'proof';
    }
    if (!puz) reset(preset());
    if (['proof', 'matrix', 'sizes', 'learn'].includes(opts?.tab)) tab = opts.tab;
    frame();
  }
  function leave() {
    F.train?.pause();
  }
  function frame() {
    leave();
    F.mark(tab);
    $('lab').innerHTML =
      '<div class="workspaceHead"><div><h1>实验室</h1><p class="copy">从一个反例开始，看看棋盘背后的规律。</p></div>' +
      segment('benchTabs', { proof: '可达性', matrix: '翻转矩阵', sizes: '尺寸图谱', learn: 'AI 训练' }) +
      '</div><div id="bench"></div>';
    all('#benchTabs button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === tab));
    choose('benchTabs', (v) => {
      tab = v;
      hover = -1;
      frame();
    });
    if (tab === 'proof') proof();
    if (tab === 'matrix') matrix();
    if (tab === 'learn') F.train.mount();
    if (tab === 'sizes') dimensions();
  }
  function common() {
    return (
      '<div class="labConfig pair"><div class="row">' +
      '<strong class="chip">' +
      label() +
      '</strong>' +
      btn('useHand', '载入掌机', 'pad', 'link') +
      '</div><div class="row">' +
      btn('example', '4×4 反例') +
      btn('sizeLab', '更多尺寸', 'sliders') +
      '</div></div>'
    );
  }
  function events() {
    on('example', () => {
      reset(preset());
      frame();
    });
    on('useHand', () => {
      reset(F.play.current());
      frame();
    });
    on('sizeLab', sizes);
  }
  let remembered = [4, 4],
    sizes100;
  function dimensions() {
    const D = FlipDimensions;
    sizes100 ??= M.range(100).map((i) => D.analyze(i + 1));
    const count = sizes100.filter((x) => !x.free).length;
    $('bench').innerHTML =
      '<div class="workspace sizeDesk">' +
      '<section class="panel sheet sizeMap"><div class="pair"><h2>棋盘越大，越难拼全吗？</h2><span class="chip">十字 · 二态</span></div>' +
      '<p class="text">从全白出发，边界不相连。选一个正方形边长，看看有多少种图案能到达。</p>' +
      '<div id="scaleGrid">' +
      sizes100
        .map(
          (a) =>
            '<button data-length="' +
            a.rows +
            '" data-any="' +
            !a.free +
            '" title="' +
            a.rows +
            '×' +
            a.cols +
            ' · ' +
            (a.free ? '可达比例 1 / ' + (2n ** BigInt(a.free)).toLocaleString() : '全部可达') +
            '">' +
            a.rows +
            '</button>',
        )
        .join('') +
      '</div>' +
      '<div class="sizeKey"><span>全部可达 · ' +
      count +
      ' 种</span><span>部分可达 · ' +
      (100 - count) +
      ' 种</span></div><div id="quickRate" aria-live="polite"></div></section>' +
      '<section class="panel sheet sizeDetail"><h2>试试任意长方形</h2>' +
      '<form id="dimensionForm"><label>行数<input id="rows" type="number" inputmode="numeric" min="1" max="10000" required></label>×' +
      '<label>列数<input id="cols" type="number" inputmode="numeric" min="1" max="10000" required></label>' +
      btn('sizeQuery', '计算', null, 'primary') +
      '</form>' +
      '<div class="pair"><span class="micro">行列各支持 1 到 10,000</span>' +
      btn('sizeYear', '试试 2026²', null, 'link') +
      '</div>' +
      '<div id="sizeFacts" class="inset" role="status"></div><div class="hintbox" id="sizeExplain"></div>' +
      '<div class="row">' +
      btn('showLogic', '怎么算出来的？', 'lab') +
      btn('toExample', '查看棋盘', 'grid') +
      '</div></section></div>';
    const power = (k) => (k <= 12 ? (2 ** k).toLocaleString() : '2<sup>' + k.toLocaleString() + '</sup>');
    function change(rows, cols) {
      const { cells, rank, free } = D.analyze(rows, cols);
      remembered = [rows, cols];
      $('rows').value = rows;
      $('cols').value = cols;
      for (const b of all('#scaleGrid button'))
        b.setAttribute('aria-pressed', rows === cols && +b.dataset.length === rows);
      const board = rows.toLocaleString() + ' × ' + cols.toLocaleString();
      $('quickRate').innerHTML = board + '　' + (free ? '可达比例 1 / ' + power(free) : '全部可达');
      $('sizeFacts').innerHTML =
        '<span class="text">' +
        board +
        ' · ' +
        cells.toLocaleString() +
        ' 格</span>' +
        '<strong class="' +
        (free ? 'bad' : 'good') +
        '">' +
        (free ? '可达比例　1 / ' + power(free) : '全部可达　100%') +
        '</strong>' +
        '<div class="sampleFacts">' +
        fact('可达图案', power(rank)) +
        fact('自由变量', free) +
        '</div>';
      $('sizeExplain').innerHTML = free
        ? '只要给定一个可达图案，就有 ' +
          power(free) +
          ' 种不同的按键组合能拼出它。其余图案无论按多少次也到不了。'
        : '每种图案都能拼出来。把按同一格两次的操作抵消后，剩下该按哪些格是唯一的。';
      $('toExample').hidden = rows !== cols || cols < 3 || cols > 12;
      $('toExample').onclick = () => {
        const sys = M.grid(cols),
          start = M.zeros(cells),
          end = start.slice();
        end[free ? sys.checks[0].findIndex(Boolean) : Math.floor(cells / 2)] = 1;
        reset({ n: cols, p: 2, rule: 'cross', start, target: end });
        tab = 'proof';
        frame();
      };
    }
    bind('#scaleGrid button', (b) => change(+b.dataset.length, +b.dataset.length));
    $('dimensionForm').onsubmit = (e) => {
      e.preventDefault();
      change(+$('rows').value, +$('cols').value);
    };
    on('sizeYear', () => change(2026, 2026));
    on('showLogic', () =>
      F.dialog(
        '为什么只算一行就够了？',
        '<p><b>第一行可以自由选。</b> 先挑第一行的按法。要把第一行恢复到全白，第二行的每个按钮该不该按就已经确定了，因为下方只有它能再改变这个格子。</p>' +
          '<p>接着处理第二行、第三行，一直追到最后。能让最后一行也恢复全白的第一行按法，恰好对应所有「按完又回到原样」的组合。</p>' +
          '<div class="hintbox">这样的组合有 2<sup>d</sup> 种，说明每个可达图案也能用 2<sup>d</sup> 种按法拼出。可达比例就是 1 / 2<sup>d</sup>。</div>' +
          '<p><b>再快一点。</b> 对 m 行 n 列的棋盘，在模 2 下令 f₀ = 1，f₁ = x，后面每一项等于上一项乘 x 再加上上上项。</p>' +
          '<p>把 fₘ(x + 1) 和 fₙ(x) 的最大公因式算出来，次数就是 d。这里不需要真的建一张一亿格的棋盘。</p>',
      ),
    );
    change(...remembered);
  }
  function sizes() {
    let rule = puz.n ? puz.rule : 'cross',
      p = puz.p,
      n = puz.n || 4;
    F.dialog(
      '换一张棋盘',
      segment('rulesLab', { cross: '十字', moore: '九宫', torus: '环形' }, rule) +
        segment('psLab', { 2: '二态', 3: '三态' }, p) +
        '<div class="rankList" id="rankList"></div>' +
        '<p>每格下方是从全 0 出发能到达的图案比例。选中尺寸后，实验室会优先展示一个不可达的目标。</p>' +
        btn('applyLab', '载入实验室', 'lab', 'block primary'),
    );
    function render() {
      $('rankList').innerHTML = M.range(10)
        .map((i) => {
          const side = i + 3,
            s = M.grid(side, rule, p);
          return (
            '<button data-scale="' +
            side +
            '" class="' +
            (n === side ? 'picked' : '') +
            '"><b>' +
            side +
            '×' +
            side +
            '</b><small class="' +
            (s.d ? 'bad' : 'good') +
            '">' +
            (s.d
              ? '1 / ' + (s.denom > 999999n ? p + '<sup>' + s.d + '</sup>' : s.denom.toLocaleString())
              : '100%') +
            '</small></button>'
          );
        })
        .join('');
      bind('[data-scale]', (b) => {
        n = +b.dataset.scale;
        render();
      });
    }
    choose('rulesLab', (v) => {
      rule = v;
      render();
    });
    choose('psLab', (v) => {
      p = +v;
      render();
    });
    on('applyLab', () => {
      const s = M.grid(n, rule, p);
      const zero = M.zeros(n * n),
        end = zero.slice();
      end[s.d ? s.checks[0].findIndex(Boolean) : Math.floor((n * n) / 2)] = 1;
      reset({ n, p, rule, start: zero, target: end });
      F.close();
      frame();
    });
    render();
  }
  function boardMarkup(values) {
    const n = puz.n;
    return n
      ? '<div class="proofBoard" style="--k:' +
          n +
          ';--chasm:' +
          (n > 7 ? 3 : 6) +
          'px;--curve:' +
          Math.round(42 / n) +
          'px">' +
          values
            .map((v, i) => '<button data-j="' + i + '" data-v="' + v + '">' + v + '</button>')
            .join('') +
          '</div>'
      : graph.diagram(puz, values, true);
  }
  function boardValues(id, values, w, highlight, fn) {
    const buttons = all('[data-j]', $(id));
    buttons.forEach((b, i) => {
      const c = w?.[i] || 0;
      b.dataset.v = values[i];
      if (puz.n) b.textContent = values[i];
      else b.firstElementChild.textContent = values[i];
      b.classList.toggle('observer', c !== 0);
      b.classList.toggle('highlight', highlight.includes(i));
      b.setAttribute(
        'aria-label',
        F.locationOf(i, puz.n) + '，状态 ' + values[i] + (c ? '，权重 ' + c : ''),
      );
      b.querySelector('.w2')?.remove();
      if (c === 2) {
        const flag = document.createElement('b');
        flag.className = 'w2';
        flag.textContent = '×2';
        b.append(flag);
      }

      b.onclick = () => fn(i);
    });
  }
  function proof() {
    $('bench').innerHTML =
      common() +
      '<div class="workspace">' +
      '<section class="panel sheet workBoard"><div class="pair">' +
      segment('probeMode', { press: '按规则翻转', target: '编辑目标' }, edit ? 'target' : 'press') +
      btn('resetProof', '还原', 'reset') +
      '</div><div class="inset editSpace"><div class="probeCanvas" id="proofLive">' +
      boardMarkup(start) +
      '</div></div>' +
      '<div id="proofNote" class="copy" aria-live="polite"></div></section>' +
      '<section class="panel sheet explain"><div id="verdict" role="status"></div><div class="compareBoards" id="compare"></div>' +
      '<div id="why" class="hintbox"></div><div id="stats"></div><div class="row" id="proofActions"></div></section></div>';
    events();
    choose('probeMode', (k) => {
      edit = k === 'target';
      last = -1;
      flashed = [];
      updateProof();
    });
    on('resetProof', () => {
      reset(puz);
      proof();
    });
    updateProof();
  }
  function fact(key, v) {
    return '<div><small>' + key + '</small><strong class="num">' + v + '</strong></div>';
  }
  function facts() {
    return (
      fact('矩阵秩', sys.rank + ' / ' + sys.m) +
      fact('自由变量', sys.d) +
      fact(
        '可达比例',
        sys.d
          ? '1 / ' + (sys.denom > 999999n ? sys.p + '<sup>' + sys.d + '</sup>' : sys.denom.toLocaleString())
          : '100%',
      )
    );
  }
  function updateProof() {
    const { p, n } = puz;
    function hit(i) {
      if (edit) {
        target[i] = (target[i] + 1) % p;
        chooseCheck();
        flashed = [i];
      } else {
        start = sys.apply(start, i);
        flashed = sys.cols[i];
      }
      last = i;
      SoundFX.playFlip(!!(edit ? target : start)[i]);
      updateProof();
    }
    const s = sys.solve(start, target);
    boardValues('proofLive', edit ? target : start, check, flashed, hit);
    const noted = flashed.filter((i) => check?.[i]);
    const sum = noted.reduce((a, i) => a + check[i], 0);
    const desc = edit
      ? '当前在单独改变目标格。切回「按规则翻转」试一试。'
      : last < 0
        ? check
          ? '随便点一格，观察带框位置的变化。'
          : '点一格，观察当前盘面和剩余步数。'
        : '翻转了 ' +
          flashed.length +
          ' 格' +
          (check ? '，其中 ' + noted.length + ' 个带框' + (p === 3 ? '，权重和为 ' + sum : '') : '') +
          '。';
    $('proofNote').textContent = desc;
    const head = s.ok ? (s.steps ? '可以抵达' : '目标已达成') : '无法抵达';
    $('verdict').innerHTML =
      '<div class="pair"><h2 class="' +
      (s.ok ? 'good' : 'bad') +
      '">' +
      head +
      '</h2><span class="text">' +
      (s.ok ? F.describe(s) : '不变量冲突') +
      '</span></div>';
    const a = check ? M.dot(check, start, p) : 0,
      b = check ? M.dot(check, target, p) : 0;
    const score = (v) => (!check ? '' : p === 2 ? (v ? ' · 奇数' : ' · 偶数') : ' · 余 ' + v);
    $('compare').innerHTML =
      '<div>' +
      badge(start) +
      '<small>当前' +
      score(a) +
      '</small></div><b class="' +
      (s.ok ? 'good' : 'bad') +
      '">' +
      (s.ok ? '→' : '≠') +
      '</b><div>' +
      badge(target) +
      '<small>目标' +
      score(b) +
      '</small></div>';
    let why = '';
    if (check) {
      const count = check.filter(Boolean).length;
      const special = p === 2 && sys.cols.every((col) => col.filter((i) => check[i]).length === 2);
      const detail =
        p === 2
          ? '每次都会翻转其中' +
            (special ? '恰好两个' : '偶数个') +
            '，所以这些位置上 1 的总数，奇偶性永远不变。'
          : '把带框格子的数字相加，标 ×2 的先乘二。每次变化的总权重都是 3 的倍数，除以 3 的余数不变。';
      why =
        '只看带框的 ' +
        count +
        ' 格。' +
        detail +
        (s.ok
          ? '这里显示其中一条约束。求解器已验证全部 ' + sys.d + ' 条独立约束。'
          : '当前和目标的' + (p === 2 ? '奇偶性' : '余数') + '不同，按多少次也无法到达。');
    } else
      why =
        '每个按钮都提供一个独立的改变方向。矩阵满秩，所以任意图案都能到达。每个格子的点击次数按 ' +
        p +
        ' 取余后，解是唯一的。';
    $('why').textContent = why;
    $('stats').innerHTML = facts();
    const action = s.ok
      ? btn('toHand', '放入掌机', 'pad', 'primary')
      : btn('fixGoal', '修复目标', 'spark', 'primary');
    $('proofActions').innerHTML =
      action + btn('seeMatrix', '看矩阵', 'grid') + btn('further', '推导', null, 'link');
    if (!s.ok)
      on('fixGoal', () => {
        const repair = sys.playableRepair(start, target);
        target = repair.board;
        chooseCheck();
        last = -1;
        flashed = repair.edits;
        edit = true;
        proof();
        toast(
          (repair.exact ? '保留挑战，最少改动 ' : '已调整 ') + repair.edits.length + ' 格。现在目标可达。',
        );
      });
    if (s.ok) {
      $('toHand').disabled = !s.steps;
      on('toHand', () => F.play.openPuzzle(puzzle()));
    }
    on('seeMatrix', () => {
      tab = 'matrix';
      frame();
    });
    on('further', math);
  }
  function math() {
    const { m, p, d, rank } = sys;
    F.dialog(
      '为什么秩决定可达率？',
      '<p><b>一格一个变量。</b> 每个按钮按 ' +
        p +
        ' 次等于没按，顺序也不影响结果。只要记录每个按钮按了几次，取除以 ' +
        p +
        ' 的余数即可。</p>' +
        '<div class="hintbox num">A x = 目标 − 起点　(mod ' +
        p +
        ')</div>' +
        '<p><b>一列一次操作。</b> A 的第 j 列记录点第 j 格会改变哪些位置。消元得到 ' +
        rank +
        ' 个独立方向，因此能到达 ' +
        p +
        '<sup>' +
        rank +
        '</sup> 种图案。每个可达图案有 ' +
        p +
        '<sup>' +
        d +
        '</sup> 组点击次数。</p>' +
        '<div class="hintbox">可达比例 = ' +
        p +
        '<sup>' +
        rank +
        '</sup> / ' +
        p +
        '<sup>' +
        m +
        '</sup> = 1 / ' +
        sys.denom.toLocaleString() +
        '</div>' +
        '<p><b>怎样证明无解？</b> 消元时如果左边变成全零，右边却不为零，就产生矛盾。把这行的行变换系数记作 w，必有 wᵀA = 0。所以无论怎样按，盘面的加权和 wᵀb 的余数始终相同。带框格就是其中非零的权重。</p>' +
        '<p>这里的所有计算都在二元或三元有限域进行。单向连线也适用，只要每次操作的影响范围是固定的。</p>',
    );
  }
  function matrix() {
    const { m, p } = sys;
    const solution = sys.solve(start, target);
    combo = solution.clicks?.slice() || M.zeros(m);
    $('bench').innerHTML =
      common() +
      '<div class="workspace"><section class="panel sheet workBoard">' +
      '<div class="pair"><h2>翻转矩阵 A</h2><span class="chip">' +
      m +
      ' × ' +
      m +
      '</span></div>' +
      '<div class="editSpace inset matrixSpace"><canvas id="matrixCanvas" aria-label="翻转矩阵，点击某列尝试对应的操作"></canvas></div>' +
      '<div class="pair"><span id="matrixInfo" class="text"></span>' +
      btn('matrixMath', '看推导', null, 'link') +
      '</div></section>' +
      '<section class="panel sheet explain"><div class="pair"><h2>按键组合</h2>' +
      btn('clearCombo', '归零', 'reset') +
      '</div>' +
      '<div class="matrixTrial"><div><div id="choices">' +
      boardMarkup(combo) +
      '</div><small>点击次数 · 可改</small></div><b>→</b><div><div id="outcome"></div><small>实际结果</small></div></div>' +
      '<div class="hintbox" id="match"></div><div id="stats">' +
      facts() +
      '</div>' +
      '<div class="row">' +
      btn('matrixSolve', '代入解法', 'bulb', 'primary') +
      btn('nullDemo', '叠加零解', 'plus') +
      btn('backProof', '可达性', null, 'link') +
      '</div></section></div>';
    events();
    on('matrixMath', math);
    const canvas = $('matrixCanvas'),
      ctx = canvas.getContext('2d');
    const cell = Math.min(70, Math.max(7, Math.floor(920 / m))),
      len = m * cell;
    canvas.width = canvas.height = len;
    const base = document.createElement('canvas');
    base.width = base.height = len;
    const b = base.getContext('2d');
    for (let j = 0; j < m; j++)
      for (let i = 0; i < m; i++) {
        const yes = sys.cols[j].includes(i),
          v = yes ? '1' : '0';
        b.fillStyle = yes ? '#ffb766' : '#2a3454';
        b.fillRect(j * cell, i * cell, cell - 1, cell - 1);
        if (m <= 16) {
          b.fillStyle = yes ? '#251d25' : '#9aabd2';
          b.font = '600 ' + cell * 0.48 + 'px Consolas,monospace';
          b.textAlign = 'center';
          b.textBaseline = 'middle';
          b.fillText(v, j * cell + cell * 0.5, i * cell + cell * 0.5);
        }
      }
    let zIndex = 0;
    function draw() {
      ctx.drawImage(base, 0, 0);
      for (let i = 0; i < m; i++)
        if (combo[i]) {
          ctx.fillStyle = combo[i] === 1 ? '#8affea36' : '#ff9de668';
          ctx.fillRect(i * cell, 0, cell, len);
          ctx.fillStyle = combo[i] === 1 ? '#8affea' : '#ff9de6';
          ctx.fillRect(i * cell, len - Math.max(4, cell * 0.1), cell - 1, Math.max(4, cell * 0.1));
        }
      if (hover >= 0) {
        ctx.lineWidth = Math.max(2, cell * 0.06);
        ctx.strokeStyle = '#fff';
        ctx.strokeRect(hover * cell + 1, 1, cell - 2, len - 2);
      }
      $('matrixInfo').textContent =
        hover < 0
          ? '每列对应一个按钮，亮格是它影响的位置。'
          : '第 ' +
            (hover + 1) +
            ' 列 · ' +
            F.locationOf(hover, puz.n) +
            '影响 ' +
            sys.cols[hover].length +
            ' 格';
      boardValues('choices', combo, null, hover >= 0 ? [hover] : [], apply);
      const result = sys.project(combo, start),
        ok = M.equal(result, target);
      $('outcome').innerHTML = badge(result);
      $('match').innerHTML =
        '<div class="pair"><b class="' +
        (ok ? 'good' : 'bad') +
        '">' +
        (ok ? '和目标完全相同' : '与目标相差 ' + target.filter((v, i) => v !== result[i]).length + ' 格') +
        '</b><span>共 ' +
        M.sum(combo) +
        ' 步</span></div>' +
        '<p class="micro">' +
        (!solution.ok
          ? '该目标不可达，试着观察不同按钮的效果。'
          : sys.d
            ? '叠加一个零解，按钮组合变了，实际结果不变。'
            : '矩阵满秩，只有一组点击次数可以抵达目标。') +
        '</p>';
    }
    function apply(i) {
      combo[i] = (combo[i] + 1) % p;
      hover = i;
      draw();
      SoundFX.playEdit();
    }
    const index = (e) =>
      Math.max(
        0,
        Math.min(
          m - 1,
          Math.floor(((e.clientX - canvas.getBoundingClientRect().left) * m) / canvas.clientWidth),
        ),
      );
    canvas.onpointermove = (e) => {
      const j = index(e);
      if (hover !== j) {
        hover = j;
        draw();
      }
    };
    canvas.onpointerleave = () => {
      hover = -1;
      draw();
    };
    canvas.onclick = (e) => apply(index(e));
    on('clearCombo', () => {
      combo = M.zeros(m);
      draw();
    });
    $('matrixSolve').disabled = !solution.ok;
    on('matrixSolve', () => {
      combo = solution.clicks.slice();
      draw();
    });
    $('nullDemo').disabled = sys.d === 0;
    on('nullDemo', () => {
      const v = sys.basis[zIndex++ % sys.d];
      combo = combo.map((x, i) => (x + v[i]) % p);
      draw();
      SoundFX.playHint();
    });
    on('backProof', () => {
      tab = 'proof';
      frame();
    });
    draw();
  }
  F.lab = { enter, leave };
})(Flip, FlipMath, GridSolver);
