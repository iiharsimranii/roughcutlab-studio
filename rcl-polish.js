/* Visual polish helpers: a stable colour dot per client on board cards, and shimmer placeholders
   while the app boots. Pure decoration: nothing here changes data. */
(function () {
  'use strict';
  function hue(name) {
    var h = 7;
    for (var i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return h;
  }
  function tagClients(root) {
    var list = (root || document).querySelectorAll('.card-client:not([data-rcl-hue])');
    for (var i = 0; i < list.length; i++) {
      var n = list[i], name = (n.firstChild && n.firstChild.textContent || '').trim();
      if (!name) continue;
      n.setAttribute('data-rcl-hue', '1');
      n.style.setProperty('--rcl-hue', hue(name.toLowerCase()));
    }
  }
  var ORDER = ['backlog', 'planned', 'in_progress', 'in_review', 'changes_requested', 'ready_to_deliver', 'delivered'];
  function rings() {
    var cards = document.querySelectorAll('.column[data-stage] .card');
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i], st = c.closest('.column').getAttribute('data-stage'), idx = ORDER.indexOf(st);
      if (idx < 0) continue;
      var pct = Math.round(100 * idx / (ORDER.length - 1));
      var r = c.querySelector('.rcl-ring');
      if (!r) {
        var top = c.querySelector('.card-top'); if (!top) continue;
        r = document.createElement('span'); r.className = 'rcl-ring';
        r.setAttribute('role', 'img');
        var menu = top.querySelector('.menu-btn');
        if (menu) top.insertBefore(r, menu); else top.appendChild(r);
      }
      r.style.setProperty('--p', pct);
      r.title = 'Stage ' + (idx + 1) + ' of ' + ORDER.length;
      r.setAttribute('aria-label', r.title);
    }
  }
  var pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; tagClients(); rings(); skeleton(); });
  }

  // Shimmer placeholders inside the boot screen
  function skeleton() {
    var b = document.querySelector('.booting');
    if (!b || b.querySelector('.rcl-sk-board')) return;
    var wrap = document.createElement('div');
    wrap.className = 'rcl-sk-board';
    for (var c = 0; c < 4; c++) {
      var col = document.createElement('div'); col.className = 'rcl-sk-col';
      var h = document.createElement('span'); h.className = 'rcl-sk rcl-sk-head'; col.appendChild(h);
      for (var k = 0; k < 3 - (c % 2); k++) { var cd = document.createElement('span'); cd.className = 'rcl-sk rcl-sk-card'; col.appendChild(cd); }
      wrap.appendChild(col);
    }
    b.appendChild(wrap);
  }

  // "New task" from the other pages arrives as /?new=task: open the New task window once it exists.
  var wantNew = /[?&]new=task\b/.test(location.search);
  function openNew() {
    if (!wantNew) return;
    var b = document.querySelector('.sidebar .btn.new-task');
    if (!b) return;
    wantNew = false;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
    b.click();
  }
  new MutationObserver(openNew).observe(document.documentElement, { childList: true, subtree: true });
  openNew();

  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();
