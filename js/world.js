/* Ambient layers run only while the game is visible. */
(function (F) {
  'use strict';
  const { $, prefs, reduced } = F;
  const scenes = {
    retro: ['落日观测站', '象牙白', 'dusk'],
    neon: ['雨夜霓虹城', '午夜紫', 'rain'],
    cube: ['风之浮岛', '冰川蓝', 'sky'],
  };
  const canvas = $('weather'),
    c = canvas.getContext('2d'),
    fx = $('burst'),
    g = fx.getContext('2d');
  let w,
    h,
    id,
    last = 0,
    fireId;
  const rng = FlipMath.seeded(2032);
  const dust = Array.from({ length: 125 }, () => [rng(), rng(), 0.4 + rng(), rng() * 7]);
  function resize() {
    w = canvas.width = fx.width = innerWidth;
    h = canvas.height = fx.height = innerHeight;
    refresh();
  }
  function weather(t) {
    if (!active()) {
      id = null;
      return;
    }
    id = requestAnimationFrame(weather);
    if (t - last < 39) return;
    last = t;
    c.clearRect(0, 0, w, h);
    const s = t * 0.001;
    c.save();
    if (prefs.theme === 'retro') {
      c.fillStyle = '#ffe6bb';
      for (const [x, y, a, p] of dust) {
        c.globalAlpha = 0.36 + 0.33 * Math.sin(s * a + p);
        const X = Math.round(x * w),
          Y = Math.round(y * h * 0.55),
          q = Math.round(a * 1.33);
        c.fillRect(X, Y, q, q);
        if (a > 1.28 && c.globalAlpha > 0.56) {
          c.fillRect(X - 2, Y, 6, 1);
          c.fillRect(X, Y - 2, 1, 6);
        }
      }
      if (w / h >= 1.3 && w / h <= 2.1) {
        c.fillStyle = '#ff4930';
        c.shadowColor = '#ff1d07';
        c.shadowBlur = 10;
        for (const [x, y] of [
          [0.077, 0.37],
          [0.048, 0.479],
          [0.221, 0.617],
        ]) {
          c.globalAlpha = 0.45 + 0.45 * Math.cos(s * 3 + x * 14);
          c.fillRect(w * x - 1, h * y - 1, 3, 3);
        }
      }
      c.shadowBlur = 0;
      if (s % 13 < 1.7) {
        const a = s % 13,
          x = (0.2 + Math.sin(Math.floor(s / 13) * 4) * 0.15 + a * 0.15) * w;
        const y = (0.01 + 0.18 * a) * h;
        for (let k = 0; k < 25; k++) {
          c.globalAlpha = (1 - k / 25) * Math.sin((Math.PI * a) / 1.7) * 0.76;
          c.fillRect(x - k * 3, y - k * 1.9, 3, 2);
        }
      }
    } else if (prefs.theme === 'neon') {
      c.fillStyle = '#a8d3ff';
      for (const [x, y, a] of dust) {
        const v = ((y * h + s * 570 * a) % (h + 40)) - 20;
        c.globalAlpha = a * 0.28;
        c.fillRect(x * w, v, 1, 13 * a);
      }
    } else {
      c.fillStyle = '#fffac4';
      for (const [x, y, a, p] of dust.slice(0, 48)) {
        c.globalAlpha = 0.6 + 0.3 * Math.sin(p + s * a);
        c.fillRect((x * w + s * 32 * a) % w, y * h + 14 * Math.sin(s + p), 3 * a, 2 * a);
      }
    }
    c.restore();
  }
  function active() {
    return (
      !document.hidden &&
      !reduced() &&
      F.page === 'play' &&
      !document.documentElement.classList.contains('focused')
    );
  }
  function refresh() {
    document.documentElement.dataset.theme = prefs.theme;
    document.documentElement.classList.toggle('still', reduced());
    $('scene').querySelector('span').textContent = scenes[prefs.theme][0];
    c.clearRect(0, 0, w, h);
    if (id) cancelAnimationFrame(id);
    id = active() ? requestAnimationFrame(weather) : null;
  }
  function celebrate(element = $('board')) {
    if (reduced()) return;
    cancelAnimationFrame(fireId);
    const b = element.getBoundingClientRect(),
      parts = [];
    const colors = ['#fff2bd', '#ff8349', '#68e9d6', '#d5b3ff', '#ffdc5f'];
    for (let i = 0; i < 104; i++) {
      const sign = i % 2 ? 1 : -1;
      parts.push({
        x: sign === 1 ? b.right - 15 : b.left + 15,
        y: b.bottom - b.height * 0.33,
        vx: sign * (35 + Math.random() * w * 0.38),
        vy: -(0.4 + Math.random() * 0.78) * h,
        size: Math.random() * 5 + 3,
        color: colors[i % colors.length],
        t0: Math.random() * 0.22,
      });
    }
    const start = performance.now();
    function frame(t) {
      g.clearRect(0, 0, w, h);
      const time = (t - start) / 1000;
      if (time >= 2.35 || (!active() && F.page !== 'cube')) return;
      for (const p of parts) {
        const f = time - p.t0;
        if (f < 0) continue;
        g.save();
        g.globalAlpha = Math.min(1, Math.max(0, 2.1 - f));
        g.fillStyle = p.color;
        g.translate(p.x + p.vx * f, p.y + p.vy * f + 0.77 * h * f * f);
        g.rotate(8 * f + p.vx);
        g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 1.5 * Math.sin(12 * f));
        g.restore();
      }
      fireId = requestAnimationFrame(frame);
    }
    fireId = requestAnimationFrame(frame);
  }
  // Background music starts only from a deliberate gesture, including on return visits.
  let orbit,
    enabled = false,
    playing = false,
    failed = false,
    loadTimer;
  function musicLabel() {
    const status = $('music');
    if (status) {
      status.setAttribute('aria-pressed', String(enabled));
      let message = '点击播放';
      if (failed) message = '未能播放 · 重试';
      else if (enabled && !prefs.sound) message = '已静音 · 点击停止';
      else if (enabled) message = playing ? '播放中 · 点击暂停' : '载入中 · 点击取消';
      status.querySelector('small').textContent = message;
      $('musicBackup').hidden = !failed || !window.embeddedMusic;
    }
  }
  function unavailable(track) {
    if (orbit !== track || !enabled || document.hidden || !prefs.sound) return;
    clearTimeout(loadTimer);
    orbit = null;
    playing = enabled = false;
    failed = true;
    track.pause();
    track.removeAttribute('src');
    track.load();
    musicLabel();
    if (!$('music') || !$('modal').open) F.toast('音乐暂时无法播放，可在场景菜单重试');
  }
  function syncing(track) {
    if (orbit !== track || !enabled || document.hidden || !prefs.sound) return;
    playing = false;
    clearTimeout(loadTimer);
    // Some embedded browsers never settle play() for a data URL.
    loadTimer = setTimeout(() => unavailable(track), window.embeddedMusic ? 5000 : 20000);
    musicLabel();
  }
  function syncMusic() {
    if (!enabled || !prefs.sound || document.hidden) {
      clearTimeout(loadTimer);
      playing = false;
      orbit?.pause();
      musicLabel();
      return;
    }
    failed = false;
    if (!orbit) {
      const track = new Audio(window.embeddedMusic || 'art/orbit.mp3');
      orbit = track;
      track.loop = true;
      track.volume = 0.52;
      track.addEventListener('error', () => unavailable(track));
      track.addEventListener('waiting', () => syncing(track));
      track.addEventListener('playing', () => {
        if (track !== orbit || track.paused) return;
        clearTimeout(loadTimer);
        playing = true;
        musicLabel();
      });
    }
    if (orbit.paused) {
      const track = orbit;
      syncing(track);
      track.play().catch((e) => {
        if (e.name !== 'AbortError') unavailable(track);
      });
    } else musicLabel();
  }
  function selectScene() {
    F.dialog(
      '场景与声音',
      '<div class="stack">' +
        Object.entries(scenes)
          .map(
            ([k, v]) =>
              '<button data-theme-pick="' +
              k +
              '" class="sceneChoice ' +
              (prefs.theme === k ? 'selected' : '') +
              '"><img alt="" src="' +
              (window.embeddedArt?.[v[2]] || 'art/' + v[2] + '.webp') +
              '"><span>' +
              v[0] +
              '<small>' +
              v[1] +
              ' · ' +
              ['复古掌机', '暗夜霓虹', '极客魔方'][Object.keys(scenes).indexOf(k)] +
              '</small></span></button>',
          )
          .join('') +
        '</div>' +
        '<button class="musicLine" id="music">' +
        F.icon('sound') +
        '<span>轨道 · Orbit</span><small aria-live="polite"></small></button>' +
        '<div id="musicBackup" hidden class="hintbox">浏览器没能播放内嵌音乐，仍可继续游戏。' +
        '<button class="action block" id="saveTrack">保存《轨道》MP3</button></div>' +
        '<label class="check"><input type="checkbox" id="still" ' +
        (prefs.reduced ? 'checked' : '') +
        '>减少动画与环境特效</label>',
    );
    F.bind('[data-theme-pick]', (b) => {
      prefs.theme = b.dataset.themePick;
      F.savePrefs();
      refresh();
      F.close();
      F.play.draw();
    });
    syncMusic();
    F.on('music', () => {
      enabled = !enabled;
      if (enabled && !prefs.sound) $('audio').click();
      syncMusic();
    });
    F.on('saveTrack', () => {
      if (!window.embeddedMusic) return;
      const data = atob(window.embeddedMusic.split(',')[1]);
      const bytes = Uint8Array.from(data, (s) => s.charCodeAt(0));
      F.download(new Blob([bytes], { type: 'audio/mpeg' }), 'FLIP LAB - Orbit.mp3');
    });
    $('still').onchange = (e) => {
      prefs.reduced = e.target.checked;
      F.savePrefs();
      refresh();
    };
  }
  addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => {
    refresh();
    syncMusic();
  });
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', refresh);
  resize();
  F.on('scene', selectScene);
  F.world = { refresh, celebrate, selectScene, scenes, syncMusic };
})(Flip);
