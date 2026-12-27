/* Play session. Only human moves can earn an independent clear.
 * All modes keep separate undo histories. Demonstrations never overwrite them. */
(function (F, M, S, fx) {
  'use strict';
  const {
    $,
    all,
    on,
    icon,
    bind,
    title,
    prefs,
    mini,
    bot,
    digits,
    btn,
    dialog,
    close,
    toast,
    segment,
    choose,
    group,
    sequence,
    describe,
  } = F;
  const { zeros, range, grid, equal } = M;
  const { operator, diagram } = F.graph;
  const blank = (n) => zeros(n * n);
  const cache = new Map(),
    campaigns = new Map();
  const record = F.loadObject('flip-scores-v2');
  const oldPassed = new Set(Array.isArray(F.legacy.passed) ? F.legacy.passed : []);
  const modeNames = {
    classic: '经典',
    pattern: '图案',
    random: '随机',
    free: '自由',
    daily: '每日挑战',
    custom: '自制关卡',
  };
  let config = { n: 3, rule: 'cross', p: 2 };
  let mode = 'classic',
    level = 0,
    round = 1,
    sys,
    game,
    tiles = [],
    hint = -1,
    hot = -1,
    peek = false;
  let timer = null,
    simulation = null,
    route = [],
    at = 0,
    paused = false;
  let shareGame = null;
  const cancelAim = F.aim(() => ({ game, sys, tiles }), hover, press);
  const keyOf = (c) => [c.n, c.rule, c.p].join(':');
  const gameId = () => keyOf(config) + ':' + mode + (mode === 'pattern' ? ':' + level : '');
  const dayId = () => 'day:' + F.today();
  const completed = (i) =>
    record[keyOf(config) + ':pattern:' + i] || oldPassed.has(keyOf(config) + ':' + i);
  function getPatterns() {
    const k = keyOf(config);
    if (!campaigns.has(k)) campaigns.set(k, S.getTargetPatterns(config.n, config.rule, config.p));
    return campaigns.get(k);
  }
  function create(puzzle, id = 'custom') {
    const { start, target } = puzzle;
    const orig = operator(puzzle).solve(start, target);
    return {
      ...puzzle,
      id,
      start: start.slice(),
      target: target.slice(),
      board: start.slice(),
      moves: [],
      redo: [],
      assisted: false,
      orig,
    };
  }
  function puzzleOf(g, current = false) {
    const { n, rule, p, points, edges, target } = g;
    return {
      n,
      rule,
      p,
      points,
      edges,
      start: (current ? g.board : g.start).slice(),
      target: target.slice(),
    };
  }
  function store() {
    if (!game) return;
    const state = {
      mode,
      level,
      round,
      config,
      pack: S.pack(puzzleOf(game)),
      history: game.moves,
      assisted: game.assisted,
      day: game.date,
    };
    if (game.moves.length <= 50000) F.save('flip-resume-v2', state);
  }
  function regular() {
    const { n, rule, p } = config,
      id = gameId();
    let start = blank(n),
      target = blank(n).fill(p - 1),
      meta = {};
    if (mode === 'pattern') {
      const t = getPatterns()[level];
      target = t.target;
      meta.name = t.name;
    } else if (mode === 'random') {
      target = blank(n);
      start = S.generateSolvablePuzzle(n, rule, p, 0, n - 1 + Math.floor((round - 1) / 2));
      if (cache.has(id) && equal(start, cache.get(id).start))
        start = grid(n, rule, p).apply(start, 0, -1);
      if (equal(start, target)) start = grid(n, rule, p).apply(start, 1, -1);
    } else if (mode === 'classic' && !grid(n, rule, p).solve(start, target, true).ok) {
      // Some ternary grids cannot reach the all-two pattern.
      target = grid(n, rule, p).playableRepair(start, target).board;
      meta.adjusted = true;
    }
    return create({ ...config, start, target, ...meta }, id);
  }
  function show(which = mode, idx = level, regen = false) {
    halt(false);
    mode = which;
    level = idx;
    hint = -1;
    peek = false;
    hot = -1;
    const key = mode === 'daily' ? dayId() : gameId();
    if (mode === 'custom') {
      game = shareGame;
    } else {
      if (!cache.has(key) || regen) {
        let g;
        if (mode === 'daily') g = create({ ...S.daily(F.today()), date: F.today() }, key);
        else g = regular();
        cache.set(key, g);
      }
      game = cache.get(key);
    }
    sys = operator(game);
    mount();
    draw();
    store();
  }
  function activate(which) {
    if (which === 'pattern' && mode === 'pattern') {
      levels();
      return;
    }
    if (which === 'random') round = cache.get(keyOf(config) + ':random')?.round || 1;
    show(which);
    fx.playSwitch();
  }
  function openPuzzle(puzzle) {
    const safe = S.unpack(S.pack(puzzle));
    if (!safe) {
      toast('无法载入这道题');
      return;
    }
    close();
    F.go('play');
    if (puzzle.legacy) {
      // v1 shared a free-play board, including boards that are already full.
      config = { n: safe.n, rule: safe.rule, p: safe.p };
      const id = keyOf(config) + ':free';
      cache.set(id, create(safe, id));
      show('free');
    } else {
      shareGame = create(safe);
      show('custom');
    }
  }
  function start() {
    const hash = location.hash;
    const shared = S.unpack(hash);
    restore();
    if (shared) {
      openPuzzle(shared);
      toast(shared.legacy ? '已在自由模式打开旧版棋盘' : '已打开分享题目');
    } else if (/^#(flip|state|p)=/.test(hash)) {
      toast('分享码格式有误，已保留原进度');
    }
  }
  function restore() {
    const data = F.load('flip-resume-v2', null);
    try {
      const s = data && S.unpack(data.pack);
      const c = data?.config;
      if (
        s &&
        Number.isInteger(c.n) &&
        c.n >= 3 &&
        c.n <= 12 &&
        S.rules.includes(c.rule) &&
        [2, 3].includes(c.p) &&
        Number.isInteger(data.level) &&
        data.level >= 0 &&
        data.level < 9 &&
        Object.hasOwn(modeNames, data.mode) &&
        Array.isArray(data.history) &&
        data.history.length <= 50000 &&
        data.history.every((i) => Number.isInteger(i) && i >= 0 && i < s.start.length)
      ) {
        config = { n: c.n, rule: c.rule, p: c.p };
        level = data.level;
        round = Number.isInteger(data.round) && data.round > 0 ? data.round : 1;
        if (data.mode === 'custom') shareGame = create(s);
        if (['random', 'free'].includes(data.mode) && keyOf(s) === keyOf(config)) {
          const id = keyOf(config) + ':' + data.mode;
          cache.set(id, create({ ...s, round }, id));
        }
        show(data.mode);
        if (
          (mode !== 'daily' || game.date === data.day) &&
          equal(game.start, s.start) &&
          equal(game.target, s.target)
        ) {
          game.assisted = !!data.assisted;
          for (const i of data.history) {
            game.board = sys.apply(game.board, i);
            game.moves.push(i);
          }
          draw();
          store();
        }
        return;
      }
    } catch {
      config = { n: 3, rule: 'cross', p: 2 };
      round = 1;
      level = 0;
    }
    level = Math.max(
      0,
      range(9).findIndex((i) => !completed(i)),
    );
    show('classic');
  }
  function mount() {
    const n = game.n,
      b = $('board');
    b.classList.toggle('asGraph', !n);
    b.classList.toggle('precise', n >= 7);
    b.setAttribute('aria-label', n ? n + ' 行 ' + n + ' 列棋盘' : '星链棋盘');
    if (n) {
      const u = 3 / n;
      Object.entries({
        n,
        gap: 0.53 * u + 'em',
        depth: 0.29 * u + 'em',
        radius: 0.78 * u + 'em',
        num: Math.max(0.87, 2 * u) + 'em',
        badge: Math.max(0.64, 1.75 * u) + 'em',
      }).forEach(([k, v]) => b.style.setProperty('--' + k, v));
      b.innerHTML = range(sys.m)
        .map(() => '<button class="tile"><span class="key"><i></i><b hidden></b></span></button>')
        .join('');
      tiles = all('.tile', b);
    } else {
      b.innerHTML = diagram(game, game.board, true);
      tiles = all('.node', b);
    }
    tiles.forEach((tile, i) => {
      tile.onclick = () => press(i);
      tile.onpointerenter = (e) => {
        if (e.pointerType !== 'touch') hover(i);
      };
      tile.onpointerleave = (e) => {
        if (e.pointerType !== 'touch') hover(-1);
      };
      tile.onfocus = () => {
        if (tile.matches(':focus-visible')) hover(i);
      };
      tile.onblur = () => hover(-1);
    });
    $('config').querySelector('span').textContent = n ? n + '×' + n : '星链';
  }
  function hover(i) {
    hot = i;
    if (won() || simulation) hot = -1;
    const indices = sys.cols[hot] || [];
    tiles.forEach((tile, j) => {
      tile.classList.toggle('near', indices.includes(j));
      tile.classList.toggle('origin', hot === j);
    });
    if (!game.n) $('board').querySelector('svg').innerHTML = F.graph.lines(game, hot);
  }
  function won() {
    return mode !== 'free' && equal(game.board, game.target);
  }
  function solution() {
    return sys.solve(game.board, game.target);
  }
  function stepName(i) {
    return F.locationOf(i, game.n);
  }
  function motion(indices, src = -1) {
    if (F.reduced()) return;
    for (const i of indices) {
      const el = tiles[i].firstElementChild;
      el.getAnimations().forEach((a) => a.cancel());
      const frames = game.n
        ? [
            { transform: 'rotateX(-64deg) scale(.92)', filter: 'brightness(.8)' },
            { transform: 'rotateX(7deg)', offset: 0.68 },
            { transform: 'rotateX(0)' },
          ]
        : [
            { transform: 'scale(.62)' },
            { transform: 'scale(1.22)', offset: 0.62 },
            { transform: 'scale(1)' },
          ];
      el.animate(frames, {
        duration: 220,
        delay: i === src || src < 0 ? 0 : 42,
        easing: 'ease-out',
        fill: 'backwards',
      });
    }
  }
  function paint(board, sol) {
    tiles.forEach((tile, i) => {
      const v = board[i];
      tile.dataset.v = v;
      tile.setAttribute('aria-label', stepName(i) + '，状态 ' + v + (i === hint ? '，提示格' : ''));
      tile.classList.toggle('hinted', i === hint);
      tile.disabled = !!simulation || won();
      if (game.n) {
        tile.querySelector('i').textContent = prefs.labels ? v : '';
        const badge = tile.querySelector('b'),
          cnt = sol?.clicks?.[i];
        badge.hidden = !peek || !cnt || !!simulation || won();
        badge.textContent = cnt || '';
      } else {
        const cnt = sol?.clicks?.[i] || 0;
        tile.firstElementChild.textContent =
          peek && cnt && !simulation ? '×' + cnt : prefs.labels ? v : '';
        tile.classList.toggle('marked', !!(peek && cnt && !simulation));
      }
    });
    hover(hot);
  }
  function renderDisplay(done, sol) {
    const { n, p, rule } = game,
      custom = mode === 'custom';
    const miniGoal = mode === 'pattern' || custom || game.adjusted;
    const name = simulation
      ? '解法回放'
      : done
        ? '挑战成功'
        : mode === 'free'
          ? '自由翻转'
          : mode === 'pattern'
            ? '第 ' + (level + 1) + ' 关'
            : mode === 'daily'
              ? '每日挑战'
              : mode === 'random'
                ? '全部归零'
                : miniGoal
                  ? '拼出图案'
                  : p === 3
                    ? '全变为 2'
                    : { retro: '全部变黑', neon: '全部点亮', cube: '全部变蓝' }[prefs.theme];
    const alt = rule !== 'cross' || p > 2;
    const line = simulation
      ? at + ' / ' + route.length + ' 步'
      : done
        ? game.moves.length === game.orig.steps && game.orig.exact
          ? '最少步数达成'
          : describe(game.orig)
        : mode === 'pattern'
          ? game.name + ' ▾'
          : mode === 'random'
            ? '第 ' + round + ' 题 · ' + describe(game.orig)
            : mode === 'daily'
              ? '全部归零 · ' + p + ' 态'
              : mode === 'free'
                ? F.names[rule] + ' · ' + p + ' 态'
                : custom
                  ? describe(game.orig)
                  : alt
                    ? F.names[rule] + ' · ' + p + ' 态'
                    : describe(game.orig);
    $('goalName').textContent = name;
    $('goalNote').textContent = line;
    $('preview').innerHTML =
      done && !simulation
        ? bot('win')
        : miniGoal
          ? n
            ? mini(game.target, n)
            : diagram(game, game.target)
          : bot(sol.ok ? 'normal' : 'odd');
    title('goal', mode === 'pattern' ? '选择图案关卡' : miniGoal ? '查看目标图案' : '目标与解法');
    digits(game.moves.length + (simulation ? at : 0));
    if (miniGoal && !done)
      $('goal').setAttribute('aria-label', $('goal').title + '，目标 ' + game.target.join(' '));
  }
  function setFree(v) {
    game = create({ ...puzzleOf(game), start: zeros(sys.m).fill(v) }, gameId());
    cache.set(gameId(), game);
    hint = -1;
    peek = false;
    draw();
    store();
  }
  function actions(done, sol) {
    $('undo').disabled = !!simulation || !game.moves.length;
    $('reset').disabled = !!simulation;
    const action = simulation
      ? ['stop', '退出']
      : done
        ? mode === 'classic'
          ? ['next', '闯关']
          : mode === 'pattern' && level < 8
            ? ['next', '下一关']
            : mode === 'pattern'
              ? ['grid', '选关']
              : mode === 'random'
                ? ['next', '下一题']
                : ['reset', '再玩']
        : !sol.ok
          ? ['lab', '原因']
          : mode === 'free'
            ? ['pen', '编辑']
            : ['bulb', '提示'];
    F.set('hint', action[1], action[0]);
    $('solve').innerHTML = icon(simulation ? 'stop' : 'play');
    title('solve', simulation ? '退出回放' : '解法与逐步演示');
    all('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    $('daily').classList.toggle('done', !!record[dayId()]);
    const extras = [];
    function extra(label, fn, active = false) {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = fn;
      if (active) b.className = 'on';
      extras.push(b);
    }
    let tip =
      game.rule === 'graph'
        ? '点一个节点，同时翻转它和连线指向的邻点'
        : {
            cross: '点击一格，同时翻转它和上下左右的邻格',
            torus: '边界相连，最左边与最右边也是邻居',
            moore: '点击一格，同时翻转周围八个方向的邻格',
          }[game.rule];
    if (simulation) {
      extra(at === route.length ? '播完了' : paused ? '继续' : '暂停', () => {
        if (at === route.length) halt();
        else togglePause();
      });
      extra('单步', single);
      extra('回到棋盘', () => halt(), true);
    } else if (done) {
      tip =
        game.moves.length +
        ' 步完成' +
        (game.assisted
          ? ' · 借助提示或解法'
          : game.orig.exact && game.moves.length === game.orig.steps
            ? ' · 一步也没浪费！'
            : ' · ' + describe(game.orig));
      if (mode === 'daily') tip += ' · ' + game.date;
      if (
        game.rule === 'cross' &&
        game.p === 2 &&
        [3, 4].includes(game.n) &&
        game.moves.length &&
        game.moves.length <= 1500
      ) {
        extra(
          (game.assisted ? '辅助完成' : '独立完成') + ' · ' + game.moves.length + ' 步　查看我的星轨 ↗',
          () => {
            F.go('atlas', {
              trail: { ...puzzleOf(game), moves: game.moves.slice(), assisted: game.assisted },
            });
          },
          true,
        );
      } else if (mode === 'custom') extra('编辑这道题', () => F.edit(puzzleOf(game)));
    } else if (!sol.ok) {
      tip = '这个目标不可达，点「原因」查看证明';
    } else if (peek) {
      extra(
        '收起解法 · ' + describe(sol),
        () => {
          peek = false;
          draw();
        },
        true,
      );
    } else if (hint !== -1) {
      tip = '试试' + stepName(hint) + (game.p === 3 ? '，点 ' + sol.clicks[hint] + ' 次' : '');
    } else if (mode === 'random') {
      extra('换一题', () => nextRandom());
    } else if (mode === 'pattern') {
      extra('选关 · ' + (level + 1) + ' / 9', levels);
      extra('查看目标', goalDialog);
    } else if (mode === 'free') {
      extra('单格编辑', () => F.edit(puzzleOf(game, true), 'start'));
      extra('清空', () => {
        setFree(0);
      });
      extra('填满', () => {
        setFree(game.p - 1);
      });
    } else if (mode === 'custom') {
      extra('查看目标', goalDialog);
      extra('编辑题目', () => F.edit(puzzleOf(game)));
    } else if (mode === 'daily') {
      tip = game.date + ' · ' + F.names[game.rule] + ' · ' + game.p + ' 态，全部归零';
    } else if (game.adjusted) tip = '全 2 不可达，改为拼出左上角的图案';
    else if (game.p === 3) tip = '每次点击按 0 → 1 → 2 → 0 循环，目标全 2';
    if (
      game.n >= 7 &&
      matchMedia('(any-pointer: coarse)').matches &&
      !done &&
      !simulation &&
      !game.adjusted &&
      sol.ok &&
      hint < 0 &&
      mode === 'classic'
    ) {
      tip = '按住放大，滑动选格，移出棋盘取消';
    }
    $('caption').textContent = tip;
    $('caption').hidden = !!extras.length;
    $('extra').replaceChildren(...extras);
  }
  function draw() {
    cancelAim();
    const sol = solution(),
      done = won() && !simulation;
    paint(simulation || game.board, sol);
    renderDisplay(done, sol);
    actions(done, sol);
  }
  function noteWin() {
    if (mode !== 'custom' && mode !== 'free') {
      const past = record[game.id] || {};
      const next = { any: Math.min(past.any || Infinity, game.moves.length) };
      if (!game.assisted) next.solo = Math.min(past.solo || Infinity, game.moves.length);
      else if (past.solo) next.solo = past.solo;
      record[game.id] = next;
      F.save('flip-scores-v2', record);
    }
    fx.playWin();
    F.world.celebrate();
  }
  function press(i, redo = false) {
    if (won() || simulation || !sys.cols[i]) return;
    game.board = sys.apply(game.board, i);
    game.moves.push(i);
    if (!redo) game.redo = [];
    hint = -1;
    if (won()) {
      peek = false;
      noteWin();
    } else fx.playFlip(game.board[i] > 0);
    draw();
    motion(sys.cols[i], i);
    store();
  }
  function undo() {
    if (!game.moves.length || simulation) return;
    const i = game.moves.pop();
    game.redo.push(i);
    game.board = sys.apply(game.board, i, -1);
    hint = -1;
    fx.playUndo();
    draw();
    motion(sys.cols[i], i);
    store();
  }
  function redo() {
    if (!simulation && !won() && game.redo.length) press(game.redo.pop(), true);
  }
  function reset() {
    halt(false);
    hint = -1;
    peek = false;
    const diff = range(sys.m).filter((i) => game.start[i] !== game.board[i]);
    game.board = game.start.slice();
    game.moves = [];
    game.redo = [];
    game.assisted = false;
    draw();
    motion(diff);
    fx.playSwitch();
    store();
  }
  function nextRandom() {
    round++;
    show('random', level, true);
    game.round = round;
    fx.playSwitch();
  }
  function assist() {
    if (simulation) {
      halt();
      return;
    }
    if (won()) {
      if (mode === 'classic')
        show(
          'pattern',
          Math.max(
            0,
            range(9).findIndex((i) => !completed(i)),
          ),
        );
      else if (mode === 'pattern' && level < 8) show('pattern', level + 1);
      else if (mode === 'pattern') levels();
      else if (mode === 'random') nextRandom();
      else reset();
      return;
    }
    const sol = solution();
    if (!sol.ok) {
      F.proof(puzzleOf(game, true));
      return;
    }
    if (mode === 'free') {
      F.edit(puzzleOf(game, true), 'start');
      return;
    }
    const options = range(sys.m).filter((i) => sol.clicks[i]);
    hint = options[(options.indexOf(hint) + 1) % options.length];
    peek = false;
    game.assisted = true;
    store();
    draw();
    fx.playHint();
  }
  function levels() {
    const list = getPatterns(),
      count = list.filter((_, i) => completed(i)).length;
    dialog(
      '图案关卡 · ' + count + ' / ' + list.length,
      '<div class="levels">' +
        list
          .map((t, i) => {
            const pass = completed(i);
            return (
              '<button data-level="' +
              i +
              '" class="' +
              (pass ? 'passed ' : '') +
              (level === i ? 'picked' : '') +
              '">' +
              mini(t.target, config.n) +
              '<b>' +
              t.name +
              '</b><small>' +
              (pass
                ? pass.solo
                  ? '独立 ' + pass.solo + ' 步'
                  : '✓ 已通过'
                : t.optimal === null
                  ? '第 ' + (i + 1) + ' 关'
                  : '最少 ' + t.optimal + ' 步') +
              '</small></button>'
            );
          })
          .join('') +
        '</div><p>从全 0 拼出目标。点击掌机屏幕左侧的缩略图，可以随时选关。</p>',
    );
    bind('[data-level]', (b) => {
      close();
      show('pattern', Number(b.dataset.level));
    });
  }
  function goalDialog() {
    const thumb = game.n ? mini(game.target, game.n) : diagram(game, game.target);
    dialog(
      '目标图案',
      '<div class="bigTarget">' +
        thumb +
        '</div><p class="copy">' +
        F.names[game.rule] +
        ' · ' +
        game.p +
        ' 态 · ' +
        describe(game.orig) +
        '</p>' +
        btn('backPlay', '继续游玩', 'pad', 'primary block'),
    );
    on('backPlay', close);
  }
  function halt(redraw = true) {
    cancelAim();
    clearTimeout(timer);
    timer = null;
    if (simulation) {
      simulation = null;
      route = [];
      at = 0;
      paused = false;
      hint = -1;
      if (redraw) draw();
    }
  }
  function tick() {
    clearTimeout(timer);
    if (!simulation || at === route.length) return;
    const i = route[at++];
    simulation = sys.apply(simulation, i);
    hint = route[at] ?? -1;
    draw();
    motion(sys.cols[i], i);
    fx.playFlip(simulation[i]);
    if (!paused && at < route.length) timer = setTimeout(tick, Math.max(170, 620 - route.length * 5));
  }
  function togglePause() {
    paused = !paused;
    clearTimeout(timer);
    if (!paused) tick();
    else draw();
  }
  function single() {
    paused = true;
    tick();
  }
  function demonstrate(sol) {
    close();
    halt(false);
    peek = false;
    simulation = game.board.slice();
    route = sequence(sol.clicks);
    at = 0;
    hint = route[0];
    paused = false;
    game.assisted = true;
    store();
    draw();
    timer = setTimeout(tick, 550);
  }
  function solveDialog() {
    if (simulation) {
      halt();
      return;
    }
    const sol = solution();
    const s = won() ? game.orig : sol;
    const detail = won()
      ? '本局 ' + game.moves.length + ' 步 · ' + (game.assisted ? '使用过辅助' : '独立完成')
      : mode === 'free'
        ? '自由模式以全满为参考目标'
        : '从当前局面出发';
    const desc = s.ok
      ? (sys.d
          ? '这道题有 ' + sys.denom.toLocaleString() + ' 种点击组合。'
          : '这道题只有一种点击组合。') +
        (s.exact ? '每格点满 ' + sys.p + ' 次等于没点。' : '组合数较大，显示一条可行路线，未保证最短。')
      : '有一个不变量阻止了这次变换。';
    const options =
      sol.ok && !won() && sol.steps
        ? '<div class="stack">' +
          btn('showSteps', peek ? '关闭解法标记' : '标出每格点击次数', 'eye', 'block') +
          btn('auto', '逐步演示 · ' + sol.steps + ' 步', 'play', 'primary block') +
          '</div>'
        : '';
    dialog(
      (won() ? '挑战完成' : '解法') + ' · ' + describe(s),
      '<p>' +
        detail +
        '</p><div class="hintbox">' +
        desc +
        '</div>' +
        options +
        (game.redo.length ? btn('redoBtn', '恢复上一步', 'next', 'block') : '') +
        btn('openLab', sol.ok ? '在实验室查看原理' : '为什么不可达？', 'lab', 'block') +
        (options ? '<p>演示不会改变棋盘。查看解法或演示会将本局记为使用过辅助。</p>' : ''),
    );
    if (options) {
      on('showSteps', () => {
        close();
        peek = !peek;
        hint = -1;
        if (peek) game.assisted = true;
        store();
        draw();
      });
      on('auto', () => demonstrate(sol));
    }
    if (game.redo.length)
      on('redoBtn', () => {
        close();
        redo();
      });
    on('openLab', () => {
      close();
      F.proof(puzzleOf(game, !won()));
    });
  }

  function setup() {
    const c = mode === 'custom' && game.n ? { n: game.n, rule: game.rule, p: game.p } : { ...config };
    dialog(
      '掌机设置',
      group(
        '棋盘尺寸',
        '<div class="sizes">' +
          range(10)
            .map((i) => '<button data-side="' + (i + 3) + '">' + (i + 3) + '×' + (i + 3) + '</button>')
            .join('') +
          '</div>',
      ) +
        group('翻转范围', segment('range', { cross: '十字', moore: '九宫', torus: '环形' }, c.rule)) +
        group('状态数', segment('field', { 2: '二态 · 0 / 1', 3: '三态 · 0 / 1 / 2' }, c.p)) +
        '<label class="check"><input type="checkbox" id="labels" ' +
        (prefs.labels ? 'checked' : '') +
        '>在方格上显示数字</label>' +
        '<div id="infoRule" class="hintbox"></div>' +
        '<div class="pair">' +
        btn('chooseSkin', '外观', 'spark') +
        btn('applyConfig', '应用规则', 'check', 'primary') +
        '</div>',
    );
    function desc() {
      const s = grid(c.n, c.rule, c.p);
      all('[data-side]').forEach((b) => b.setAttribute('aria-pressed', Number(b.dataset.side) === c.n));
      $('infoRule').textContent =
        {
          cross: '自己和上下左右一起翻转。',
          moore: '包括自己和斜角在内，最多翻转九格。',
          torus: '上下、左右边界分别相连。',
        }[c.rule] +
        (s.d
          ? '从全 0 可到达所有图案的 1/' + s.denom.toLocaleString() + '。'
          : '从全 0 能拼出任意图案。');
    }
    bind('[data-side]', (b) => {
      c.n = +b.dataset.side;
      desc();
    });
    choose('range', (v) => {
      c.rule = v;
      desc();
    });
    choose('field', (v) => {
      c.p = +v;
      desc();
    });
    $('labels').onchange = () => {
      prefs.labels = $('labels').checked;
      F.savePrefs();
      draw();
    };
    on('applyConfig', () => {
      const changed = keyOf(config) !== keyOf(c);
      config = c;
      close();
      if (changed) {
        level = Math.max(
          0,
          range(9).findIndex((i) => !completed(i)),
        );
        round = cache.get(keyOf(config) + ':random')?.round || 1;
      }
      show(['daily', 'custom'].includes(mode) ? 'classic' : mode);
      fx.playSwitch();
    });
    on('chooseSkin', F.world.selectScene);
    desc();
  }
  function daily() {
    const date = F.today(),
      d = S.daily(date);
    const result = record[dayId()];
    let count = 0;
    const now = new Date();
    if (!result) now.setDate(now.getDate() - 1);
    while (record['day:' + F.today(now)] && count < 10000) {
      count++;
      now.setDate(now.getDate() - 1);
    }
    dialog(
      '每日挑战',
      '<div class="pair"><b>' +
        date +
        '</b><span class="num">连续完成 ' +
        count +
        ' 天</span></div>' +
        '<div class="bigTarget">' +
        mini(d.start, d.n) +
        '</div><p>' +
        d.n +
        '×' +
        d.n +
        ' · ' +
        F.names[d.rule] +
        ' · ' +
        d.p +
        ' 态。将上图还原为全 0。<br>使用设备当地日期，同一天的题目相同。</p>' +
        (result
          ? '<div class="hintbox">今日最佳 ' +
            result.any +
            ' 步 · ' +
            (result.solo ? '独立完成 ' + result.solo + ' 步' : '已借助提示或演示完成') +
            '</div>'
          : '') +
        btn('startDay', result ? '再次挑战' : '进入挑战', 'calendar', 'block primary'),
    );
    on('startDay', () => {
      close();
      F.go('play');
      show('daily');
      if (won()) reset();
    });
  }
  function keyboard(e) {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || $('modal').open || F.page !== 'play') return;
    const k = e.key.toLowerCase();
    if (simulation) {
      if (k === 'escape') halt();
      return;
    }
    if (game.n === 3 && /^[1-9]$/.test(k)) {
      tiles[k - 1].focus();
      press(k - 1);
      return;
    }
    if (k === 'z') undo();
    if (k === 'y') redo();
    if (k === 'r') reset();
    if (k === 'h') assist();
    if (k.startsWith('arrow')) {
      e.preventDefault();
      const j = tiles.indexOf(document.activeElement),
        n = game.n;
      const delta = { arrowdown: n || 1, arrowup: -(n || 1), arrowleft: -1, arrowright: 1 }[k];
      const i = j < 0 ? 0 : M.mod(j + delta, tiles.length);
      tiles[i].focus();
      hover(i);
    }
  }
  bind('[data-mode]', (b) => activate(b.dataset.mode));
  on('config', setup);
  on('undo', undo);
  on('reset', reset);
  on('hint', assist);
  on('daily', daily);
  on('solve', solveDialog);
  on('goal', () => {
    if (mode === 'pattern') levels();
    else if (mode === 'custom' || game.adjusted) goalDialog();
    else solveDialog();
  });
  on('share', () => F.cards.share(puzzleOf(game, mode === 'free')));
  addEventListener('keydown', keyboard);
  F.play = {
    start,
    draw,
    halt,
    openPuzzle,
    setup,
    solveDialog,
    goalDialog,
    daily,
    current: () => puzzleOf(game, !won()),
    original: () => puzzleOf(game),
    state: () => ({ game, mode, sys }),
  };
})(Flip, FlipMath, GridSolver, SoundFX);
