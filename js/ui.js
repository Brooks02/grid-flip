/* Shared control primitives. Only constants and validated numbers enter markup. */
(function () {
  'use strict';
  const paths = {
    cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10"/>',
    pad: '<path d="M7 6h10c3 0 4 4 5 10 .5 4-2 5-4 3l-3-3H9l-3 3c-2 2-4.5 1-4-3C3 10 4 6 7 6Z"/><path d="M6 11h4m-2-2v4m7-1h.1M18 10h.1"/>',
    pen: '<path d="m4 15 12-12a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-7 2zM14 5l5 5M4 15l5 5"/>',
    lab: '<path d="M8 3h8m-6 0v6l-7 10q-1 2 2 2h14q3 0 2-2L14 9V3M7 14q2-1 5 0t5 0M10 17h.2"/>',
    orbit: '<circle cx="12" cy="12" r="8"/><path d="M4 14c-2 2-3 4-2 5 2 2 22-10 20-13-1-1-2.5-.5-4 0"/>',
    share:
      '<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 10 6-3M9 14l6 3"/>',
    sound: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q7 7 0 14"/>',
    mute: '<path d="M3 9h4l5-5v16l-5-5H3zM16 10l5 5m0-5-5 5"/>',
    help: '<path stroke-width="2.6" d="M7.5 8a4.5 4.5 0 1 1 6.4 3.8Q12 13 12 15m0 4.5v.1"/>',
    calendar:
      '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M9 15l2 2 4-4"/>',
    sliders:
      '<path d="M3 7h9m5 0h4M3 17h4m5 0h9"/><circle cx="14.5" cy="7" r="2.5"/><circle cx="9.5" cy="17" r="2.5"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    close: '<path d="m6 6 12 12M18 6 6 18"/>',
    undo: '<path d="M9 5 3 11l6 6m-6-6h11q7 0 7 8"/>',
    reset: '<path d="M3 4v6h6M3.4 10A8.6 8.6 0 1 1 4 16"/>',
    bulb: '<path d="M9 17c0-4-4-4-4-9a7 7 0 0 1 14 0c0 5-4 5-4 9zM10 21h4"/>',
    play: '<path d="M6 4a1 1 0 0 1 1.5-.8l13 8a1 1 0 0 1 0 1.6l-13 8A1 1 0 0 1 6 20z" fill="currentColor"/>',
    stop: '<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
    pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0"/><circle cx="12" cy="10" r="2.6"/>',
    full: '<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
    focus: '<circle cx="12" cy="12" r="7"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
    next: '<path d="M3 12h18m-7-7 7 7-7 7"/>',
    plus: '<path d="M4 12h16M12 4v16"/>',
    minus: '<path d="M4 12h16"/>',
    tick: '<path d="m4 12 5 5L20 6"/>',
    dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path stroke-width="3" d="M7 7h.1M17 7h.1M12 12h.1M7 17h.1M17 17h.1"/>',
    eye: '<path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/>',
    save: '<path d="M12 3v12m-5-5 5 5 5-5M3 16v4h18v-4"/>',
    load: '<path d="M12 15V3m-5 5 5-5 5 5M3 16v4h18v-4"/>',
    copy: '<rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V3H4v12h1"/>',
    graph:
      '<circle cx="5" cy="17" r="3"/><circle cx="19" cy="17" r="3"/><circle cx="12" cy="5" r="3"/><path d="M6 14 11 8m2 0 5 6M8 17h8"/>',
    grid: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18m6-18v18M3 9h18M3 15h18"/>',
    star: '<path d="m12 3 2.7 5.7 6.3.9-4.6 4.4 1 6.3-5.4-3-5.4 3 1-6.3L3 9.6l6.3-.9z"/>',
    spark: '<path d="m10 4 2.5 7 6 2-6 2.5L10 22l-2.5-6.5L1 13l6.5-2zm9-2v6m-3-3h6"/>',
    check: '<path d="m5 13 4 4L20 6"/>',
    left: '<path d="m14 6-6 6 6 6"/>',
    right: '<path d="m10 6 6 6-6 6"/>',
  };
  const $ = (id) => document.getElementById(id);
  const icon = (k) =>
    '<svg aria-hidden="true" viewBox="0 0 24 24" class="ico">' + (paths[k] || '') + '</svg>';
  const all = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const on = (id, fn) => {
    $(id).onclick = fn;
  };
  const set = (id, label, ico = '') => {
    $(id).innerHTML = icon(ico) + label;
  };
  function title(id, s) {
    $(id).title = s;
    $(id).setAttribute('aria-label', s);
  }
  function bind(selector, fn, root = document) {
    all(selector, root).forEach((b) => {
      b.onclick = () => fn(b);
    });
  }
  all('[data-i]').forEach((i) => {
    i.outerHTML = icon(i.dataset.i);
  });
  function mini(arr, n, mark = -1) {
    return (
      '<span aria-hidden="true" class="mini" style="--s:' +
      n +
      ';--space:' +
      (n < 5 ? 2 : n < 8 ? 1 : 0.5) +
      'px">' +
      arr.map((v, i) => '<i class="v' + v + (i === mark ? ' clicked' : '') + '"></i>').join('') +
      '</span>'
    );
  }
  function bot(mood = 'normal') {
    // A tiny screen companion designed on a 21 x 21 pixel grid.
    const eye =
      mood === 'win'
        ? 'M6 10h1V9h2v1h1v2H9v-1H7v1H6zm6 0h1V9h2v1h1v2h-1v-1h-2v1h-1z'
        : mood === 'odd'
          ? 'M6 10h4v2H6zm6-1h3v4h-3z'
          : 'M7 9h2v4H7zm5 0h2v4h-2z';
    return (
      '<svg class="droid" viewBox="0 0 21 21" shape-rendering="crispEdges" aria-hidden="true">' +
      '<path class="aerial" d="M9 1h3v3H9z"/><path fill-rule="evenodd" d="M10 4h1v2h6v1h1v1h1v7h-2v2H4v-2H2V8h1V7h1V6h6z M5 8v1H4v5h1v1h11v-1h1V9h-1V8z M0 10h1v4H0zm20 0h1v4h-1z M6 18h3v2H6zm6 0h3v2h-3z"/><path class="eyes" d="' +
      eye +
      '"/></svg>'
    );
  }
  const segs = [
    'M2 0h10l-2 2H4z',
    'M12.5 .5v9l-1.3 1.3L10 9.5V3z',
    'M12.5 21.5l-2.5-2.5v-6.5l1.2-1.3 1.3 1.3z',
    'M2 22l2-2h6l2 2z',
    'M1.5 21.5v-9l1.3-1.3L4 12.5V19z',
    'M1.5 .5L4 3v6.5l-1.2 1.3-1.3-1.3z',
    'M3.3 11l1.3-1.1h4.8l1.3 1.1-1.3 1.1H4.6z',
  ];
  function digits(n) {
    const s = String(n).padStart(3, '0');
    $('moves').style.fontSize = 3 / s.length + 'em';
    $('moves').setAttribute('aria-label', n + ' 步');
    $('moves').innerHTML = [...s]
      .map(
        (ch) =>
          '<svg viewBox="0 0 14 22" aria-hidden="true">' +
          segs
            .map(
              (d, i) =>
                '<path d="' +
                d +
                '" class="' +
                (([63, 6, 91, 79, 102, 109, 125, 7, 127, 111][ch] >> i) & 1 ? '' : 'off') +
                '"/>',
            )
            .join('') +
          '</svg>',
      )
      .join('');
  }
  function group(label, html) {
    return '<div class="group"><h3>' + label + '</h3>' + html + '</div>';
  }
  function btn(id, label, ic, extra = '') {
    return (
      '<button class="action ' + extra + '" id="' + id + '">' + (ic ? icon(ic) : '') + label + '</button>'
    );
  }
  function segment(id, labels, active) {
    return (
      '<div class="seg" id="' +
      id +
      '">' +
      Object.entries(labels)
        .map(
          ([v, label]) =>
            '<button data-v="' +
            v +
            '" aria-pressed="' +
            (String(active) === v) +
            '">' +
            label +
            '</button>',
        )
        .join('') +
      '</div>'
    );
  }
  function choose(id, fn) {
    const el = $(id);
    bind(
      'button',
      (b) => {
        all('button', el).forEach((c) => c.setAttribute('aria-pressed', c === b));
        fn(b.dataset.v);
      },
      el,
    );
  }
  let t;
  function toast(msg, duration = 2300) {
    clearTimeout(t);
    const holder = $('modal').open ? $('modal') : document.body;
    holder.appendChild($('toast'));
    $('toast').textContent = msg;
    $('toast').hidden = false;
    t = setTimeout(() => {
      $('toast').hidden = true;
    }, duration);
  }
  const modal = $('modal');
  let cleanup = null;
  function dialog(label, content, wide = false, leave = null) {
    window.Flip?.play?.halt();
    if (cleanup) cleanup();
    cleanup = leave;
    $('heading').textContent = label;
    $('sheet').innerHTML = content;
    modal.classList.toggle('wide', wide);
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    $('close').focus({ preventScroll: true });
  }
  function close() {
    if (cleanup) cleanup();
    cleanup = null;
    if (modal.open) modal.close();
    if ($('toast').parentNode === modal) $('toast').hidden = true;
  }
  on('close', close);
  modal.addEventListener('cancel', (e) => {
    e.preventDefault();
    close();
  });
  modal.addEventListener('click', (e) => {
    if (e.target !== modal) return;
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
  });
  const load = (key, d) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? d;
    } catch {
      return d;
    }
  };
  const save = (key, v) => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  };
  function loadObject(key) {
    const value = load(key, {});
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }
  const legacy = loadObject('flip-lab-v1'),
    prefs = loadObject('flip-lab-v2');
  const prefs2 = { theme: 'retro', labels: false, sound: true, reduced: false, ...prefs };
  if (!('theme' in prefs)) {
    prefs2.theme = legacy.theme || 'retro';
    prefs2.sound = legacy.sound !== false;
    prefs2.labels = !!legacy.showLabels;
  }
  if (!['retro', 'neon', 'cube'].includes(prefs2.theme)) prefs2.theme = 'retro';
  const reduced = () => prefs2.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.dataset.theme = prefs2.theme;
  const names = { cross: '十字', moore: '九宫', torus: '环形', graph: '星链' };
  const savePrefs = () => save('flip-lab-v2', prefs2);
  function download(blob, name) {
    const url = URL.createObjectURL(blob),
      a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }
  function today(d = new Date()) {
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
      .map((x) => String(x).padStart(2, '0'))
      .join('-');
  }
  function sequence(a) {
    return a.flatMap((v, i) => Array(v).fill(i));
  }
  function describe(s) {
    return !s.ok ? '不可达' : (s.exact ? '最少 ' : '可用 ') + s.steps + ' 步';
  }
  function locationOf(i, n) {
    return n ? '第 ' + (1 + Math.floor(i / n)) + ' 行第 ' + (1 + (i % n)) + ' 列' : '节点 ' + (i + 1);
  }
  window.Flip = {
    $,
    all,
    on,
    bind,
    set,
    title,
    icon,
    mini,
    bot,
    digits,
    segment,
    choose,
    group,
    btn,
    toast,
    dialog,
    close,
    load,
    loadObject,
    save,
    legacy,
    prefs: prefs2,
    reduced,
    names,
    savePrefs,
    download,
    today,
    sequence,
    describe,
    locationOf,
    page: 'play',
  };
})();
