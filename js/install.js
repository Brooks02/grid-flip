// File copies never register workers. Web installs cache only app assets.
if ('serviceWorker' in navigator && window.isSecureContext && /^https?:$/.test(location.protocol)) {
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      const ready = () => {
        if (reg.waiting && navigator.serviceWorker.controller) {
          Flip.toast('新版已准备好。关闭所有 FLIP LAB 窗口后重新打开即可更新。', 4500);
        }
      };
      ready();
      reg.addEventListener('updatefound', () => {
        reg.installing?.addEventListener('statechange', ready);
      });
    } catch {
      // Static play remains available without offline storage.
    }
  });
}
