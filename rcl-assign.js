// Rough Cut Labs · Assign work. The queue of tasks nobody is assigned to, the team's workload, and
// ways to hand the tasks out: pick a person for one task, assign the selected tasks to one person,
// or "Allot evenly" (each task goes to whoever, among the ticked people, has the fewest open tasks).
// Data: GET /api/allot/overview, POST /api/allot. For people who may create and assign tasks.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = { data: null, sel: {}, pool: null };

  function api(path, method, body, tries) {
    tries = tries || 0;
    return fetch('/api' + path, { method: method || 'GET', credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
      if (r.status === 401) { location.href = '/'; throw new Error('signed out'); }
      // reading is safe to repeat: on a busy moment wait a little and ask again
      if (r.status >= 500 && (!method || method === 'GET') && tries < 3) return new Promise(function (res) { setTimeout(res, 700 * (tries + 1)); }).then(function () { return api(path, method, body, tries + 1); });
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; });
    });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
  function initials(n) { return (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join(''); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function fmt(d) { return d ? new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No deadline'; }
  function toast(msg, bad) {
    var t = el('div', 'rcl-mtoast', msg); if (bad) t.style.background = '#b3261e'; document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('on'); });
    setTimeout(function () { t.classList.remove('on'); setTimeout(function () { t.remove(); }, 250); }, 5000);
  }

  // The format is one of Video / Static / Other; searching the old names still finds them.
  var ALIAS = { Video: 'reel reels short shorts long video videos youtube', Static: 'carousel carousels insight insights graphic static post card', Other: 'text poll story article' };
  function canTake(p, t) { return p.project_access === 'all' || (Array.isArray(p.project_access) && p.project_access.indexOf(t.project_id) !== -1); }

  function visible() {
    var d = S.data, q = $('q').value.trim().toLowerCase(), c = $('f-client').value, pr = $('f-project').value, pl = $('f-platform').value, fm = $('f-format').value, from = $('f-from').value, to = $('f-to').value;
    return d.tasks.filter(function (t) {
      if (q && (t.title + ' ' + (t.client || '') + ' ' + (t.project || '') + ' ' + (t.platform || '') + ' ' + (t.format || '') + ' ' + ALIAS[t.format || '']).toLowerCase().indexOf(q) === -1) return false;
      if (pl && (t.platform || '') !== pl) return false;
      if (fm && (t.format || '') !== fm) return false;
      if (c && (t.client || '') !== c) return false;
      if (pr && (t.project || '') !== pr) return false;
      if (from && (!t.due_date || t.due_date < from)) return false;
      if (to && (!t.due_date || t.due_date > to)) return false;
      return true;
    });
  }

  function renderFilters() {
    var d = S.data, fc = $('f-client'), fp = $('f-project'), kc = fc.value, kp = fp.value;
    var clients = {}, projects = {};
    d.tasks.forEach(function (t) { if (t.client) clients[t.client] = 1; if (t.project) projects[t.project] = 1; });
    fc.length = 1; Object.keys(clients).sort().forEach(function (n) { var o = el('option', null, n); o.value = n; fc.appendChild(o); }); fc.value = kc;
    fp.length = 1; Object.keys(projects).sort().forEach(function (n) { var o = el('option', null, n); o.value = n; fp.appendChild(o); }); fp.value = kp;
    var fpl = $('f-platform'), ffm = $('f-format'), kpl = fpl.value, kfm = ffm.value, pls = {}, fms = {};
    d.tasks.forEach(function (t) { if (t.platform) pls[t.platform] = 1; if (t.format) fms[t.format] = 1; });
    fpl.length = 1; Object.keys(pls).sort().forEach(function (n) { var o = el('option', null, n); o.value = n; fpl.appendChild(o); }); fpl.value = kpl;
    ffm.length = 1; Object.keys(fms).sort().forEach(function (n) { var o = el('option', null, n); o.value = n; ffm.appendChild(o); }); ffm.value = kfm;
    var to = $('to'), kt = to.value; to.length = 1;
    d.people.forEach(function (p) { var o = el('option', null, p.name); o.value = String(p.id); to.appendChild(o); }); to.value = kt;
  }

  function renderList() {
    var d = S.data, list = $('list'), rows = visible();
    list.innerHTML = '';
    $('q-sub').textContent = plural(d.tasks.length, 'unassigned task') + (rows.length !== d.tasks.length ? ' · ' + rows.length + ' shown' : '');
    if (!rows.length) {
      list.appendChild(el('p', 'as-empty', d.tasks.length ? 'No tasks match these filters.' : 'Everything is assigned. New tasks without an assignee will show up here.'));
    }
    rows.forEach(function (t) {
      var row = el('div', 'as-row' + (S.sel[t.id] ? ' on' : ''));
      var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!S.sel[t.id]; cb.setAttribute('aria-label', 'Select ' + t.title);
      cb.addEventListener('change', function () { if (cb.checked) S.sel[t.id] = 1; else delete S.sel[t.id]; row.classList.toggle('on', cb.checked); syncBar(); });
      var mid = el('div', 'as-mid');
      var a = el('a', 'as-title', t.title); a.href = '/#/board?task=' + t.id;
      mid.appendChild(a);
      var meta = el('span', 'as-meta', [t.client, t.project].filter(Boolean).join(' · ') || 'No client');
      mid.appendChild(meta);
      if (t.platform || t.format) mid.appendChild(el('span', 'as-fmt', [t.platform, t.format].filter(Boolean).join(' · ')));
      var due = el('span', 'as-due' + (t.due_date && t.due_date < d.today ? ' late' : ''), fmt(t.due_date) + (t.due_date && t.due_date < d.today ? ' · overdue' : ''));
      var pri = el('span', 'as-pri ' + t.priority, t.priority);
      var sel = el('select', 'select as-pick'); sel.setAttribute('aria-label', 'Assign ' + t.title + ' to');
      sel.appendChild(Object.assign(el('option', null, 'Assign to…'), { value: '' }));
      d.people.forEach(function (p) { if (!canTake(p, t)) return; var o = el('option', null, p.name + ' (' + p.open + ' open)'); o.value = String(p.id); sel.appendChild(o); });
      sel.addEventListener('change', function () { if (sel.value) assign([t.id], { to: +sel.value }); });
      [cb, mid, due, pri, sel].forEach(function (x) { row.appendChild(x); });
      list.appendChild(row);
    });
    syncBar();
  }

  function selectedIds() { return Object.keys(S.sel).map(Number); }
  function syncBar() {
    var rows = visible(), ids = selectedIds(), n = ids.length;
    var allOn = rows.length > 0 && rows.every(function (t) { return S.sel[t.id]; });
    $('all').checked = allOn; $('all').indeterminate = !allOn && rows.some(function (t) { return S.sel[t.id]; });
    $('sel-count').textContent = n ? plural(n, 'task') + ' selected' : 'Select all';
    $('go-to').disabled = !n || !$('to').value; $('go-even').disabled = !n || !pool().length;
    $('go-even').textContent = n ? 'Allot ' + n + ' evenly' : 'Allot evenly';
  }

  function pool() { return S.data.people.filter(function (p) { return S.pool[p.id]; }).map(function (p) { return p.id; }); }
  function renderTeam() {
    var d = S.data, box = $('team'); box.innerHTML = '';
    var max = Math.max.apply(null, d.people.map(function (p) { return p.open; }).concat([1]));
    if (!d.people.length) box.appendChild(el('p', 'as-empty', 'Nobody can take work yet. Give someone the "Add Drive links and submit versions" permission.'));
    d.people.forEach(function (p) {
      var row = el('label', 'as-person');
      var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!S.pool[p.id];
      cb.addEventListener('change', function () { S.pool[p.id] = cb.checked; syncBar(); });
      var av = el('span', 'ov-av sm', initials(p.name)); if (p.color) av.style.background = p.color;
      var who = el('span', 'as-who'); who.appendChild(el('b', null, p.name)); who.appendChild(el('span', null, p.title || 'Team member'));
      var bar = el('span', 'as-bar-w'), fill = el('i'); fill.style.width = Math.round(100 * p.open / max) + '%'; bar.appendChild(fill);
      var n = el('span', 'as-n', String(p.open)); n.title = plural(p.open, 'open task');
      row.appendChild(cb); row.appendChild(av); row.appendChild(who); row.appendChild(bar); row.appendChild(n);
      if (p.overdue) row.appendChild(el('span', 'as-late', p.overdue + ' late'));
      box.appendChild(row);
    });
  }

  function assign(ids, body) {
    if (!ids.length) return;
    api('/allot', 'POST', Object.assign({ task_ids: ids }, body)).then(function (r) {
      var who = r.by_person.map(function (p) { return p.name + ' ' + p.n; }).join(', ');
      toast(r.assigned ? 'Assigned ' + plural(r.assigned, 'task') + (who ? ' · ' + who : '') + (r.skipped.length ? ' · ' + r.skipped.length + ' skipped' : '') : 'Nothing assigned' + (r.skipped[0] ? ': ' + r.skipped[0].reason : ''), !r.assigned);
      ids.forEach(function (id) { delete S.sel[id]; });
      return load();
    }).catch(function (e) { toast(e.message, true); renderList(); });
  }

  function load() {
    return api('/allot/overview').then(function (d) {
      S.data = d;
      if (!S.pool) { S.pool = {}; d.people.forEach(function (p) { S.pool[p.id] = true; }); }
      d.people.forEach(function (p) { if (!(p.id in S.pool)) S.pool[p.id] = true; });
      var live = {}; d.tasks.forEach(function (t) { live[t.id] = 1; }); Object.keys(S.sel).forEach(function (id) { if (!live[id]) delete S.sel[id]; });
      renderFilters(); renderList(); renderTeam();
      $('error').hidden = true;
    }).catch(function (e) { if (e.message !== 'signed out') { $('error').textContent = e.message; $('error').hidden = false; } });
  }

  function start() {
    api('/auth/me').then(function (r) {
      var u = r.user, perms = u.permissions || [];
      if (perms.indexOf('tasks.assign') === -1) { location.href = '/#/my-work'; return; }
      $('me-name').textContent = u.name; $('me-title').textContent = u.title || '';
      $('me-avatar').textContent = initials(u.name); if (u.color) $('me-avatar').style.background = u.color;
      document.querySelectorAll('.rcl-assign-link, .rcl-import-link').forEach(function (a) { a.hidden = false; });
      if (perms.indexOf('work.oversee') !== -1 || perms.indexOf('users.manage') !== -1) document.querySelectorAll('.rcl-overview-link, .rcl-team-link').forEach(function (a) { a.hidden = false; });
      $('app').hidden = false;
      load();
    }).catch(function (e) { if (e.message !== 'signed out') { $('app').hidden = false; $('error').textContent = e.message; $('error').hidden = false; } });
    ['q', 'f-client', 'f-project', 'f-platform', 'f-format', 'f-from', 'f-to'].forEach(function (id) { $(id).addEventListener(id === 'q' ? 'input' : 'change', function () { if (S.data) renderList(); }); });
    $('all').addEventListener('change', function () { visible().forEach(function (t) { if ($('all').checked) S.sel[t.id] = 1; else delete S.sel[t.id]; }); renderList(); });
    $('to').addEventListener('change', syncBar);
    $('go-to').addEventListener('click', function () { assign(selectedIds(), { to: +$('to').value }); });
    $('go-even').addEventListener('click', function () { assign(selectedIds(), { pool: pool() }); });
    setInterval(function () { if (document.visibilityState === 'visible' && S.data && !document.activeElement.matches('select, input')) load(); }, 30000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
