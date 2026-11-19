// Rough Cut Labs · studio style picker (Classic, Soft, Editorial).
// The chosen style lives in localStorage ("rcl-style") on this device, next to the light /
// dark setting, and is applied as <html data-style="..."> by a tiny script at the top of
// every page (so there is no flash). This file adds the "Style" choice to Settings →
// Appearance and keeps other open tabs in step.
(function () {
  'use strict';
  var KEY = 'rcl-style', DEF = 'soft';
  var STYLES = [
    { key: 'classic', label: 'Classic', note: 'Frosted cards, airy and calm' },
    { key: 'soft', label: 'Soft', note: 'Neumorphism: raised and pressed' },
    { key: 'editorial', label: 'Editorial', note: 'Report-like: rules, mono labels' },
    { key: 'cinema', label: 'Cinema', note: 'Always dark: amber, film grain' },
    { key: 'paper', label: 'Paper', note: 'Always light: call sheet, serif' },
    { key: 'blueprint', label: 'Blueprint', note: 'Always dark: drafting grid, mono' },
  ];
  function get() { try { var s = localStorage.getItem(KEY); return STYLES.some(function (x) { return x.key === s; }) ? s : DEF; } catch (e) { return DEF; } }
  function apply(s) {
    document.documentElement.dataset.style = s;
    if (FORCED[s]) document.documentElement.dataset.theme = FORCED[s];
  }
  // Cinema and Blueprint are always dark, Paper always light: if the app sets the other theme, put it back.
  var FORCED = { cinema: 'dark', paper: 'light', blueprint: 'dark' };
  new MutationObserver(function () {
    var d = document.documentElement, f = FORCED[d.dataset.style];
    if (f && d.dataset.theme !== f) d.dataset.theme = f;
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  function set(s) {
    var was = document.documentElement.dataset.style;
    try { localStorage.setItem(KEY, s); } catch (e) {}
    apply(s); sync();
    if (FORCED[was] && !FORCED[s]) location.reload();   // let the app restore its own light / dark choice
  }

  function preview(key) {
    var p = document.createElement('span');
    p.className = 'rcl-style-preview rcl-sp-' + key;
    p.setAttribute('aria-hidden', 'true');
    p.innerHTML = '<i class="side"></i><i class="a"></i><i class="b"></i><i class="c"></i>';
    return p;
  }
  function sync() {
    var cur = get();
    document.querySelectorAll('.rcl-style-choice').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.style === cur ? 'true' : 'false'); });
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
    var sec = document.createElement('section');
    sec.className = 'rcl-style-section';
    sec.innerHTML = '<h3>Style</h3><div class="hint">How the whole studio looks. Saved on this device; light or dark still follows Theme below.</div>';
    var row = document.createElement('div');
    row.className = 'choice-row';
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Style');
    STYLES.forEach(function (s) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice rcl-style-choice';
      b.dataset.style = s.key;
      b.appendChild(preview(s.key));
      var t = document.createElement('b'); t.textContent = s.label; b.appendChild(t);
      var n = document.createElement('small'); n.textContent = s.note; b.appendChild(n);
      b.addEventListener('click', function () { set(s.key); });
      row.appendChild(b);
    });
    sec.appendChild(row);
    host.insertBefore(sec, host.firstChild);
    sync();
  }
  // The product tour lives in Settings only; the sidebar link is hidden (rcl-theme.css) and this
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
