/* Weekly Planner: drag a task to another week (changes its deadline) or to another person's row
   (changes who it is assigned to), and a quick-edit pencil on every card. Only for people who
   may edit tasks: "Edit briefs and deadlines" moves and edits dates, titles and priority;
   "Assign and reassign tasks" also changes the person. The server enforces the same rules. */
(function () {
  'use strict';
  var perms = null, people = null, drag = null, pop = null;
  var WEEK = { this: 0, next: 1, later: 2 };

  function api(path, opt) {
    opt = opt || {};
    var o = { credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } };
    if (opt.method) o.method = opt.method;
    if (opt.body) { o.body = JSON.stringify(opt.body); o.headers['Content-Type'] = 'application/json'; }
    return fetch('/api' + path, o).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; });
    });
  }
  function can(p) { return !!perms && perms.indexOf(p) !== -1; }
  function canEdit() { return can('tasks.edit'); }
  function canAssign() { return can('tasks.assign'); }
  function allowed() { return canEdit() || canAssign(); }

  function toast(msg, bad) {
    var t = document.createElement('div');
    t.className = 'rcl-ptoast' + (bad ? ' bad' : ''); t.textContent = msg; t.setAttribute('role', 'status');
    document.body.appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 300); }, 2800);
  }
  function refresh() { document.dispatchEvent(new Event('visibilitychange')); }   // the app reloads its data

  // ---------- dates (all local, YYYY-MM-DD) ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null; }
  function mondayOf(d) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function targetDate(col, current) {
    if (col === 'none') return null;
    var base = mondayOf(new Date()); base.setDate(base.getDate() + 7 * WEEK[col]);
    var cur = parse(current), wd = cur ? (cur.getDay() + 6) % 7 : 4;   // keep the weekday, else Friday
    base.setDate(base.getDate() + wd);
    return iso(base);
  }
  var LABEL = { this: 'this week', next: 'next week', later: 'a later week', none: 'no deadline' };

  // ---------- decorate ----------
  function groupMode() { var s = document.querySelector('select[aria-label="Group by"]'); return s ? s.value : 'assignee'; }
  function decorate() {
    var grid = document.querySelector('.planner');
    if (!grid || !allowed()) return;
    grid.querySelectorAll('.mini[data-task]').forEach(function (m) {
      if (m.dataset.rclP) return;
      m.dataset.rclP = '1'; m.draggable = true;
      m.addEventListener('dragstart', function (e) {
        drag = { id: +m.dataset.task, el: m };
        m.classList.add('rcl-dragging');
        try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', m.dataset.task); } catch (x) {}
        grid.classList.add('rcl-drag-on');
      });
      m.addEventListener('dragend', function () { m.classList.remove('rcl-dragging'); grid.classList.remove('rcl-drag-on'); clearDrop(); drag = null; });
      var pen = document.createElement('button');
      pen.type = 'button'; pen.className = 'rcl-pen'; pen.title = 'Quick edit'; pen.setAttribute('aria-label', 'Quick edit');
      pen.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M10.5 2.5l3 3L5 14H2v-3z"/></svg>';
      pen.addEventListener('click', function (e) { e.stopPropagation(); openEdit(m); });
      pen.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      pen.draggable = false;
      m.appendChild(pen);
    });
    grid.querySelectorAll('.planner-cell[data-col]').forEach(function (c) {
      if (c.dataset.rclD) return;
      c.dataset.rclD = '1';
      c.addEventListener('dragover', function (e) {
        if (!drag) return;
        if (c.dataset.col === 'overdue') return;   // can't plan into the past
        e.preventDefault(); e.dataTransfer.dropEffect = 'move';
        if (!c.classList.contains('rcl-drop')) { clearDrop(); c.classList.add('rcl-drop'); }
      });
      c.addEventListener('dragleave', function (e) { if (!c.contains(e.relatedTarget)) c.classList.remove('rcl-drop'); });
      c.addEventListener('drop', function (e) { e.preventDefault(); var d = drag; clearDrop(); if (d) drop(d.id, c); });
    });
  }
  function clearDrop() { document.querySelectorAll('.planner-cell.rcl-drop').forEach(function (c) { c.classList.remove('rcl-drop'); }); }

  function drop(id, cell) {
    var col = cell.dataset.col, person = +cell.dataset.person;
    if (col === 'overdue') { toast('Choose this week or later: overdue is calculated from the deadline.', true); return; }
    api('/tasks/' + id).then(function (t) {
      var body = {}, did = [];
      var due = targetDate(col, t.due_date);
      var curWeek = weekKey(t.due_date);
      if (canEdit() && (due || null) !== (t.due_date || null) && !(col !== 'none' && curWeek === col)) { body.due_date = due; did.push(LABEL[col]); }
      if (canAssign() && groupMode() === 'assignee') {
        var cur = t.assignee ? t.assignee.id : 0;
        if (person !== cur) { body.assignee_id = person || null; did.push(person ? 'reassigned' : 'unassigned'); }
      }
      if (!Object.keys(body).length) {
        if (!canEdit() && col !== weekKey(t.due_date)) toast('You can change who has a task, but not its deadline.', true);
        return;
      }
      return api('/tasks/' + id, { method: 'PATCH', body: body }).then(function () {
        toast('“' + t.title + '”: ' + did.join(' · ')); refresh();
      });
    }).catch(function (e) { toast(e.message, true); });
  }
  function weekKey(due) {
    if (!due) return 'none';
    var d = parse(due), mon = mondayOf(new Date());
    var diff = Math.floor((d - mon) / 86400000);
    if (diff < 0) return 'overdue';
    return diff < 7 ? 'this' : diff < 14 ? 'next' : 'later';
  }

  // ---------- quick edit ----------
  function closePop() { if (pop) { pop.remove(); pop = null; } }
  function field(label, node) { var l = document.createElement('label'); l.className = 'rcl-pf'; var s = document.createElement('span'); s.textContent = label; l.appendChild(s); l.appendChild(node); return l; }
  function openEdit(card) {
    closePop();
    var id = +card.dataset.task;
    pop = document.createElement('form'); pop.className = 'rcl-pedit'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Quick edit');
    pop.innerHTML = '<div class="rcl-pload">Loading…</div>';
    document.body.appendChild(pop);
    place(card);
    Promise.all([api('/tasks/' + id), people ? Promise.resolve(people) : api('/people').then(function (p) { people = p; return p; })]).then(function (r) {
      if (!pop) return;
      var t = r[0], list = r[1];
      pop.innerHTML = '';
      var title = document.createElement('input'); title.type = 'text'; title.maxLength = 200; title.value = t.title; title.disabled = !canEdit();
      var due = document.createElement('input'); due.type = 'date'; due.value = t.due_date || ''; due.disabled = !canEdit();
      var pr = document.createElement('select'); pr.disabled = !canEdit();
      [['urgent', 'Urgent'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']].forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; pr.appendChild(op); });
      pr.value = t.priority;
      pop.appendChild(field('Title', title));
      var row = document.createElement('div'); row.className = 'rcl-prow';
      row.appendChild(field('Deadline', due)); row.appendChild(field('Priority', pr));
      pop.appendChild(row);
      var who = null;
      if (canAssign()) {
        who = document.createElement('select');
        var none = document.createElement('option'); none.value = ''; none.textContent = 'Unassigned'; who.appendChild(none);
        list.filter(function (p) { return p.can_submit; }).forEach(function (p) { var op = document.createElement('option'); op.value = p.id; op.textContent = p.name; who.appendChild(op); });
        who.value = t.assignee ? String(t.assignee.id) : '';
        pop.appendChild(field('Assigned to', who));
      }
      var err = document.createElement('div'); err.className = 'rcl-perr'; err.hidden = true; pop.appendChild(err);
      var bar = document.createElement('div'); bar.className = 'rcl-pbar';
      var open = document.createElement('button'); open.type = 'button'; open.className = 'btn ghost sm'; open.textContent = 'Open full task';
      open.addEventListener('click', function () { closePop(); card.click(); });
      var cancel = document.createElement('button'); cancel.type = 'button'; cancel.className = 'btn sm'; cancel.textContent = 'Cancel'; cancel.addEventListener('click', closePop);
      var save = document.createElement('button'); save.type = 'submit'; save.className = 'btn primary sm'; save.textContent = 'Save';
      bar.appendChild(open); var sp = document.createElement('span'); sp.style.flex = '1'; bar.appendChild(sp); bar.appendChild(cancel); bar.appendChild(save);
      pop.appendChild(bar);
      pop.onsubmit = function (e) {
        e.preventDefault();
        var body = {};
        if (canEdit()) {
          if (title.value.trim() !== t.title) body.title = title.value.trim();
          if ((due.value || '') !== (t.due_date || '')) body.due_date = due.value || null;
          if (pr.value !== t.priority) body.priority = pr.value;
        }
        if (who && (who.value || '') !== (t.assignee ? String(t.assignee.id) : '')) body.assignee_id = who.value ? +who.value : null;
        if (!Object.keys(body).length) { closePop(); return; }
        save.disabled = true;
        api('/tasks/' + id, { method: 'PATCH', body: body }).then(function () { closePop(); toast('Saved “' + (body.title || t.title) + '”'); refresh(); })
          .catch(function (x) { err.textContent = x.message; err.hidden = false; save.disabled = false; });
      };
      title.focus();
      place(card);
    }).catch(function (e) { if (pop) pop.innerHTML = '<div class="rcl-perr">' + String(e.message).replace(/[<>&]/g, '') + '</div>'; });
  }
  function place(card) {
    if (!pop) return;
    var r = card.getBoundingClientRect(), w = 300;
    var left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    var top = r.bottom + 6; var h = pop.offsetHeight || 260;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    pop.style.left = left + 'px'; pop.style.top = top + 'px'; pop.style.width = w + 'px';
  }
  document.addEventListener('mousedown', function (e) { if (pop && !pop.contains(e.target) && !e.target.closest('.rcl-pen')) closePop(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
  window.addEventListener('hashchange', closePop);

  function start() {
    fetch('/api/auth/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      perms = (j && j.user && j.user.permissions) || [];
      decorate();
      new MutationObserver(decorate).observe(document.body, { childList: true, subtree: true });
    }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
