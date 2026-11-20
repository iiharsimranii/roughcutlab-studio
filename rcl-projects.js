// Rough Cut Labs extras: edit and delete clients and projects in Settings → Projects.
// Edit (rename a project, move it to another client, or rename a client everywhere) is for
// administrators and Creative Heads; Delete is for administrators only.
// Nothing is lost: tasks under a deleted client or project move to "No client · No project",
// the built-in home for tasks that have no client (it is also the default in New task).
(function () {
  if (!(location.pathname === '/' || location.pathname === '/index.html')) return;
  var data = null, loading = false, pop = null, sig = '', canDelete = false;

  function api(path, method, body) {
    var o = { method: method || 'GET', credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } };
    if (body) { o.body = JSON.stringify(body); o.headers['Content-Type'] = 'application/json'; }
    return fetch('/api' + path, o)
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; }); });
  }
  function toast(msg, bad) {
    var t = document.createElement('div');
    t.className = 'rcl-toast' + (bad ? ' bad' : '');
    t.setAttribute('role', 'status');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4000);
  }

  function table() {
    var t = null;
    document.querySelectorAll('table.table').forEach(function (tb) {
      var h = Array.prototype.map.call(tb.querySelectorAll('thead th'), function (th) { return th.textContent.trim(); });
      if (h[0] === 'Client' && h[1] === 'Project' && h[2] === 'Tasks') t = tb;
    });
    return t;
  }

  function scan() {
    var tb = table();
    if (!tb) { data = null; sig = ''; return; }
    var rows = tb.querySelectorAll('tbody tr');
    var s = Array.prototype.map.call(rows, function (r) { return r.cells[0].textContent + '|' + r.cells[1].textContent + '|' + r.cells[2].textContent; }).join('\n');
    if (s !== sig && !loading) {
      sig = s; loading = true;
      api('/admin/projects').then(function (d) { data = d; loading = false; decorate(); }).catch(function () { loading = false; });
      return;
    }
    decorate();
  }

  function decorate() {
    var tb = table();
    if (!tb || !data) return;
    Array.prototype.forEach.call(tb.querySelectorAll('tbody tr'), function (tr, i) {
      var p = data.projects[i];
      var last = tr.cells[tr.cells.length - 1];
      if (!last || last.querySelector('.rcl-del, .rcl-builtin, .rcl-edit')) return;
      // Only act when the row really is this project (same client, name and count).
      if (!p || tr.cells[0].textContent.trim() !== p.client_name || tr.cells[1].textContent.trim() !== p.name) return;
      if (+p.is_blank) {
        var tag = document.createElement('span');
        tag.className = 'rcl-builtin';
        tag.textContent = 'Built-in';
        tag.title = 'Tasks without a client live here. It cannot be deleted.';
        last.appendChild(tag);
        return;
      }
      var ed = document.createElement('button');
      ed.type = 'button'; ed.className = 'btn sm rcl-edit'; ed.textContent = 'Edit';
      ed.addEventListener('click', function (e) { e.stopPropagation(); edit(ed, p); });
      last.appendChild(ed);
      if (!canDelete) return;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn sm rcl-del';
      b.textContent = 'Delete';
      b.addEventListener('click', function (e) { e.stopPropagation(); open(b, p, tr); });
      last.appendChild(b);
    });
  }

  function close() { if (pop) { pop.remove(); pop = null; } }

  // Edit a project: its name, and which client it belongs to. Typing a client that already
  // exists moves the project there; typing a new name makes a new client, unless the box
  // "Rename this client for all its projects" is ticked.
  function edit(btn, p) {
    close();
    pop = document.createElement('form');
    pop.className = 'rcl-edit-pop';
    pop.addEventListener('click', function (e) { e.stopPropagation(); });
    pop.innerHTML = '<label>Project name<input type="text" name="name" maxlength="120" required></label>' +
      '<label>Client<input type="text" name="client" maxlength="120" list="rcl-clients" required></label>' +
      '<datalist id="rcl-clients"></datalist>' +
      '<label class="rcl-edit-all" hidden><input type="checkbox" name="all"> Rename this client for all its projects</label>' +
      '<div class="rcl-edit-err" hidden></div>' +
      (canDelete ? '<div class="rcl-danger"><b>Reset tasks</b><span class="rcl-danger-note">Deletes the tasks only. The project and client stay.</span>' +
        '<button type="button" class="btn sm rcl-danger-btn" data-k="project"></button>' +
        '<button type="button" class="btn sm rcl-danger-btn" data-k="client"></button></div>' : '') +
      '<div class="rcl-edit-bar"><button type="button" class="btn sm rcl-edit-cancel">Cancel</button><button type="submit" class="btn primary sm">Save</button></div>';
    var f = pop;
    f.name.value = p.name; f.client.value = p.client_name;
    var dl = f.querySelector('datalist');
    (data.clients || []).forEach(function (c) { var o = document.createElement('option'); o.value = c.name; dl.appendChild(o); });
    var allRow = f.querySelector('.rcl-edit-all');
    var exists = function (n) { return (data.clients || []).some(function (c) { return c.name.toLowerCase() === n.trim().toLowerCase(); }); };
    f.client.addEventListener('input', function () {
      var v = f.client.value.trim();
      allRow.hidden = !(v && v.toLowerCase() !== p.client_name.toLowerCase() && !exists(v));
    });
    f.querySelector('.rcl-edit-cancel').addEventListener('click', close);
    if (canDelete) {
      var sib = data.projects.filter(function (x) { return x.client_id === p.client_id; });
      var cTasks = sib.reduce(function (n, x) { return n + (+x.task_count); }, 0), pTasks = +p.task_count;
      var pl = function (n) { return n + ' task' + (n === 1 ? '' : 's'); };
      var bp = f.querySelector('[data-k=project]'), bc = f.querySelector('[data-k=client]');
      bp.textContent = pTasks ? 'Delete all ' + pl(pTasks) + ' in this project' : 'This project has no tasks';
      bc.textContent = cTasks ? 'Delete all ' + pl(cTasks) + ' for client ' + p.client_name : 'This client has no tasks';
      bp.disabled = !pTasks; bc.disabled = !cTasks; bc.hidden = sib.length < 2 && cTasks === pTasks;
      var wipe = function (path, count, what) {
        var typed = window.prompt('This permanently deletes ' + pl(count) + ' in ' + what + ', with their versions, comments, reviews and chats. It cannot be undone.\n\nThe project and client stay.\n\nType DELETE to confirm.');
        if (typed === null) return;
        if (typed.trim() !== 'DELETE') { toast('Nothing deleted: you did not type DELETE', true); return; }
        api(path, 'POST', { confirm: 'DELETE' }).then(function (r) { close(); toast('Deleted ' + pl(r.deleted)); data = null; sig = ''; scan(); }).catch(function (x) { toast(x.message, true); });
      };
      bp.addEventListener('click', function () { wipe('/admin/projects/' + p.id + '/reset-tasks', pTasks, 'the project “' + p.name + '”'); });
      bc.addEventListener('click', function () { wipe('/admin/clients/' + p.client_id + '/reset-tasks', cTasks, 'every project of “' + p.client_name + '”'); });
    }
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = f.name.value.trim(), client = f.client.value.trim(), err = f.querySelector('.rcl-edit-err');
      err.hidden = true;
      var jobs = [], renameAll = f.all.checked && !allRow.hidden;
      if (renameAll) {
        if (client !== p.client_name) jobs.push(['/admin/clients/' + p.client_id, { name: client }]);
        if (name !== p.name) jobs.push(['/admin/projects/' + p.id, { name: name }]);
      } else {
        var body = {};
        if (name !== p.name) body.name = name;
        if (client !== p.client_name) body.client_name = client;
        if (Object.keys(body).length) jobs.push(['/admin/projects/' + p.id, body]);
      }
      if (!jobs.length) { close(); return; }
      jobs.reduce(function (chain, j) { return chain.then(function () { return api(j[0], 'PATCH', j[1]); }); }, Promise.resolve())
        .then(function () { close(); toast('Saved'); data = null; sig = ''; scan(); })
        .catch(function (x) { err.textContent = x.message; err.hidden = false; });
    });
    document.body.appendChild(pop);
    var r = btn.getBoundingClientRect(), w = 340;
    pop.style.width = w + 'px';
    pop.style.top = (r.bottom + 6 + window.scrollY) + 'px';
    pop.style.left = Math.max(12, Math.min(r.right - w, window.innerWidth - w - 12)) + 'px';
    f.name.focus(); f.name.select();
  }

  function open(btn, p, tr) {
    close();
    var siblings = data.projects.filter(function (x) { return x.client_id === p.client_id; });
    var clientTasks = siblings.reduce(function (n, x) { return n + (+x.task_count); }, 0);
    var plural = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
    pop = document.createElement('div');
    pop.className = 'rcl-del-pop';
    pop.addEventListener('click', function (e) { e.stopPropagation(); });
    pop.innerHTML = '<button type="button" data-k="project"><b></b><span></span></button>' +
      '<button type="button" data-k="client"><b></b><span></span></button>';
    var a = pop.children[0], c = pop.children[1];
    a.querySelector('b').textContent = 'Delete project “' + p.name + '”';
    a.querySelector('span').textContent = (+p.task_count ? plural(+p.task_count, 'task') + ' move to No client · No project' : 'It has no tasks') +
      (siblings.length === 1 ? '. The client goes too, as it has no other projects.' : '.');
    c.querySelector('b').textContent = 'Delete client “' + p.client_name + '”';
    c.querySelector('span').textContent = 'With ' + plural(siblings.length, 'project') + (clientTasks ? '. ' + plural(clientTasks, 'task') + ' move to No client · No project.' : ', no tasks.');
    a.onclick = function () { run('/admin/projects/' + p.id, 'Delete the project “' + p.name + '”?', [p]); };
    c.onclick = function () { run('/admin/clients/' + p.client_id, 'Delete the client “' + p.client_name + '” and all ' + plural(siblings.length, 'project') + '?', siblings); };
    document.body.appendChild(pop);
    var r = btn.getBoundingClientRect();
    var w = 320;
    pop.style.width = w + 'px';
    pop.style.top = (r.bottom + 6 + window.scrollY) + 'px';
    pop.style.left = Math.max(12, Math.min(r.right - w, window.innerWidth - w - 12)) + 'px';
  }

  function run(path, question, gone) {
    close();
    if (!window.confirm(question + '\n\nTasks are kept: they move to No client · No project.')) return;
    api(path, 'DELETE').then(function (r) {
      var ids = gone.map(function (x) { return x.id; });
      // Hide the deleted rows now; the studio reloads the list on its own shortly after.
      var tb = table();
      if (tb && data) Array.prototype.forEach.call(tb.querySelectorAll('tbody tr'), function (tr, i) {
        if (data.projects[i] && ids.indexOf(data.projects[i].id) !== -1) tr.style.display = 'none';
      });
      toast('Deleted' + (r.moved ? '. ' + r.moved + ' task' + (r.moved === 1 ? '' : 's') + ' moved to No client · No project.' : '.'));
    }).catch(function (e) { toast(e.message, true); });
  }

  function start() {
    fetch('/api/auth/me', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      canDelete = !!(j && j.user && (j.user.permissions || []).indexOf('users.manage') !== -1);
      sig = ''; scan();
    }).catch(function () {});
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, characterData: true });
    scan();
    document.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', close);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
