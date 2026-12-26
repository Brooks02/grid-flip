/* State atlas. A point is an entire board. Radii encode shortest distance;
 * the viewing angle and depth jitter are decorative, never a metric. */
(function (F, M) {
  'use strict';
  const { $, btn, on, mini, segment, choose, bind } = F;
  const colors = [
    '#fff5c8',
    '#ffe39f',
    '#ffb362',
    '#ff8567',
    '#f778a2',
    '#cf91ff',
    '#94aeff',
    '#64d9fc',
    '#73eedc',
    '#fff4b9',
  ];
  const stores = {};
  let n = 3,
    u,
    origin = 0,
    goal = 511,
    filter = -1,
    canvas,
    ctx,
    points,
    projected,
    probe = -1,
    theta = -0.35,
    pitch = 0.86;
  let story = null,
    cursor = 0;
  let run,
    frameId,
    last = 0,
    preview = 0,
    anim = null,
    drag = null,
    zoom = 1,
    geometry = [],
    bg = [],
    glows = [];
  function get(n) {
    return (stores[n] ??= FlipSpace.universe(n));
  }
  function current() {
    return u.path(origin, goal);
  }
  const region = (i) => String(u.component[i] + 1).padStart(2, '0');
  function enter(opts) {
    story = null;
    cursor = 0;
    if ([3, 4].includes(opts?.n)) {
      n = opts.n;
      origin = 0;
      goal = 2 ** (n * n) - 1;
    }
    if (opts?.trail) {
      const a = opts.trail;
      n = a.n;
      u = get(n);
      origin = u.encode(a.start);
      goal = u.encode(a.target);
      story = u.trace(origin, goal, a.moves);
      if (story) story.assisted = a.assisted;
    }
    F.mark(n === 4 ? 'atlas-4' : 'atlas');
    u = get(n);
    stop();
    filter = -1;
    probe = -1;
    zoom = 1;
    run = !F.reduced();
    $('atlas').innerHTML =
      '<div class="workspaceHead"><div><h1>状态星图</h1><p class="copy">一颗星就是一整幅图案。离中心越远，所需步数越多。</p></div>' +
      segment('mapSize', { 3: '3 × 3', 4: '4 × 4' }, n) +
      '</div><div class="atlasFrame panel">' +
      '<section id="orbitWindow"><canvas id="cosmos" aria-label="按最少步数分层的状态星图，可以拖动旋转，或用右侧棋盘选择图案"></canvas>' +
      '<div id="orbitTitle"><span class="zone" id="regionLabel"></span><b class="num">' +
      u.nodes.length.toLocaleString() +
      ' <small>颗星</small></b></div>' +
      '<div id="mapTools"><button class="squareBtn" id="rotate" aria-label="自动旋转" title="自动旋转">' +
      F.icon('orbit') +
      '</button>' +
      '<button class="squareBtn" id="homeMap" aria-label="视角复位" title="视角复位">' +
      F.icon('focus') +
      '</button></div>' +
      '<div id="tipStar" hidden></div><div class="orbitCaption">拖动旋转 · 滚轮缩放 · 选一颗星</div></section>' +
      '<section class="atlasOps sheet"><div id="universeInfo"></div><div id="trip"></div>' +
      '<div class="slot stack"><div class="pair"><h3>最少步数分布</h3><span class="micro" id="countDepth"></span></div><div id="hist"></div></div>' +
      '<div id="atlasCTA"></div></section></div>';
    choose('mapSize', (v) => {
      leave();
      n = +v;
      origin = 0;
      goal = 2 ** (n * n) - 1;
      enter();
    });
    if (story) {
      $('atlas').querySelector('h1').textContent = '我的星轨';
      $('atlas').querySelector('.copy').textContent =
        '青色表示靠近目标，珊瑚色表示绕路。金色虚线是一条最短路线。';
      $('atlas').querySelector('.orbitCaption').textContent = '拖动旋转 · 滚轮缩放 · 拖动进度条逐步回看';
    }
    canvas = $('cosmos');
    ctx = canvas.getContext('2d');
    on('rotate', () => {
      run = !run;
      setRotation();
      request();
    });
    on('homeMap', () => {
      pitch = 0.86;
      theta = -0.35;
      zoom = 1;
      filter = -1;
      render();
      request();
    });
    build();
    events();
    resize();
    render();
    setRotation();
    addEventListener('resize', resize);
    request();
  }
  function build() {
    const rand = M.seeded(130 + n);
    geometry = [];
    projected = new Array(u.N);
    for (let d = 0; d < u.rings.length; d++) {
      const ring = u.rings[d],
        num = ring.length,
        ids = ring.slice();
      for (let i = ids.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [ids[i], ids[j]] = [ids[j], ids[i]];
      }
      ids.forEach((state, k) => {
        const a = (2 * Math.PI * (k + 0.33)) / num + 1.1 * d;
        const r = d + (d && num > 2 ? (rand() - 0.5) * 0.68 : 0);
        const q = {
          state,
          d,
          r,
          a,
          x: Math.cos(a) * r,
          y: Math.sin(a) * r,
          z: d ? (rand() - 0.5) * 0.62 : 0,
          size: 0.5 + rand() * 0.9,
          px: 0,
          py: 0,
          f: 1,
        };
        geometry.push(q);
        projected[state] = q;
      });
    }
    points = geometry;
    bg = M.range(290).map(() => [rand(), rand(), rand(), rand()]);
    glows = colors.map((color) => {
      const el = document.createElement('canvas');
      el.width = el.height = 64;
      const c = el.getContext('2d'),
        g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, color);
      g.addColorStop(0.13, color + 'ce');
      g.addColorStop(0.24, color + '5e');
      g.addColorStop(1, color + '00');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      return el;
    });
  }
  function setRotation() {
    $('rotate').setAttribute('aria-pressed', run);
  }
  function stop() {
    clearInterval(anim);
    anim = null;
    preview = 0;
  }
  function leave() {
    stop();
    cancelAnimationFrame(frameId);
    frameId = 0;
    removeEventListener('resize', resize);
    drag = null;
  }
  function resize() {
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(canvas.clientWidth * dpr);
    canvas.height = Math.round(canvas.clientHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    paint();
  }
  function request() {
    if (!frameId && F.page === 'atlas') frameId = requestAnimationFrame(loop);
  }
  function loop(t) {
    frameId = 0;
    if (F.page !== 'atlas') return;
    if (run && !drag && probe < 0 && !$('modal').open) {
      if (t - last >= 32) {
        theta += Math.min(50, t - last) * 0.000073;
        last = t;
        paint();
      }
      request();
    }
  }
  function paint(output = null) {
    const c = output?.ctx || ctx,
      w = output?.width || canvas.clientWidth,
      h = output?.height || canvas.clientHeight;
    if (!w || !h) return;
    const cx = w * 0.5,
      cy = h * 0.515,
      limit = u.rings.length - 0.42;
    const radius = Math.min(w * 0.46, h * 0.555) * zoom;
    const unit = radius / limit,
      cs = Math.cos(theta),
      sn = Math.sin(theta),
      s = Math.cos(pitch),
      t = Math.sin(pitch);
    const size = n === 3 ? Math.max(0.72, Math.min(w, h) / 550) : Math.max(0.31, Math.min(w, h) / 930);
    c.clearRect(0, 0, w, h);
    for (const [x, y, a, b] of bg) {
      c.fillStyle = '#cde4ff';
      c.globalAlpha = 0.09 + 0.48 * a;
      c.fillRect(w * x, h * y, b * 1.6 + 0.3, b * 1.6 + 0.3);
    }
    c.globalAlpha = 1;
    for (let d = 1; d < u.rings.length; d++) {
      c.lineWidth = filter === d ? 1.6 : 0.8;
      c.strokeStyle = colors[d] + (filter === d ? '88' : '36');
      c.beginPath();
      c.ellipse(cx, cy, unit * d, unit * d * s, 0, 0, 2 * Math.PI);
      c.stroke();
    }
    c.globalCompositeOperation = 'lighter';
    for (const q of points) {
      const a = q.x * cs - q.y * sn,
        b = q.x * sn + q.y * cs;
      const f = 1 + (b / limit) * 0.22;
      q.px = cx + unit * a;
      q.py = cy + unit * (b * s + t * q.z);
      q.f = f;
      const r = q.d ? size * f * q.size * 2.28 : 5;
      const k = filter === -1 || filter === q.d || q.d === 0;
      c.globalAlpha = k ? (n === 4 ? 0.68 : 0.84) : 0.084;
      c.drawImage(glows[q.d], q.px - r * 4, q.py - r * 4, r * 8, r * 8);
      c.fillStyle = colors[q.d];
      c.beginPath();
      c.arc(q.px, q.py, r * 0.8, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    const path = current();
    if (path) {
      c.beginPath();
      path.forEach(({ v }) => {
        const q = projected[v ^ origin];
        c.lineTo(q.px, q.py);
      });
      if (story) c.setLineDash([5, 5]);
      c.lineWidth = story ? 2.1 : 1.75;
      c.lineJoin = 'round';
      c.shadowColor = '#ffac60';
      c.shadowBlur = 7;
      c.strokeStyle = '#ffe6a8';
      c.stroke();
      c.shadowBlur = 0;
      c.setLineDash([]);
      path.forEach(({ v }, i) => {
        const q = projected[v ^ origin],
          end = i === path.length - 1;
        c.fillStyle = '#fff6db';
        c.beginPath();
        c.arc(q.px, q.py, end ? 4 : 2.8, 0, 2 * Math.PI);
        c.fill();
        if (end || i === preview) {
          c.beginPath();
          c.arc(q.px, q.py, end ? 10 : 8, 0, 2 * Math.PI);
          c.strokeStyle = end ? '#ffb05d' : '#ffffff';
          c.lineWidth = 1.7;
          c.stroke();
        }
      });
    }
    if (story) paintTrace(c, output ? story.list.length - 1 : cursor);
    if (probe >= 0 && !output) {
      const q = projected[probe];
      c.beginPath();
      c.arc(q.px, q.py, 7, 0, 2 * Math.PI);
      c.strokeStyle = '#fff';
      c.stroke();
    }
  }
  function paintTrace(c, k) {
    const positions = story.list.map((step) => projected[origin ^ step.v]);
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let j = 1; j <= k; j++) {
      const prev = positions[j - 1],
        q = positions[j],
        delta = story.list[j].extra - story.list[j - 1].extra;
      // Slightly curve the cyan route so a coincident gold segment stays visible.
      const dx = q.px - prev.px,
        dy = q.py - prev.py,
        len = Math.hypot(dx, dy) || 1;
      const offset = Math.min(len * 0.18, 24);
      c.strokeStyle = delta ? '#ff9385' : '#79ffea';
      c.shadowColor = c.strokeStyle;
      c.shadowBlur = 6;
      c.lineWidth = 2.7;
      c.beginPath();
      c.moveTo(prev.px, prev.py);
      c.quadraticCurveTo(
        (prev.px + q.px) / 2 - (dy / len) * offset,
        (prev.py + q.py) / 2 + (dx / len) * offset,
        q.px,
        q.py,
      );
      c.stroke();
      c.beginPath();
      c.arc(q.px, q.py, 3.4, 0, Math.PI * 2);
      c.fillStyle = c.strokeStyle;
      c.fill();
    }
    const here = positions[k];
    c.shadowColor = '#70ffe0';
    c.shadowBlur = 12;
    c.strokeStyle = '#97ffe7';
    c.lineWidth = 2.1;
    c.beginPath();
    c.arc(here.px, here.py, 14, 0, 2 * Math.PI);
    c.stroke();
    c.restore();
  }
  function renderTrace() {
    const { list, min, firstDetour, assisted } = story,
      total = list.length - 1;
    const space = $('atlas').querySelector('.atlasOps');
    const best = total === min;
    const verdict = best ? '每一步都在最短路上' : '第 ' + firstDetour + ' 步开始绕远';
    space.innerHTML =
      '<div class="stack">' +
      '<div class="pair"><h2>' +
      verdict +
      '</h2><span class="chip">' +
      (assisted ? '辅助' : '独立') +
      '</span></div>' +
      '<div class="traceScore"><div><small>本局</small>' +
      total +
      ' 步</div><div><small>最少</small>' +
      min +
      ' 步</div><div><small>多走</small>' +
      (total - min) +
      ' 步</div></div></div>' +
      '<div class="itinerary tracePics"><div><div id="depart"></div><small>当时的棋盘</small></div><span class="legLine">' +
      F.icon('next') +
      '</span>' +
      '<div><div class="traceGoal">' +
      mini(u.decode(goal), n) +
      '</div><small>目标</small></div></div>' +
      '<div class="stack traceSheet"><div class="pair"><span class="micro" id="traceNote"></span><span class="num" id="stepRead"></span></div>' +
      '<input id="scrub" aria-label="我的星轨进度" type="range" min="0" max="' +
      total +
      '" step="1">' +
      '<div class="row">' +
      btn('tracePrev', '上一步', 'left') +
      btn('traceToggle', '回放', 'play', 'primary') +
      btn('traceNext', '下一步', 'right') +
      '</div>' +
      '<div class="hintbox" id="traceTip" role="status"></div></div>' +
      '<div class="stack"><div class="row">' +
      btn('saveOrbit', '保存星轨卡', 'save') +
      (best ? btn('explore', '自由选星', 'orbit') : btn('detour', '看绕路处', 'pin')) +
      '</div>' +
      btn('traceBack', '返回掌机', 'pad', 'link') +
      '</div>';
    function step(k) {
      cursor = Math.max(0, Math.min(total, k));
      const a = list[cursor],
        prev = list[cursor - 1],
        extra = a.extra - (prev?.extra || 0);
      $('depart').innerHTML = mini(u.decode(a.v), n, a.i);
      $('stepRead').textContent = cursor + ' / ' + total;
      $('scrub').value = cursor;
      $('scrub').setAttribute('aria-valuetext', '第 ' + cursor + ' 步，共 ' + total + ' 步');
      $('traceNote').textContent = cursor ? '点了' + F.locationOf(a.i, n) : '出发 · ' + n + '×' + n;
      $('tracePrev').disabled = cursor === 0;
      $('traceNext').disabled = cursor === total;
      $('traceTip').textContent = !cursor
        ? '目标离你最少 ' + min + ' 步。每走一步，看看还需要几步。'
        : cursor === total
          ? best
            ? '恰好用掉 ' + min + ' 步。金色虚线只是一种最短走法，顺序可以不同。'
            : '你走了 ' + total + ' 步。看珊瑚色线段，那几步让你偏离了最短路线。'
          : '离目标还差 ' +
            prev.left +
            ' → ' +
            a.left +
            ' 步。' +
            (extra
              ? (a.i === prev.i ? '连续两次点同一格，抵消了。' : '这次没能靠近目标。') +
                '至少多走 ' +
                extra +
                ' 步。'
              : '这一步让你离目标近了一步。');
      if (cursor === total) pause();
      paint();
    }
    function pause() {
      stop();
      $('traceToggle').innerHTML = F.icon('play') + (cursor === total ? '重播' : !cursor ? '回放' : '继续');
    }
    function goTo(k) {
      step(k);
      pause();
    }
    function play() {
      if (cursor === total) step(0);
      $('traceToggle').innerHTML = F.icon('stop') + '暂停';
      anim = setInterval(
        () => {
          step(cursor + 1);
          SoundFX.playFlip(cursor % 2);
        },
        Math.max(160, 720 - 10 * total),
      );
    }
    $('scrub').oninput = (e) => goTo(Number(e.target.value));
    on('traceToggle', () => (anim ? pause() : play()));
    on('tracePrev', () => goTo(cursor - 1));
    on('traceNext', () => goTo(cursor + 1));
    if (best)
      on('explore', () => {
        leave();
        enter();
      });
    else on('detour', () => goTo(firstDetour));
    on('traceBack', () => F.go('play'));
    on('saveOrbit', () => {
      pause();
      saveOrbitCard();
    });
    step(F.reduced() ? total : 0);
    if (!F.reduced()) play();
  }
  function saveOrbitCard() {
    const el = document.createElement('canvas');
    el.width = 1200;
    el.height = 1500;
    const c = el.getContext('2d');
    const ink = '#fff8ed',
      mint = '#97ffe7',
      gold = '#ffc482',
      soft = '#bfc8ef';
    const g = c.createLinearGradient(0, 0, 0, 1500);
    g.addColorStop(0, '#191e42');
    g.addColorStop(0.6, '#080d26');
    g.addColorStop(1, '#181d3c');
    c.fillStyle = g;
    c.fillRect(0, 0, 1200, 1500);
    const text = (s, x, y, sz, col = ink, align = 'left', weight = 700) => {
      c.fillStyle = col;
      c.textAlign = align;
      c.font = weight + ' ' + sz + 'px "Microsoft YaHei UI","Microsoft YaHei",sans-serif';
      c.fillText(s, x, y);
    };
    function board(v, x, y) {
      const cells = u.decode(v),
        sz = 151 / n;
      cells.forEach((val, i) => {
        c.fillStyle = val ? gold : '#333a60';
        c.beginPath();
        c.roundRect(x + (i % n) * sz, y + Math.floor(i / n) * sz, sz - 4, sz - 4, 5);
        c.fill();
      });
    }
    const stamp = n + ' × ' + n + '    /    ' + (story.assisted ? '辅助完成' : '独立完成');
    text('FLIP', 60, 94, 44);
    text('///', 176, 94, 44, '#ff844c');
    text('LAB', 253, 94, 44);
    text(stamp, 1140, 94, 30, soft, 'right');
    text('我的星轨', 60, 190, 62);
    text(story.list.length - 1 + ' 步   /   最短 ' + story.min + ' 步', 1140, 188, 46, mint, 'right');
    const stars = document.createElement('canvas');
    stars.width = 1200;
    stars.height = 864;
    const cx = stars.getContext('2d');
    // A reproducible perspective keeps every node inside the postcard even
    // when the interactive canvas has been zoomed and tilted.
    const old = [zoom, pitch, theta];
    zoom = 0.98;
    pitch = 0.84;
    theta = -0.32;
    try {
      paint({ ctx: cx, width: 1200, height: 864 });
    } finally {
      [zoom, pitch, theta] = old;
      paint();
    }
    c.drawImage(stars, 0, 207);
    text('●  我的路线', 355, 1110, 27, mint, 'center');
    text('●  绕路', 600, 1110, 27, '#ff9385', 'center');
    text('– –  最短路线', 846, 1110, 27, gold, 'center');
    c.strokeStyle = '#4b5379';
    c.lineWidth = 2;
    c.setLineDash([8, 9]);
    c.beginPath();
    c.moveTo(60, 1150);
    c.lineTo(1140, 1150);
    c.stroke();
    board(origin, 75, 1196);
    board(goal, 385, 1196);
    text('→', 302, 1292, 55, gold, 'center');
    text('起点', 148, 1394, 26, soft, 'center');
    text('目标', 458, 1394, 26, soft, 'center');
    const puzzle = {
      n,
      p: 2,
      rule: 'cross',
      start: u.decode(origin),
      target: u.decode(goal),
    };
    const hash = GridSolver.pack(puzzle);
    const qr = F.cards.qrSymbol(puzzle);
    text(story.min === story.list.length - 1 ? '也来试试最短路' : '你能更快吗？', 577, 1249, 34);
    text(qr ? '扫码接力挑战' : '接力挑战', 577, 1325, 34, mint);
    text('可导入 PNG 原图', 577, 1383, 26, soft, 'left', 500);
    F.cards.drawQR(c, qr, 870, 1185, 260);
    el.toBlob(async (blob) => {
      if (!blob) {
        F.toast('无法保存星轨卡，请重试');
        return;
      }
      const png = F.cards.packPng(new Uint8Array(await blob.arrayBuffer()), hash);
      F.download(png, 'FLIP-ORBIT-' + n + 'x' + n + '-' + goal + '.png');
    }, 'image/png');
  }
  function pick(e) {
    const r = canvas.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    let min = e.pointerType === 'touch' ? 24 : 13,
      chosen = -1;
    for (const q of geometry) {
      if (filter !== -1 && q.d !== filter) continue;
      const d = Math.hypot(q.px - x, q.py - y);
      if (d < min) {
        chosen = q.state;
        min = d;
      }
    }
    return chosen;
  }
  function events() {
    const tip = $('tipStar');
    function clearProbe() {
      probe = -1;
      tip.hidden = true;
      paint();
      request();
    }
    canvas.onpointerdown = (e) => {
      if (!e.isPrimary) return;
      drag = { x: e.clientX, y: e.clientY, a: theta, p: pitch, did: false };
      canvas.setPointerCapture(e.pointerId);
      clearProbe();
    };
    canvas.onpointermove = (e) => {
      if (drag) {
        const dx = e.clientX - drag.x,
          dy = e.clientY - drag.y;
        if (Math.hypot(dx, dy) < 4) return;
        drag.did = true;
        theta = drag.a + dx * 0.008;
        pitch = Math.max(0.12, Math.min(1.44, drag.p + dy * 0.006));
        run = false;
        setRotation();
        paint();
        return;
      }
      if (e.pointerType === 'touch') return;
      const v = pick(e);
      if (v === probe) return;
      if (v < 0) {
        clearProbe();
        return;
      }
      probe = v;
      const q = projected[v];
      tip.hidden = false;
      tip.innerHTML = mini(u.decode(v ^ origin), n) + '<span>' + q.d + ' 步</span>';
      tip.style.left = Math.max(7, Math.min(canvas.clientWidth - 103, q.px + 14)) + 'px';
      tip.style.top = Math.max(5, Math.min(canvas.clientHeight - 120, q.py - 55)) + 'px';
      paint();
    };
    canvas.onpointerleave = () => {
      if (!drag) clearProbe();
    };
    canvas.onpointerup = (e) => {
      if (!drag) return;
      const v = drag.did ? -1 : pick(e);
      drag = null;
      if (v >= 0 && !story) {
        stop();
        goal = v ^ origin;
        run = false;
        setRotation();
        render();
        SoundFX.playSwitch();
      }
      clearProbe();
    };
    canvas.onpointercancel = () => {
      drag = null;
      clearProbe();
    };
    canvas.onwheel = (e) => {
      e.preventDefault();
      zoom = Math.max(0.6, Math.min(3.5, zoom * Math.exp(-e.deltaY * 0.001)));
      clearProbe();
    };
  }
  function render() {
    $('regionLabel').textContent =
      '星域 ' + region(origin) + ' / ' + String(u.bases.length).padStart(2, '0');
    if (story) {
      renderTrace();
      return;
    }
    const path = current(),
      pairs = n === 4;
    $('universeInfo').innerHTML = pairs
      ? '<div class="pair"><h2>16 个独立星域</h2><select aria-label="切换星域" id="region">' +
        u.bases
          .map(
            (v) =>
              '<option value="' +
              v +
              '" ' +
              (u.component[v] === u.component[origin] ? 'selected' : '') +
              '>星域 ' +
              region(v) +
              '</option>',
          )
          .join('') +
        '</select></div><p class="text">65,536 幅图案分为 16 组，每组 4,096 幅。组与组之间无法通过翻转抵达。</p>'
      : '<h2>全部 512 幅图案相通</h2><p class="text">从中心的起点出发，沿金色路线，每走一段只点一格。也可以自己画一个目标。</p>';
    if (pairs)
      $('region').onchange = (e) => {
        stop();
        const base = +e.target.value;
        goal = base ^ u.rings[4][3];
        origin = base;
        filter = -1;
        render();
      };
    let info, cta;
    if (path) {
      const d = path.length - 1;
      info = '<div id="leg" class="pair"></div>';
      cta =
        '<div class="row">' +
        btn('replay', '沿路演示', 'play') +
        btn('toGame', '挑战这幅图', 'pad', 'primary') +
        '</div>';
      if (!d) cta = '<div class="row">' + btn('far', '选最远的星', 'spark', 'primary') + '</div>';
    } else {
      info = '<div class="bad">跨星域 · 目标位于星域 ' + region(goal) + '</div>';
      cta =
        '<div class="row">' +
        btn('explainMap', '为什么？', 'lab') +
        btn('jump', '切到目标星域', 'orbit', 'primary') +
        '</div>';
    }
    $('trip').innerHTML =
      '<div class="itinerary"><div><div id="depart"></div><small>起点</small></div><span class="legLine">' +
      F.icon('next') +
      '</span>' +
      '<div><div class="pixels" id="drawGoal" style="--k:' +
      n +
      ';--chasm:3px;--curve:4px">' +
      u
        .decode(goal)
        .map(
          (v, i) =>
            '<button data-cell="' +
            i +
            '" data-v="' +
            v +
            '" aria-label="目标第 ' +
            (i + 1) +
            ' 格，状态 ' +
            v +
            '"></button>',
        )
        .join('') +
      '</div><small>目标 · 可编辑</small></div></div>' +
      info;
    bind('[data-cell]', (b) => {
      const keyboard = b.matches(':focus-visible');
      stop();
      goal ^= 1 << Number(b.dataset.cell);
      filter = -1;
      render();
      if (keyboard) document.querySelector('[data-cell="' + b.dataset.cell + '"]').focus();
    });
    $('atlasCTA').innerHTML = cta + btn('randomStar', '随机选星', 'dice', 'link');
    const puzzle = () => ({ n, rule: 'cross', p: 2, start: u.decode(origin), target: u.decode(goal) });
    if (!path) {
      on('explainMap', () => F.proof(puzzle()));
      on('jump', () => {
        origin = u.bases[u.component[goal]];
        filter = -1;
        render();
      });
    } else if (path.length > 1) {
      on('toGame', () => F.play.openPuzzle(puzzle()));
      on('replay', () => {
        if (anim) {
          stop();
          render();
          return;
        }
        run = false;
        setRotation();
        preview = 0;
        showStep();
        $('replay').innerHTML = F.icon('stop') + '停止演示';
        anim = setInterval(() => {
          if (preview >= path.length - 1) {
            stop();
            render();
            return;
          }
          preview++;
          showStep();
          paint();
          SoundFX.playFlip(preview % 2);
        }, 780);
      });
    } else
      on('far', () => {
        goal = origin ^ u.rings.at(-1)[0];
        filter = -1;
        render();
      });
    function showStep() {
      $('depart').innerHTML = mini(u.decode(path?.[preview]?.v ?? origin), n);
      if (path) {
        const next = path[preview + 1];
        $('leg').textContent =
          anim || preview
            ? next
              ? '第 ' + (preview + 1) + ' 步 · 点' + F.locationOf(next.i, n)
              : '已抵达目标'
            : '最短路线 · ' + (path.length - 1) + ' 步';
        $('depart').nextElementSibling.textContent = preview ? '第 ' + preview + ' 步' : '起点';
      }
    }
    showStep();
    on('randomStar', () => {
      stop();
      let choices = filter < 0 ? u.nodes : u.rings[filter];
      goal = origin ^ choices[Math.floor(Math.random() * choices.length)];
      render();
    });
    $('countDepth').textContent =
      filter < 0 ? '点柱子筛选' : filter + ' 步 · ' + u.rings[filter].length + ' 幅';
    const max = Math.max(...u.rings.map((r) => r.length));
    $('hist').innerHTML = u.rings
      .map(
        (r, i) =>
          '<button data-depth="' +
          i +
          '" title="' +
          i +
          ' 步 · ' +
          r.length +
          ' 幅" aria-label="' +
          i +
          ' 步，' +
          r.length +
          ' 幅" aria-pressed="' +
          (filter === i) +
          '" style="--bar:' +
          colors[i] +
          ';--height:' +
          (5 + (53 * r.length) / max) +
          'px"><i></i>' +
          i +
          '</button>',
      )
      .join('');
    bind('[data-depth]', (b) => {
      stop();
      const d = +b.dataset.depth;
      filter = filter === d ? -1 : d;
      if (filter !== -1) goal = origin ^ u.rings[filter][0];
      render();
    });
    paint();
  }
  F.atlas = { enter, leave };
})(Flip, FlipMath);
