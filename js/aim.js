/* Precision input for touch screens. Only one contact can commit a turn.
 * Mouse clicks, keyboard activation and small grids keep native behaviour. */
(function (F, M) {
  'use strict';
  F.aim = (read, hover, press) => {
    const board = F.$('board');
    const lens = document.createElement('div');
    lens.id = 'lens';
    lens.hidden = true;
    lens.setAttribute('aria-hidden', 'true');
    document.body.append(lens);
    let contact = null;
    let suppressClick = false;

    function cancel() {
      if (!contact) return;
      clearTimeout(contact.timer);
      contact = null;
      lens.hidden = true;
      if (board.classList.contains('aiming')) {
        board.classList.remove('aiming');
        hover(-1);
      }
    }
    function index(x, y) {
      const { rect, n } = contact;
      const col = Math.floor(((x - rect.left) * n) / rect.width);
      const row = Math.floor(((y - rect.top) * n) / rect.height);
      return row >= 0 && row < n && col >= 0 && col < n ? row * n + col : -1;
    }
    function show(i) {
      if (!contact || contact.shown === i) return;
      const { n, rect } = contact;
      const { game, sys } = read();
      contact.shown = i;
      hover(i);
      board.classList.add('aiming');
      lens.hidden = false;
      const screen = F.$('display').getBoundingClientRect();
      const wide = screen.left > rect.left + rect.width;
      const middle = wide ? screen.left + screen.width / 2 : rect.left + rect.width / 2;
      lens.style.left = middle + 'px';
      const inset = parseFloat(getComputedStyle(document.querySelector('.top')).paddingTop) + 5;
      const top = wide ? rect.top + rect.height / 2 - 86 : rect.top - 181;
      lens.style.top = Math.max(inset, top) + 'px';
      const scale = wide ? 1 : Math.min(1, (rect.top - inset - 8) / 173);
      lens.style.transform = 'scale(' + Math.max(0.68, scale) + ')';
      if (i < 0) {
        lens.textContent = '松开取消';
        return;
      }
      const r = Math.floor(i / n),
        c = i % n;
      const cells = M.range(9).map((j) => {
        const row = r + Math.floor(j / 3) - 1,
          col = c + (j % 3) - 1;
        const outside = row < 0 || col < 0 || row >= n || col >= n;
        if (outside && game.rule !== 'torus') return '<i></i>';
        const k = M.mod(row, n) * n + M.mod(col, n);
        const value = game.board[k];
        return (
          '<i data-v="' +
          value +
          '" class="' +
          (sys.cols[i].includes(k) ? 'hit' : '') +
          (outside ? ' wrapped' : '') +
          '">' +
          value +
          '</i>'
        );
      });
      lens.innerHTML =
        '<b>' +
        (r + 1) +
        ' 行 · ' +
        (c + 1) +
        ' 列</b><div>' +
        cells.join('') +
        '</div><span>松开翻转 · 移出取消</span>';
    }
    addEventListener('pointerdown', (e) => {
      if (!e.isPrimary) {
        cancel();
        return;
      }
      suppressClick = false;
      if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
      if (!board.contains(e.target) || !board.classList.contains('precise') || e.button !== 0) return;
      const { game, tiles } = read();
      if (tiles[0].disabled) return;
      const first = tiles[0].getBoundingClientRect();
      const last = tiles[tiles.length - 1].getBoundingClientRect();
      const rect = {
        left: first.left,
        top: first.top,
        width: last.right - first.left,
        height: last.bottom - first.top,
      };
      const x = e.clientX,
        y = e.clientY;
      contact = { id: e.pointerId, x, y, n: game.n, rect };
      const i = index(x, y);
      if (i < 0) {
        cancel();
        return;
      }
      suppressClick = true;
      // Pointer capture keeps dragging out of the board a safe cancellation.
      try {
        board.setPointerCapture(e.pointerId);
      } catch {}
      contact.timer = setTimeout(() => show(i), 250);
    });
    addEventListener('pointermove', (e) => {
      if (contact?.id !== e.pointerId) return;
      if (contact.shown === undefined && Math.hypot(e.clientX - contact.x, e.clientY - contact.y) < 7)
        return;
      clearTimeout(contact.timer);
      show(index(e.clientX, e.clientY));
    });
    addEventListener('pointerup', (e) => {
      if (contact?.id !== e.pointerId) return;
      const i = index(e.clientX, e.clientY);
      cancel();
      if (i >= 0) press(i);
    });
    // Touch browsers also synthesize a click after pointerup. A keyboard or
    // assistive-technology activation has detail 0 and needs no suppression.
    board.addEventListener(
      'click',
      (e) => {
        if (suppressClick && e.detail) {
          e.preventDefault();
          e.stopPropagation();
        }
      },
      true,
    );
    board.addEventListener('contextmenu', (e) => {
      if (contact) e.preventDefault();
    });
    for (const change of ['pointercancel', 'blur', 'resize']) addEventListener(change, cancel);
    document.addEventListener('visibilitychange', cancel);
    return cancel;
  };
})(Flip, FlipMath);
