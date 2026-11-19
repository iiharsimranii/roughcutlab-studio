// Rough Cut Labs · "desk" dashboards for My Work and Approvals.
// Editorial dashboard layout (huge light title, mono labels, big numerals, hairline tiles,
// one solid block), drawn from the same /api/tasks data the studio uses, with the same
// grouping rules as the original pages. The studio's own page stays underneath (hidden)
// and keeps working; clicking anything here opens the usual task panel.
(function () {
  'use strict';
  if (!(location.pathname === '/' || location.pathname === '/index.html')) return;

  var S = { me: null, tasks: null, loading: false, last: 0, tab: 'mine', route: null };
  var DAY = 864e5;

  // ---------- helpers ----------
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
  function pad(n) { return n < 10 ? '0' + n : String(n); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return iso(new Date()); }
  function addDays(s, n) { var d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); }
  function fmt(s, opts) { return new Date(s + 'T00:00:00').toLocaleDateString(undefined, opts || { day: 'numeric', month: 'short' }); }
  function first(name) { return (name || '').split(' ')[0]; }
  function plural(n, w, p) { return n + ' ' + (n === 1 ? w : (p || w + 's')); }
  function key(t) { return 'RCL-' + t.id; }
  function byDue(a, b) { return (a.due_date || '9999').localeCompare(b.due_date || '9999'); }
  function route() { var h = location.hash.replace(/^#/, '') || '/board'; return h.split('?')[0]; }
  function open(id) { location.hash = '#' + route() + '?task=' + id; }
  function since(isoTs) {
    if (!isoTs) return '';
    var h = (Date.now() - new Date(isoTs).getTime()) / 36e5;
    if (h < 1) return 'under an hour';
    if (h < 48) return Math.round(h) + ' h';
    return Math.round(h / 24) + ' days';
  }
  function api(path) {
    return fetch('/api' + path, { credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  // ---------- grouping: identical rules to the studio's own pages ----------
  function groups() {
    var me = S.me, all = S.tasks;
    var mine = function (t) { return t.next_action && t.next_action.user && t.next_action.user.id === me.id; };
    var open = all.filter(function (t) { return t.stage !== 'delivered'; });
    var involved = function (t) {
      return [t.creator && t.creator.id, t.assignee && t.assignee.id, t.delivery_owner && t.delivery_owner.id].indexOf(me.id) !== -1 ||
        (t.steps || []).some(function (s) { return s.approver_id === me.id; });
    };
    var approve = open.filter(function (t) { return mine(t) && t.next_action.kind === 'approve'; }).sort(byDue);
    var act = open.filter(function (t) { return mine(t) && t.next_action.kind !== 'approve'; }).sort(byDue);
    var waiting = open.filter(function (t) { return involved(t) && !mine(t); }).sort(byDue);
    var created = all.filter(function (t) { return t.creator && t.creator.id === me.id; }).sort(byDue);
    var turn = approve.concat(act);
    var t0 = today(), t7 = addDays(t0, 7);
    return {
      approve: approve, act: act, waiting: waiting, created: created, turn: turn,
      overdue: turn.filter(function (t) { return t.due_date && t.due_date < t0; }),
      week: turn.filter(function (t) { return t.due_date && t.due_date >= t0 && t.due_date <= t7; }),
      mineOpen: open.filter(function (t) { return mine(t) || involved(t); }),
    };
  }

  // ---------- shared pieces ----------
  function label(text, right) {
    var h = el('div', 'dk-label');
    h.appendChild(el('span', null, text));
    if (right) h.appendChild(el('span', 'dk-label-r', right));
    return h;
  }
  function big(n) { return el('b', 'dk-num', pad(n)); }
  function viewLink(text) { var a = el('span', 'dk-view', text || '[VIEW ↗]'); return a; }
  function row(t, extra) {
    var r = el('button', 'dk-row');
    r.type = 'button';
    r.addEventListener('click', function () { open(t.id); });
    var name = el('span', 'dk-row-name', t.title);
    r.appendChild(name);
    if (extra) r.appendChild(el('span', 'dk-row-sep', '|')), r.appendChild(el('span', 'dk-row-extra', extra));
    r.appendChild(viewLink());
    r.title = key(t) + ' · ' + t.client.name + ' · ' + t.project.name;
    return r;
  }
  function listTile(title, items, empty, extraFn, max) {
    var c = el('section', 'dk-tile');
    c.appendChild(label(title));
    c.appendChild(big(items.length));
    var l = el('div', 'dk-rows');
    items.slice(0, max || 5).forEach(function (t) { l.appendChild(row(t, extraFn ? extraFn(t) : null)); });
    if (!items.length) l.appendChild(el('p', 'dk-empty', empty));
    if (items.length > (max || 5)) l.appendChild(el('p', 'dk-more', '+ ' + (items.length - (max || 5)) + ' more'));
    c.appendChild(l);
    return c;
  }
  function chip(n, text, dark) {
    var c = el('span', 'dk-chip' + (dark ? ' dark' : ''));
    c.appendChild(el('b', null, String(n)));
    c.appendChild(el('span', null, text));
    return c;
  }
  function header(title, sub, chips) {
    var h = el('header', 'dk-head');
    var l = el('div');
    l.appendChild(el('h1', 'dk-title', title));
    l.appendChild(el('p', 'dk-sub', sub));
    h.appendChild(l);
    var r = el('div', 'dk-chips');
    chips.forEach(function (c) { r.appendChild(c); });
    var d = el('span', 'dk-chip plain'); d.appendChild(el('span', null, fmt(today(), { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()));
    r.appendChild(d);
    h.appendChild(r);
    return h;
  }
  function quick(links) {
    var c = el('section', 'dk-tile dk-block');
    c.appendChild(label('QUICK ACCESS'));
    var l = el('div', 'dk-quick');
    links.forEach(function (x) {
      var b = el('button', 'dk-quick-item', x[0] + ' ' + x[1]);
      b.type = 'button';
      b.addEventListener('click', x[2]);
      l.appendChild(b);
    });
    c.appendChild(l);
    return c;
  }
  // dot-matrix columns (one column per category, one ring per task)
  function dots(cols, max) {
    var w = el('div', 'dk-dots');
    var top = Math.max(max || 0, 4);
    var axis = el('div', 'dk-dots-axis');
    [top, Math.round(top * 2 / 3), Math.round(top / 3), 0].forEach(function (v) { axis.appendChild(el('span', null, v + '')); });
    w.appendChild(axis);
    var plot = el('div', 'dk-dots-plot');
    cols.forEach(function (c) {
      var col = el('div', 'dk-dots-col' + (c.now ? ' now' : ''));
      var stack = el('div', 'dk-dots-stack');
      for (var i = 0; i < c.n; i++) stack.appendChild(el('i', i < c.hot ? 'hot' : ''));
      col.appendChild(stack);
      col.appendChild(el('span', 'dk-dots-x', c.label));
      col.title = c.tip;
      col.setAttribute('aria-label', c.tip);
      plot.appendChild(col);
    });
    w.appendChild(plot);
    return w;
  }

  // ---------- My Work ----------
  function myWork() {
    var g = groups(), me = S.me;
    var wrap = el('div', 'dk');
    var hr = new Date().getHours(), hello = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    var sub = g.turn.length
      ? hello + ', ' + first(me.name) + '! You have ' + plural(g.turn.length, 'thing') + ' waiting on you' + (g.overdue.length ? ', ' + g.overdue.length + ' overdue.' : '.')
      : hello + ', ' + first(me.name) + '! You are all caught up.';
    var chips = [chip(g.overdue.length, 'OVERDUE', true), chip(g.approve.length, 'TO APPROVE', true)];
    wrap.appendChild(header("Today's Overview", sub, chips));

    var grid = el('div', 'dk-grid');
    // row 1
    var links = [['[+]', 'NEW TASK', function () { var b = document.querySelector('.sidebar .btn.new-task'); if (b) b.click(); }],
      ['[↗]', 'TEAM BOARD', function () { location.hash = '#/board'; }],
      ['[↗]', 'APPROVALS', function () { location.hash = '#/approvals'; }],
      ['[↗]', 'WEEKLY PLANNER', function () { location.hash = '#/planner'; }],
      ['[↗]', 'MESSAGES', function () { location.href = '/messages'; }]];
    var tile1 = quick(links); tile1.classList.add('a1'); grid.appendChild(tile1);
    var t2 = listTile('NEEDS MY ACTION', g.act, 'Nothing needs your action right now.', function (t) { return t.next_action ? (t.next_action.kind || '').replace(/_/g, ' ').toUpperCase() : ''; });
    t2.classList.add('a2'); grid.appendChild(t2);
    var t3 = listTile('APPROVALS WAITING', g.approve, 'No versions are waiting for you.', function (t) { return t.current_submission ? t.current_submission.version : ''; });
    t3.classList.add('a3'); grid.appendChild(t3);

    // due this week: dot matrix (rings = tasks you're part of, filled = your turn)
    var t0 = today(), cols = [], max = 0;
    var mineOpen = g.mineOpen, turnIds = {};
    g.turn.forEach(function (t) { turnIds[t.id] = 1; });
    for (var i = 0; i < 7; i++) {
      var d = addDays(t0, i);
      var due = mineOpen.filter(function (t) { return t.due_date === d; });
      var hot = due.filter(function (t) { return turnIds[t.id]; }).length;
      max = Math.max(max, due.length);
      cols.push({ label: fmt(d, { weekday: 'short' }).slice(0, 2).toUpperCase(), n: due.length, hot: hot, now: i === 0,
        tip: fmt(d, { weekday: 'long', day: 'numeric', month: 'short' }) + ': ' + plural(due.length, 'task') + ' due, ' + hot + ' your turn' });
    }
    var t4 = el('section', 'dk-tile dk-soft a4');
    t4.appendChild(label('DUE THIS WEEK', 'NEXT 7 DAYS'));
    t4.appendChild(dots(cols, max));
    var key4 = el('div', 'dk-key'); key4.innerHTML = '<span><i class="hot"></i>YOUR TURN</span><span><i></i>INVOLVED</span>';
    t4.appendChild(key4);
    grid.appendChild(t4);

    // row 2: schedule of next deadlines
    var t5 = el('section', 'dk-tile a5');
    t5.appendChild(label("WHAT'S NEXT"));
    var sched = el('div', 'dk-sched');
    var upcoming = g.turn.filter(function (t) { return t.due_date; }).sort(byDue).slice(0, 6);
    upcoming.forEach(function (t, i) {
      var b = el('button', 'dk-slot' + (i === 0 ? ' on' : '') + (t.due_date < t0 ? ' late' : ''));
      b.type = 'button';
      var d = new Date(t.due_date + 'T00:00:00');
      var dd = el('b', null, pad(d.getDate()));
      b.appendChild(dd);
      b.appendChild(el('small', null, fmt(t.due_date, { month: 'short' }).toLowerCase()));
      b.appendChild(el('span', null, t.title));
      b.title = key(t) + ' · ' + t.title;
      b.addEventListener('click', function () { open(t.id); });
      sched.appendChild(b);
    });
    if (!upcoming.length) sched.appendChild(el('p', 'dk-empty', 'No deadlines on your plate.'));
    t5.appendChild(sched);
    grid.appendChild(t5);

    // row 2: workload heat map (weeks x weekdays, tasks you are part of)
    var t6 = el('section', 'dk-tile a6');
    t6.appendChild(label('UPCOMING WEEKS', 'DEADLINE DENSITY'));
    var legend = el('div', 'dk-legend');
    [['h0', 'NONE'], ['h1', '1 TASK'], ['h2', '2 TASKS'], ['h3', '3+ TASKS']].forEach(function (x) { var s = el('span'); s.appendChild(el('i', x[0])); s.appendChild(document.createTextNode(x[1])); legend.appendChild(s); });
    t6.appendChild(legend);
    var heat = el('div', 'dk-heat');
    var monday = new Date(t0 + 'T00:00:00'); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    heat.appendChild(el('span', 'dk-heat-y dk-heat-corner'));
    ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].forEach(function (x) { heat.appendChild(el('span', 'dk-heat-x', x)); });
    for (var w = 0; w < 5; w++) {
      var ws = new Date(monday.getTime() + w * 7 * DAY);
      heat.appendChild(el('span', 'dk-heat-y', w === 0 ? 'THIS WK' : fmt(iso(ws)).toUpperCase()));
      for (var k = 0; k < 7; k++) {
        var day = iso(new Date(ws.getTime() + k * DAY));
        var n = mineOpen.filter(function (t) { return t.due_date === day; }).length;
        var cell = el('i', 'h' + Math.min(n, 3) + (day === t0 ? ' today' : '') + (day < t0 ? ' past' : ''));
        cell.title = fmt(day, { weekday: 'short', day: 'numeric', month: 'short' }) + ': ' + plural(n, 'task') + ' due';
        heat.appendChild(cell);
      }
    }
    t6.appendChild(heat);
    grid.appendChild(t6);

    // row 2: status results
    var t7 = el('section', 'dk-tile a7');
    t7.appendChild(label('WHERE THINGS STAND'));
    var res = el('div', 'dk-results');
    [[g.overdue.length, 'OVERDUE', g.overdue.length ? 'warn' : ''], [g.waiting.length, 'WAITING ON OTHERS', 'hi'], [g.created.length, 'CREATED BY ME', '']].forEach(function (x) {
      var b = el('div', 'dk-result ' + x[2]);
      b.appendChild(el('b', null, pad(x[0])));
      b.appendChild(el('span', null, x[1]));
      res.appendChild(b);
    });
    t7.appendChild(res);
    grid.appendChild(t7);

    wrap.appendChild(grid);
    return wrap;
  }

  // ---------- Approvals ----------
  function approvals() {
    var me = S.me, can = function (p) { return (me.permissions || []).indexOf(p) !== -1; };
    var pending = S.tasks.filter(function (t) { return t.stage === 'in_review' && t.current_submission && t.current_submission.status === 'in_review'; });
    var mine = pending.filter(function (t) { return t.next_action && t.next_action.user && t.next_action.user.id === me.id; });
    var t0 = today();
    var oldest = function (a, b) { return (a.waiting_since || '').localeCompare(b.waiting_since || ''); };
    var late = function (t) { var d = t.current_submission.review_deadline; return d && d < t0; };
    var wrap = el('div', 'dk');
    var sub = mine.length ? 'Hello, ' + first(me.name) + '! ' + plural(mine.length, 'version is', 'versions are') + ' waiting for your decision.' : 'Hello, ' + first(me.name) + '! Nothing is waiting for your decision.';
    var chips = [chip(mine.length, 'WAITING FOR ME', true), chip(pending.filter(late).length, 'PAST REVIEW DEADLINE', true)];
    wrap.appendChild(header('Approvals', sub, chips));

    var grid = el('div', 'dk-grid');
    // next up block
    var next = mine.slice().sort(oldest)[0];
    var b = el('section', 'dk-tile dk-block a1');
    b.appendChild(label('NEXT UP'));
    if (next) {
      var nb = el('button', 'dk-next');
      nb.type = 'button';
      nb.appendChild(el('span', 'dk-next-k', key(next) + ' · ' + next.current_submission.version));
      nb.appendChild(el('b', null, next.title));
      nb.appendChild(el('span', 'dk-next-m', 'Waiting ' + since(next.waiting_since) + ' · ' + next.client.name));
      nb.appendChild(el('span', 'dk-next-go', '[REVIEW ↗]'));
      nb.addEventListener('click', function () { open(next.id); });
      b.appendChild(nb);
    } else b.appendChild(el('p', 'dk-block-empty', 'All clear. New versions land here the moment they are submitted.'));
    grid.appendChild(b);

    var t2 = listTile('WAITING FOR ME', mine.slice().sort(oldest), 'No submissions are waiting for your approval.', function (t) { return t.current_submission.version + '  ·  ' + since(t.waiting_since); });
    t2.classList.add('a2'); grid.appendChild(t2);

    // review deadlines
    var t3 = el('section', 'dk-tile a3');
    t3.appendChild(label('REVIEW DEADLINES'));
    var dl = el('div', 'dk-results compact');
    var src = can('work.oversee') ? pending : mine;
    [[src.filter(late).length, 'OVERDUE', 'warn'], [src.filter(function (t) { return t.current_submission.review_deadline === t0; }).length, 'DUE TODAY', 'hi'],
      [src.filter(function (t) { var d = t.current_submission.review_deadline; return !d || d > t0; }).length, 'LATER OR NO DEADLINE', '']].forEach(function (x) {
      var r = el('div', 'dk-result ' + (x[0] ? x[2] : '')); r.appendChild(el('b', null, pad(x[0]))); r.appendChild(el('span', null, x[1])); dl.appendChild(r);
    });
    t3.appendChild(dl);
    grid.appendChild(t3);

    // waiting time buckets
    var buckets = [['<1D', 0, 1], ['1D', 1, 2], ['2D', 2, 3], ['3D', 3, 4], ['4D', 4, 5], ['5D+', 5, 1e9]];
    var cols = buckets.map(function (bk) {
      var items = src.filter(function (t) { var dd = (Date.now() - new Date(t.waiting_since).getTime()) / DAY; return dd >= bk[1] && dd < bk[2]; });
      var hot = items.filter(function (t) { return mine.indexOf(t) !== -1; }).length;
      return { label: bk[0], n: items.length, hot: hot, tip: bk[0] + ' waiting: ' + plural(items.length, 'version') + ', ' + hot + ' yours' };
    });
    var t4 = el('section', 'dk-tile dk-soft a4');
    t4.appendChild(label('TIME WAITING', can('work.oversee') ? 'ALL PENDING' : 'MINE'));
    t4.appendChild(dots(cols, Math.max.apply(null, cols.map(function (c) { return c.n; }))));
    var k4 = el('div', 'dk-key'); k4.innerHTML = '<span><i class="hot"></i>WAITING FOR ME</span><span><i></i>OTHERS</span>';
    t4.appendChild(k4);
    grid.appendChild(t4);

    // full table
    var tb = el('section', 'dk-tile dk-wide');
    var head = el('div', 'dk-label');
    head.appendChild(el('span', null, S.tab === 'all' ? 'ALL PENDING REVIEWS' : 'WAITING FOR ME'));
    var tabs = el('span', 'dk-tabs');
    [['mine', 'MINE (' + mine.length + ')'], can('work.oversee') ? ['all', 'ALL (' + pending.length + ')'] : null].filter(Boolean).forEach(function (x) {
      var bt = el('button', 'dk-tab' + (S.tab === x[0] ? ' on' : ''), x[1]);
      bt.type = 'button';
      bt.addEventListener('click', function () { S.tab = x[0]; render(true); });
      tabs.appendChild(bt);
    });
    head.appendChild(tabs);
    tb.appendChild(head);
    var rows = (S.tab === 'all' ? pending : mine).slice().sort(oldest);
    var table = el('table', 'dk-table');
    table.innerHTML = '<thead><tr><th>TASK</th><th>VERSION</th><th>STEP</th><th>REVIEWER</th><th>SUBMITTED BY</th><th>WAITING</th><th>DEADLINE</th><th></th></tr></thead>';
    var body = el('tbody');
    rows.forEach(function (t) {
      var s = t.current_submission, tr = el('tr');
      tr.tabIndex = 0;
      tr.addEventListener('click', function () { open(t.id); });
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') open(t.id); });
      var c1 = el('td'); c1.appendChild(el('b', null, t.title)); c1.appendChild(el('small', null, key(t) + ' · ' + t.client.name)); tr.appendChild(c1);
      var c2 = el('td', null, s.version); if (s.access_issue) c2.appendChild(el('small', 'warn', 'CANNOT ACCESS FILE')); tr.appendChild(c2);
      var c3 = el('td', null, (t.next_action && t.next_action.step_label) || '–');
      if ((t.steps || []).length > 1) c3.appendChild(el('small', null, 'STEP ' + (((t.next_action && t.next_action.step_position) || 0) + 1) + ' OF ' + t.steps.length));
      tr.appendChild(c3);
      tr.appendChild(el('td', null, t.next_action && t.next_action.user ? t.next_action.user.name : '–'));
      tr.appendChild(el('td', null, s.submitted_by ? s.submitted_by.name : '–'));
      tr.appendChild(el('td', null, since(t.waiting_since)));
      var d = s.review_deadline, c7 = el('td', d && d < t0 ? 'warn' : '', d ? (d < t0 ? 'OVERDUE · ' : d === t0 ? 'TODAY · ' : '') + fmt(d) : 'NONE');
      tr.appendChild(c7);
      tr.appendChild(el('td', 'dk-go', '[REVIEW ↗]'));
      body.appendChild(tr);
    });
    table.appendChild(body);
    var scroller = el('div', 'dk-table-wrap'); scroller.appendChild(table);
    tb.appendChild(scroller);
    if (!rows.length) tb.appendChild(el('p', 'dk-empty', S.tab === 'all' ? 'No reviews are pending.' : 'No submissions are waiting for your approval.'));
    grid.appendChild(tb);

    wrap.appendChild(grid);
    return wrap;
  }

  // ---------- mounting ----------
  var host = null;
  function mount() {
    var r = route();
    var on = (r === '/my-work' || r === '/approvals') && S.me;
    document.body.classList.toggle('rcl-desk-on', !!on);
    document.body.classList.toggle('rcl-desk-approvals', r === '/approvals');
    var content = document.querySelector('.main .content');
    if (!on || !content) { if (host) { host.remove(); host = null; } return false; }
    if (!host || !content.contains(host)) {
      host = el('div', 'rcl-desk');
      content.insertBefore(host, content.firstChild);
    }
    return true;
  }
  var lastHtmlKey = '';
  function render(force) {
    if (!mount() || !S.tasks) return;
    var r = route();
    var stamp = r + '|' + S.tab + '|' + S.last;
    if (!force && stamp === lastHtmlKey && host.firstChild) return;
    lastHtmlKey = stamp;
    var view = r === '/approvals' ? approvals() : myWork();
    host.innerHTML = '';
    host.appendChild(view);
  }
  function load() {
    if (S.loading) return;
    S.loading = true;
    Promise.all([S.me ? Promise.resolve({ user: S.me }) : api('/auth/me'), api('/tasks')]).then(function (res) {
      S.me = res[0].user;
      S.tasks = Array.isArray(res[1]) ? res[1] : (res[1].tasks || []);
      S.last = Date.now();
      render(true);
    }).catch(function () {}).then(function () { S.loading = false; });
  }
  // Reload whenever the studio itself redraws the (hidden) page: that is our "data changed" signal.
  var pending = null;
  function watch() {
    var r = route();
    if (r !== S.route) { S.route = r; mount(); if (r === '/my-work' || r === '/approvals') { if (S.tasks) render(true); load(); } }
    else mount();
  }
  function start() {
    watch();
    window.addEventListener('hashchange', watch);
    new MutationObserver(function (muts) {
      if (!document.body.classList.contains('rcl-desk-on')) { watch(); return; }
      if (host && muts.every(function (m) { return host.contains(m.target); })) return;
      if (!host || !document.body.contains(host)) mount(), render(true);
      clearTimeout(pending);
      pending = setTimeout(function () { if (Date.now() - S.last > 2500) load(); }, 600);
    }).observe(document.body, { childList: true, subtree: true });
    setInterval(function () { if (document.body.classList.contains('rcl-desk-on') && document.visibilityState === 'visible') load(); }, 30000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
