// Rough Cut Labs · Bulk actions. Choose tasks by deadline range (and stage / client / project / search),
// then delete them, approve them or mark them not approved in one go.
// Data: GET /api/bulk/tasks, POST /api/bulk/delete, POST /api/bulk/decide. Needs the "Bulk delete and decide tasks" permission.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = { data: null, sel: {} };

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
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function toast(msg, bad) {
    var t = el('div', 'rcl-mtoast', msg); if (bad) t.style.background = '#b3261e'; document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('on'); });
    setTimeout(function () { t.classList.remove('on'); setTimeout(function () { t.remove(); }, 250); }, 6000);
  }

  function visible() {
    var d = S.data, q = $('q').value.trim().toLowerCase(), c = $('f-client').value, pr = $('f-project').value, wait = $('f-wait').checked;
    return d.tasks.filter(function (t) {
      if (q && (t.title + ' ' + (t.client || '') + ' ' + (t.project || '') + ' ' + t.platform + ' ' + t.format).toLowerCase().indexOf(q) === -1) return false;
      if (c && (t.client || '') !== c) return false;
      if (pr && (t.project || '') !== pr) return false;
      if (wait && !t.awaiting) return false;
      return true;
    });
  }
  function selectedIds() { return Object.keys(S.sel).map(Number); }

  function fillSelect(sel, values) {
    var keep = sel.value; sel.length = 1;
    values.forEach(function (n) { var o = el('option', null, n); o.value = n; sel.appendChild(o); });
    sel.value = keep;
  }
  function renderFilters() {
    var d = S.data, cl = {}, pr = {};
    d.tasks.forEach(function (t) { if (t.client) cl[t.client] = 1; if (t.project) pr[t.project] = 1; });
    fillSelect($('f-client'), Object.keys(cl).sort()); fillSelect($('f-project'), Object.keys(pr).sort());
  }

  function renderList() {
    var d = S.data, list = $('list'), rows = visible();
    list.innerHTML = '';
    $('q-sub').textContent = plural(d.tasks.length, 'task') + ' in this date range' + (rows.length !== d.tasks.length ? ' · ' + rows.length + ' shown' : '');
    if (!rows.length) list.appendChild(el('p', 'as-empty', d.tasks.length ? 'No tasks match these filters.' : 'No tasks in this date range.'));
    rows.forEach(function (t) {
      var row = el('div', 'bk-row' + (S.sel[t.id] ? ' on' : ''));
      var cb = el('input'); cb.type = 'checkbox'; cb.checked = !!S.sel[t.id]; cb.setAttribute('aria-label', 'Select ' + t.title);
      cb.addEventListener('change', function () { if (cb.checked) S.sel[t.id] = 1; else delete S.sel[t.id]; row.classList.toggle('on', cb.checked); syncBar(); });
      var mid = el('div', 'as-mid');
      var a = el('a', 'as-title', t.title); a.href = '/#/board?task=' + t.id; mid.appendChild(a);
      mid.appendChild(el('span', 'as-meta', [t.client, t.project, t.platform, t.format].filter(Boolean).join(' · ') || 'No client'));
      var st = el('span', 'bk-stage' + (t.awaiting ? ' bk-wait' : ''), t.awaiting ? 'Waiting for approval' : t.stage_label);
      var due = el('span', 'as-due' + (t.due_date && t.due_date < d.today && t.stage !== 'delivered' ? ' late' : ''), fmt(t.due_date));
      var who = el('span', 'bk-who', t.assignees.length ? t.assignees.join(', ') : 'Unassigned');
      [cb, mid, st, due, who].forEach(function (x) { row.appendChild(x); });
      list.appendChild(row);
    });
    syncBar();
  }
  function syncBar() {
    var rows = visible(), n = selectedIds().length;
    var allOn = rows.length > 0 && rows.every(function (t) { return S.sel[t.id]; });
    $('all').checked = allOn; $('all').indeterminate = !allOn && rows.some(function (t) { return S.sel[t.id]; });
    $('sel-count').textContent = n ? plural(n, 'task') + ' selected' : 'Select all';
    ['go-approve', 'go-reject', 'go-delete'].forEach(function (id) { $(id).disabled = !n; });
  }

  function load() {
    var qs = [];
    if ($('f-from').value) qs.push('from=' + $('f-from').value);
    if ($('f-to').value) qs.push('to=' + $('f-to').value);
    if ($('f-stage').value) qs.push('stage=' + encodeURIComponent($('f-stage').value));
    return api('/bulk/tasks' + (qs.length ? '?' + qs.join('&') : '')).then(function (d) {
      S.data = d;
      if ($('f-stage').length === 1) d.stages.forEach(function (s) { var o = el('option', null, s.label); o.value = s.key; $('f-stage').appendChild(o); });
      var live = {}; d.tasks.forEach(function (t) { live[t.id] = 1; }); Object.keys(S.sel).forEach(function (id) { if (!live[id]) delete S.sel[id]; });
      renderFilters(); renderList(); $('error').hidden = true;
    }).catch(function (e) { if (e.message !== 'signed out') { $('error').textContent = e.message; $('error').hidden = false; } });
  }

  // ---------- confirmation windows ----------
  function ask(opts) {
    var wrap = el('div', 'bk-modal-wrap'), box = el('form', 'bk-modal'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', opts.title);
    box.appendChild(el('h3', null, opts.title)); box.appendChild(el('p', null, opts.text));
    var field = null;
    if (opts.field === 'text') { field = el('textarea'); field.placeholder = opts.placeholder || ''; box.appendChild(field); }
    if (opts.field === 'confirm') { field = el('input'); field.type = 'text'; field.placeholder = 'Type DELETE'; field.autocomplete = 'off'; box.appendChild(field); }
    var err = el('div', 'bk-err'); err.hidden = true; box.appendChild(err);
    var bar = el('div', 'bk-actions'), cancel = el('button', 'btn sm', 'Cancel'), go = el('button', 'btn primary sm' + (opts.danger ? ' bk-danger' : ''), opts.button); cancel.type = 'button'; go.type = 'submit';
    bar.appendChild(cancel); bar.appendChild(go); box.appendChild(bar); wrap.appendChild(box); document.body.appendChild(wrap);
    if (field) field.focus();
    function close() { wrap.remove(); }
    cancel.addEventListener('click', close);
    wrap.addEventListener('mousedown', function (e) { if (e.target === wrap) close(); });
    box.addEventListener('submit', function (e) {
      e.preventDefault();
      var v = field ? field.value.trim() : '';
      if (opts.field === 'confirm' && v !== 'DELETE') { err.textContent = 'Type DELETE exactly to confirm.'; err.hidden = false; return; }
      if (opts.field === 'text' && !v) { err.textContent = 'Add a note so the team knows what to change.'; err.hidden = false; return; }
      go.disabled = true; err.hidden = true;
      opts.run(v).then(close).catch(function (x) { err.textContent = x.message; err.hidden = false; go.disabled = false; });
    });
  }

  function done(msg) { S.sel = {}; toast(msg); return load(); }
  function skippedText(sk) {
    if (!sk || !sk.length) return '';
    var r = {}; sk.forEach(function (s) { r[s.reason] = (r[s.reason] || 0) + 1; });
    return ' · skipped ' + sk.length + ' (' + Object.keys(r).map(function (k) { return r[k] + ' ' + k.toLowerCase(); }).join(', ') + ')';
  }

  function start() {
    api('/auth/me').then(function (r) {
      var u = r.user, perms = u.permissions || [];
      if (perms.indexOf('tasks.bulk') === -1) { location.href = '/#/my-work'; return; }
      $('me-name').textContent = u.name; $('me-title').textContent = u.title || '';
      $('me-avatar').textContent = initials(u.name); if (u.color) $('me-avatar').style.background = u.color;
      document.querySelectorAll('.rcl-bulk-link, .rcl-assign-link, .rcl-import-link').forEach(function (a) { if (a.classList.contains('rcl-assign-link') && perms.indexOf('tasks.assign') === -1) return; if (a.classList.contains('rcl-import-link') && perms.indexOf('tasks.create') === -1) return; a.hidden = false; });
      if (perms.indexOf('work.oversee') !== -1 || perms.indexOf('users.manage') !== -1) document.querySelectorAll('.rcl-overview-link, .rcl-team-link').forEach(function (a) { a.hidden = false; });
      $('app').hidden = false;
      // quick date ranges
      var today = new Date(); today.setHours(0, 0, 0, 0);
      function addDays(n) { var x = new Date(today); x.setDate(x.getDate() + n); return x; }
      var monday = addDays(-((today.getDay() + 6) % 7));
      [['Today', today, today], ['This week', monday, addDays(-((today.getDay() + 6) % 7) + 6)], ['Last 7 days', addDays(-6), today], ['Last 30 days', addDays(-29), today], ['Next 7 days', today, addDays(6)], ['Next 30 days', today, addDays(29)],
       ['This month', new Date(today.getFullYear(), today.getMonth(), 1), new Date(today.getFullYear(), today.getMonth() + 1, 0)], ['Everything', null, null]].forEach(function (p) {
        var b = el('button', null, p[0]); b.type = 'button';
        b.addEventListener('click', function () { $('f-from').value = p[1] ? iso(p[1]) : ''; $('f-to').value = p[2] ? iso(p[2]) : ''; S.sel = {}; load(); });
        $('quick').appendChild(b);
      });
      load();
    }).catch(function (e) { if (e.message !== 'signed out') { $('app').hidden = false; $('error').textContent = e.message; $('error').hidden = false; } });

    ['f-from', 'f-to', 'f-stage'].forEach(function (id) { $(id).addEventListener('change', function () { S.sel = {}; load(); }); });
    ['f-client', 'f-project', 'f-wait'].forEach(function (id) { $(id).addEventListener('change', function () { if (S.data) renderList(); }); });
    $('q').addEventListener('input', function () { if (S.data) renderList(); });
    $('all').addEventListener('change', function () { visible().forEach(function (t) { if ($('all').checked) S.sel[t.id] = 1; else delete S.sel[t.id]; }); renderList(); });

    $('go-approve').addEventListener('click', function () {
      var ids = selectedIds();
      ask({ title: 'Approve ' + plural(ids.length, 'task') + '?', text: 'Every selected task that is waiting for approval is approved at every stage and moves to Ready to Deliver. Tasks that are not waiting for approval are left as they are.', button: 'Approve',
        run: function () { return api('/bulk/decide', 'POST', { task_ids: ids, decision: 'approved' }).then(function (r) { return done('Approved ' + plural(r.done, 'task') + skippedText(r.skipped)); }); } });
    });
    $('go-reject').addEventListener('click', function () {
      var ids = selectedIds();
      ask({ title: 'Mark ' + plural(ids.length, 'task') + ' not approved?', text: 'Every selected task that is waiting for approval goes back to Changes Requested, and the people on it are told why. Tasks that are not waiting for approval are left as they are.', field: 'text', placeholder: 'What needs to change?', button: 'Not approved',
        run: function (note) { return api('/bulk/decide', 'POST', { task_ids: ids, decision: 'changes_requested', feedback: note }).then(function (r) { return done('Sent back ' + plural(r.done, 'task') + skippedText(r.skipped)); }); } });
    });
    $('go-delete').addEventListener('click', function () {
      var ids = selectedIds();
      ask({ title: 'Delete ' + plural(ids.length, 'task') + '?', text: 'This permanently deletes the selected tasks with their versions, reviews, comments and chats. It cannot be undone.', field: 'confirm', button: 'Delete ' + plural(ids.length, 'task'), danger: true,
        run: function (v) { return api('/bulk/delete', 'POST', { task_ids: ids, confirm: v }).then(function (r) { return done('Deleted ' + plural(r.deleted, 'task') + (r.skipped ? ' · skipped ' + r.skipped : '')); }); } });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
