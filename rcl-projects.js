// Rough Cut Labs extras: delete clients and projects from Settings → Projects.
// Nothing is lost: tasks under a deleted client or project move to "No client · No project",
// the built-in home for tasks that have no client (it is also the default in New task).
(function () {
  if (!(location.pathname === '/' || location.pathname === '/index.html')) return;
  var data = null, loading = false, pop = null, sig = '';

  function api(path, method) {
    return fetch('/api' + path, { method: method || 'GET', credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } })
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
      if (!last || last.querySelector('.rcl-del, .rcl-builtin')) return;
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
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn sm rcl-del';
      b.textContent = 'Delete';
      b.addEventListener('click', function (e) { e.stopPropagation(); open(b, p, tr); });
      last.appendChild(b);
    });
  }

  function close() { if (pop) { pop.remove(); pop = null; } }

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
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true, characterData: true });
    scan();
    document.addEventListener('click', close);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    window.addEventListener('resize', close);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
