/* Portable, serverless puzzle postcards. A regular PNG tEXt chunk contains
 * the same validated ASCII puzzle code that can be pasted in the app. */
(function (F, M, S) {
  'use strict';
  const encoder = new TextEncoder(),
    decoder = new TextDecoder();
  const label = 'FlipLab' + String.fromCharCode(0);
  const crcTable = M.range(256).map((i) => {
    let c = i;
    for (let j = 0; j < 8; j++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    return c >>> 0;
  });
  function crc(a) {
    let c = 0xffffffff;
    for (const b of a) c = crcTable[(c ^ b) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function packPng(bytes, code) {
    const body = encoder.encode('tEXt' + label + code);
    const block = new Uint8Array(body.length + 8),
      u = new DataView(block.buffer);
    u.setUint32(0, body.length - 4);
    block.set(body, 4);
    u.setUint32(body.length + 4, crc(body));
    return new Blob([bytes.subarray(0, 33), block, bytes.subarray(33)], { type: 'image/png' });
  }
  function readPng(bytes) {
    if (bytes.length < 45 || [137, 80, 78, 71, 13, 10, 26, 10].some((v, i) => bytes[i] !== v)) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let i = 8; i + 12 <= bytes.length; ) {
      const len = view.getUint32(i);
      if (i + 12 + len > bytes.length) return null;
      if (len < 16384 && decoder.decode(bytes.subarray(i + 4, i + 8)) === 'tEXt') {
        const text = decoder.decode(bytes.subarray(i + 8, i + 8 + len));
        if (
          text.startsWith(label) &&
          crc(bytes.subarray(i + 4, i + 8 + len)) === view.getUint32(i + 8 + len)
        )
          return S.unpack(text.slice(label.length));
      }
      i += len + 12;
    }
    return null;
  }
  function sharedUrl(puzzle) {
    // Never include search parameters, unrelated fragments or local file paths.
    const base =
      location.protocol === 'https:'
        ? location.origin + location.pathname
        : 'https://brooks02.github.io/grid-flip/';
    return base + S.compact(puzzle);
  }
  function qrSymbol(puzzle) {
    try {
      const value = sharedUrl(puzzle);
      if (value.length > 640) return null;
      const qr = window.qrcode(0, value.length <= 180 ? 'Q' : 'M');
      qr.addData(value, 'Byte');
      qr.make();
      return qr;
    } catch {
      return null; // Keep the PNG and text code available without QR support.
    }
  }
  function drawQR(ctx, symbol, left, top, width) {
    if (!symbol) return;
    const modules = symbol.getModuleCount(),
      size = Math.floor(width / (modules + 8));
    if (size < 1) return;
    const pad = Math.floor((width - size * modules) * 0.5);
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.fillRect(left, top, width, width);
    ctx.fillStyle = '#0c122c';
    for (let y = 0; y < modules; y++)
      for (let x = 0; x < modules; x++) {
        if (symbol.isDark(y, x)) ctx.fillRect(left + pad + x * size, top + pad + y * size, size, size);
      }
    ctx.restore();
  }
  function card(puzzle, sol) {
    const qr = qrSymbol(puzzle);
    const dense = qr && qr.getModuleCount() > 61;
    const { n, rule, p, target, start } = puzzle;
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = dense ? 1824 : qr ? 1590 : 1440;
    canvas.className = 'share-card';
    canvas.setAttribute('aria-label', 'FLIP LAB 题卡，' + F.describe(sol));
    const c = canvas.getContext('2d');
    const code = S.pack(puzzle),
      seed = crc(encoder.encode(code)),
      rng = M.seeded(seed);
    const id = seed.toString(16).toUpperCase().padStart(8, '0');
    const ink = '#171d39',
      cream = '#fff3d7',
      orange = '#ff7b3c',
      ivory = '#fffbef';
    const text = (
      s,
      x,
      y,
      size,
      color = ink,
      weight = 650,
      align = 'left',
      font = 'Arial,"Microsoft YaHei",sans-serif',
    ) => {
      c.font = weight + ' ' + size + 'px ' + font;
      c.fillStyle = color;
      c.textAlign = align;
      c.fillText(s, x, y);
    };
    const rect = (x, y, w, h, r, color) => {
      c.fillStyle = color;
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.fill();
    };
    const orb = (x, y, r, color) => {
      c.fillStyle = color;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    };
    const grad = c.createLinearGradient(0, 0, 0, 720);
    grad.addColorStop(0, '#101331');
    grad.addColorStop(0.42, '#333d8e');
    grad.addColorStop(0.67, '#e57679');
    grad.addColorStop(0.87, '#ffc36e');
    rect(0, 0, 1080, canvas.height, 0, '#151a35');
    rect(0, 0, 1080, 680, 0, grad);
    for (let i = 0; i < 220; i++) {
      const a = rng() * 1080,
        b = rng() * 490,
        d = rng() * 3 + 1;
      rect(a, b, d, d, 0, cream);
      if (i % 12 === 3) {
        rect(a - 6, b, 14, 2, 0, cream);
        rect(a, b - 6, 2, 14, 0, cream);
      }
    }
    c.save();
    c.translate(833, 228);
    c.rotate(-0.38);
    orb(0, 0, 120, '#ff9553');
    c.save();
    c.clip();
    for (let y = -118; y < 120; y += 12)
      rect(-120, y, 240, 12, 0, ['#ffc17b', '#ff9c54', '#e16952', '#e98168'][Math.floor(rng() * 4)]);
    orb(-60, 104, 149, '#643b7c88');
    c.restore();
    for (let r = 182; r < 230; r += 6) {
      c.beginPath();
      c.ellipse(0, 0, r, r * 0.156, 0, -0.95, Math.PI + 0.95);
      c.strokeStyle = r % 3 ? '#ffbb7b' : '#fff5be';
      c.lineWidth = 3;
      c.stroke();
    }
    c.restore();
    for (let j = 0; j < 3; j++)
      for (let x = 0; x < 1080; x += 6) {
        const y = 423 + j * 50 + 45 * Math.sin(x / 124 + j * 2) + 17 * Math.cos(x / 40) + 5 * rng();
        rect(x, 6 * Math.floor(y / 6), 6, 240, 0, ['#4f4885', '#293468', '#141b3a'][j]);
      }
    text('FLIP', 72, 122, 71, ivory, 'italic 900');
    text('///', 238, 122, 71, orange, 'italic 900');
    text('LAB', 306, 122, 71, ivory, 'italic 900');
    text(rule === 'graph' ? '星链挑战' : '方格挑战', 73, 257, 83, ivory, 800);
    text(
      (n ? n + ' × ' + n : puzzle.points.length + ' 个节点') +
        '   /   ' +
        F.names[rule] +
        '   /   ' +
        p +
        ' 态',
      76,
      330,
      38,
      ivory,
    );
    rect(42, 551, 996, canvas.height - 610, 46, ivory);
    function paint(values, x, y, size) {
      rect(x - 18, y - 18, size + 36, size + 36, 27, ink);
      const colors = ['#fff9e8', '#4f5772', '#ff8447'];
      if (n) {
        const u = size / n;
        values.forEach((v, i) =>
          rect(
            x + (i % n) * u + 2,
            y + Math.floor(i / n) * u + 2,
            u - 4,
            u - 4,
            Math.min(u * 0.1, 10),
            colors[v],
          ),
        );
      } else {
        const coords = puzzle.points.map((a) => [x + (a[0] * size) / 1000, y + (a[1] * size) / 1000]),
          r = (F.graph.radius(values.length) * size) / 1000;
        for (const [a, b] of puzzle.edges) {
          const [sx, sy] = coords[a],
            [ex, ey] = coords[b],
            angle = Math.atan2(ey - sy, ex - sx);
          c.lineWidth = 2.5;
          c.strokeStyle = '#aab7e5';
          c.beginPath();
          c.moveTo(sx, sy);
          c.lineTo(ex, ey);
          c.stroke();
          if (!puzzle.edges.some(([i, j]) => i === b && j === a)) {
            c.save();
            c.translate(ex, ey);
            c.rotate(angle);
            c.beginPath();
            c.moveTo(-r - 2, 0);
            c.lineTo(-r - 13, 6);
            c.lineTo(-r - 13, -6);
            c.fillStyle = orange;
            c.fill();
            c.restore();
          }
        }
        values.forEach((v, i) => orb(...coords[i], r, [colors[1], colors[0], colors[2]][v]));
      }
    }
    text('起点', 283, 625, 35, ink, 700, 'center');
    text('目标', 797, 625, 35, ink, 700, 'center');
    paint(start, 98, 679, 370);
    paint(target, 612, 679, 370);
    text('→', 540, 890, 62, orange, 900, 'center');
    const descr = {
      cross: '点击自己，同时翻转上下左右',
      moore: '点击自己，同时翻转周围八格',
      torus: '上下左右一起翻转，边界相连',
      graph: '点击节点，同时翻转出边指向的邻点',
    };
    text(descr[rule], 540, 1137, 32, ink, 600, 'center');
    c.setLineDash([12, 10]);
    c.strokeStyle = '#c5b9aa';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(53, 1185);
    c.lineTo(1026, 1185);
    c.stroke();
    orb(42, 1185, 26, ink);
    orb(1038, 1185, 26, ink);
    if (dense) {
      text(F.describe(sol), 96, 1355, 49);
      text('扫码打开这道题', 96, 1460, 38, '#414a68', 700);
      text('也可导入 PNG 原图', 96, 1526, 32, '#414a68', 500);
      text('FL–02  /  ' + id, 96, 1640, 31, '#785b45', 700, 'left', 'Consolas,monospace');
      drawQR(c, qr, 484, 1218, 516);
    } else if (qr) {
      text(F.describe(sol), 96, 1287, 49);
      text('扫码打开，或在游戏里导入原图。', 96, 1369, 33, '#414a68', 600);
      text('FL–02   /   ' + id, 96, 1456, 32, '#785b45', 700, 'left', 'Consolas,monospace');
      drawQR(c, qr, 710, 1216, 286);
    } else {
      text(F.describe(sol), 94, 1269, 44);
      text('NO. ' + id, 984, 1269, 35, '#7c665c', 700, 'right', 'Consolas,monospace');
      text('在 FLIP LAB 的造物台导入这张 PNG 原图，即可游玩。', 94, 1330, 29, '#545975', 500);
    }
    return { canvas, id, qr };
  }
  function share(puzzle) {
    const sol = F.graph.operator(puzzle).solve(puzzle.start, puzzle.target);
    const hash = S.pack(puzzle),
      web = /^https?:$/.test(location.protocol);
    const current = web ? location.origin + location.pathname + S.compact(puzzle) : hash;
    const { canvas, id, qr } = card(puzzle, sol);
    F.dialog(
      '分享题目',
      '<div id="postcard"></div><div class="pair">' +
        F.btn('saveCard', '保存题卡', 'save', 'primary') +
        F.btn('copyCode', web ? '复制挑战链接' : '复制题码', 'copy') +
        '</div>' +
        (qr ? F.btn('qrToggle', '放大二维码', 'grid', 'block') : '') +
        '<p>' +
        (qr ? '扫码可在线打开这道题。' : '') +
        '题卡只含题目。导入时请选择 PNG 原图，聊天软件压缩后可能丢失题码。</p>' +
        '<details id="textCode"><summary>查看' +
        (web ? '链接' : '题码') +
        '</summary><textarea aria-label="分享内容" rows="3" readonly></textarea></details>' +
        F.btn('fromCard', '导入别人的题卡', 'load', 'link block'),
    );
    F.$('postcard').appendChild(canvas);
    if (qr) {
      const enlarged = document.createElement('canvas');
      enlarged.width = enlarged.height = (qr.getModuleCount() + 8) * 12;
      enlarged.className = 'zoomQR';
      enlarged.setAttribute('aria-label', '在线挑战二维码');
      drawQR(enlarged.getContext('2d'), qr, 0, 0, enlarged.width);
      F.on('qrToggle', () => {
        const showCard = !canvas.isConnected;
        F.$('postcard').replaceChildren(showCard ? canvas : enlarged);
        F.$('qrToggle').innerHTML = F.icon('grid') + (showCard ? '放大二维码' : '查看题卡');
        F.$('modal').scrollTop = 0;
      });
    }
    const field = F.$('textCode').querySelector('textarea');
    field.value = current;
    F.on('saveCard', () =>
      canvas.toBlob(async (blob) => {
        if (!blob) {
          F.toast('导出失败，可以复制题码');
          return;
        }
        F.download(packPng(new Uint8Array(await blob.arrayBuffer()), hash), 'FLIP-' + id + '.png');
      }, 'image/png'),
    );
    F.on('copyCode', async () => {
      try {
        await navigator.clipboard.writeText(current);
        F.$('copyCode').textContent = web ? '链接已复制' : '题码已复制';
      } catch {
        F.$('textCode').open = true;
        field.focus();
        field.select();
        F.toast('请复制选中的文字');
      }
    });
    F.on('fromCard', importDialog);
  }
  function load(puzzle) {
    if (!puzzle) {
      F.toast('没有读出题目，请使用完整题码或未压缩的 PNG 原图');
      return;
    }
    F.play.openPuzzle(puzzle);
    F.toast('已载入题目');
  }
  async function file(input) {
    try {
      if (!input || input.size > 16 * 1024 * 1024) throw Error();
      load(readPng(new Uint8Array(await input.arrayBuffer())));
    } catch {
      F.toast('无法读取，请选择小于 16 MB 的题卡原图');
    }
  }
  function importDialog() {
    F.dialog(
      '导入题卡',
      F.btn('selectCard', '选择 PNG 原图', 'load', 'block primary') +
        '<p>也可以把原图拖进窗口，或者粘贴一段题码、分享链接。支持旧版 #state 题码。</p>' +
        '<textarea id="pasteCode" rows="3" aria-label="题码或链接" placeholder="#flip=…" maxlength="16000"></textarea>' +
        F.btn('useCode', '打开题目', 'pad', 'block'),
    );
    F.on('selectCard', () => F.$('importCard').click());
    F.on('useCode', () => load(S.unpack(F.$('pasteCode').value)));
  }
  F.$('importCard').onchange = (e) => {
    if (e.target.files.length) file(e.target.files[0]);
    e.target.value = '';
  };
  addEventListener('dragover', (e) => {
    if (e.dataTransfer.types.includes('Files')) e.preventDefault();
  });
  addEventListener('drop', (e) => {
    if (e.dataTransfer.files.length) {
      e.preventDefault();
      file(e.dataTransfer.files[0]);
    }
  });
  F.cards = { share, importDialog, packPng, readPng, qrSymbol, drawQR };
})(Flip, FlipMath, GridSolver);
