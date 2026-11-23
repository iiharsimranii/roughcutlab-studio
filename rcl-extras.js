// Rough Cut Labs extras: a show/hide eye button on every password field.
// The buttons live in their own layer on <body> and never touch the app's own markup,
// so they can't interfere with the app.
(function () {
  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.8 17.8 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.9 9.9 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  var pairs = [];

  function setState(input, btn, show) {
    input.type = show ? 'text' : 'password';
    btn.innerHTML = show ? EYE_OFF : EYE;
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.title = show ? 'Hide password' : 'Show password';
  }

  function attach(input) {
    input.setAttribute('data-rcl-pw', '');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rcl-eye';
    btn.tabIndex = -1;
    setState(input, btn, false);
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function () {
      setState(input, btn, input.type === 'password');
      input.focus();
    });
    document.body.appendChild(btn);
    pairs.push({ input: input, btn: btn });
  }

  function scan() {
    var found = document.querySelectorAll('input[type=password]:not([data-rcl-pw])');
    for (var i = 0; i < found.length; i++) attach(found[i]);
    pairs = pairs.filter(function (p) {
      if (document.contains(p.input)) return true;
      p.btn.remove();
      return false;
    });
  }

  function place() {
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i], r = p.input.getBoundingClientRect();
      var visible = r.width > 0 && r.height > 0 && getComputedStyle(p.input).visibility !== 'hidden';
      p.btn.style.display = visible ? 'grid' : 'none';
      if (!visible) continue;
      // Fade in and out together with the field (pages animate in).
      var o = 1;
      for (var el = p.input; el && el !== document.body; el = el.parentElement) o *= parseFloat(getComputedStyle(el).opacity) || 0;
      p.btn.style.opacity = String(o);
      p.btn.style.left = (r.right - 38) + 'px';
      p.btn.style.top = (r.top + r.height / 2 - 16) + 'px';
      // Keep the button inside the same stacking layer as a modal on top of it.
      var layer = p.input.closest('.modal-wrap, .panel, .tour-card');
      p.btn.style.zIndex = layer ? '2147483000' : '1000';
    }
    requestAnimationFrame(place);
  }

  function start() {
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
    scan();
    requestAnimationFrame(place);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// Rough Cut Labs extras: "Notes" and "Messages" links in the studio sidebar (under Saved), and
// an unread badge on Messages on every page. They are plain links to the separate /notes and
// /messages pages, so the studio app itself is not changed.
(function () {
  var NOTES = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 1.8h5.5L13 5.3v8.9H4z"/><path d="M9.3 1.8v3.6H13M6.2 8.3h4.6M6.2 10.8h3.2"/></svg>';
  var MSGS = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z"/></svg>';
  var IMPORT = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v8M4.8 7L8 10.2 11.2 7M2.5 12.5h11"/></svg>';
  var OVERVIEW = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 14V9M6 14V5M10 14V8M14 14V2"/></svg>';
  var TEAM = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="5.5" r="2.3"/><path d="M1.8 13.5c.4-2.5 2.2-3.8 4.2-3.8s3.8 1.3 4.2 3.8M10.8 3.6a2.2 2.2 0 010 4M12 9.9c1.3.5 2.1 1.6 2.3 3.4"/></svg>';
  var ASSETS = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/></svg>';
  var ASSIGN = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="5" r="2.2"/><path d="M1.8 13c.3-2.2 1.8-3.4 3.7-3.4 1.2 0 2.2.4 2.8 1.2M11.5 6v6M8.5 9h6"/></svg>';
  var BULK = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M7 7v3.8M9 7v3.8"/></svg>';
  var unread = 0, canImport = false, canOversee = false, canAssign = false, canBulk = false;

  function link(cls, href, icon, label) {
    var a = document.createElement('a');
    a.className = 'nav-item ' + cls;
    a.href = href;
    a.innerHTML = icon + ' ' + label;
    return a;
  }

  function add() {
    var appr = document.querySelector('.sidebar a.nav-item[href="#/approvals"]');
    if (appr && canOversee && !appr.parentNode.querySelector('.rcl-overview-link')) appr.insertAdjacentElement('afterend', link('rcl-overview-link', '/overview', OVERVIEW, 'Overview'));
    var ov = document.querySelector('.sidebar .rcl-overview-link');
    if (ov && canOversee && !ov.parentNode.querySelector('.rcl-team-link')) ov.insertAdjacentElement('afterend', link('rcl-team-link', '/team', TEAM, 'Team performance'));
    // Assign work: for people who can create and assign tasks, under Team performance / Overview / Approvals
    if (canAssign && !document.querySelector('.sidebar .rcl-assign-link')) {
      var anchor = document.querySelector('.sidebar .rcl-team-link') || document.querySelector('.sidebar .rcl-overview-link') || appr;
      if (anchor) anchor.insertAdjacentElement('afterend', link('rcl-assign-link', '/assign', ASSIGN, 'Assign work'));
    }
    if (canBulk && !document.querySelector('.sidebar .rcl-bulk-link')) {
      var anc = document.querySelector('.sidebar .rcl-assign-link') || document.querySelector('.sidebar .rcl-team-link') || document.querySelector('.sidebar .rcl-overview-link') || appr;
      if (anc) anc.insertAdjacentElement('afterend', link('rcl-bulk-link', '/bulk', BULK, 'Bulk actions'));
    }
    var saved = document.querySelector('.sidebar a.nav-item[href="#/saved"]');
    if (saved && !saved.parentNode.querySelector('.rcl-notes-link')) {
      var notes = link('rcl-notes-link', '/notes', NOTES, 'Notes');
      saved.insertAdjacentElement('afterend', notes);
      if (canImport) notes.insertAdjacentElement('afterend', link('rcl-import-link', '/import', IMPORT, 'Import'));
    } else if (saved && canImport && !saved.parentNode.querySelector('.rcl-import-link')) {
      var n = saved.parentNode.querySelector('.rcl-notes-link');
      if (n) n.insertAdjacentElement('afterend', link('rcl-import-link', '/import', IMPORT, 'Import'));
    }
    // Assets: right under Saved, above Notes
    if (saved && !saved.parentNode.querySelector('.rcl-assets-link')) saved.insertAdjacentElement('afterend', link('rcl-assets-link', '/library', ASSETS, 'Assets'));
  }

  // Who may see Overview / Team performance / Import. Read once the sidebar exists, so a person who
  // has just signed in or set up (no page reload) still gets the links; retried if signed out.
  var permsState = 0;   // 0 not asked, 1 asking, 2 known
  function loadPerms() {
    if (permsState) return;
    permsState = 1;
    fetch('/api/auth/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.user) { permsState = 0; return; }
      permsState = 2;
      var perms = j.user.permissions || [];
      if (perms.indexOf('work.oversee') !== -1 || perms.indexOf('users.manage') !== -1) { canOversee = true; document.querySelectorAll('.rcl-overview-link[hidden], .rcl-team-link[hidden]').forEach(function (a) { a.hidden = false; }); }
      if (perms.indexOf('tasks.assign') !== -1) { canAssign = true; document.querySelectorAll('.rcl-assign-link[hidden]').forEach(function (a) { a.hidden = false; }); }
      if (perms.indexOf('tasks.bulk') !== -1) { canBulk = true; document.querySelectorAll('.rcl-bulk-link[hidden]').forEach(function (a) { a.hidden = false; }); }
      if (perms.indexOf('tasks.create') !== -1) { canImport = true; document.querySelectorAll('.rcl-import-link[hidden]').forEach(function (a) { a.hidden = false; }); }
      add();
    }).catch(function () { permsState = 0; });
  }
  var addBase = add;
  add = function () { addBase(); if (document.querySelector('.sidebar')) loadPerms(); };
  function start() {
    var onStudio = location.pathname === '/' || location.pathname === '/index.html';
    if (onStudio) new MutationObserver(function () { add(); }).observe(document.body, { childList: true, subtree: true });
    add();
    loadPerms();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// Rough Cut Labs extras: a "Message" button in the task panel (next to Save). It opens a small
// chooser: the task's own chat, Everyone, a recent chat, or anyone in the studio. Picking one
// opens Messages with the task number already typed, so the task shows as a card.
(function () {
  var onStudio = location.pathname === '/' || location.pathname === '/index.html';
  if (!onStudio) return;
  var ICON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z"/></svg>';
  var pop = null;

  function taskIdOf(head) {
    var key = head.querySelector('.key');
    var m = key && /(\d+)/.exec(key.textContent);
    return m ? parseInt(m[1], 10) : null;
  }

  function add() {
    document.querySelectorAll('.panel .panel-head').forEach(function (head) {
      var id = taskIdOf(head);
      var btn = head.querySelector('.rcl-task-msg');
      if (!id) { if (btn) btn.remove(); return; }
      if (btn) { btn.dataset.task = id; return; }
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn sm rcl-task-msg';
      btn.dataset.task = id;
      btn.title = 'Talk about this task in Messages';
      btn.innerHTML = ICON + '<span>Message</span>';
      btn.addEventListener('click', function (e) { e.stopPropagation(); toggle(btn); });
      var spacer = Array.prototype.find.call(head.children, function (c) { return c.tagName === 'SPAN' && c.style.flex && c.style.flex.indexOf('1') === 0; });
      if (spacer) spacer.insertAdjacentElement('afterend', btn); else head.appendChild(btn);
    });
    if (pop && !document.body.contains(pop.anchor)) close();
  }

  function close() { if (pop) { pop.el.remove(); pop = null; } }

  function api(path, method) {
    return fetch('/api' + path, { method: method || 'GET', credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; }); });
  }

  function initials(name) { return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join(''); }

  function row(icon, title, sub, href) {
    var a = document.createElement('a');
    a.className = 'rcl-share-row';
    a.href = href;
    var i = document.createElement('span');
    i.className = 'rcl-share-icon';
    if (icon.html) i.innerHTML = icon.html; else { i.textContent = icon.text; i.style.background = icon.color || '#8e8e93'; i.classList.add('person'); }
    a.appendChild(i);
    var mid = document.createElement('span');
    mid.className = 'rcl-share-mid';
    var b = document.createElement('b'); b.textContent = title; mid.appendChild(b);
    if (sub) { var s = document.createElement('span'); s.textContent = sub; mid.appendChild(s); }
    a.appendChild(mid);
    return a;
  }

  function toggle(btn) {
    if (pop && pop.anchor === btn) { close(); return; }
    close();
    var id = parseInt(btn.dataset.task, 10);
    var el = document.createElement('div');
    el.className = 'rcl-share-pop';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', 'Send this task to a chat');
    el.innerHTML = '<div class="rcl-share-head">Send RCL-' + id + ' to…</div>' +
      '<input class="rcl-share-search" placeholder="Search chats and people" aria-label="Search chats and people">' +
      '<div class="rcl-share-list"><div class="rcl-share-empty">Loading…</div></div>';
    document.body.appendChild(el);
    pop = { el: el, anchor: btn };
    place();
    el.addEventListener('click', function (e) { e.stopPropagation(); });
    var search = el.querySelector('.rcl-share-search');
    search.focus();
    var draft = encodeURIComponent('RCL-' + id);
    var BOARD = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="3.4" height="11" rx="1"/><rect x="6.3" y="2.5" width="3.4" height="7" rx="1"/><rect x="10.6" y="2.5" width="3.4" height="9" rx="1"/></svg>';
    Promise.all([api('/messages/conversations'), api('/people'), api('/auth/me')]).then(function (r) {
      var convs = r[0], me = r[2].user;
      var people = r[1].filter(function (p) { return p.id !== me.id && p.status === 'active'; });
      function render() {
        var q = search.value.trim().toLowerCase();
        var list = el.querySelector('.rcl-share-list');
        list.innerHTML = '';
        var match = function (t) { return !q || t.toLowerCase().indexOf(q) !== -1; };
        var section = function (label) { var h = document.createElement('div'); h.className = 'rcl-share-section'; h.textContent = label; list.appendChild(h); };
        if (match('task chat this task')) {
          var own = convs.find(function (c) { return c.task_id === id; });
          list.appendChild(row({ html: BOARD }, 'Task chat', own ? 'Open the chat for this task' : 'Start a chat with everyone working on this task', '/messages#task=' + id));
        }
        var chats = convs.filter(function (c) { return c.task_id !== id && match(c.name); });
        if (chats.length) {
          section('Chats');
          chats.slice(0, 8).forEach(function (c) {
            var icon = c.kind === 'team' ? { html: '<img src="/rcl-icon.png" alt="">' }
              : c.task_id ? { html: BOARD }
              : c.kind === 'group' ? { text: String(c.member_count), color: '#636366' }
              : (function () { var o = c.members.find(function (p) { return p.id !== me.id; }) || {}; return { text: initials(o.name), color: o.color }; })();
            list.appendChild(row(icon, c.name, c.kind === 'team' ? 'Everyone in the studio' : c.kind === 'group' ? c.member_count + ' people' : 'Private chat', '/messages#c=' + c.id + '&draft=' + draft));
          });
        }
        var ppl = people.filter(function (p) { return match(p.name + ' ' + (p.title || '')); });
        if (ppl.length) {
          section('People');
          ppl.forEach(function (p) { list.appendChild(row({ text: initials(p.name), color: p.color }, p.name, p.title || '', '/messages#to=' + p.id + '&draft=' + draft)); });
        }
        if (!list.children.length) { var e = document.createElement('div'); e.className = 'rcl-share-empty'; e.textContent = 'Nothing matches.'; list.appendChild(e); }
      }
      search.oninput = render;
      search.onkeydown = function (e) {
        if (e.key === 'Enter') { var first = el.querySelector('.rcl-share-row'); if (first) first.click(); }
      };
      render();
    }).catch(function (e) { el.querySelector('.rcl-share-list').innerHTML = '<div class="rcl-share-empty"></div>'; el.querySelector('.rcl-share-empty').textContent = e.message; });
  }

  function place() {
    if (!pop) return;
    var r = pop.anchor.getBoundingClientRect();
    var w = Math.min(340, window.innerWidth - 24);
    pop.el.style.width = w + 'px';
    pop.el.style.top = (r.bottom + 6) + 'px';
    pop.el.style.left = Math.max(12, Math.min(r.right - w, window.innerWidth - w - 12)) + 'px';
  }

  function start() {
    new MutationObserver(add).observe(document.body, { childList: true, subtree: true });
    add();
    document.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pop) { e.stopPropagation(); close(); } }, true);
    window.addEventListener('resize', place);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// Rough Cut Labs extras: pop-up notifications on the computer (macOS Notification Center,
// Windows notifications). Everything the studio already notifies about (assigned to you,
// waiting for your approval, approved, changes requested, comments, blocked/unblocked,
// delivered, sign-up requests) also pops up while the studio is open in a tab.
(function () {
  if (!('Notification' in window)) return;
  var POLL_MS = 15000;
  var ASK_KEY = 'rcl-notif-ask-later';
  var SHOWN_KEY = 'rcl-notif-shown';
  var baseline = null;   // newest notification id when this tab started
  var bar = null;

  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  function api(path) {
    return fetch('/api' + path, { credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } })
      .then(function (r) { if (!r.ok) throw r.status; return r.json(); });
  }

  function show(n) {
    var shown = parseInt(store(SHOWN_KEY) || '0', 10);
    if (n.id <= shown) return;          // another tab already showed it
    store(SHOWN_KEY, String(n.id));
    var note = new Notification('Rough Cut Labs', {
      body: n.message,
      icon: '/rcl-icon.png',
      tag: 'rcl-' + n.id,               // the same notification never appears twice
    });
    note.onclick = function () {
      window.focus();
      if (n.task_id) location.href = '/#/board?task=' + n.task_id;
      else if (/ (sent you a message|mentioned you)/.test(n.message)) { if (window.rclChat) window.rclChat.open(); else location.href = '/messages'; }
      else location.href = '/#/my-work';
      note.close();
    };
  }

  function poll() {
    api('/changes').then(function (c) {
      var latest = c.notification || 0;
      askIfNeeded();
      if (baseline === null) { baseline = latest; return; }
      if (latest <= baseline) return;
      var since = baseline;
      baseline = latest;
      if (Notification.permission !== 'granted') return;
      // While you are looking at the studio, the bell in the sidebar is enough.
      if (document.visibilityState === 'visible' && document.hasFocus()) return;
      api('/notifications').then(function (list) {
        list.filter(function (n) { return n.id > since && !n.read; })
          .sort(function (a, b) { return a.id - b.id; })
          .slice(-5)
          .forEach(show);
      });
    }).catch(function (status) {
      if (status === 401) { baseline = null; hideBar(); }   // signed out
    });
  }

  function hideBar() { if (bar) { bar.remove(); bar = null; } }

  function askIfNeeded() {
    if (Notification.permission !== 'default' || bar) return;
    var later = parseInt(store(ASK_KEY) || '0', 10);
    if (Date.now() < later) return;
    bar = document.createElement('div');
    bar.className = 'rcl-notif-ask';
    bar.setAttribute('role', 'dialog');
    bar.setAttribute('aria-label', 'Turn on notifications');
    bar.innerHTML =
      '<img src="/rcl-icon.png" alt="">' +
      '<div class="rcl-notif-text"><b>Get notified on this device</b>' +
      '<span>A pop-up when someone assigns you work, approves it, asks for changes or comments.</span></div>' +
      '<div class="rcl-notif-actions"><button type="button" class="rcl-later">Not now</button>' +
      '<button type="button" class="rcl-on">Turn on</button></div>';
    bar.querySelector('.rcl-on').onclick = function () {
      Notification.requestPermission().then(function (p) {
        hideBar();
        if (p === 'granted') new Notification('Rough Cut Labs', { body: 'Notifications are on. You will get a pop-up when something needs you.', icon: '/rcl-icon.png', tag: 'rcl-welcome' });
      });
    };
    bar.querySelector('.rcl-later').onclick = function () {
      store(ASK_KEY, String(Date.now() + 7 * 86400000));
      hideBar();
    };
    document.body.appendChild(bar);
  }

  function start() { poll(); setInterval(poll, POLL_MS); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// Rough Cut Labs extras: a Sign out button next to your name on the add-on pages
// (Overview, Notes, Messages, Import). The studio itself already has one.
(function () {
  var onStudio = location.pathname === '/' || location.pathname === '/index.html';
  if (onStudio) return;
  var ICON = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2.5H3v11h3M10.5 5L13.5 8l-3 3M13.5 8H6"/></svg>';
  function add() {
    document.querySelectorAll('.sidebar .me').forEach(function (me) {
      if (me.querySelector('.icon-btn')) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'icon-btn rcl-signout';
      b.title = 'Sign out';
      b.setAttribute('aria-label', 'Sign out');
      b.setAttribute('data-rcl-icon', 'logout');
      b.innerHTML = ICON;
      b.addEventListener('click', function () {
        b.disabled = true;
        fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } })
          .catch(function () {})
          .then(function () { location.href = '/'; });
      });
      me.appendChild(b);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();

// Rough Cut Labs extras: the "New task" button and the Notifications bell in the sidebar of the
// pages outside the main app (Overview, Notes, Import, Messages). In the app they are part of the
// sidebar; here they are added so they never disappear when you move between pages.
//   New task      -> opens the studio and its New task window (/?new=task)
//   Notifications -> the same list as in the app, with unread count and Mark all read
(function () {
  var onStudio = location.pathname === '/' || location.pathname === '/index.html';
  if (onStudio) return;
  var PLUS = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>';
  var BELL = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V7.2a4 4 0 018 0V11l1.2 1.5H2.8z"/><path d="M6.6 14a1.5 1.5 0 002.8 0"/></svg>';
  var items = [], pop = null, btn = null;

  function api(path, opt) {
    opt = opt || {};
    var o = { credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } };
    if (opt.method) o.method = opt.method;
    if (opt.body) { o.body = JSON.stringify(opt.body); o.headers['Content-Type'] = 'application/json'; }
    return fetch('/api' + path, o).then(function (r) { return r.ok ? r.json() : null; });
  }
  function ago(iso) {
    var s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.round(s / 60) + ' min ago';
    if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return Math.round(s / 86400) + ' d ago';
  }
  function unread() { return items.filter(function (n) { return !n.read; }).length; }

  function newTask(side) {
    if (side.querySelector('.rcl-new-task')) return;
    var a = document.createElement('a');
    a.className = 'btn new-task rcl-new-task'; a.href = '/?new=task#/my-work';
    a.innerHTML = PLUS + ' New task';
    var brand = side.querySelector('.brand');
    if (brand) brand.insertAdjacentElement('afterend', a); else side.insertBefore(a, side.firstChild);
  }

  function badge() {
    if (!btn) return;
    var n = unread(), c = btn.querySelector('.count');
    if (n > 0) { if (!c) { c = document.createElement('span'); c.className = 'count hot'; btn.appendChild(c); } c.textContent = String(n); }
    else if (c) c.remove();
  }
  function render() {
    if (!pop) return;
    pop.innerHTML = '';
    var head = document.createElement('div'); head.className = 'row'; head.style.padding = '4px 8px 6px';
    var t = document.createElement('b'); t.style.flex = '1'; t.textContent = 'Notifications'; head.appendChild(t);
    if (unread()) {
      var m = document.createElement('button'); m.type = 'button'; m.className = 'btn ghost sm'; m.textContent = 'Mark all read';
      m.addEventListener('click', function () { api('/notifications/read', { method: 'POST', body: { all: true } }).then(load); });
      head.appendChild(m);
    }
    pop.appendChild(head);
    if (!items.length) { var e = document.createElement('div'); e.className = 'picker-empty'; e.textContent = 'Nothing yet.'; pop.appendChild(e); }
    items.forEach(function (n) {
      var r = document.createElement('div'); r.className = 'notif ' + (n.read ? 'read' : 'unread'); r.tabIndex = 0; r.setAttribute('role', 'button');
      var s = document.createElement('span'); s.textContent = n.message; r.appendChild(s);
      var tm = document.createElement('time'); tm.textContent = ago(n.created_at); r.appendChild(tm);
      r.addEventListener('click', function () {
        api('/notifications/read', { method: 'POST', body: { id: n.id } }).then(function () {
          location.href = n.task_id ? '/#/board?task=' + n.task_id : '/#/my-work';
        });
      });
      pop.appendChild(r);
    });
  }
  function load() { return api('/notifications').then(function (l) { items = l || []; badge(); render(); }); }

  function bell(side) {
    if (side.querySelector('.rcl-notif-nav')) return;
    var wrap = document.createElement('div'); wrap.className = 'rcl-notif-nav'; wrap.style.position = 'relative';
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'nav-item'; btn.setAttribute('data-tour', 'notifications');
    btn.innerHTML = BELL + ' Notifications';
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (pop) { pop.remove(); pop = null; btn.setAttribute('aria-expanded', 'false'); return; }
      pop = document.createElement('div'); pop.className = 'pop notif-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Notifications');
      wrap.appendChild(pop); btn.setAttribute('aria-expanded', 'true'); render(); load();
    });
    wrap.appendChild(btn);
    var settings = side.querySelector('a[href="/#/settings"]');
    if (settings) settings.insertAdjacentElement('afterend', wrap);
    else { var me = side.querySelector('.me'); if (me) side.insertBefore(wrap, me); else side.appendChild(wrap); }
    document.addEventListener('click', function (e) { if (pop && !wrap.contains(e.target)) { pop.remove(); pop = null; btn.setAttribute('aria-expanded', 'false'); } });
    load();
    setInterval(load, 60000);
  }

  function start() {
    var side = document.querySelector('.sidebar');
    if (!side) return;
    bell(side);
    // New task only for people who may create tasks
    fetch('/api/auth/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var perms = (j && j.user && j.user.permissions) || [];
      if (perms.indexOf('tasks.create') !== -1) newTask(side);
    }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

// Rough Cut Labs extras: clicking anywhere on a date (or time) field opens its calendar, not just the little icon.
(function () {
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'INPUT' || !/^(date|datetime-local|month|week|time)$/.test(t.type) || t.readOnly || t.disabled || typeof t.showPicker !== 'function') return;
    try { t.showPicker(); } catch (err) { /* already open, or not allowed here */ }
  }, true);
})();
