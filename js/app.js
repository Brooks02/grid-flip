/**
 * FLIP · 方格翻转实验室 — v1.0 Fusion Controller
 * Combines tactile retro-handheld minimalism + 9-pattern campaign
 * with GF(2)/GF(3) linear algebra solver, multi-rule Lab & AI auto-demo.
 */
(function () {
  'use strict';

  const Solver = window.GridSolver;
  const SFX = window.SoundFX;
  const STORAGE_KEY = 'flip-lab-v1';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const RULE_NAMES = {
    cross: '十字',
    moore: '九宫',
    torus: '环形',
  };

  const SEGMENT_PATHS = [
    'M2 0h10l-2 2H4z',
    'M12.5 .5v9l-1.3 1.3L10 9.5V3z',
    'M12.5 21.5l-2.5-2.5v-6.5l1.2-1.3 1.3 1.3z',
    'M2 22l2-2h6l2 2z',
    'M1.5 21.5v-9l1.3-1.3L4 12.5V19z',
    'M1.5 .5L4 3v6.5l-1.2 1.3-1.3-1.3z',
    'M3.3 11l1.3-1.1h4.8l1.3 1.1-1.3 1.1H4.6z',
  ];
  const DIGIT_MASKS = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];

  const app = {
    mode: 'classic',      // 'classic' | 'pattern' | 'random' | 'sandbox'
    size: 3,              // 3 | 4 | 5
    rule: 'cross',        // 'cross' | 'moore' | 'torus'
    states: 2,            // 2 | 3
    theme: 'retro',       // 'retro' | 'neon' | 'cube'
    showLabels: false,
    showSolution: false,
    editMode: false,
    sound: true,
    level: 0,             // 0..8 for pattern mode
    randomLevel: 1,
    passed: new Set(),    // passed keys "size:rule:states:level"
    patterns: [],
    games: {},            // per-mode preserved state
    tileEls: [],
    hoverIndex: null,
    demoTimer: null,
    demoActive: false,
    toastText: '',
  };

  const $ = (id) => document.getElementById(id);
  const elBoard = $('board');
  const elConfigTag = $('config-tag');
  const elGoalBtn = $('goal-btn');
  const elTargetPreview = $('target-preview');
  const elGoalLabel = $('goal-label');
  const elGoalSub = $('goal-sub');
  const elDigits = $('lcd-digits');
  const elBack = $('btn-back');
  const elRestart = $('btn-restart');
  const elAssist = $('btn-assist');
  const elAudio = $('btn-audio');
  const elNote = $('note');
  const elContextBar = $('context-bar');
  const elCtxNextRandom = $('ctx-next-random');
  const elCtxEdit = $('ctx-edit');
  const elCtxClear = $('ctx-clear');
  const elCtxFill = $('ctx-fill');
  const elCtxShare = $('ctx-share');
  const elCtxPeekOff = $('ctx-peek-off');
  const elCtxStopDemo = $('ctx-stop-demo');
  const confettiCanvas = $('confetti-canvas');

  const helpDialog = $('help-dialog');
  const levelsDialog = $('levels-dialog');
  const labDialog = $('lab-dialog');

  function makeFreshGame(board) {
    const n = app.size * app.size;
    return {
      board: board ? board.slice() : new Array(n).fill(0),
      initialBoard: board ? board.slice() : new Array(n).fill(0),
      history: [],
      hint: -1,
    };
  }

  function passKey(lvl) {
    return `${app.size}:${app.rule}:${app.states}:${lvl}`;
  }

  function loadPrefs() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (!raw) return;
      if (typeof raw.sound === 'boolean') app.sound = raw.sound;
      if (['retro', 'neon', 'cube'].includes(raw.theme)) app.theme = raw.theme;
      if (typeof raw.showLabels === 'boolean') app.showLabels = raw.showLabels;
      if (Array.isArray(raw.passed)) {
        raw.passed.forEach((k) => {
          if (typeof k === 'string') app.passed.add(k);
        });
      }
    } catch {}
  }

  function savePrefs() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          sound: app.sound,
          theme: app.theme,
          showLabels: app.showLabels,
          passed: Array.from(app.passed),
        })
      );
    } catch {}
  }

  function randomScrambleClicks() {
    const base = app.size === 3 ? 2 : app.size === 4 ? 3 : 4;
    return Math.min(app.size * app.size, base + Math.floor((app.randomLevel - 1) / 2));
  }

  function rebuildGamesForConfig() {
    const n = app.size * app.size;
    app.patterns = Solver.getTargetPatterns(app.size, app.rule, app.states);
    app.games = {
      classic: makeFreshGame(new Array(n).fill(0)),
      pattern: app.patterns.map(() => makeFreshGame(new Array(n).fill(0))),
      random: makeFreshGame(
        Solver.generateSolvablePuzzle(app.size, app.rule, app.states, 0, randomScrambleClicks())
      ),
      sandbox: makeFreshGame(new Array(n).fill(0)),
    };
    app.level = 0;
    for (let i = 0; i < 9; i++) {
      if (!app.passed.has(passKey(i))) {
        app.level = i;
        break;
      }
    }
    app.editMode = false;
    app.hoverIndex = null;
  }

  function currentGame() {
    if (app.mode === 'pattern') return app.games.pattern[app.level];
    return app.games[app.mode];
  }

  function currentTarget() {
    const fill = app.states === 3 ? 2 : 1;
    if (app.mode === 'classic') return fill;
    if (app.mode === 'pattern') return app.patterns[app.level].target;
    if (app.mode === 'random') return 0;
    return fill; // sandbox uses fill as reference for solver diagnostics
  }

  function isCurrentWon() {
    if (app.mode === 'sandbox') return false;
    return Solver.isBoardSolved(currentGame().board, currentTarget());
  }

  function stopAutoDemo() {
    if (app.demoTimer) {
      clearTimeout(app.demoTimer);
      app.demoTimer = null;
    }
    app.demoActive = false;
  }

  function renderMatrixHTML(arr, size, clickedIdx) {
    const fill = app.states === 3 ? 2 : 1;
    const cells = arr
      .map((v, i) => {
        if (i === clickedIdx) return '<b class="clicked"></b>';
        const isOn = Array.isArray(arr) ? v > 0 : false;
        const cls = isOn ? (v === fill || app.states === 2 ? 'on' : 'on') : '';
        return `<b class="${cls}"></b>`;
      })
      .join('');
    return `<span class="matrix" style="--m-size:${size}">${cells}</span>`;
  }

  function pixelFaceSVG(happy) {
    const rows = happy
      ? [
          '0000000000000',
          '0100000000010',
          '0010000000100',
          '0001111111000',
          '0011111111100',
          '0110011100110',
          '0111111111110',
          '0110111110110',
          '0011000001100',
          '0001111111000',
          '0001000001000',
          '0011000001100',
          '0000000000000',
        ]
      : [
          '0000000000000',
          '0010000000100',
          '0001000001000',
          '0011111111100',
          '0111111111110',
          '1110011100111',
          '1110011100111',
          '1111111111111',
          '1011111111101',
          '1010000000101',
          '0001100011000',
          '0000000000000',
          '0000000000000',
        ];
    const d = rows
      .map((r, y) => [...r].map((v, x) => (v === '1' ? `M${x} ${y}h1v1h-1z` : '')).join(''))
      .join('');
    return `<svg viewBox="0 0 13 13" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
  }

  function renderDigits(n) {
    const str = String(Math.min(999, Math.max(0, n))).padStart(3, '0');
    elDigits.setAttribute('aria-label', `${n} 步`);
    elDigits.innerHTML = [...str]
      .map((ch) => {
        const mask = DIGIT_MASKS[Number(ch)];
        const paths = SEGMENT_PATHS.map(
          (d, i) => `<path d="${d}" class="${(mask >> i) & 1 ? '' : 'off'}"/>`
        ).join('');
        return `<svg viewBox="0 0 14 22" aria-hidden="true">${paths}</svg>`;
      })
      .join('');
  }

  function renderBoardDOM() {
    const n = app.size * app.size;
    elBoard.style.setProperty('--grid-size', String(app.size));
    elBoard.dataset.size = String(app.size);
    elBoard.innerHTML = '';
    app.tileEls = [];

    for (let i = 0; i < n; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile';
      btn.dataset.index = String(i);
      btn.dataset.state = '0';
      btn.setAttribute('role', 'gridcell');
      btn.innerHTML = '<span class="cap"><span class="cap-num">0</span></span>';

      btn.addEventListener('pointerenter', () => {
        app.hoverIndex = i;
        updateHoverPreview();
      });
      btn.addEventListener('pointerleave', () => {
        if (app.hoverIndex === i) {
          app.hoverIndex = null;
          updateHoverPreview();
        }
      });
      btn.addEventListener('click', () => handleTileClick(i, false));

      elBoard.appendChild(btn);
      app.tileEls.push(btn);
    }
  }

  function updateHoverPreview() {
    const active =
      app.hoverIndex !== null &&
      !isCurrentWon() &&
      !(app.mode === 'sandbox' && app.editMode);
    const affected = active
      ? new Set(Solver.getAffectedIndices(app.hoverIndex, app.size, app.rule))
      : null;

    for (let i = 0; i < app.tileEls.length; i++) {
      const el = app.tileEls[i];
      if (affected && affected.has(i)) {
        el.classList.add('preview-hit');
        el.classList.toggle('preview-center', i === app.hoverIndex);
      } else {
        el.classList.remove('preview-hit', 'preview-center');
      }
    }
  }

  function updateAudioIcon() {
    elAudio.querySelector('use').setAttribute('href', app.sound ? '#ico-sound' : '#ico-mute');
    elAudio.title = app.sound ? '关闭音效' : '开启音效';
    elAudio.setAttribute('aria-label', elAudio.title);
    SFX.setMuted(!app.sound);
  }

  function updateLabDiagnostics(sol) {
    const info = Solver.analyzeSystem(app.size, app.rule, app.states);
    $('math-field').textContent = String(app.states);
    $('math-order').textContent = `${info.sizeN} × ${info.sizeN}`;
    $('math-rank').textContent = String(info.rank);
    $('math-nullity').textContent = String(info.nullity);
    $('math-optimal').textContent = sol.solvable ? `${sol.totalClicks} 步` : '无解';
    $('math-desc').textContent = info.invertible
      ? '满秩可逆：任意目标局面都存在唯一最优解。'
      : `非满秩（约 1/${info.reachableDenom} 的目标可达）：随机出题保证可解，自由编辑可能出现无解残局。`;

    document.querySelectorAll('[data-size]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.size) === app.size);
    });
    document.querySelectorAll('[data-rule]').forEach((b) => {
      b.classList.toggle('active', b.dataset.rule === app.rule);
    });
    document.querySelectorAll('[data-states]').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.states) === app.states);
    });
    document.querySelectorAll('[data-theme-choice]').forEach((b) => {
      b.classList.toggle('active', b.dataset.themeChoice === app.theme);
    });
    $('lab-toggle-labels').textContent = `显示 0/1 数字：${app.showLabels ? '开' : '关'}`;
    $('lab-toggle-labels').classList.toggle('active', app.showLabels);
    $('lab-toggle-solution').textContent = `透视最优解：${app.showSolution ? '开' : '关'}`;
    $('lab-toggle-solution').classList.toggle('active', app.showSolution);
  }

  function render() {
    document.documentElement.setAttribute('data-theme', app.theme);
    const g = currentGame();
    const target = currentTarget();
    const win = isCurrentWon();
    const sol = Solver.solveBoard(g.board, target, app.size, app.rule, app.states);
    const steps = g.history.length;

    // Header tag
    const parts = [`${app.size}×${app.size}`];
    if (app.rule !== 'cross') parts.push(RULE_NAMES[app.rule]);
    if (app.states === 3) parts.push('三态');
    elConfigTag.textContent = parts.join('·');

    // Mode tabs
    document.querySelectorAll('.mode-nav button').forEach((b) => {
      const sel = b.dataset.mode === app.mode;
      b.classList.toggle('selected', sel);
      b.setAttribute('aria-pressed', String(sel));
    });

    // Board tiles
    elBoard.classList.toggle('show-labels', app.showLabels);
    const showBadges = app.showSolution && sol.solvable && !win;

    for (let i = 0; i < app.tileEls.length; i++) {
      const btn = app.tileEls[i];
      const val = g.board[i];
      btn.dataset.state = String(val);
      btn.classList.toggle('hint', i === g.hint && !win);
      btn.disabled = win;
      btn.querySelector('.cap-num').textContent = String(val);
      btn.setAttribute(
        'aria-label',
        `第${Math.floor(i / app.size) + 1}行第${(i % app.size) + 1}列，状态${val}${i === g.hint ? '，建议点击' : ''}`
      );

      let badge = btn.querySelector('.sol-badge');
      const needed = showBadges ? sol.clicks[i] : 0;
      if (needed > 0) {
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'sol-badge';
          btn.querySelector('.cap').appendChild(badge);
        }
        badge.textContent = `×${needed}`;
      } else if (badge) {
        badge.remove();
      }
    }

    // LCD Left
    const isPattern = app.mode === 'pattern';
    elGoalBtn.disabled = !isPattern;
    elGoalBtn.classList.toggle('clickable', isPattern);
    if (isPattern && !win) {
      elTargetPreview.innerHTML = renderMatrixHTML(target, app.size, -1);
      elGoalLabel.textContent = `第 ${app.level + 1} 关`;
      elGoalSub.textContent = `${app.patterns[app.level].name}`;
    } else {
      elTargetPreview.innerHTML = pixelFaceSVG(win);
      if (win) {
        elGoalLabel.textContent = isPattern ? '过关啦' : '挑战成功';
        const initSol = Solver.solveBoard(g.initialBoard, target, app.size, app.rule, app.states);
        elGoalSub.textContent = initSol.solvable ? `最优 ${initSol.totalClicks} 步` : '已完成';
      } else if (app.mode === 'classic') {
        elGoalLabel.textContent = app.states === 3 ? '全变 2' : '全部变黑';
        elGoalSub.textContent = sol.solvable ? `剩最优 ${sol.totalClicks} 步` : '无解';
      } else if (app.mode === 'random') {
        elGoalLabel.textContent = `随机 #${app.randomLevel}`;
        elGoalSub.textContent = sol.solvable ? `全归零 · ${sol.totalClicks} 步` : '无解';
      } else {
        elGoalLabel.textContent = app.editMode ? '单格编辑' : '自由沙盒';
        elGoalSub.textContent = sol.solvable ? `距全满 ${sol.totalClicks} 步` : '无解局面';
      }
    }

    renderDigits(steps);
    elBack.disabled = steps === 0 || app.demoActive;

    // Context action button (orange button)
    let icon = 'ico-bulb';
    let label = '提示';
    if (app.mode === 'sandbox') {
      icon = 'ico-grid';
      label = app.showLabels ? '色块' : '数字';
    } else if (win) {
      icon = 'ico-next';
      label = app.mode === 'classic' ? '玩图案' : app.mode === 'random' ? '下一关' : app.level < 8 ? '下一关' : '选关';
    }
    elAssist.querySelector('use').setAttribute('href', `#${icon}`);
    elAssist.querySelector('span').textContent = label;

    // Bottom status note
    if (app.toastText) {
      elNote.textContent = app.toastText;
    } else if (app.demoActive) {
      elNote.textContent = 'AI 正在按最优解逐步演示…';
    } else if (win) {
      const initSol = Solver.solveBoard(g.initialBoard, target, app.size, app.rule, app.states);
      const best = initSol.solvable ? initSol.totalClicks : steps;
      elNote.textContent = `${steps} 步完成！` + (steps === best ? '已经是最少步数了 🎉' : `最少只需 ${best} 步，可重来再挑战`);
    } else if (g.hint >= 0) {
      elNote.textContent = `试试第 ${Math.floor(g.hint / app.size) + 1} 行、第 ${(g.hint % app.size) + 1} 列的橙框格`;
    } else if (app.mode === 'classic') {
      elNote.textContent = '点击一格，同时翻转它和邻边格 · 点右上角 ⚙ 进实验室';
    } else if (app.mode === 'pattern') {
      elNote.textContent = '拼出 LCD 屏里的目标图案 · 点击图案可选择 9 关';
    } else if (app.mode === 'random') {
      elNote.textContent = '100% 可解随机残局 · 把所有格子都归零';
    } else {
      elNote.textContent = app.editMode ? '单格编辑中：点击仅改变当前格' : '自由探索模式，可用下方工具摆残局或分享';
    }

    // Conditional context bar below note
    const showRand = app.mode === 'random';
    const showSand = app.mode === 'sandbox';
    const showPeekOff = app.showSolution;
    const showStopDemo = app.demoActive;

    elCtxNextRandom.classList.toggle('hidden', !showRand);
    elCtxEdit.classList.toggle('hidden', !showSand);
    elCtxClear.classList.toggle('hidden', !showSand);
    elCtxFill.classList.toggle('hidden', !showSand);
    elCtxShare.classList.toggle('hidden', !showSand);
    elCtxPeekOff.classList.toggle('hidden', !showPeekOff);
    elCtxStopDemo.classList.toggle('hidden', !showStopDemo);
    elCtxEdit.classList.toggle('active', app.editMode);
    elCtxEdit.textContent = `单格编辑：${app.editMode ? '开' : '关'}`;
    elCtxFill.textContent = `全填 (${app.states === 3 ? 2 : 1})`;

    const anyCtx = showRand || showSand || showPeekOff || showStopDemo;
    elContextBar.classList.toggle('hidden', !anyCtx);

    updateHoverPreview();
    updateLabDiagnostics(sol);
  }

  let toastTimer = null;
  function flashNote(msg, ms) {
    app.toastText = msg;
    render();
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      app.toastText = '';
      render();
    }, ms || 2200);
  }

  function animateRipple(affectedIndices, sourceIdx) {
    if (reducedMotion.matches) return;
    affectedIndices.forEach((idx) => {
      const cap = app.tileEls[idx]?.firstElementChild;
      if (!cap) return;
      cap.getAnimations().forEach((a) => a.cancel());
      cap.animate(
        [
          { transform: 'translateY(0.16em) rotateX(-64deg) scale(0.94)' },
          { transform: 'translateY(-0.05em) rotateX(6deg)', offset: 0.7 },
          { transform: 'none' },
        ],
        {
          duration: 215,
          delay: sourceIdx < 0 || sourceIdx === idx ? 0 : 36,
          easing: 'ease-out',
          fill: 'backwards',
        }
      );
    });
  }

  function launchConfetti() {
    if (reducedMotion.matches) return;
    const ctx = confettiCanvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    confettiCanvas.width = w * dpr;
    confettiCanvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#f65b26', '#ffe576', '#38bdf8', '#34d399', '#ffffff', '#a855f7'];
    const particles = Array.from({ length: 54 }, () => ({
      x: w * 0.5 + (Math.random() - 0.5) * 140,
      y: h * 0.42,
      vx: (Math.random() - 0.5) * 10,
      vy: -6 - Math.random() * 7.5,
      size: 6 + Math.random() * 5,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      life: 1,
    }));

    function frame() {
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of particles) {
        if (p.life <= 0) continue;
        alive++;
        p.vy += 0.26;
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        p.life -= 0.015;
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
        ctx.restore();
      }
      if (alive > 0) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, w, h);
    }
    requestAnimationFrame(frame);
  }

  function handleTileClick(idx, fromDemo) {
    if (!fromDemo && app.demoActive) {
      stopAutoDemo();
    }
    if (isCurrentWon()) return;

    const g = currentGame();
    g.history.push({ board: g.board.slice(), hint: g.hint });
    g.hint = -1;

    if (app.mode === 'sandbox' && app.editMode) {
      g.board[idx] = Solver.mod(g.board[idx] + 1, app.states);
      SFX.playEdit();
      render();
      animateRipple([idx], idx);
      return;
    }

    const affected = Solver.getAffectedIndices(idx, app.size, app.rule);
    g.board = Solver.applyClick(g.board, idx, app.size, app.rule, app.states);

    const wonNow = isCurrentWon();
    if (wonNow && app.mode === 'pattern') {
      app.passed.add(passKey(app.level));
      savePrefs();
    }

    render();
    animateRipple(affected, idx);

    if (wonNow) {
      stopAutoDemo();
      SFX.playWin();
      launchConfetti();
    } else {
      SFX.playFlip(g.board[idx] > 0);
    }
  }

  function startAutoDemo() {
    if (app.mode === 'sandbox' && app.editMode) {
      app.editMode = false;
    }
    const g = currentGame();
    if (isCurrentWon()) {
      flashNote('当前已经通关啦，点重来后再试演示吧', 2200);
      return;
    }
    const sol = Solver.solveBoard(g.board, currentTarget(), app.size, app.rule, app.states);
    if (!sol.solvable) {
      SFX.playError();
      flashNote('当前局面无解，无法自动演示', 2400);
      return;
    }

    const queue = [];
    sol.clicks.forEach((cnt, idx) => {
      for (let k = 0; k < cnt; k++) queue.push(idx);
    });
    if (queue.length === 0) return;

    stopAutoDemo();
    app.demoActive = true;
    labDialog.close();
    render();

    function step() {
      if (!app.demoActive || queue.length === 0 || isCurrentWon()) {
        stopAutoDemo();
        render();
        return;
      }
      const nextIdx = queue.shift();
      handleTileClick(nextIdx, true);
      if (queue.length > 0 && app.demoActive && !isCurrentWon()) {
        app.demoTimer = setTimeout(step, 380);
      } else {
        stopAutoDemo();
        render();
      }
    }
    app.demoTimer = setTimeout(step, 260);
  }

  function switchMode(nextMode, nextLevel) {
    stopAutoDemo();
    const prevBoard = currentGame().board.slice();
    app.mode = nextMode;
    if (typeof nextLevel === 'number') app.level = nextLevel;
    render();
    const diff = currentGame()
      .board.map((v, i) => (v !== prevBoard[i] ? i : -1))
      .filter((i) => i >= 0);
    if (diff.length) animateRipple(diff, -1);
    SFX.playSwitch();
  }

  function openLevelsDialog() {
    const passedCount = app.patterns.filter((_, i) => app.passed.has(passKey(i))).length;
    $('levels-title').textContent = `选择图案关卡 · ${passedCount}/9`;
    const grid = $('levels-grid');
    grid.replaceChildren();

    app.patterns.forEach((p, i) => {
      const done = app.passed.has(passKey(i));
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `${done ? 'passed' : ''} ${app.level === i ? 'current' : ''}`;
      btn.innerHTML = `${renderMatrixHTML(p.target, app.size, -1)}<small>${done ? '✓ ' : ''}${i + 1}. ${p.name}</small>`;
      btn.onclick = () => {
        levelsDialog.close();
        switchMode('pattern', i);
      };
      grid.appendChild(btn);
    });
    levelsDialog.showModal();
  }

  function populateHelpExamples() {
    const n = app.size * app.size;
    const corner = 0;
    const edge = Math.floor(app.size / 2);
    const center = Math.floor(n / 2);
    const samples = [
      { idx: corner, label: '角落' },
      { idx: edge, label: '边上' },
      { idx: center, label: '中心' },
    ];
    $('help-examples').innerHTML = samples
      .map(({ idx, label }) => {
        const arr = new Array(n).fill(0);
        const aff = Solver.getAffectedIndices(idx, app.size, app.rule);
        aff.forEach((k) => {
          arr[k] = 1;
        });
        return `<div>${renderMatrixHTML(arr, app.size, idx)}<small>${label} · ${aff.length} 格</small></div>`;
      })
      .join('');
  }

  function encodeShareHash() {
    const payload = {
      s: app.size,
      r: app.rule,
      k: app.states,
      b: currentGame().board.join(''),
    };
    return '#state=' + btoa(JSON.stringify(payload));
  }

  function tryLoadFromHash() {
    const hash = window.location.hash || '';
    if (!hash.startsWith('#state=')) return false;
    try {
      const raw = JSON.parse(atob(hash.slice('#state='.length)));
      if (![3, 4, 5].includes(raw.s)) return false;
      if (!['cross', 'moore', 'torus'].includes(raw.r)) return false;
      if (![2, 3].includes(raw.k)) return false;
      if (typeof raw.b !== 'string' || raw.b.length !== raw.s * raw.s) return false;

      app.size = raw.s;
      app.rule = raw.r;
      app.states = raw.k;
      rebuildGamesForConfig();
      const loaded = raw.b.split('').map((ch) => Solver.mod(Number(ch) || 0, raw.k));
      app.games.sandbox = makeFreshGame(loaded);
      app.mode = 'sandbox';
      renderBoardDOM();
      populateHelpExamples();
      render();
      flashNote('已加载分享局面！', 2400);
      return true;
    } catch {
      return false;
    }
  }

  function changeConfig(patch) {
    stopAutoDemo();
    Object.assign(app, patch);
    rebuildGamesForConfig();
    renderBoardDOM();
    populateHelpExamples();
    render();
    SFX.playSwitch();
  }

  function bindEvents() {
    // Mode tabs
    document.querySelectorAll('.mode-nav button').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.mode === app.mode) return;
        switchMode(btn.dataset.mode);
      });
    });

    // Primary buttons
    elBack.addEventListener('click', () => {
      stopAutoDemo();
      const g = currentGame();
      if (!g.history.length) return;
      const old = g.board.slice();
      const prev = g.history.pop();
      g.board = prev.board;
      g.hint = -1;
      render();
      const diff = g.board.map((v, i) => (v !== old[i] ? i : -1)).filter((i) => i >= 0);
      animateRipple(diff, -1);
      SFX.playUndo();
    });

    elRestart.addEventListener('click', () => {
      stopAutoDemo();
      const g = currentGame();
      const old = g.board.slice();
      g.board = g.initialBoard.slice();
      g.history = [];
      g.hint = -1;
      render();
      const diff = g.board.map((v, i) => (v !== old[i] ? i : -1)).filter((i) => i >= 0);
      animateRipple(diff, -1);
      SFX.playSwitch();
    });

    elAssist.addEventListener('click', () => {
      stopAutoDemo();
      if (app.mode === 'sandbox') {
        app.showLabels = !app.showLabels;
        savePrefs();
        render();
        SFX.playSwitch();
        return;
      }

      if (isCurrentWon()) {
        if (app.mode === 'classic') switchMode('pattern');
        else if (app.mode === 'random') {
          app.randomLevel++;
          app.games.random = makeFreshGame(
            Solver.generateSolvablePuzzle(app.size, app.rule, app.states, 0, randomScrambleClicks())
          );
          render();
          SFX.playSwitch();
        } else if (app.level < 8) switchMode('pattern', app.level + 1);
        else openLevelsDialog();
        return;
      }

      const g = currentGame();
      const sol = Solver.solveBoard(g.board, currentTarget(), app.size, app.rule, app.states);
      if (!sol.solvable) {
        SFX.playError();
        flashNote('当前局面无解，可点击重来', 2200);
        return;
      }
      g.hint = sol.clicks.findIndex((c) => c > 0);
      SFX.playHint();
      render();
    });

    // Top round buttons
    elAudio.addEventListener('click', () => {
      app.sound = !app.sound;
      savePrefs();
      updateAudioIcon();
      SFX.playSwitch();
    });
    $('btn-help').addEventListener('click', () => {
      populateHelpExamples();
      helpDialog.showModal();
    });
    $('btn-lab').addEventListener('click', () => {
      render();
      labDialog.showModal();
    });
    elGoalBtn.addEventListener('click', () => {
      if (app.mode === 'pattern') openLevelsDialog();
    });

    // Close dialog helpers
    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => $(btn.dataset.close).close());
    });
    [helpDialog, levelsDialog, labDialog].forEach((dlg) => {
      dlg.addEventListener('click', (e) => {
        const r = dlg.getBoundingClientRect();
        if (e.target === dlg && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) {
          dlg.close();
        }
      });
    });

    // Lab controls
    document.querySelectorAll('[data-size]').forEach((b) => {
      b.addEventListener('click', () => {
        const v = Number(b.dataset.size);
        if (v !== app.size) changeConfig({ size: v });
      });
    });
    document.querySelectorAll('[data-rule]').forEach((b) => {
      b.addEventListener('click', () => {
        const v = b.dataset.rule;
        if (v !== app.rule) changeConfig({ rule: v });
      });
    });
    document.querySelectorAll('[data-states]').forEach((b) => {
      b.addEventListener('click', () => {
        const v = Number(b.dataset.states);
        if (v !== app.states) changeConfig({ states: v });
      });
    });
    document.querySelectorAll('[data-theme-choice]').forEach((b) => {
      b.addEventListener('click', () => {
        app.theme = b.dataset.themeChoice;
        savePrefs();
        render();
        SFX.playSwitch();
      });
    });
    $('lab-toggle-labels').addEventListener('click', () => {
      app.showLabels = !app.showLabels;
      savePrefs();
      render();
      SFX.playSwitch();
    });
    $('lab-toggle-solution').addEventListener('click', () => {
      app.showSolution = !app.showSolution;
      render();
      SFX.playSwitch();
    });
    $('lab-auto-solve').addEventListener('click', startAutoDemo);

    // Context bar actions
    elCtxNextRandom.addEventListener('click', () => {
      stopAutoDemo();
      app.randomLevel++;
      app.games.random = makeFreshGame(
        Solver.generateSolvablePuzzle(app.size, app.rule, app.states, 0, randomScrambleClicks())
      );
      render();
      SFX.playSwitch();
    });
    elCtxEdit.addEventListener('click', () => {
      app.editMode = !app.editMode;
      render();
      SFX.playSwitch();
    });
    elCtxClear.addEventListener('click', () => {
      const g = app.games.sandbox;
      g.board = new Array(app.size * app.size).fill(0);
      g.initialBoard = g.board.slice();
      g.history = [];
      render();
    });
    elCtxFill.addEventListener('click', () => {
      const g = app.games.sandbox;
      const fill = app.states === 3 ? 2 : 1;
      g.board = new Array(app.size * app.size).fill(fill);
      g.initialBoard = g.board.slice();
      g.history = [];
      render();
    });
    elCtxShare.addEventListener('click', () => {
      const hash = encodeShareHash();
      history.replaceState(null, '', hash);
      const url = window.location.href;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(url)
          .then(() => flashNote('分享链接已复制！', 2200))
          .catch(() => flashNote('已生成地址栏分享链接', 2200));
      } else {
        flashNote('已生成地址栏分享链接', 2200);
      }
    });
    elCtxPeekOff.addEventListener('click', () => {
      app.showSolution = false;
      render();
    });
    elCtxStopDemo.addEventListener('click', () => {
      stopAutoDemo();
      render();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (helpDialog.open || levelsDialog.open || labDialog.open) return;

      const key = e.key.toLowerCase();
      if (app.size === 3 && /^[1-9]$/.test(key)) {
        const idx = Number(key) - 1;
        app.tileEls[idx]?.focus();
        handleTileClick(idx, false);
        return;
      }
      if (key === 'z') {
        elBack.click();
        return;
      }
      if (key === 'r') {
        elRestart.click();
        return;
      }
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        e.preventDefault();
        const active = document.activeElement;
        let idx = active && active.classList.contains('tile') ? Number(active.dataset.index) : 0;
        let r = Math.floor(idx / app.size);
        let c = idx % app.size;
        if (key === 'arrowup') r = (r - 1 + app.size) % app.size;
        if (key === 'arrowdown') r = (r + 1) % app.size;
        if (key === 'arrowleft') c = (c - 1 + app.size) % app.size;
        if (key === 'arrowright') c = (c + 1) % app.size;
        const nextIdx = r * app.size + c;
        app.tileEls[nextIdx]?.focus();
        app.hoverIndex = nextIdx;
        updateHoverPreview();
      }
    });
  }

  // Boot
  loadPrefs();
  updateAudioIcon();
  bindEvents();
  if (!tryLoadFromHash()) {
    rebuildGamesForConfig();
    renderBoardDOM();
    populateHelpExamples();
    render();
  }
})();
