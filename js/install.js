// File copies never register workers. Web installs cache only app assets.
if ('serviceWorker' in navigator && window.isSecureContext && /^https?:$/.test(location.protocol)) {
  const worker = navigator.serviceWorker;
  const states = {
    installing: '正在保存棋盘和关卡…',
    core: '游戏已可离线玩，正在保存场景和音乐…',
    complete: '离线就绪，游戏、三个场景和音乐都已保存。',
    partial: '游戏已可离线玩，部分场景或音乐尚未保存。',
    failed: '本次未能保存离线版。联网时仍可正常游玩。',
  };
  let state = 'installing',
    active;
  function report(value) {
    state = value;
    const label = Flip.$('cacheStatus');
    if (!label) return;
    label.textContent = states[state];
    Flip.$('cacheRetry').hidden = state !== 'failed' && state !== 'partial';
  }
  function prepare(sw, retry = false) {
    if (!sw || (active === sw && !retry)) return;
    active = sw;
    report('core');
    sw.postMessage('flip:prepare-media');
  }
  Flip.offline = {
    get state() {
      return state;
    },
    show() {
      Flip.$('sheet').insertAdjacentHTML(
        'beforeend',
        '<div class="hintbox"><div id="cacheStatus" role="status"></div>' +
          Flip.btn('cacheRetry', '重试离线保存', 'save', 'link block') +
          '</div>',
      );
      report(state);
      Flip.on('cacheRetry', () => (active ? prepare(active, true) : install()));
    },
  };
  worker.addEventListener('message', (e) => {
    if (e.source === active && e.data?.type === 'flip:offline')
      report(e.data.complete ? 'complete' : 'partial');
  });
  worker.addEventListener('controllerchange', () => prepare(worker.controller));
  addEventListener('online', () => {
    if (state === 'partial') prepare(active, true);
    else if (state === 'failed') install();
  });
  async function install() {
    report('installing');
    try {
      const reg = await worker.register('./sw.js');
      const updated = () => {
        if (reg.waiting && worker.controller)
          Flip.toast('新版已准备好。关闭所有 FLIP LAB 窗口后重新打开即可更新。', 4500);
      };
      const watch = () => {
        const sw = reg.installing;
        sw?.addEventListener('statechange', () => {
          if (sw.state === 'redundant' && !reg.active) report('failed');
          if (sw.state === 'installed') updated();
        });
      };
      watch();
      updated();
      reg.addEventListener('updatefound', watch);
      prepare((await worker.ready).active);
    } catch {
      if (!active) report('failed');
    }
  }
  install();
}
