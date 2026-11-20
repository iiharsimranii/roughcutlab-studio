// Rough Cut Labs · studio look: two scroll wheels, Shape and Colour, that combine freely.
//   Shape  = how things are built (soft neumorphism, glass, brutalist, clay, editorial, ...)
//   Colour = the palette (amber, blueprint, lilac, ...); each has a light and a dark version
// Light / Dark / System stays the app's own Appearance setting and works with every combination.
// The choice lives in localStorage ("rcl-shape", "rcl-palette") on this device and is applied as
// <html data-shape data-palette> by a tiny script at the top of every page (no flash).
// Classic, Soft and Editorial with the Mono colour use the original hand-built style sheets;
// every other combination uses rcl-engine.css (<html data-engine>).
(function () {
  'use strict';
  var SHAPES = [
    { key: 'classic', label: 'Classic', note: 'Frosted cards, airy and calm' },
    { key: 'soft', label: 'Soft', note: 'Neumorphism: raised and pressed' },
    { key: 'editorial', label: 'Editorial', note: 'Report-like: rules, mono labels' },
    { key: 'glass', label: 'Glass', note: 'Frosted glass over a colour glow' },
    { key: 'brutalist', label: 'Brutalist', note: 'Thick outlines, hard shadows' },
    { key: 'clay', label: 'Clay', note: 'Puffy, inflated, very rounded' },
    { key: 'cinema', label: 'Cinema', note: 'Film strip holes, timecode' },
    { key: 'paper', label: 'Paper', note: 'Call sheet: serif, dashed rules' },
    { key: 'blueprint', label: 'Blueprint', note: 'Drafting grid, corner ticks' },
    { key: 'terminal', label: 'Terminal', note: 'One mono font, sharp corners' },
    { key: 'newsprint', label: 'Newsprint', note: 'Heavy serif, column rules' },
  ];
  // sw: [page, card, accent] for light and for dark
  var PALETTES = [
    { key: 'mono', label: 'Mono', note: 'Black, white and grey', sw: [['#eceff2', '#ffffff', '#0b0b0c'], ['#0d0d0f', '#1c1d20', '#f5f5f7']] },
    { key: 'amber', label: 'Amber', note: 'Warm record-light amber', sw: [['#f6efe2', '#fffaf0', '#d98a12'], ['#0a0908', '#131110', '#f2a93b']] },
    { key: 'ink', label: 'Ink & Cream', note: 'Ink black on cream stock', sw: [['#f4efe4', '#fbf8f1', '#1c1a17'], ['#171512', '#201d19', '#f1ebdd']] },
    { key: 'blue', label: 'Blueprint Blue', note: 'Chalk on drafting blue', sw: [['#eaf2fb', '#f8fbff', '#0c2745'], ['#0c2745', '#10305a', '#e9f2ff']] },
    { key: 'lilac', label: 'Lilac', note: 'Soft violet pastel', sw: [['#f5f1fb', '#ffffff', '#6c5ce7'], ['#16121f', '#201a2e', '#9d8cff']] },
    { key: 'green', label: 'Terminal Green', note: 'Phosphor green on black', sw: [['#f2f8f2', '#fbfffb', '#0e8a3a'], ['#000000', '#050505', '#5dff8a']] },
    { key: 'teal', label: 'Slate Teal', note: 'Cool grey with teal', sw: [['#eef3f6', '#ffffff', '#0d9488'], ['#12161b', '#1a2027', '#2dd4bf']] },
    { key: 'red', label: 'Darkroom Red', note: 'Safe-light red', sw: [['#fbf1ee', '#fff8f6', '#d6391a'], ['#0e0505', '#180909', '#ff5a3c']] },
    { key: 'magenta', label: 'Neon Magenta', note: 'Magenta and cyan glow', sw: [['#fbf2ff', '#ffffff', '#c21fb8'], ['#0c0716', '#150d26', '#ff3df2']] },
    { key: 'coral', label: 'Sunset Coral', note: 'Warm peach and coral', sw: [['#ffe6d6', '#fff6ef', '#e0553b'], ['#1f1210', '#2b1915', '#ff7a59']] },
    { key: 'forest', label: 'Forest Brass', note: 'Deep green and brass', sw: [['#eef3e8', '#fbfdf7', '#8a6a14'], ['#0e1a13', '#14241b', '#c9a24a']] },
    { key: 'contrast', label: 'High Contrast', note: 'Black and white, bold blue', sw: [['#ffffff', '#ffffff', '#0032d6'], ['#000000', '#000000', '#66a3ff']] },
  ];
  // ready-made combinations (the 15 earlier one-piece styles)
  var PRESETS = [
    ['Classic', 'classic', 'mono'], ['Soft', 'soft', 'mono'], ['Editorial', 'editorial', 'mono'], ['Cinema', 'cinema', 'amber'],
    ['Paper', 'paper', 'ink'], ['Blueprint', 'blueprint', 'blue'], ['Pastel Studio', 'clay', 'lilac'], ['Mono Terminal', 'terminal', 'green'],
    ['High Contrast', 'brutalist', 'contrast'], ['Darkroom', 'classic', 'red'], ['Slate', 'classic', 'teal'], ['Neon Night', 'glass', 'magenta'],
    ['Sunset Studio', 'glass', 'coral'], ['Newsprint', 'newsprint', 'mono'], ['Forest', 'classic', 'forest'],
  ];
  var OLD = { classic: ['classic', 'mono'], soft: ['soft', 'mono'], editorial: ['editorial', 'mono'], cinema: ['cinema', 'amber'], paper: ['paper', 'ink'],
    blueprint: ['blueprint', 'blue'], pastel: ['clay', 'lilac'], terminal: ['terminal', 'green'], contrast: ['brutalist', 'contrast'], darkroom: ['classic', 'red'],
    slate: ['classic', 'teal'], neon: ['glass', 'magenta'], sunset: ['glass', 'coral'], newsprint: ['newsprint', 'mono'], forest: ['classic', 'forest'] };

  function ls(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function has(list, key) { return list.some(function (x) { return x.key === key; }); }
  function load() {
    var s = ls('rcl-shape'), p = ls('rcl-palette'), o = ls('rcl-style');
    if ((!s || !p) && o && OLD[o]) { s = OLD[o][0]; p = OLD[o][1]; }
    return { shape: has(SHAPES, s) ? s : 'soft', palette: has(PALETTES, p) ? p : 'mono' };
  }
  var cur = load();
  function apply() {
    var d = document.documentElement;
    d.dataset.shape = cur.shape; d.dataset.palette = cur.palette;
    if (cur.palette === 'mono' && (cur.shape === 'classic' || cur.shape === 'soft' || cur.shape === 'editorial')) { d.dataset.style = cur.shape; d.removeAttribute('data-engine'); }
    else { d.dataset.style = 'engine'; d.dataset.engine = '1'; }
  }
  function save() { try { localStorage.setItem('rcl-shape', cur.shape); localStorage.setItem('rcl-palette', cur.palette); } catch (e) {} }
  function setLook(shape, palette) {
    if (shape) cur.shape = shape;
    if (palette) cur.palette = palette;
    save(); apply(); sync(); saveToAccount();
  }
  // ---------- the look belongs to the account (email), not the device ----------
  var me = null, saveTimer = 0, savedTheme = null;
  function theme() { var v = ls('rcl-theme'); return v === 'light' || v === 'dark' ? v : 'system'; }
  function applyTheme(v) {
    try { localStorage.setItem('rcl-theme', v); } catch (e) {}
    var dark = v === 'dark' || (v === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }
  function api(path, method, body) {
    return fetch('/api' + path, { method: method || 'GET', credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); });
  }
  function saveToAccount() {
    if (!me || document.querySelector('.rcl-welcome')) return;   // while the welcome picker is open, nothing is saved until they confirm
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { savedTheme = theme(); api('/me/look', 'POST', { shape: cur.shape, palette: cur.palette, theme: savedTheme }).catch(function () {}); }, 400);
  }
  function loadAccountLook() {
    api('/auth/me').then(function (r) {
      me = r.user; var l = me.look;
      if (l && l.charAt(0) === '{') {
        try {
          var o = JSON.parse(l);
          if (has(SHAPES, o.shape) && has(PALETTES, o.palette) && (o.shape !== cur.shape || o.palette !== cur.palette)) { cur = { shape: o.shape, palette: o.palette }; save(); apply(); sync(); }
          if (o.theme === 'light' || o.theme === 'dark' || o.theme === 'system') { savedTheme = o.theme; if (o.theme !== theme()) applyTheme(o.theme); }
        } catch (e) {}
      } else if (l === null || l === undefined) welcome();
    }).catch(function () {});
  }
  // First time someone signs in: a full-screen picker. The look applies live as they choose.
  function welcome() {
    if (document.querySelector('.rcl-welcome')) return;
    var first = (me.name || '').split(/\s+/)[0] || 'there';
    var ov = document.createElement('div'); ov.className = 'rcl-welcome'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Choose your look');
    var box = document.createElement('div'); box.className = 'rcl-welcome-box';
    box.innerHTML = '<div class="rcl-welcome-eyebrow">Welcome to Rough Cut Labs</div><h2>Hi ' + first.replace(/[<>&]/g, '') + ', pick your look</h2>' +
      '<p>This is your workspace. Scroll the wheels, or tap a ready-made look, and it changes right behind this panel. It is saved to your account, so it stays the same on every phone and computer you sign in on. You can change it any time in Settings.</p>';
    var picker = buildPicker(); picker.querySelector('h3').remove(); var hint = picker.querySelector('.hint'); if (hint) hint.remove();
    var mode = document.createElement('div'); mode.className = 'rcl-welcome-mode';
    mode.innerHTML = '<h3>Light or dark</h3>';
    var seg = document.createElement('div'); seg.className = 'rcl-welcome-seg';
    [['light', 'Light'], ['dark', 'Dark'], ['system', 'Match my device']].forEach(function (m) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = m[1]; b.dataset.mode = m[0];
      b.addEventListener('click', function () { applyTheme(m[0]); mark(); saveToAccount(); });
      seg.appendChild(b);
    });
    function mark() { seg.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.mode === theme() ? 'true' : 'false'); }); }
    mark(); mode.appendChild(seg); box.appendChild(mode);
    box.appendChild(picker);
    var note = document.createElement('p'); note.className = 'rcl-welcome-note'; note.textContent = 'You can change the look and light or dark mode any time in Settings → Appearance.'; box.appendChild(note);
    var go = document.createElement('button'); go.type = 'button'; go.className = 'rcl-welcome-go'; go.textContent = 'Use this look';
    go.addEventListener('click', function () {
      go.disabled = true; go.textContent = 'Saving…';
      savedTheme = theme(); api('/me/look', 'POST', { shape: cur.shape, palette: cur.palette, theme: savedTheme }).then(function () { me.look = '{}'; ov.remove(); shield.remove(); document.body.classList.remove('rcl-welcome-open'); })
        .catch(function () { go.disabled = false; go.textContent = 'Use this look'; });
    });
    var bar = document.createElement('div'); bar.className = 'rcl-welcome-bar'; bar.appendChild(go);
    ov.appendChild(box); ov.appendChild(bar);
    var shield = document.createElement('div'); shield.className = 'rcl-welcome-shield'; ov._shield = shield; document.body.appendChild(shield);
    document.body.appendChild(ov); document.body.classList.add('rcl-welcome-open');
    sync(); ov.querySelectorAll('.rcl-wheel').forEach(function (w) { paint(w); });
    // the wheels must be laid out before they can be centred on the current choice
    requestAnimationFrame(function () { ov.querySelectorAll('.rcl-wheel').forEach(function (w) { paint(w); }); sync(); });
  }
  function isDark() { return document.documentElement.dataset.theme === 'dark'; }

  // ---------- wheels ----------
  var ITEM = 62;   // px, keep in step with .rcl-wheel-item in rcl-theme.css
  function indexOf(list, key) { for (var i = 0; i < list.length; i++) if (list[i].key === key) return i; return 0; }
  function shapeSw(s) {
    var e = document.createElement('span'); e.className = 'rcl-shp rcl-shp-' + s.key; e.setAttribute('aria-hidden', 'true');
    e.innerHTML = '<i></i><b></b>';
    return e;
  }
  function paletteSw(p) {
    var e = document.createElement('span'); e.className = 'rcl-wheel-sw'; e.setAttribute('aria-hidden', 'true'); e.innerHTML = '<i></i><i></i>';
    e.dataset.pal = p.key;
    return e;
  }
  function paintSw() {
    var m = isDark() ? 1 : 0;
    document.querySelectorAll('.rcl-wheel-sw').forEach(function (e) {
      var p = PALETTES[indexOf(PALETTES, e.dataset.pal)].sw[m];
      e.style.background = p[0]; e.children[0].style.background = p[1]; e.children[1].style.background = p[2];
    });
  }
  function buildItem(list, kind, s) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'rcl-wheel-item'; b.dataset.key = s.key; b.setAttribute('role', 'option');
    b.appendChild(kind === 'shape' ? shapeSw(s) : paletteSw(s));
    var t = document.createElement('span'); t.className = 'rcl-wheel-text';
    var n = document.createElement('b'); n.textContent = s.label; t.appendChild(n);
    var m = document.createElement('small'); m.textContent = s.note; t.appendChild(m);
    b.appendChild(t);
    return b;
  }
  function centre(wheel, i, smooth) { wheel.scrollTo({ top: i * ITEM, behavior: smooth ? 'smooth' : 'auto' }); }
  function paint(wheel) {
    var pos = wheel.scrollTop / ITEM, items = wheel.querySelectorAll('.rcl-wheel-item');
    for (var i = 0; i < items.length; i++) {
      var d = i - pos, a = Math.abs(d);
      items[i].style.transform = 'perspective(500px) rotateX(' + (-d * 16) + 'deg) scale(' + Math.max(.72, 1 - a * .13) + ')';
      items[i].style.opacity = String(Math.max(.18, 1 - a * .32));
    }
  }
  function buildWheel(title, hint, list, kind, getKey, onPick) {
    var col = document.createElement('div'); col.className = 'rcl-wheel-col';
    col.innerHTML = '<h4></h4><div class="hint"></div>';
    col.children[0].textContent = title; col.children[1].textContent = hint;
    var box = document.createElement('div'); box.className = 'rcl-wheel-box';
    var wheel = document.createElement('div');
    wheel.className = 'rcl-wheel'; wheel.dataset.kind = kind; wheel.setAttribute('role', 'listbox'); wheel.setAttribute('aria-label', title); wheel.tabIndex = 0;
    var pad = document.createElement('div'); pad.className = 'rcl-wheel-pad';
    wheel.appendChild(pad.cloneNode());
    list.forEach(function (s) { wheel.appendChild(buildItem(list, kind, s)); });
    wheel.appendChild(pad.cloneNode());
    var mark = document.createElement('div'); mark.className = 'rcl-wheel-mark'; mark.setAttribute('aria-hidden', 'true');
    box.appendChild(wheel); box.appendChild(mark); col.appendChild(box);
    var foot = document.createElement('div'); foot.className = 'rcl-wheel-foot'; foot.innerHTML = 'Now: <b></b>'; col.appendChild(foot);
    var timer = null, raf = 0;
    wheel.addEventListener('scroll', function () {
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; paint(wheel); });
      wheel.dataset.busy = '1';
      clearTimeout(timer);
      timer = setTimeout(function () {
        delete wheel.dataset.busy;
        var i = Math.max(0, Math.min(list.length - 1, Math.round(wheel.scrollTop / ITEM)));
        if (list[i].key !== getKey()) onPick(list[i].key);
      }, 220);
    }, { passive: true });
    wheel.addEventListener('click', function (e) { var b = e.target.closest('.rcl-wheel-item'); if (b) centre(wheel, indexOf(list, b.dataset.key), true); });
    wheel.addEventListener('keydown', function (e) {
      var i = Math.round(wheel.scrollTop / ITEM);
      if (e.key === 'ArrowDown') { centre(wheel, Math.min(list.length - 1, i + 1), true); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { centre(wheel, Math.max(0, i - 1), true); e.preventDefault(); }
    });
    return col;
  }

  function sync() {
    document.querySelectorAll('.rcl-wheel').forEach(function (w) {
      var list = w.dataset.kind === 'shape' ? SHAPES : PALETTES, key = w.dataset.kind === 'shape' ? cur.shape : cur.palette;
      w.querySelectorAll('.rcl-wheel-item').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.key === key ? 'true' : 'false'); });
      var foot = w.closest('.rcl-wheel-col').querySelector('.rcl-wheel-foot b'); if (foot) foot.textContent = list[indexOf(list, key)].label;
      if (!w.dataset.busy) centre(w, indexOf(list, key), false);
    });
    document.querySelectorAll('.rcl-preset').forEach(function (b) {
      b.setAttribute('aria-pressed', b.dataset.shape === cur.shape && b.dataset.palette === cur.palette ? 'true' : 'false');
    });
    paintSw();
  }

  function buildPicker() {
    var sec = document.createElement('section');
    sec.className = 'rcl-style-section';
    sec.innerHTML = '<h3>Look</h3><div class="hint">Mix a Shape with a Colour. Scroll a wheel to try it; it applies as it settles. Light or dark follows Theme below. Saved on this device.</div>';
    var row = document.createElement('div'); row.className = 'rcl-wheel-row';
    row.appendChild(buildWheel('Shape', 'How everything is built', SHAPES, 'shape', function () { return cur.shape; }, function (k) { setLook(k, null); }));
    row.appendChild(buildWheel('Colour', 'Palette, with a light and a dark version', PALETTES, 'palette', function () { return cur.palette; }, function (k) { setLook(null, k); }));
    sec.appendChild(row);
    var pr = document.createElement('div'); pr.className = 'rcl-presets';
    pr.innerHTML = '<div class="hint">Ready-made combinations</div>';
    var chips = document.createElement('div'); chips.className = 'rcl-preset-row';
    PRESETS.forEach(function (p) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'rcl-preset'; b.textContent = p[0];
      b.dataset.shape = p[1]; b.dataset.palette = p[2];
      b.addEventListener('click', function () { setLook(p[1], p[2]); });
      chips.appendChild(b);
    });
    pr.appendChild(chips); sec.appendChild(pr);
    return sec;
  }

  function relabel(host) {
    // "Inter" under Text style now means "the style's own font".
    var sample = host.querySelector('[data-font-sample="inter"]');
    var btn = sample && sample.closest('.choice');
    if (!btn || btn.dataset.rclRelabelled) return;
    btn.dataset.rclRelabelled = '1';
    var b = btn.querySelector('b'), small = btn.querySelector('small');
    if (b) b.textContent = 'Default';
    if (small) small.textContent = "The style's own font";
    sample.removeAttribute('data-font-sample');
    sample.style.fontFamily = 'var(--font-ui)';
  }
  function add() {
    var host = document.querySelector('.appearance');
    if (host) relabel(host);
    if (!host || host.querySelector('.rcl-style-section')) return;
    host.insertBefore(buildPicker(), host.firstChild);
    sync();
    host.querySelectorAll('.rcl-wheel').forEach(function (w) { paint(w); });
  }
  // The product tour lives in Settings only; the sidebar link is hidden (rcl-polish.css) and this
  // button presses it.
  function addTour() {
    var host = document.querySelector('.appearance');
    if (!host || host.querySelector('.rcl-tour-section')) return;
    var sec = document.createElement('section');
    sec.className = 'rcl-tour-section';
    sec.innerHTML = '<h3>Product tour</h3><div class="hint">A short walk through where everything is.</div>';
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'btn'; b.textContent = 'Take the tour';
    b.addEventListener('click', function () { var t = document.querySelector('.sidebar [data-tour="help"]'); if (t) t.click(); });
    sec.appendChild(b);
    host.appendChild(sec);
  }
  function start() {
    apply();
    add(); addTour();
    new MutationObserver(function () { add(); addTour(); }).observe(document.body, { childList: true, subtree: true });
    // keep the wheel swatches in step with Light / Dark
    new MutationObserver(paintSw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    loadAccountLook();
    // Light / dark is changed in Settings by the studio itself; tell the account when it differs
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden' && me && me.look && savedTheme !== null && theme() !== savedTheme) saveToAccount(); });
    window.addEventListener('storage', function (e) { if (e.key === 'rcl-shape' || e.key === 'rcl-palette') { cur = load(); apply(); sync(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
