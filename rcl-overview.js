// Rough Cut Labs · admin Overview: summary, throughput, work by stage, people and quality,
// and every task in one table. Data: GET /api/admin/overview?days=N
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = { days: 90, data: null, people: {}, sort: { key: 'due_date', dir: 1 } };
  try { var saved = parseInt(localStorage.getItem('rcl-ov-days'), 10); if ([30, 90, 365].indexOf(saved) !== -1) S.days = saved; } catch (e) {}

  function api(path, tries) {
    tries = tries || 0;
    return fetch('/api' + path, { credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } }).then(function (r) {
      if (r.status === 401) { location.href = '/'; throw new Error('signed out'); }
      // a busy moment on the server: wait a little and ask again before showing an error
      if (r.status >= 500 && tries < 3) return new Promise(function (res) { setTimeout(res, 700 * (tries + 1)); }).then(function () { return api(path, tries + 1); });
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; });
    });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
  function initials(n) { return (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join(''); }
  function pct(v) { return v === null || v === undefined ? '–' : Math.round(v * 100) + '%'; }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function fmtDate(d) {
    if (!d) return '';
    var x = new Date(d + 'T00:00:00');
    return x.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }
  function icon(name) { var i = el('span', 'rcl-px rcl-px-' + name); i.setAttribute('aria-hidden', 'true'); return i; }

  // ---------------- tooltip (one, shared) ----------------
  var tip = null;
  function showTip(evt, html) {
    if (!tip) { tip = el('div', 'ov-tip'); tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip); }
    tip.innerHTML = html;
    tip.hidden = false;
    var x = evt.clientX + 14, y = evt.clientY + 14;
    var w = tip.offsetWidth, h = tip.offsetHeight;
    if (x + w > window.innerWidth - 8) x = evt.clientX - w - 14;
    if (y + h > window.innerHeight - 8) y = evt.clientY - h - 14;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  }
  function hideTip() { if (tip) tip.hidden = true; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ---------------- stat tiles ----------------
  function spark(values) {
    // tiny single-series columns, no axis: shape only (the number is the headline)
    var max = Math.max.apply(null, values.concat([1]));
    var box = el('div', 'ov-spark');
    values.forEach(function (v) { var b = el('i'); b.style.height = Math.max(8, Math.round(100 * v / max)) + '%'; if (!v) b.className = 'zero'; box.appendChild(b); });
    box.setAttribute('aria-hidden', 'true');
    return box;
  }
  function gauge(score) {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 120 66'); svg.setAttribute('class', 'ov-gauge'); svg.setAttribute('aria-hidden', 'true');
    var track = document.createElementNS(ns, 'path');
    track.setAttribute('d', 'M10 60 A50 50 0 0 1 110 60'); track.setAttribute('class', 'track');
    svg.appendChild(track);
    if (score !== null) {
      var v = document.createElementNS(ns, 'path');
      v.setAttribute('d', 'M10 60 A50 50 0 0 1 110 60'); v.setAttribute('class', 'val');
      v.setAttribute('pathLength', '100'); v.style.strokeDasharray = score + ' 100';
      svg.appendChild(v);
    }
    return svg;
  }
  function stat(label, value, note, iconName, extra, tone) {
    var c = el('article', 'ov-stat' + (tone ? ' ' + tone : ''));
    var top = el('div', 'ov-stat-top');
    top.appendChild(el('span', 'ov-stat-label', label));
    var ic = el('span', 'ov-ic'); ic.appendChild(icon(iconName)); top.appendChild(ic);
    c.appendChild(top);
    var mid = el('div', 'ov-stat-mid');
    mid.appendChild(el('b', 'ov-stat-value', value));
    if (extra) mid.appendChild(extra);
    c.appendChild(mid);
    c.appendChild(el('span', 'ov-stat-note', note));
    return c;
  }
  function renderStats(d) {
    var s = d.summary, box = $('stats');
    box.innerHTML = '';
    var scored = d.people.filter(function (p) { return p.score !== null; });
    var weighted = scored.reduce(function (a, p) { return a + p.score * p.finished; }, 0);
    var nFin = scored.reduce(function (a, p) { return a + p.finished; }, 0);
    var team = nFin ? Math.round(weighted / nFin) : null;
    box.appendChild(stat('Open tasks', String(s.open), s.unassigned ? plural(s.unassigned, 'task') + ' unassigned' : 'Everything has an owner', 'board',
      spark(d.weeks.map(function (w) { return w.created; }))));
    box.appendChild(stat('Overdue', String(s.overdue), s.due_week ? s.due_week + ' more due in 7 days' : 'Nothing else due this week', 'clock', null, s.overdue ? 'warn' : ''));
    box.appendChild(stat('Finished', String(s.finished), 'In the last ' + (S.days === 365 ? 'year' : S.days + ' days') + ' · ' + s.created + ' created', 'check',
      spark(d.weeks.map(function (w) { return w.finished; }))));
    box.appendChild(stat('Team quality', team === null ? '–' : team + '%', team === null ? 'Shows once work is finished' : 'Weighted by tasks finished', 'star', gauge(team)));
  }

  // ---------------- throughput: grouped columns, 2 series ----------------
  var SERIES = [{ key: 'created', label: 'Created', cls: 's-created' }, { key: 'finished', label: 'Finished', cls: 's-finished' }, { key: 'late', label: 'Finished late', cls: 's-late' }];
  function renderThroughput(d) {
    var lg = $('tp-legend'); lg.innerHTML = '';
    SERIES.forEach(function (s) { var i = el('span', 'ov-key'); i.appendChild(el('i', s.cls)); i.appendChild(document.createTextNode(s.label)); lg.appendChild(i); });
    var box = $('tp-chart'); box.innerHTML = '';
    var max = 0;
    d.weeks.forEach(function (w) { max = Math.max(max, w.created, w.finished, w.late || 0); });
    var step = max <= 4 ? 1 : max <= 10 ? 2 : max <= 25 ? 5 : Math.ceil(max / 5 / 5) * 5;
    var top = Math.max(step, Math.ceil(max / step) * step);
    var plot = el('div', 'ov-plot');
    var axis = el('div', 'ov-yaxis');
    for (var v = top; v >= 0; v -= step) { var t = el('span', null, String(v)); axis.appendChild(t); }
    var grid = el('div', 'ov-grid');
    for (var g = top; g >= 0; g -= step) grid.appendChild(el('i'));
    var cols = el('div', 'ov-cols');
    d.weeks.forEach(function (w, i) {
      var col = el('div', 'ov-col');
      var pair = el('div', 'ov-pair');
      SERIES.forEach(function (s) {
        var b = el('i', 'ov-bar ' + s.cls);
        b.style.height = (top ? 100 * w[s.key] / top : 0) + '%';
        if (!w[s.key]) b.classList.add('zero');
        pair.appendChild(b);
      });
      col.appendChild(pair);
      var label = fmtDate(w.start);
      col.appendChild(el('span', 'ov-xlabel' + (i === d.weeks.length - 1 ? ' now' : ''), i === d.weeks.length - 1 ? 'This week' : label));
      var html = '<b>Week of ' + esc(label) + '</b>' + SERIES.map(function (s) { return '<span><i class="' + s.cls + '"></i>' + s.label + '<em>' + w[s.key] + '</em></span>'; }).join('');
      col.addEventListener('mousemove', function (e) { col.classList.add('hot'); showTip(e, html); });
      col.addEventListener('mouseleave', function () { col.classList.remove('hot'); hideTip(); });
      col.tabIndex = 0;
      col.setAttribute('aria-label', 'Week of ' + label + ': ' + w.created + ' created, ' + w.finished + ' finished, ' + (w.late || 0) + ' of them late');
      cols.appendChild(col);
    });
    plot.appendChild(axis);
    var area = el('div', 'ov-area'); area.appendChild(grid); area.appendChild(cols); plot.appendChild(area);
    box.appendChild(plot);
  }

  // ---------------- stages: one segmented bar + ranked list (sequential ink ramp, pipeline order) ----------------
  function renderStages(d) {
    var total = d.stages.reduce(function (a, s) { return a + s.n; }, 0);
    $('stage-sub').textContent = plural(total, 'task') + ' in total';
    var box = $('stage-chart'); box.innerHTML = '';
    var bar = el('div', 'ov-stack');
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', d.stages.map(function (s) { return s.label + ' ' + s.n; }).join(', '));
    d.stages.forEach(function (s, i) {
      if (!s.n) return;
      var seg = el('i', 'st-' + i);
      seg.style.flexGrow = s.n;
      seg.addEventListener('mousemove', function (e) { showTip(e, '<b>' + esc(s.label) + '</b><span>' + plural(s.n, 'task') + '<em>' + Math.round(100 * s.n / total) + '%</em></span>'); });
      seg.addEventListener('mouseleave', hideTip);
      bar.appendChild(seg);
    });
    if (!total) bar.appendChild(el('i', 'empty'));
    box.appendChild(bar);
    var list = el('ul', 'ov-stage-list');
    d.stages.forEach(function (s, i) {
      var li = el('li');
      li.appendChild(el('i', 'st-' + i));
      li.appendChild(el('span', null, s.label));
      li.appendChild(el('b', null, String(s.n)));
      var a = el('a', 'ov-stage-link', 'Show');
      a.href = '#';
      a.addEventListener('click', function (e) { e.preventDefault(); $('f-stage').value = s.key; renderTasks(); $('tasks').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      if (s.n) li.appendChild(a);
      list.appendChild(li);
    });
    box.appendChild(list);
  }

  // ---------------- people ----------------
  function ring(score) {
    var w = el('div', 'ov-ring' + (score === null ? ' none' : ''));
    w.style.setProperty('--v', score === null ? 0 : score);
    w.appendChild(el('b', null, score === null ? '–' : String(score)));
    w.title = score === null ? 'No finished work in this period yet' : 'Quality score ' + score + ' of 100';
    return w;
  }
  function metric(label, value, hint, bad) {
    var m = el('div', 'ov-metric' + (bad ? ' bad' : ''));
    m.appendChild(el('span', null, label));
    m.appendChild(el('b', null, value));
    if (hint) m.title = hint;
    return m;
  }
  function renderPeople(d) {
    var box = $('people'); box.innerHTML = '';
    var list = d.people.slice().sort(function (a, b) {
      if ((a.score === null) !== (b.score === null)) return a.score === null ? 1 : -1;
      return (b.score || 0) - (a.score || 0) || b.open - a.open || a.name.localeCompare(b.name);
    });
    $('people-sub').textContent = plural(list.length, 'person') .replace('persons', 'people') + ' · quality over the last ' + (S.days === 365 ? 'year' : S.days + ' days');
    if (!list.length) { box.appendChild(el('p', 'ov-empty', 'Nobody on the team yet.')); return; }
    list.forEach(function (p) {
      var c = el('article', 'ov-person');
      var head = el('div', 'ov-person-head');
      var av = el('span', 'ov-av', initials(p.name)); if (p.color) av.style.background = p.color;
      head.appendChild(av);
      var who = el('div', 'ov-who'); who.appendChild(el('b', null, p.name)); who.appendChild(el('span', null, p.title || (p.doer ? 'Team member' : 'Approver')));
      head.appendChild(who);
      var doesWork = p.doer || p.open || p.finished;
      if (doesWork) head.appendChild(ring(p.score));
      c.appendChild(head);
      if (doesWork && p.trend && p.trend.some(function (v) { return v; })) {
        var tr = el('div', 'ov-trend'); tr.appendChild(el('span', null, 'Finished per week')); tr.appendChild(spark(p.trend)); tr.title = p.trend.join(' · ');
        c.appendChild(tr);
      }
      var grid = el('div', 'ov-metrics');
      if (!doesWork) {
        grid.appendChild(metric('Reviews', String(p.reviews_given)));
        grid.appendChild(metric('Approved', String(p.approved_given)));
        grid.appendChild(metric('Answers in', p.review_hours === null ? '–' : p.review_hours < 1 ? '< 1 h' : p.review_hours < 48 ? Math.round(p.review_hours) + ' h' : Math.round(p.review_hours / 24) + ' d', 'Average time a version waited for their review'));
        c.appendChild(grid);
        var a0 = el('span', 'ov-approver'); a0.appendChild(icon('approve')); a0.appendChild(el('span', null, 'Approver'));
        c.appendChild(a0);
        box.appendChild(c);
        return;
      }
      grid.appendChild(metric('Open', String(p.open)));
      grid.appendChild(metric('Overdue', String(p.overdue), null, p.overdue > 0));
      grid.appendChild(metric('Finished', String(p.finished)));
      grid.appendChild(metric('First pass', pct(p.first_pass), 'Finished without any changes requested'));
      grid.appendChild(metric('On time', pct(p.on_time), 'Finished on or before the deadline'));
      grid.appendChild(metric('Versions', p.avg_versions === null ? '–' : p.avg_versions.toFixed(1), 'Average versions per finished task'));
      c.appendChild(grid);
      if (p.approver) {
        var ap = el('div', 'ov-approver');
        ap.appendChild(icon('approve'));
        ap.appendChild(el('span', null, p.reviews_given
          ? plural(p.reviews_given, 'review') + ' given · ' + p.approved_given + ' approved' + (p.review_hours !== null ? ' · answers in ~' + (p.review_hours < 1 ? 'under an hour' : p.review_hours < 48 ? Math.round(p.review_hours) + ' h' : Math.round(p.review_hours / 24) + ' days') : '')
          : 'Approver · no reviews in this period'));
        c.appendChild(ap);
      }
      var a = el('a', 'ov-person-link', 'See their tasks');
      a.href = '#';
      a.addEventListener('click', function (e) { e.preventDefault(); $('f-person').value = String(p.id); renderTasks(); $('tasks').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      c.appendChild(a);
      box.appendChild(c);
    });
  }

  // ---------------- tasks table ----------------
  var STAGE_ORDER = {};
  function renderTasks() {
    var d = S.data; if (!d) return;
    var q = $('q').value.trim().toLowerCase(), st = $('f-stage').value, who = $('f-person').value, od = $('f-overdue').checked;
    var rows = d.tasks.filter(function (t) {
      if (st && t.stage !== st) return false;
      if (!st && t.stage === 'delivered' && !q) return false;   // finished work hides unless asked for
      if (who === 'none' && t.assignee_id) return false;
      if (who && who !== 'none' && (t.assignee_ids || [t.assignee_id]).map(String).indexOf(who) === -1) return false;
      if (od && !t.overdue) return false;
      if (q && (t.title + ' rcl-' + t.id + ' ' + (t.client || '') + ' ' + (t.project || '')).toLowerCase().indexOf(q) === -1) return false;
      return true;
    });
    var k = S.sort.key, dir = S.sort.dir;
    var val = function (t) {
      if (k === 'assignee') return t.assignee_id ? (S.people[t.assignee_id] || {}).name || '' : '￿';
      if (k === 'client') return (t.client || '￿') + (t.project || '');
      if (k === 'stage') return STAGE_ORDER[t.stage];
      if (k === 'due_date') return t.due_date || '9999';
      return t[k];
    };
    rows.sort(function (a, b) { var x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : a.id - b.id) * dir; });
    document.querySelectorAll('#tasks th').forEach(function (th) { th.removeAttribute('aria-sort'); if (th.dataset.sort === k) th.setAttribute('aria-sort', dir > 0 ? 'ascending' : 'descending'); });
    var open = d.tasks.filter(function (t) { return t.stage !== 'delivered'; }).length;
    $('tasks-sub').textContent = 'Showing ' + rows.length + ' of ' + plural(d.tasks.length, 'task') + (st || q ? '' : ' (finished work hidden; pick Delivered to see it)') + ' · ' + open + ' open';
    var tb = $('tasks').querySelector('tbody'); tb.innerHTML = '';
    if (!rows.length) { var tr0 = el('tr'); var td0 = el('td', 'ov-empty', 'No tasks match.'); td0.colSpan = 6; tr0.appendChild(td0); tb.appendChild(tr0); return; }
    rows.forEach(function (t) {
      var tr = el('tr');
      tr.tabIndex = 0;
      var open = function () { location.href = '/#/board?task=' + t.id; };
      tr.addEventListener('click', open);
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') open(); });
      var c1 = el('td', 'ov-t');
      c1.appendChild(el('span', 'ov-key-id', 'RCL-' + t.id));
      c1.appendChild(el('b', null, t.title));
      if (t.blocked) c1.appendChild(el('span', 'ov-flag', 'Blocked'));
      tr.appendChild(c1);
      tr.appendChild(el('td', 'ov-muted', t.client ? t.client + ' · ' + t.project : 'No client'));
      var c3 = el('td');
      var p = t.assignee_id ? S.people[t.assignee_id] : null;
      if (p) { var av = el('span', 'ov-av sm', initials(p.name)); if (p.color) av.style.background = p.color; c3.appendChild(av); c3.appendChild(document.createTextNode(p.name)); }
      else c3.appendChild(el('span', 'ov-muted', t.assignee_id ? 'Someone else' : 'Unassigned'));
      tr.appendChild(c3);
      var c4 = el('td'); var pill = el('span', 'ov-pill st-p-' + STAGE_ORDER[t.stage]); pill.appendChild(el('i')); pill.appendChild(document.createTextNode(t.stage_label)); c4.appendChild(pill); tr.appendChild(c4);
      var c5 = el('td', t.overdue ? 'ov-overdue' : '');
      if (t.overdue) { c5.appendChild(icon('alert')); }
      c5.appendChild(document.createTextNode(t.due_date ? fmtDate(t.due_date) + (t.overdue ? ' · overdue' : '') : '–'));
      tr.appendChild(c5);
      var c6 = el('td', 'num', t.versions ? String(t.versions) + (t.changes ? ' · ' + plural(t.changes, 'change') : '') : '–');
      tr.appendChild(c6);
      tb.appendChild(tr);
    });
  }

  // ---------------- load ----------------
  function load() {
    document.querySelectorAll('.ov-seg button').forEach(function (b) { b.classList.toggle('on', +b.dataset.days === S.days); b.setAttribute('aria-selected', +b.dataset.days === S.days ? 'true' : 'false'); });
    $('main').classList.add('loading');
    return api('/admin/overview?days=' + S.days).then(function (d) {
      S.data = d;
      S.people = {}; d.people.forEach(function (p) { S.people[p.id] = p; });
      d.stages.forEach(function (s, i) { STAGE_ORDER[s.key] = i; });
      var fs = $('f-stage'), keep = fs.value;
      fs.length = 1; d.stages.forEach(function (s) { var o = el('option', null, s.label); o.value = s.key; fs.appendChild(o); }); fs.value = keep;
      var fp = $('f-person'), keepP = fp.value;
      fp.length = 2; d.people.filter(function (p) { return p.doer || p.open; }).forEach(function (p) { var o = el('option', null, p.name); o.value = String(p.id); fp.appendChild(o); }); fp.value = keepP;
      renderStats(d); renderThroughput(d); renderStages(d); renderPeople(d); renderTasks();
      $('error').hidden = true;
    }).catch(function (e) {
      if (e.message === 'signed out') return;
      $('error').textContent = e.message; $('error').hidden = false;
    }).then(function () { $('main').classList.remove('loading'); });
  }

  function start() {
    api('/auth/me').then(function (r) {
      var u = r.user;
      var perms = u.permissions || [];
      if (perms.indexOf('work.oversee') === -1 && perms.indexOf('users.manage') === -1) { location.href = '/#/my-work'; return; }
      $('me-name').textContent = u.name;
      $('me-title').textContent = u.title || '';
      $('me-avatar').textContent = initials(u.name);
      if (u.color) $('me-avatar').style.background = u.color;
      document.querySelectorAll('.rcl-overview-link').forEach(function (a) { a.hidden = false; });
      $('app').hidden = false;
      load();
    }).catch(function (e) { if (e.message !== 'signed out') { $('app').hidden = false; $('error').textContent = e.message; $('error').hidden = false; } });

    document.querySelectorAll('.ov-seg button').forEach(function (b) {
      b.addEventListener('click', function () { S.days = +b.dataset.days; try { localStorage.setItem('rcl-ov-days', String(S.days)); } catch (e) {} load(); });
    });
    ['q', 'f-stage', 'f-person', 'f-overdue'].forEach(function (id) { $(id).addEventListener(id === 'q' ? 'input' : 'change', renderTasks); });
    document.querySelectorAll('#tasks th[data-sort]').forEach(function (th) {
      th.tabIndex = 0;
      var go = function () { var k = th.dataset.sort; S.sort = { key: k, dir: S.sort.key === k ? -S.sort.dir : 1 }; renderTasks(); };
      th.addEventListener('click', go);
      th.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
    });
    $('how').addEventListener('click', function () { var t = $('how-text'); t.hidden = !t.hidden; $('how').setAttribute('aria-expanded', t.hidden ? 'false' : 'true'); });
    setInterval(function () { if (document.visibilityState === 'visible') load(); }, 60000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
