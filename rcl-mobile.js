// Rough Cut Labs · phone experience and "install on your phone".
//  - Registers the service worker (installable app, friendly offline page).
//  - On phones the sidebar is replaced by a bottom bar: My Work, Approvals, a big + for a new
//    task, Team Board and More. "More" opens a sheet with everything else.
//  - "Install app" in the More sheet and in Settings → Appearance: one tap on Android/Chrome,
//    a short how-to on iPhone (Share → Add to Home Screen).
(function () {
  'use strict';
  var PHONE = window.matchMedia('(max-width: 760px)');
  var deferred = null;
  var standalone = function () { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true; };
  var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js').catch(function () {}); });
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; refreshInstall(); });
  window.addEventListener('appinstalled', function () { deferred = null; refreshInstall(); });

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  var ICONS = {
    work: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5l1.6-6h8.8L14 9.5V13H2z"/><path d="M2 9.5h3.5l1 1.5h3l1-1.5H14"/></svg>',
    appr: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="6"/><path d="M5.3 8.2l1.8 1.8 3.6-3.8"/></svg>',
    board: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="3.4" height="11" rx="1"/><rect x="6.3" y="2.5" width="3.4" height="7" rx="1"/><rect x="10.6" y="2.5" width="3.4" height="9" rx="1"/></svg>',
    more: '<svg viewBox="0 0 16 16" fill="currentColor"><circle cx="3.5" cy="8" r="1.4"/><circle cx="8" cy="8" r="1.4"/><circle cx="12.5" cy="8" r="1.4"/></svg>',
    plus: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>',
    install: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="4.5" y="1.8" width="7" height="12.4" rx="1.6"/><path d="M8 5v4.4M6.2 7.8L8 9.6l1.8-1.8"/></svg>',
    out: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5H3.5v11H6M10 5l3 3-3 3M13 8H6.5"/></svg>'
  };
  var TABS = [
    { href: '#/my-work', label: 'My Work', icon: ICONS.work },
    { href: '#/approvals', label: 'Approvals', icon: ICONS.appr },
    { plus: true },
    { href: '#/board', label: 'Board', icon: ICONS.board },
    { more: true, label: 'More', icon: ICONS.more }
  ];
  var bar = null, sheet = null, scrim = null;

  function isActive(href) {
    var onStudio = location.pathname === '/' || location.pathname === '/index.html';
    if (href.charAt(0) === '#') return onStudio && location.hash.indexOf(href) === 0;
    if (href.indexOf('/#') === 0) return onStudio && location.hash.indexOf(href.slice(1)) === 0;
    return location.pathname.replace(/\/$/, '') === href.replace(/\/$/, '');
  }
  function studioHref(h) { return (location.pathname === '/' || location.pathname === '/index.html') ? h : '/' + h; }
  function badge(href) {   // the red count the sidebar shows next to a link
    var a = document.querySelector('.sidebar a.nav-item[href="' + href + '"] .count');
    return a && a.textContent.trim() ? a.textContent.trim() : '';
  }

  function build() {
    if (bar) return;
    bar = el('nav', 'rcl-tabbar'); bar.setAttribute('aria-label', 'Main');
    TABS.forEach(function (t) {
      var n;
      if (t.plus) {
        n = el('button', 'rcl-tab rcl-tab-plus', ICONS.plus); n.type = 'button'; n.setAttribute('aria-label', 'New task');
        n.addEventListener('click', function () {
          var b = document.querySelector('.sidebar .btn.new-task');
          if (b) b.click(); else location.href = '/?new=task';
        });
      } else if (t.more) {
        n = el('button', 'rcl-tab', t.icon + '<span>' + t.label + '</span>'); n.type = 'button'; n.setAttribute('aria-haspopup', 'dialog');
        n.addEventListener('click', openSheet);
        n.dataset.more = '1';
      } else {
        n = el('a', 'rcl-tab', t.icon + '<span>' + t.label + '</span>'); n.href = studioHref(t.href); n.dataset.href = t.href;
      }
      bar.appendChild(n);
    });
    document.body.appendChild(bar);
    scrim = el('div', 'rcl-scrim'); scrim.hidden = true; scrim.addEventListener('click', closeSheet); document.body.appendChild(scrim);
    sheet = el('div', 'rcl-sheet'); sheet.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'More'); document.body.appendChild(sheet);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });
  }

  function paint() {
    if (!bar) return;
    bar.querySelectorAll('.rcl-tab[data-href]').forEach(function (a) {
      var on = isActive(a.dataset.href);
      a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      var c = badge(a.dataset.href), b = a.querySelector('.rcl-badge');
      if (c && !b) { b = el('i', 'rcl-badge'); a.appendChild(b); }
      if (b) { if (c) b.textContent = c; else b.remove(); }
    });
    // "More" is lit when the current page is one of its pages
    var more = bar.querySelector('[data-more]');
    if (more) { var primary = TABS.some(function (t) { return t.href && isActive(t.href); }); more.classList.toggle('on', !primary); }
  }

  function row(icon, label, onClick, href, extra) {
    var r = el(href ? 'a' : 'button', 'rcl-sheet-row', icon + '<span>' + label + '</span>' + (extra || ''));
    if (href) r.href = href; else r.type = 'button';
    r.addEventListener('click', function (e) { if (onClick) { e.preventDefault(); onClick(); } closeSheet(); });
    return r;
  }
  function openSheet() {
    sheet.innerHTML = '';
    var me = document.querySelector('.sidebar .me');
    if (me) {
      var who = el('div', 'rcl-sheet-me');
      var nm = me.querySelector('b'), tt = me.querySelector('.who span');
      who.innerHTML = '<b></b><span></span>'; who.firstChild.textContent = nm ? nm.textContent : ''; who.lastChild.textContent = tt ? tt.textContent : '';
      sheet.appendChild(who);
    }
    var list = el('div', 'rcl-sheet-list');
    var seen = { '#/my-work': 1, '#/approvals': 1, '#/board': 1 };
    document.querySelectorAll('.sidebar a.nav-item[href]').forEach(function (a) {
      var h = a.getAttribute('href');
      if (seen[h] || a.hidden || a.closest('[hidden]')) return;
      seen[h] = 1;
      var svg = a.querySelector('svg, .rcl-px'), icon = svg ? svg.outerHTML : '';
      var cnt = a.querySelector('.count'), extra = cnt && cnt.textContent.trim() ? '<i class="rcl-badge inline">' + cnt.textContent.trim() + '</i>' : '';
      var label = a.textContent.replace(cnt ? cnt.textContent : '', '').trim();
      var rr = row(icon, label, null, h.charAt(0) === '#' ? studioHref(h) : h, extra);
      if (isActive(h)) rr.classList.add('on');
      list.appendChild(rr);
    });
    // Notifications is a button in the studio sidebar
    document.querySelectorAll('.sidebar button.nav-item').forEach(function (b) {
      var label = b.textContent.trim();
      if (!/notification/i.test(label)) return;
      var svg = b.querySelector('svg, .rcl-px'), cnt = b.querySelector('.count');
      list.appendChild(row(svg ? svg.outerHTML : '', 'Notifications', function () { b.click(); }, null, cnt && cnt.textContent.trim() ? '<i class="rcl-badge inline">' + cnt.textContent.trim() + '</i>' : ''));
    });
    if (!standalone()) list.appendChild(row(ICONS.install, 'Install app on your phone', installApp));
    var out = document.querySelector('.sidebar .me button, .sidebar .me [aria-label*="ign out" i]');
    if (out) list.appendChild(row(ICONS.out, 'Sign out', function () { out.click(); }));
    sheet.appendChild(list);
    var x = el('button', 'rcl-sheet-close', 'Close'); x.type = 'button'; x.addEventListener('click', closeSheet); sheet.appendChild(x);
    scrim.hidden = false; sheet.hidden = false;
    requestAnimationFrame(function () { scrim.classList.add('on'); sheet.classList.add('on'); });
    document.body.classList.add('rcl-sheet-open');
  }
  function closeSheet() {
    if (!sheet || sheet.hidden) return;
    scrim.classList.remove('on'); sheet.classList.remove('on'); document.body.classList.remove('rcl-sheet-open');
    setTimeout(function () { scrim.hidden = true; sheet.hidden = true; }, 220);
  }

  // ---------- install ----------
  function toast(msg) {
    var t = el('div', 'rcl-mtoast'); t.textContent = msg; document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('on'); });
    setTimeout(function () { t.classList.remove('on'); setTimeout(function () { t.remove(); }, 250); }, 7000);
  }
  function installApp() {
    if (deferred) { deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; refreshInstall(); }); return; }
    if (isIOS) toast('On iPhone: tap the Share button in Safari, then "Add to Home Screen".');
    else toast('Open the browser menu (⋮) and choose "Install app" or "Add to Home screen".');
  }
  function refreshInstall() {
    document.querySelectorAll('.rcl-install-btn').forEach(function (b) { b.hidden = standalone(); });
    var s = document.querySelector('.rcl-install-section'); if (s) s.hidden = standalone();
  }
  function addInstallSection() {
    var host = document.querySelector('.appearance');
    if (!host || host.querySelector('.rcl-install-section')) return;
    var sec = el('section', 'rcl-install-section', '<h3>Phone shortcut</h3><div class="hint">Add the studio to your phone\'s home screen so it opens like an app.</div>');
    var b = el('button', 'btn rcl-install-btn', 'Install on this device'); b.type = 'button'; b.addEventListener('click', installApp);
    sec.appendChild(b); host.appendChild(sec); refreshInstall();
  }

  // ---------- go ----------
  var queued = false;
  function tick() {
    if (queued) return; queued = true;
    requestAnimationFrame(function () { queued = false; addInstallSection(); if (PHONE.matches && document.querySelector('.sidebar')) { build(); paint(); } });
  }
  function start() {
    document.documentElement.classList.toggle('rcl-standalone', standalone());
    new MutationObserver(tick).observe(document.body, { childList: true, subtree: true, characterData: true });
    window.addEventListener('hashchange', function () { tick(); closeSheet(); });
    if (PHONE.addEventListener) PHONE.addEventListener('change', tick);
    tick();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
