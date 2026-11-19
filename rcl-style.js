// Rough Cut Labs · studio style picker: a scroll wheel of 15 styles in Settings → Appearance.
// The chosen style lives in localStorage ("rcl-style") on this device and is applied as
// <html data-style="..."> by a tiny script at the top of every page (so there is no flash).
// Some styles are always dark or always light (FORCED); leaving one gives the app's own
// Light / Dark / System choice back. This file also keeps other open tabs in step.
(function () {
  'use strict';
  var KEY = 'rcl-style', DEF = 'soft';
  // sw = [page, card, accent] for the little swatch on the wheel
  var STYLES = [
    { key: 'classic', label: 'Classic', note: 'Frosted cards, airy and calm', sw: ['#eef1f4', '#ffffff', '#0b0b0c'] },
    { key: 'soft', label: 'Soft', note: 'Neumorphism: raised and pressed', sw: ['#e7eaef', '#e7eaef', '#0b0b0c'] },
    { key: 'editorial', label: 'Editorial', note: 'Report-like: rules, mono labels', sw: ['#f4f4f0', '#fbfbf8', '#0b0b0c'] },
    { key: 'cinema', label: 'Cinema', note: 'Always dark: amber, film grain', sw: ['#0a0908', '#1a1715', '#f2a93b'] },
    { key: 'paper', label: 'Paper', note: 'Always light: call sheet, serif', sw: ['#f4efe4', '#fbf8f1', '#1c1a17'] },
    { key: 'blueprint', label: 'Blueprint', note: 'Always dark: drafting grid, mono', sw: ['#0c2745', '#10305a', '#e9f2ff'] },
    { key: 'pastel', label: 'Pastel Studio', note: 'Always light: soft colour blocks', sw: ['#f5f1fb', '#ffffff', '#6c5ce7'] },
    { key: 'terminal', label: 'Mono Terminal', note: 'Always dark: black, green, mono', sw: ['#000000', '#050505', '#5dff8a'] },
    { key: 'contrast', label: 'High Contrast', note: 'Always light: bold, larger text', sw: ['#ffffff', '#ffffff', '#0032d6'] },
    { key: 'darkroom', label: 'Darkroom', note: 'Always dark: safe-light red', sw: ['#0e0505', '#180909', '#ff5a3c'] },
    { key: 'slate', label: 'Slate', note: 'Always dark: cool grey, teal', sw: ['#12161b', '#1a2027', '#2dd4bf'] },
    { key: 'neon', label: 'Neon Night', note: 'Always dark: magenta and cyan glow', sw: ['#0c0716', '#150d26', '#ff3df2'] },
    { key: 'sunset', label: 'Sunset Studio', note: 'Always light: warm peach glass', sw: ['#ffd2bc', '#fff3ec', '#e0553b'] },
    { key: 'newsprint', label: 'Newsprint', note: 'Always light: black, white, serif', sw: ['#f3f1ea', '#fbfaf6', '#000000'] },
    { key: 'forest', label: 'Forest', note: 'Always dark: green and brass', sw: ['#0e1a13', '#14241b', '#c9a24a'] },
  ];
  var FORCED = { cinema: 'dark', blueprint: 'dark', terminal: 'dark', darkroom: 'dark', slate: 'dark', neon: 'dark', forest: 'dark',
    paper: 'light', pastel: 'light', contrast: 'light', sunset: 'light', newsprint: 'light' };
  var forcedOn = false;

  function get() { try { var s = localStorage.getItem(KEY); return STYLES.some(function (x) { return x.key === s; }) ? s : DEF; } catch (e) { return DEF; } }
  // The app's own Light / Dark / System choice (Settings → Appearance → Theme).
  function appTheme() {
    var v = 'system';
    try { v = localStorage.getItem('rcl-theme') || 'system'; } catch (e) {}
    var dark = v === 'dark' || (v === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    return dark ? 'dark' : 'light';
  }
  function apply(s) {
    var d = document.documentElement;
    d.dataset.style = s;
    if (FORCED[s]) d.dataset.theme = FORCED[s];
    else if (forcedOn) d.dataset.theme = appTheme();
    forcedOn = !!FORCED[s];
  }
  // A forced style keeps its theme even if the app sets the other one.
  new MutationObserver(function () {
    var d = document.documentElement, f = FORCED[d.dataset.style];
    if (f && d.dataset.theme !== f) d.dataset.theme = f;
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  function set(s) { try { localStorage.setItem(KEY, s); } catch (e) {} apply(s); sync(); }

  // ---------- the wheel ----------
  var ITEM = 62;   // px, keep in step with .rcl-wheel-item in rcl-theme.css
  function item(s) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'rcl-wheel-item'; b.dataset.style = s.key; b.setAttribute('role', 'option');
    var sw = document.createElement('span'); sw.className = 'rcl-wheel-sw'; sw.setAttribute('aria-hidden', 'true');
    sw.style.background = s.sw[0];
    sw.innerHTML = '<i></i><i></i>';
    sw.children[0].style.background = s.sw[1];
    sw.children[1].style.background = s.sw[2];
    b.appendChild(sw);
    var t = document.createElement('span'); t.className = 'rcl-wheel-text';
    var n = document.createElement('b'); n.textContent = s.label; t.appendChild(n);
    var m = document.createElement('small'); m.textContent = s.note; t.appendChild(m);
    b.appendChild(t);
    return b;
  }
  function indexOf(key) { for (var i = 0; i < STYLES.length; i++) if (STYLES[i].key === key) return i; return 0; }
  function sync() {
    var cur = get(), wheel = document.querySelector('.rcl-wheel');
    document.querySelectorAll('.rcl-wheel-item').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.style === cur ? 'true' : 'false'); });
    var label = document.querySelector('.rcl-wheel-current');
    if (label) label.textContent = STYLES[indexOf(cur)].label;
    if (wheel && !wheel.dataset.busy) centre(wheel, indexOf(cur), false);
  }
  function centre(wheel, i, smooth) {
    wheel.scrollTo({ top: i * ITEM, behavior: smooth ? 'smooth' : 'auto' });
  }
  function paint(wheel) {
    var pos = wheel.scrollTop / ITEM;
    var items = wheel.querySelectorAll('.rcl-wheel-item');
    for (var i = 0; i < items.length; i++) {
      var d = i - pos, a = Math.abs(d);
      items[i].style.transform = 'perspective(500px) rotateX(' + (-d * 16) + 'deg) scale(' + Math.max(.72, 1 - a * .13) + ')';
      items[i].style.opacity = String(Math.max(.18, 1 - a * .32));
    }
  }
  function buildWheel() {
    var sec = document.createElement('section');
    sec.className = 'rcl-style-section';
    sec.innerHTML = '<h3>Style</h3><div class="hint">Scroll the wheel to try a style, it applies as it settles. Saved on this device. Some styles are always dark or always light.</div>';
    var box = document.createElement('div'); box.className = 'rcl-wheel-box';
    var wheel = document.createElement('div');
    wheel.className = 'rcl-wheel'; wheel.setAttribute('role', 'listbox'); wheel.setAttribute('aria-label', 'Style'); wheel.tabIndex = 0;
    var pad = document.createElement('div'); pad.className = 'rcl-wheel-pad';
    wheel.appendChild(pad.cloneNode());
    STYLES.forEach(function (s) { wheel.appendChild(item(s)); });
    wheel.appendChild(pad.cloneNode());
    var mark = document.createElement('div'); mark.className = 'rcl-wheel-mark'; mark.setAttribute('aria-hidden', 'true');
    box.appendChild(wheel); box.appendChild(mark);
    var cur = document.createElement('div'); cur.className = 'rcl-wheel-foot';
    cur.innerHTML = 'Current style: <b class="rcl-wheel-current"></b>';
    sec.appendChild(box); sec.appendChild(cur);

    var timer = null, raf = 0;
    wheel.addEventListener('scroll', function () {
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; paint(wheel); });
      wheel.dataset.busy = '1';
      clearTimeout(timer);
      timer = setTimeout(function () {
        delete wheel.dataset.busy;
        var i = Math.max(0, Math.min(STYLES.length - 1, Math.round(wheel.scrollTop / ITEM)));
        if (STYLES[i].key !== get()) set(STYLES[i].key);
      }, 220);
    }, { passive: true });
    wheel.addEventListener('click', function (e) {
      var b = e.target.closest('.rcl-wheel-item'); if (!b) return;
      centre(wheel, indexOf(b.dataset.style), true);
    });
    wheel.addEventListener('keydown', function (e) {
      var i = Math.round(wheel.scrollTop / ITEM);
      if (e.key === 'ArrowDown') { centre(wheel, Math.min(STYLES.length - 1, i + 1), true); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { centre(wheel, Math.max(0, i - 1), true); e.preventDefault(); }
    });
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
    host.insertBefore(buildWheel(), host.firstChild);
    sync();
    var w = host.querySelector('.rcl-wheel');
    if (w) { centre(w, indexOf(get()), false); paint(w); }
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
    b.type = 'button'; b.className = 'btn';
    b.textContent = 'Take the tour';
    b.addEventListener('click', function () {
      var t = document.querySelector('.sidebar [data-tour="help"]');
      if (t) t.click();
    });
    sec.appendChild(b);
    host.appendChild(sec);
  }
  function start() {
    apply(get());
    add(); addTour();
    new MutationObserver(function () { add(); addTour(); }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('storage', function (e) { if (e.key === KEY) { apply(get()); sync(); } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
