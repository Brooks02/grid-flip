/* A small perspective renderer. The same geometric cell IDs drive lighting,
 * pointer hit-testing, the unfolded net and the algebraic solver. */
(function (F, M, C) {
  'use strict';
  const { $, on, btn, bind, all, segment, choose, icon } = F;
  let model,
    sys,
    n = 3,
    level = 1,
    cells,
    start,
    board,
    history = [],
    marked = -1,
    hot = -1,
    polygons = [],
    turn = 0;
  let yaw = -0.64,
    pitch = 0.51,
    canvas,
    ctx,
    w,
    h,
    drag = null,
    animation,
    sequence = 0,
    flips = new Map(),
    auto = null;
  let seed = 27014,
    assisted = false;
  const TAU = Math.PI * 2;
  const angleNear = (initial, target) =>
    initial + Math.atan2(Math.sin(target - initial), Math.cos(target - initial));
  const current = () => sys.solve(board, M.zeros(sys.m));
  const label = (i) => C.names[cells[i].f] + '面 ' + (cells[i].r + 1) + ' 行 ' + (cells[i].c + 1) + ' 列';
  const solved = () => !board.some(Boolean);
  const save = () =>
    F.save('flip-surface-v2', { n, level, seed, history: history.slice(0, 50000), assisted });
  function load() {
    const data = F.load('flip-surface-v2', null);
    if (
      data &&
      [2, 3, 4].includes(data.n) &&
      Number.isInteger(data.seed) &&
      Number.isSafeInteger(data.level) &&
      data.level > 0
    ) {
      n = data.n;
      level = data.level;
      seed = data.seed;
    }
    generate();
    if (
      data &&
      data.n === n &&
      Array.isArray(data.history) &&
      data.history.length <= 50000 &&
      data.history.every((i) => Number.isInteger(i) && i >= 0 && i < sys.m)
    ) {
      history = data.history;
      assisted = !!data.assisted;
      for (const i of history) board = sys.apply(board, i);
    }
  }
  function generate() {
    model = C.cube(n);
    sys = model.sys;
    cells = model.cells;
    const rng = M.seeded(seed),
      m = sys.m;
    let recipe;
    if (level === 1) {
      recipe = n === 2 ? [1, 6] : n === 3 ? [2, 6, 14, 37] : [3, 9, 22, 66, 88];
    } else {
      const k = Math.min(3 + level, Math.floor(m * 0.32), 18);
      const pool = M.range(m);
      recipe = M.range(k).map(() => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
    }
    start = M.zeros(m);
    for (const i of recipe) start = sys.apply(start, i);
    if (!start.some(Boolean)) start = sys.apply(start, n - 1);
    reset();
  }
  function reset() {
    board = start.slice();
    history = [];
    marked = -1;
    hot = -1;
    flips.clear();
    assisted = false;
  }
  function enter() {
    if (!model) load();
    $('cube').innerHTML =
      '<div class="workspaceHead"><div><h1>星核立方</h1><p class="copy">把六个面上的灯全部熄灭。每次翻转五格，影响可以跨过棱边。</p></div>' +
      segment('cubeScale', { 2: '2 × 2', 3: '3 × 3', 4: '4 × 4' }, n) +
      '</div>' +
      '<div class="cubeLayout"><section class="cubeStage">' +
      '<div class="cubeHud"><span class="zone" id="cubeLevel"></span><div class="row">' +
      btn('resetView', '视角复位', 'focus') +
      '</div></div>' +
      '<canvas id="cubeCanvas" aria-label="可拖动旋转的立方体。也可在展开图上操作。"></canvas>' +
      '<div id="cubeHint" role="status"></div></section>' +
      '<section class="panel sheet cubeOps"><div class="pair"><h2>六面展开图</h2>' +
      btn('cubeGuide', '跨面规则', 'help', 'link') +
      '</div>' +
      '<div id="net"></div><div class="faceNames"></div>' +
      '<div id="cubeStats" class="slot"></div><div id="cubeInfo"></div>' +
      '<div class="row cubeControls">' +
      btn('cubeUndo', '撤销', 'undo') +
      btn('cubeAgain', '重来', 'reset') +
      btn('cubeHelp', '提示', 'bulb', 'primary') +
      '</div>' +
      '<div class="pair">' +
      btn('cubeDemo', '演示解法', 'play', 'link') +
      btn('cubeNext', '换一题', 'dice', 'link') +
      '</div></section></div>';
    canvas = $('cubeCanvas');
    ctx = canvas.getContext('2d');
    $('net').innerHTML = C.net
      .map(
        ([x, y], face) =>
          '<div class="facePixels" style="grid-column:' +
          (x + 1) +
          ';grid-row:' +
          (y + 1) +
          ';--k:' +
          n +
          '">' +
          cells
            .filter((c) => c.f === face)
            .map(({ i }) => '<button data-facecell="' + i + '" aria-label="' + label(i) + '"></button>')
            .join('') +
          '</div>',
      )
      .join('');
    const fNames = $('cube').querySelector('.faceNames');
    fNames.innerHTML = C.names
      .map((f, i) => '<button data-front="' + i + '" title="转到' + f + '面">' + f + '</button>')
      .join('');
    bind('[data-front]', (b) => toFace(+b.dataset.front));
    for (const b of all('[data-facecell]')) {
      const i = +b.dataset.facecell;
      b.onclick = () => press(i);
      b.onpointerenter = (e) => {
        if (e.pointerType !== 'touch') preview(i);
      };
      b.onpointerleave = () => preview(-1);
      b.onfocus = () => {
        if (b.matches(':focus-visible')) preview(i);
      };
      b.onblur = () => preview(-1);
    }
    choose('cubeScale', (k) => {
      if (n === +k) return;
      leave();
      n = +k;
      level = 1;
      generate();
      save();
      enter();
    });
    on('cubeUndo', () => {
      if (auto || !history.length) return;
      const i = history.pop();
      board = sys.apply(board, i);
      marked = -1;
      SoundFX.playUndo();
      ripple(i);
      update();
      save();
    });
    on('cubeAgain', () => {
      stop();
      reset();
      update();
      save();
      SoundFX.playSwitch();
    });
    on('cubeHelp', () => {
      if (auto) {
        stop();
        update();
        return;
      }
      if (solved()) {
        next();
        return;
      }
      const sol = current(),
        choices = F.sequence(sol.clicks);
      marked = choices[(choices.indexOf(marked) + 1) % choices.length];
      assisted = true;
      save();
      SoundFX.playHint();
      hot = -1;
      toFace(cells[marked].f);
      update();
    });
    on('cubeNext', next);
    on('cubeGuide', guide);
    on('cubeDemo', demo);
    on('resetView', () => moveTo(-0.64, 0.51));
    pointer();
    resize();
    addEventListener('resize', resize);
    update();
    if (!F.reduced()) {
      yaw -= 0.58;
      moveTo(-0.64, 0.51, 850);
    }
  }
  function guide() {
    stop();
    update();
    F.dialog(
      '把棋盘折起来',
      '<p>拖动立方体改变视角。点一个格子，它和共边的四格都会翻转。棱边上的格子会影响另一面，顶角处可以一次影响三个面。</p>' +
        '<div class="hintbox">展开图的中间是前面，向右依次是右面、后面。最左边是左面。上、下面分别贴在前面的上下方。点下方的面名就能转过去。</div>' +
        '<p>每格在三维空间中都有四条边。把共享同一条边的格子连起来，就得到一个 ' +
        sys.m +
        ' 个节点的图。此刻规则矩阵的秩为 ' +
        sys.rank +
        '，任一可达目标有 ' +
        sys.denom.toLocaleString() +
        ' 种点击组合。这里只出有解的题。</p>',
    );
  }
  function leave() {
    stop();
    cancelAnimationFrame(animation);
    animation = 0;
    turn = 0;
    flips.clear();
    drag = null;
    removeEventListener('resize', resize);
  }
  function next() {
    stop();
    level++;
    seed = (Math.random() * 2 ** 32) >>> 0;
    generate();
    save();
    update();
    moveTo(-0.64, 0.51);
    SoundFX.playSwitch();
  }
  function press(i) {
    if (solved() || auto) return;
    marked = -1;
    board = sys.apply(board, i);
    history.push(i);
    ripple(i);
    if (solved()) {
      SoundFX.playWin();
      F.world.celebrate(canvas);
    } else SoundFX.playFlip(board[i]);
    update();
    save();
  }
  function ripple(i) {
    if (F.reduced()) return;
    const t = performance.now();
    sys.cols[i].forEach((j) => flips.set(j, t + (i === j ? 0 : 60)));
    schedule();
  }
  function preview(i) {
    if (auto || solved()) return;
    if (hot !== i) {
      hot = i;
      updateNet();
      draw(performance.now());
    }
  }
  function showInfo() {
    $('cubeHint').textContent = auto
      ? sequence === auto.path.length
        ? '演示完成，正在返回你的棋盘'
        : '演示 · 第 ' + (sequence + 1) + ' 步 · ' + label(marked)
      : solved()
        ? '六面全部熄灭！'
        : marked !== -1
          ? '试试' + label(marked)
          : hot !== -1
            ? label(hot) + ' · 高亮的是受影响的 5 格'
            : '拖动旋转 · 点按翻转 · 展开图也可以点';
  }
  function updateNet() {
    if (solved()) hot = -1;
    const focus = marked >= 0 ? marked : hot;
    for (const b of all('[data-facecell]')) {
      const i = +b.dataset.facecell;
      b.dataset.v = board[i];
      b.setAttribute('aria-pressed', !!board[i]);
      b.classList.toggle('sel', i === focus);
      b.classList.toggle('spill', !!sys.cols[focus]?.includes(i));
      b.disabled = !!auto || solved();
    }
    showInfo();
  }
  function update() {
    updateNet();
    const s = current();
    $('cubeLevel').textContent = '第 ' + String(level).padStart(2, '0') + ' 题  ·  ' + sys.m + ' 格';
    const stats = [
      ['已用步数', history.length + (auto ? sequence : 0)],
      ['亮着的格子', M.sum(board)],
      ['剩余最少', s.steps + ' 步'],
    ];
    $('cubeStats').innerHTML = stats
      .map(([name, v]) => '<div><small>' + name + '</small><b>' + v + '</b></div>')
      .join('');
    $('cubeInfo').textContent = auto
      ? '演示不会改变你的进度。'
      : solved()
        ? (assisted ? '借助辅助完成' : '独立完成') +
          ' · 本题最少 ' +
          sys.solve(start, M.zeros(sys.m)).steps +
          ' 步'
        : '点面名切换视角。亮格熄灭后，周围的暗格也会亮起。';
    $('cubeUndo').disabled = !!auto || !history.length;
    $('cubeDemo').disabled = !!auto || solved();
    $('cubeHelp').innerHTML = auto
      ? icon('stop') + '停止'
      : solved()
        ? icon('next') + '下一题'
        : icon('bulb') + '提示';
    draw(performance.now());
  }
  function stop() {
    clearTimeout(sequenceTimer);
    if (auto) {
      board = auto.before;
      auto = null;
      marked = -1;
      sequence = 0;
      flips.clear();
    }
  }
  let sequenceTimer;
  function demo() {
    if (auto || solved()) return;
    hot = -1;
    assisted = true;
    save();
    auto = { before: board.slice(), path: F.sequence(current().clicks) };
    sequence = 0;
    function reveal() {
      if (!auto) return;
      if (sequence >= auto.path.length) {
        stop();
        update();
        return;
      }
      marked = auto.path[sequence];
      toFace(cells[marked].f);
      update();
      sequenceTimer = setTimeout(() => {
        if (!auto) return;
        const i = marked;
        marked = -1;
        board = sys.apply(board, i);
        sequence++;
        ripple(i);
        SoundFX.playFlip(board[i]);
        if (sequence < auto.path.length) marked = auto.path[sequence];
        update();
        sequenceTimer = setTimeout(reveal, sequence === auto.path.length ? 1350 : 310);
      }, 730);
    }
    reveal();
  }
  function resize() {
    const scale = Math.min(2, devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    draw(performance.now());
  }
  function schedule() {
    if (!animation) animation = requestAnimationFrame(frame);
  }
  function frame(now) {
    animation = 0;
    if (F.page !== 'cube') return;
    if (turn) {
      const t = Math.max(0, Math.min(1, (now - turn.time) / turn.duration));
      const f = t * t * (3 - 2 * t);
      yaw = turn.a + (turn.b - turn.a) * f;
      pitch = turn.c + (turn.d - turn.c) * f;
      if (t === 1) turn = 0;
    }
    for (const [i, t] of flips) if (now > t + 360) flips.delete(i);
    draw(now);
    if (turn || flips.size) schedule();
  }
  function moveTo(y, p, duration = 480) {
    hot = -1;
    updateNet();
    if (F.reduced()) {
      yaw = y;
      pitch = p;
      turn = 0;
      draw(performance.now());
      return;
    }
    turn = { time: performance.now(), a: yaw, b: angleNear(yaw, y), c: pitch, d: p, duration };
    schedule();
  }
  function toFace(f) {
    moveTo(
      [0, -Math.PI / 2, Math.PI, Math.PI / 2, 0, 0][f],
      f === 4 ? Math.PI / 2 : f === 5 ? -Math.PI / 2 : 0,
    );
  }
  function draw(now) {
    const c = ctx,
      ca = Math.cos(yaw),
      sa = Math.sin(yaw),
      cb = Math.cos(pitch),
      sb = Math.sin(pitch);
    const unit = Math.min(w * 0.287, h * 0.227),
      cx = w / 2,
      cy = h * 0.505;
    const d = 8;
    function rot([x, y, z]) {
      const a = x * ca + z * sa,
        b = -x * sa + z * ca;
      return [a, y * cb - b * sb, y * sb + b * cb];
    }
    function project(v) {
      const [x, y, z] = rot(v),
        f = (d / (d - z)) * unit;
      return [cx + x * f, cy - y * f, z];
    }
    function square(f, x, y, size, r) {
      return [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([a, b]) => project(C.point(f, x + a * size, y + b * size, r)));
    }
    function path(poly, bend) {
      c.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = poly[i],
          b = poly[(i + 1) % 4],
          z = poly[(i + 3) % 4];
        const x = a[0] * (1 - bend) + z[0] * bend,
          y = a[1] * (1 - bend) + z[1] * bend;
        if (i === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
        c.quadraticCurveTo(a[0], a[1], a[0] * (1 - bend) + b[0] * bend, a[1] * (1 - bend) + b[1] * bend);
      }
      c.closePath();
    }
    c.clearRect(0, 0, w, h);
    polygons = [];
    const faces = C.axes
      .map(([v], f) => [f, rot(v)])
      .filter(([, a]) => a[2] > 1 / d)
      .sort((a, b) => a[1][2] - b[1][2]);
    const facing = faces.at(-1)[0];
    all('[data-front]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.front) === facing));
    for (const [f] of faces) {
      const poly = square(f, 0, 0, 1, 1);
      path(poly, 0.052);
      c.fillStyle = '#080f29';
      c.fill();
      c.lineWidth = 1.2;
      c.strokeStyle = '#c1e1ff8a';
      c.stroke();
    }
    const lights = [];
    for (const [f, v] of faces) {
      const shade = Math.max(0, Math.min(1, 0.36 - v[0] * 0.43 + v[1] * 0.64 + v[2] * 0.19));
      const drawCells = cells
        .filter((a) => a.f === f)
        .map((a) => ({ ...a, z: rot(C.point(f, a.x, a.y))[2] }))
        .sort((a, b) => a.z - b.z);
      for (const { i, x, y } of drawCells) {
        const impact = flips.has(i)
          ? Math.max(0, Math.sin(Math.PI * Math.min(1, Math.max(0, (now - flips.get(i)) / 360))))
          : 0;
        const sel = marked === i || hot === i,
          highlight = sys.cols[marked >= 0 ? marked : hot]?.includes(i);
        const depth = 1 + 0.09 / n + (impact * 0.23) / n + (sel ? 0.076 / n : 0);
        const foot = square(f, x, y, 0.966 / n, 1),
          poly = square(f, x, y, 0.902 / n, depth);
        for (let k = 0; k < 4; k++) {
          const l = (k + 1) % 4;
          path([foot[k], foot[l], poly[l], poly[k]], 0.07);
          c.fillStyle = board[i] ? (k === 0 ? '#ff9750' : '#a44526') : k === 0 ? '#586384' : '#181e39';
          c.fill();
        }
        polygons.push({ i, poly: square(f, x, y, 1 / n, 1) });
        const mid = project(C.point(f, x, y, depth)),
          r = unit / n;
        const g = c.createLinearGradient(mid[0] - 0.55 * r, mid[1] - r, mid[0] + 0.5 * r, mid[1] + r);
        if (board[i]) {
          g.addColorStop(0, '#fff5b3');
          g.addColorStop(0.3, '#ffcf69');
          g.addColorStop(1, '#ff7836');
          if (highlight || impact) lights.push([mid[0], mid[1], r]);
        } else {
          const light = 20 + shade * 22 + (highlight ? 14 : 0) + impact * 10;
          g.addColorStop(0, 'hsl(222 33% ' + (light + 11) + '%)');
          g.addColorStop(1, 'hsl(233 44% ' + (light - 7) + '%)');
        }
        path(poly, 0.18);
        c.fillStyle = g;
        if (board[i]) {
          c.shadowColor = '#ff933989';
          c.shadowBlur = r * 0.28;
        }
        c.fill();
        c.shadowBlur = 0;
        c.lineWidth = sel ? 3.6 : highlight ? 2.2 : 1;
        c.strokeStyle = sel ? '#ffffff' : highlight ? '#67ffe6' : board[i] ? '#ffefae' : '#e3f4ff63';
        c.stroke();
        const bevel = square(f, x, y, 0.815 / n, depth + 0.006);
        path(bevel, 0.18);
        c.strokeStyle = board[i] ? '#fff5b956' : '#c7defc22';
        c.lineWidth = 0.9;
        c.stroke();
        if (sel) {
          c.beginPath();
          c.arc(mid[0], mid[1], Math.max(4, r * 0.19), 0, TAU);
          c.fillStyle = '#192238';
          c.fill();
          c.strokeStyle = '#79ffe3';
          c.lineWidth = 2;
          c.stroke();
        }
      }
    }
    for (const [x, y, r] of lights) {
      const glow = c.createRadialGradient(x, y, 1, x, y, r * 1.35);
      glow.addColorStop(0, '#fff7b96b');
      glow.addColorStop(1, '#ffbb4800');
      c.fillStyle = glow;
      c.fillRect(x - 1.4 * r, y - 1.4 * r, 2.8 * r, 2.8 * r);
    }
  }
  function pick(e) {
    const b = canvas.getBoundingClientRect(),
      x = e.clientX - b.left,
      y = e.clientY - b.top;
    for (const { poly, i } of polygons) {
      let inside = false;
      for (let j = 0, k = 3; j < 4; k = j++) {
        const [x1, y1] = poly[j],
          [x2, y2] = poly[k];
        if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
      }
      if (inside) return i;
    }
    return -1;
  }
  function pointer() {
    canvas.onpointerdown = (e) => {
      if (!e.isPrimary || auto) return;
      turn = 0;
      drag = { x: e.clientX, y: e.clientY, a: yaw, b: pitch, did: false };
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (auto || !e.isPrimary) return;
      if (!drag) {
        if (e.pointerType !== 'touch') preview(pick(e));
        return;
      }
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y;
      if (!drag.did && Math.hypot(dx, dy) < 5) return;
      drag.did = true;
      preview(-1);
      yaw = drag.a + dx * 0.012;
      pitch = Math.min(Math.PI / 2, Math.max(-Math.PI / 2, drag.b + dy * 0.012));
      draw(performance.now());
    };
    canvas.onpointerup = (e) => {
      if (!drag) return;
      const i = pick(e);
      if (!drag.did && i >= 0) press(i);
      drag = null;
    };
    canvas.onpointerleave = () => {
      if (!drag) preview(-1);
    };
    canvas.onpointercancel = () => {
      drag = null;
    };
  }
  F.cube = { enter, leave };
})(Flip, FlipMath, FlipSurface);
