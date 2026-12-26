/* Live training UI. Curves, test cells and success rates come from the
 * running model. Export is compatible with research/verify.py. */
(function (F, M, L) {
  'use strict';
  const { $, btn, segment, choose, on, bind, all, icon } = F;
  let model = null,
    curve = [],
    rule = 'torus',
    wrap = false,
    extra = false,
    seed = 2026;
  let view = 9,
    probe = 0,
    timer = null,
    done = null;
  const options = () => ({ wrap, extra });
  function pause() {
    clearInterval(timer);
    timer = null;
  }
  function fresh() {
    pause();
    model = L.trainer(L.observe(rule, options()), seed);
    curve = [model.metric()];
    done = null;
  }
  function mount() {
    if (!model) fresh();
    $('bench').innerHTML =
      '<div class="workspace learnGrid">' +
      '<section class="panel sheet learnViz"><div class="pair"><h2>它学会规则了吗？</h2>' +
      segment('testBoard', { 3: '3×3', 5: '5×5', 9: '9×9' }, view) +
      '</div>' +
      '<div id="comparison" class="inset"></div><div class="pair text"><span id="where"></span><span class="errKey">红框为预测错误</span></div>' +
      '<div class="pair"><h3>完整预测正确的点击位置</h3><button class="action link" id="how">实验方法 ' +
      icon('help') +
      '</button></div>' +
      '<div id="accuracy"></div><p class="hintbox" id="conclusion" aria-live="polite"></p></section>' +
      '<section class="panel sheet kit training"><div class="pair"><h2>训练一个小网络</h2><span class="chip">65 个参数</span></div>' +
      segment('ruleNet', { cross: '十字', moore: '九宫', torus: '环形' }, rule) +
      '<div class="samples"><p class="text">让它观察 3×3 的九次点击，再预测大棋盘上哪些格子会翻转。</p>' +
      '<label><input type="checkbox" id="useWrap" ' +
      (wrap ? 'checked' : '') +
      '>按跨边界的最短距离来表示位置</label>' +
      '<label><input type="checkbox" id="useExtra" ' +
      (extra ? 'checked' : '') +
      '>再示范一次 5×5 的中心点击</label></div>' +
      '<div class="lossBox inset"><div class="pair"><span class="text">训练损失</span><strong id="loss" class="num"></strong></div><canvas id="lossPlot" aria-label="训练损失曲线"></canvas><div class="pair micro"><span id="epoch"></span><span>200 轮</span></div></div>' +
      '<div class="mainActions">' +
      btn('trainGo', '开始训练', 'play', 'primary') +
      btn('netReset', '重置', 'reset') +
      btn('netSave', '导出', 'save') +
      '</div>' +
      '<div class="pair"><label class="row micro">随机种子<select id="netSeed" aria-label="训练随机种子">' +
      [2026, 7, 42, 15, 31, 17, 90]
        .map((s) => '<option ' + (seed === s ? 'selected' : '') + '>' + s + '</option>')
        .join('') +
      '</select></label>' +
      btn('compareAll', '跑四组对照', 'lab', 'link') +
      '</div></section></div>';
    choose('ruleNet', (v) => {
      rule = v;
      fresh();
      draw();
    });
    choose('testBoard', (v) => {
      view = +v;
      probe = 0;
      draw();
    });
    $('useWrap').onchange = (e) => {
      wrap = e.target.checked;
      fresh();
      draw();
    };
    $('useExtra').onchange = (e) => {
      extra = e.target.checked;
      fresh();
      draw();
    };
    $('netSeed').onchange = (e) => {
      seed = Number(e.target.value);
      fresh();
      draw();
    };
    on('netReset', () => {
      fresh();
      draw();
    });
    on('trainGo', () => {
      if (timer) {
        pause();
        draw();
        return;
      }
      if (model.epoch >= 200) fresh();
      timer = setInterval(() => {
        advance(4);
        if (model.epoch >= 200) {
          pause();
          done = L.report(model, rule, seed, curve, options());
          SoundFX.playHint();
        }
        draw();
      }, 64);
      draw();
    });
    on('netSave', () => {
      const result = L.report(model, rule, seed, curve, options());
      F.download(
        new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }),
        'flip-net-' + rule + '-' + seed + '.json',
      );
    });
    on('compareAll', compareAll);
    on('how', method);
    draw();
  }
  function advance(n) {
    for (let i = 0; i < n && model.epoch < 200; i++) model.step();
    curve.push(model.metric());
  }
  function chart() {
    const canvas = $('lossPlot'),
      dpr = Math.min(2, devicePixelRatio || 1);
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const c = canvas.getContext('2d');
    c.scale(dpr, dpr);
    const max = Math.max(1, ...curve.map((m) => m.loss));
    const x = (t) => 4 + ((w - 8) * t.epoch) / 200,
      y = (t) => h - 5 - ((h - 12) * t.loss) / max;
    c.lineWidth = 1;
    c.strokeStyle = '#c1c8ff1e';
    for (let i = 0; i < 5; i++) {
      const z = 5 + (i * (h - 10)) / 4;
      c.beginPath();
      c.moveTo(0, z);
      c.lineTo(w, z);
      c.stroke();
    }
    c.beginPath();
    for (const t of curve) c.lineTo(x(t), y(t));
    c.strokeStyle = '#79ebd4';
    c.lineWidth = 2.4;
    c.lineJoin = 'round';
    c.stroke();
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#7bfad74d');
    g.addColorStop(1, '#7bfad703');
    c.lineTo(x(curve.at(-1)), h - 5);
    c.lineTo(4, h - 5);
    c.closePath();
    c.fillStyle = g;
    c.fill();
    const end = curve.at(-1);
    c.beginPath();
    c.arc(x(end), y(end), 3.8, 0, 2 * Math.PI);
    c.fillStyle = '#85ffe1';
    c.fill();
  }
  function compareCells(result) {
    const { truth, guess } = result;
    const markup = (arr, interactive) =>
      '<div class="pixels prediction" style="--k:' +
      view +
      ';--chasm:' +
      (view > 5 ? 3 : 5) +
      'px;--curve:' +
      (view > 5 ? 3 : 6) +
      'px">' +
      M.range(view ** 2)
        .map((i) => {
          const v = arr.includes(i),
            err = !interactive && v !== truth[probe].includes(i);
          const tag = interactive ? 'button' : 'i';
          return (
            '<' +
            tag +
            ' data-v="' +
            Number(v) +
            '" class="' +
            (i === probe ? 'source ' : '') +
            (err ? 'mispred' : '') +
            '" ' +
            (interactive ? 'data-site="' + i + '" aria-label="试点' + F.locationOf(i, view) + '"' : '') +
            '></' +
            tag +
            '>'
          );
        })
        .join('') +
      '</div>';
    const html =
      '<div>' +
      markup(truth[probe], true) +
      '<small>真实 · 点格子试验</small></div><div>' +
      markup(guess[probe], false) +
      '<small>模型预测</small></div>';
    if ($('comparison').dataset.signature !== html) {
      $('comparison').innerHTML = html;
      $('comparison').dataset.signature = html;
      bind('[data-site]', (b) => {
        probe = Number(b.dataset.site);
        const k = b.matches(':focus-visible');
        draw();
        if (k) document.querySelector('[data-site="' + probe + '"]').focus({ preventScroll: true });
      });
    }
    $('where').textContent = '试点' + F.locationOf(probe, view);
  }
  function draw() {
    if (!$('comparison')) return;
    const tests = [3, 5, 9].map((n) => L.evaluate(model.w, n, rule, options()));
    compareCells(tests.find((x) => x.n === view));
    const m = model.metric();
    $('loss').textContent = m.loss.toFixed(4);
    $('epoch').textContent = '第 ' + m.epoch + ' 轮';
    $('trainGo').innerHTML = timer
      ? icon('stop') + '暂停'
      : icon('play') + (m.epoch === 200 ? '再次训练' : m.epoch ? '继续训练' : '开始训练');
    $('netSave').disabled = m.epoch === 0;
    $('accuracy').innerHTML = tests
      .map(
        ({ n, correct, total }) =>
          '<div><span>' +
          n +
          ' × ' +
          n +
          ' <small>' +
          (n === 3 ? '训练' : extra && n === 5 ? '含示范' : '测试') +
          '</small></span><b class="num">' +
          correct +
          ' / ' +
          total +
          '</b>' +
          '<div><i style="width:' +
          (correct / total) * 100 +
          '%"></i></div></div>',
      )
      .join('');
    const score = tests[2].correct;
    let msg;
    if (!m.epoch) msg = '上面是随机初始化的预测。点「开始训练」，看看它能不能把小棋盘的规律用在 9×9 上。';
    else if (!done)
      msg =
        '模型已正确判断 ' +
        m.hits +
        ' / ' +
        m.count +
        ' 个训练格子。一次点击影响的所有格子都预测正确，才记为一次命中。';
    else {
      const b = done.tests[2].rollout;
      msg =
        (score === 81
          ? '9×9 全部命中。'
          : tests[0].correct === 9
            ? '3×3 全对，9×9 却只对了 ' + score + ' 个。'
            : '9×9 命中 ' + score + ' / 81。') +
        '用预测规则规划 64 道 9×9 题，在真实棋盘验算，成功 ' +
        b.hits +
        ' 道。' +
        (rule === 'torus' && (!wrap || !extra)
          ? '点「跑四组对照」检查原因。'
          : rule === 'torus'
            ? '换一种距离表示，再多看一次中心点击，结果就会变。'
            : '再试试环形规则，看看边界会带来什么变化。');
    }
    if ($('conclusion').dataset.msg !== msg) {
      $('conclusion').dataset.msg = msg;
      $('conclusion').textContent = msg;
      if (done) {
        const link = document.createElement('button');
        link.id = 'sampleTrial';
        link.textContent = done.tests[2].rollout.failure ? '看它错在哪 ↗' : '试一道测试题 ↗';
        link.onclick = inspectTrial;
        $('conclusion').append(link);
      }
    }
    chart();
  }
  // Replay exactly one test item. Predictions determine the candidate
  // plan, but success is measured using the original game's operator.
  function inspectTrial() {
    if (!done) return;
    const sample = done.tests[2].rollout;
    const n = 9,
      real = M.grid(n, rule, 2),
      start = M.zeros(n * n);
    const rng = M.seeded(sample.seed);
    const target = sample.failure?.target || L.testTarget(real, rng, 0);
    const predicted = M.system(L.modelColumns(model.w, n, options()), 2);
    const plan = predicted.solve(start, target, true);
    const actual = plan.ok ? real.project(plan.clicks) : null;
    const truth = real.solve(start, target);
    const difference = actual ? target.filter((v, i) => v !== actual[i]).length : null;
    const pair = (name, data) =>
      '<div><div class="trialBoard">' +
      (data ? F.mini(data, n) : '<span>未给出方案</span>') +
      '</div><small>' +
      name +
      '</small></div>';
    const reason = !plan.ok
      ? '用模型预测的翻转范围去解方程，结论是「无解」。真实棋盘能解。这是一道被模型错判的可解题。'
      : difference
        ? '用预测范围规划了 ' + plan.steps + ' 步。在真实棋盘执行后，还有 ' + difference + ' 格不对。'
        : '用预测范围规划了 ' + plan.steps + ' 步。在真实棋盘执行后，所有格子都符合目标。';
    F.dialog(
      '9×9 实测 · ' + (sample.failure ? '第一道失手的题' : '第一道测试题'),
      '<p>初始全为 0。' +
        reason +
        '</p>' +
        '<div class="sample trialRows">' +
        pair('目标', target) +
        pair('实际执行结果', actual) +
        '</div>' +
        '<div class="hintbox">真实规则为' +
        F.names[rule] +
        '，' +
        F.describe(truth) +
        '。模型预测矩阵的秩是 ' +
        predicted.rank +
        '，真实矩阵的秩是 ' +
        real.rank +
        '。</div>' +
        '<p>你可以在掌机里亲自尝试，也可以用播放键检查真实解法。</p>' +
        btn('raceAgent', '挑战这道题', 'pad', 'block primary'),
    );
    on('raceAgent', () => F.play.openPuzzle({ n, p: 2, rule, start, target }));
  }
  function method() {
    pause();
    draw();
    F.dialog(
      '实验方法 · 规则学习',
      '<p><b>输入。</b> 从全 0 的 3×3 棋盘出发，分别按九个位置。每次记录九个格子是否翻转，共 81 个二分类样本。</p>' +
        '<p><b>模型。</b> 每一对「按键、被观察的格子」共享同一个小网络。输入是横向、纵向的相对距离，截到 −2 至 2 后除以 2。勾选跨边界时，先算最短的环形位移。</p>' +
        '<div class="hintbox">2 个输入 → 16 个 tanh 隐藏单元 → 1 个 sigmoid 输出。用二元交叉熵和 Adam 做 200 轮全批量训练。阈值为 0.5。</div>' +
        '<p><b>验证。</b> 穷举每个位置，整张翻转范围完全相同才算对。勾选额外示范会增加 25 个样本，此时 5×5 有一个训练位置，9×9 始终没有参加训练。</p>' +
        '<p><b>解题。</b> 神经网络只预测一次点击的作用范围。用这个范围组成矩阵，再由高斯消元制定方案，最后在真实棋盘执行。64 道题由固定种子 1701 生成，保证可达。</p>' +
        '<p>模型预先知道同一位移共用一套参数，且把长距离压缩到相同数值。结果反映这组假设在此实验中的表现，不能推断它能解决任意游戏。</p>',
    );
  }
  function compareAll() {
    pause();
    draw();
    const rows = [];
    for (const wrap of [false, true])
      for (const extra of [false, true]) {
        const opts = { wrap, extra },
          t = L.trainer(L.observe(rule, opts), seed);
        for (let i = 0; i < 200; i++) t.step();
        rows.push(L.report(t, rule, seed, [], opts));
      }
    const info =
      rule === 'torus'
        ? '在环形 3×3 上，同一行或同一列的点，全都互为邻居或就是自身。只看这九次操作，无法判断更远的同排格子是否也该翻转。再看一次 5×5 的中心点击，就能看到「隔两格不翻」。跨边界的距离则决定了边缘能否预测正确。'
        : '对普通十字和九宫规则，棋盘相对的两边没有连接。强行把两边当成相邻，可能会让相同输入对应不同标签。';
    F.dialog(
      '四组对照 · ' + F.names[rule],
      '<p>保持初始权重和训练轮数相同，只改变输入距离与示范。点击任一行可载入对应模型。</p>' +
        '<div class="ablate"><div><span>位置表示</span><span>加示范</span><span>9×9 命中</span><span>解题成功</span></div>' +
        rows
          .map(
            (r, i) =>
              '<button data-test="' +
              i +
              '"><span>' +
              (r.options.wrap ? '环形' : '平面') +
              '</span><span>' +
              (r.options.extra ? '是' : '否') +
              '</span><span>' +
              r.tests[2].correct +
              '/81</span><span>' +
              r.tests[2].rollout.hits +
              '/64</span></button>',
          )
          .join('') +
        '</div><p>' +
        info +
        '</p>' +
        btn('exportRuns', '导出四组权重与结果', 'save', 'block'),
      true,
    );
    bind('[data-test]', (b) => {
      const r = rows[Number(b.dataset.test)];
      wrap = r.options.wrap;
      extra = r.options.extra;
      view = 9;
      probe = 0;
      fresh();
      for (let j = 0; j < 50; j++) advance(4);
      done = L.report(model, rule, seed, curve, options());
      F.close();
      mount();
    });
    on('exportRuns', () =>
      F.download(
        new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' }),
        'flip-comparison-' + rule + '-' + seed + '.json',
      ),
    );
  }
  addEventListener('resize', () => {
    if ($('lossPlot') && F.page === 'lab') chart();
  });
  F.train = { mount, pause };
})(Flip, FlipMath, FlipLearn);
