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
  var pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; tagClients(); skeleton(); });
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

  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  schedule();
})();
