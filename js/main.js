(function (F) {
  'use strict';
  const { $, on, all, bind, dialog, prefs, btn, close, world, play } = F;
  function audio() {
    $('audio').innerHTML = F.icon(prefs.sound ? 'sound' : 'mute');
    F.title('audio', prefs.sound ? '关闭声音' : '开启声音');
    SoundFX.setMuted(!prefs.sound);
    world.syncMusic();
  }
  on('audio', () => {
    prefs.sound = !prefs.sound;
    F.savePrefs();
    audio();
    SoundFX.playSwitch();
  });
  function focus(want) {
    document.documentElement.classList.toggle('focused', want);
    F.title('focus', want ? '退出专注模式' : '专注模式');
    world.refresh();
  }
  on('focus', () => focus(!document.documentElement.classList.contains('focused')));
  on('full', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      F.toast('此窗口不支持全屏，可使用浏览器的全屏功能');
    }
  });
  document.addEventListener('fullscreenchange', () =>
    F.title('full', document.fullscreenElement ? '退出全屏' : '全屏'),
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('modal').open && document.documentElement.classList.contains('focused'))
      focus(false);
  });
  // Named sections have shareable links without board data. An imported
  // puzzle is kept in local state and its payload is removed from the URL.
  function mark(name) {
    const url = new URL(location.href);
    url.hash = name === 'play' ? '' : name;
    if (url.href !== location.href)
      try {
        history.replaceState(null, '', url.href);
      } catch {}
  }
  F.mark = mark;
  function go(page, opts) {
    close();
    play.halt();
    if (F.page !== 'play') F[F.page]?.leave?.();
    F.page = page;
    focus(false);
    document.documentElement.dataset.page = page;
    all('main').forEach((m) => (m.hidden = m.id !== page));
    all('.tabs button').forEach((b) => {
      if (b.dataset.page === page) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    scrollTo(0, 0);
    mark(page);
    if (page !== 'play') F[page].enter(opts);
  }
  F.go = go;
  F.edit = (puzzle, part = 'target') => go('make', { puzzle, part });
  F.proof = (puzzle) => go('lab', { puzzle });
  on('home', () => go('play'));
  bind('.tabs button', (b) => {
    if (F.page !== b.dataset.page) go(b.dataset.page);
  });
  function help() {
    const { game: g, sys } = play.state();
    const examples = g.n
      ? '<div class="sample">' +
        [0, 1, Math.floor(g.n / 2) * (g.n + 1)]
          .map(
            (i, k) =>
              '<div>' +
              F.mini(sys.apply(FlipMath.zeros(sys.m), i), g.n, i) +
              ['角落', '边上', '内部'][k] +
              ' · ' +
              sys.cols[i].length +
              ' 格</div>',
          )
          .join('') +
        '</div>'
      : '';
    const action = g.n
      ? { cross: '上下左右的邻格', moore: '周围的八个邻格', torus: '上下左右的邻格，棋盘两边相通' }[g.rule]
      : '连线通往的节点，单向边只沿箭头传播';
    dialog(
      '怎么玩',
      '<p>点一下，自己和' +
        action +
        '一起改变。当前为 <b>' +
        g.p +
        ' 态</b>，按 ' +
        (g.p === 2 ? '0 → 1 → 0' : '0 → 1 → 2 → 0') +
        ' 循环。</p>' +
        examples +
        '<p><b>经典</b>　从全 0 拼到全满。若全满不可达，就拼出左上角图案。<br><b>图案</b>　拼出屏幕左侧的图样，点击缩略图选关。<br><b>随机</b>　将打乱的棋盘还原为全 0。<br><b>自由</b>　随意翻转，或进入造物台编辑单格。</p>' +
        '<div class="hintbox">用掌机右上角切换规则。右下角播放键可以标出解法或逐步演示，分享键能保存可玩的题卡。通关 3×3 或 4×4 的二态十字棋盘后，点「查看我的星轨」就能复盘。</div>' +
        '<p><b>立方</b> 把棋盘折成六个面。<b>造物台</b> 可以画目标或连接星星。<b>星图</b> 收录了 3×3 和 4×4 的所有黑白图案。<b>实验室</b> 解释无解原因，能查大棋盘的可达率，还能训练小模型。</p>' +
        '<p>触屏上，7×7 及以上的棋盘可以按住放大，滑动选格。松开翻转，移出棋盘再松开可取消。</p>' +
        '<p>3×3 可按 1–9。方向键选格，空格确认。Z 撤销，Y 恢复，H 提示，R 重来。</p>' +
        '<div class="row">' +
        btn('importHelp', '导入题卡', 'load') +
        btn('skinHelp', '场景与声音', 'spark') +
        '</div>',
    );
    on('importHelp', () => F.cards.importDialog());
    on('skinHelp', world.selectScene);
    F.offline?.show();
  }
  on('help', help);
  function route() {
    const dest = location.hash.slice(1);
    if (['proof', 'matrix', 'sizes', 'learn'].includes(dest)) go('lab', { tab: dest });
    else if (dest === 'atlas-4' || dest === 'atlas') go('atlas', { n: dest === 'atlas-4' ? 4 : 3 });
    else if (['lab', 'cube', 'make', 'play'].includes(dest)) go(dest);
    else if (!dest && F.page !== 'play') go('play');
    else if (dest === 'daily') play.daily();
    else if (/^(flip|state|p)=/.test(dest)) {
      const s = GridSolver.unpack(location.hash);
      if (s) play.openPuzzle(s);
    }
  }
  addEventListener('hashchange', route);
  audio();
  play.start();
  if (!/^#(flip|state|p)=/.test(location.hash)) route();
})(Flip);
