// Rough Cut Labs · Notes page.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var notes = [];
  var current = null;      // the note open in the editor
  var filter = 'all';
  var dirty = {};          // fields changed since the last save
  var saveTimer = null;
  var saving = null;

  function api(method, path, body, opts) {
    return fetch('/api' + path, Object.assign({
      method: method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rcl-studio' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }, opts || {})).then(function (r) {
      if (r.status === 401) { location.href = '/'; throw new Error('signed out'); }
      return r.json().then(function (j) {
        if (!r.ok) throw new Error(j.error || 'Something went wrong.');
        return j;
      });
    });
  }

  function toast(msg, err) {
    var t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.textContent = msg;
    $('toast-wrap').appendChild(t);
    setTimeout(function () { t.remove(); }, 3500);
  }

  function when(iso) {
    var d = new Date(iso), now = new Date();
    var mins = Math.round((now - d) / 60000);
    if (mins < 1) return 'Just now';
    if (mins < 60) return mins + ' min ago';
    if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { day: 'numeric', month: 'short', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
  }

  function initials(name) {
    return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join('');
  }

  // ---------- list ----------
  function visible() {
    var q = $('search').value.trim().toLowerCase();
    return notes.filter(function (n) {
      if (filter === 'mine' && !n.mine) return false;
      if (filter === 'shared' && !n.shared) return false;
      if (!q) return true;
      return (n.title + '\n' + n.body).toLowerCase().indexOf(q) !== -1;
    });
  }

  function renderList() {
    var list = $('list');
    var items = visible();
    list.innerHTML = '';
    if (!items.length) {
      var e = document.createElement('div');
      e.className = 'notes-list-empty';
      e.textContent = notes.length ? 'No notes match.' : 'No notes yet. Click "New note" to start one.';
      list.appendChild(e);
      return;
    }
    items.forEach(function (n) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'listitem');
      b.className = 'notes-item' + (current && current.id === n.id ? ' on' : '');
      var snippet = n.body.replace(/\s+/g, ' ').trim().slice(0, 120);
      var who = n.mine ? (n.shared ? 'Shared' : '') : (n.author ? n.author.name : '');
      b.innerHTML =
        '<span class="notes-item-title"></span>' +
        '<span class="notes-item-snippet"></span>' +
        '<span class="notes-item-meta"><span class="d"></span><span class="w"></span></span>';
      var titleEl = b.querySelector('.notes-item-title');
      if (n.pinned) titleEl.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-label="Pinned"><path d="M6 2h4l-.6 4 2.6 2.5H4L6.6 6z"/><path d="M8 8.5V14"/></svg>';
      titleEl.appendChild(document.createTextNode(n.title || 'Untitled'));
      b.querySelector('.notes-item-snippet').textContent = snippet || 'No text';
      b.querySelector('.d').textContent = when(n.updated_at);
      b.querySelector('.w').textContent = who;
      b.onclick = function () { open(n.id); };
      list.appendChild(b);
    });
  }

  // ---------- editor ----------
  function open(id, focusTitle) {
    flush();
    current = notes.find(function (n) { return n.id === id; }) || null;
    dirty = {};
    if (history.replaceState) history.replaceState(null, '', current ? '#' + current.id : location.pathname);
    document.body.classList.toggle('notes-open', !!current);
    $('empty').hidden = !!current;
    $('editor').hidden = !current;
    renderList();
    if (!current) return;
    var mine = current.mine;
    $('title').value = current.title;
    $('body').value = current.body;
    $('title').readOnly = $('body').readOnly = !mine;
    $('actions').hidden = !mine;
    $('readonly').hidden = mine;
    $('readonly').textContent = mine ? '' : 'Shared by ' + (current.author ? current.author.name : 'a teammate') + ' · read only';
    $('shared').checked = current.shared;
    setPinned(current.pinned);
    $('task-input').hidden = !mine;
    renderTask();
    renderDates();
    $('status').textContent = '';
    grow();
    if (focusTitle) $('title').focus();
  }

  function renderDates() {
    $('dates').textContent = 'Edited ' + when(current.updated_at).toLowerCase().replace(/^just now$/, 'just now');
  }

  function renderTask() {
    var t = current.task;
    var link = $('task-link');
    link.hidden = !t;
    $('task-x').hidden = !t || !current.mine;
    $('task-input').hidden = !!t || !current.mine;
    if (t) {
      link.textContent = 'RCL-' + t.id + ' · ' + t.title;
      link.href = '/#/board?task=' + t.id;
    }
    $('task-input').value = '';
  }

  function setPinned(on) {
    $('pin').setAttribute('aria-pressed', on ? 'true' : 'false');
    $('pin').classList.toggle('on', on);
    $('pin').querySelector('span').textContent = on ? 'Pinned' : 'Pin';
  }

  function grow() {
    var b = $('body');
    b.style.height = 'auto';
    b.style.height = Math.max(b.scrollHeight, 240) + 'px';
  }

  function change(field, value) {
    if (!current || !current.mine) return;
    current[field] = value;
    dirty[field] = value;
    $('status').textContent = 'Editing…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 700);
  }

  function flush(keepalive) {
    clearTimeout(saveTimer);
    if (!current || !Object.keys(dirty).length) return saving || Promise.resolve();
    var note = current, payload = dirty;
    dirty = {};
    $('status').textContent = 'Saving…';
    saving = api('PATCH', '/notes/' + note.id, payload, keepalive ? { keepalive: true } : undefined).then(function (saved) {
      Object.assign(note, { updated_at: saved.updated_at, task: saved.task });
      if (current === note) { $('status').textContent = 'Saved'; renderDates(); }
      sortNotes();
      renderList();
    }).catch(function (e) {
      // Put the unsaved fields back so the next save retries them.
      Object.keys(payload).forEach(function (k) { if (!(k in dirty)) dirty[k] = payload[k]; });
      if (current === note) $('status').textContent = 'Not saved';
      toast(e.message, true);
    }).finally(function () { saving = null; });
    return saving;
  }

  function sortNotes() {
    notes.sort(function (a, b) {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return a.updated_at < b.updated_at ? 1 : -1;
    });
  }

  // ---------- actions ----------
  function create() {
    flush();
    api('POST', '/notes', { title: '', body: '' }).then(function (n) {
      notes.unshift(n);
      if (filter === 'shared') setFilter('all');
      $('search').value = '';
      open(n.id, true);
    }).catch(function (e) { toast(e.message, true); });
  }

  function remove() {
    if (!current) return;
    var label = current.title ? '"' + current.title + '"' : 'this note';
    if (!confirm('Delete ' + label + '? This cannot be undone.')) return;
    var id = current.id;
    dirty = {};
    api('DELETE', '/notes/' + id).then(function () {
      notes = notes.filter(function (n) { return n.id !== id; });
      open(null);
      toast('Note deleted');
    }).catch(function (e) { toast(e.message, true); });
  }

  function setFilter(f) {
    filter = f;
    document.querySelectorAll('.notes-filter .tab').forEach(function (t) {
      var on = t.dataset.filter === f;
      t.classList.toggle('on', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    renderList();
  }

  function linkTask() {
    var v = $('task-input').value.trim();
    if (!v || !current) return;
    flush().then(function () {
      return api('PATCH', '/notes/' + current.id, { task: v });
    }).then(function (saved) {
      current.task = saved.task;
      current.updated_at = saved.updated_at;
      renderTask();
      renderDates();
    }).catch(function (e) { toast(e.message, true); });
  }

  function unlinkTask() {
    if (!current) return;
    api('PATCH', '/notes/' + current.id, { task: null }).then(function (saved) {
      current.task = null;
      current.updated_at = saved.updated_at;
      renderTask();
    }).catch(function (e) { toast(e.message, true); });
  }

  // ---------- start ----------
  function wire() {
    $('new-note').onclick = create;
    $('delete').onclick = remove;
    $('back').onclick = function () { open(null); };
    $('search').oninput = renderList;
    document.querySelectorAll('.notes-filter .tab').forEach(function (t) {
      t.onclick = function () { setFilter(t.dataset.filter); };
    });
    $('title').oninput = function () { change('title', $('title').value); renderList(); };
    $('title').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); $('body').focus(); } };
    $('body').oninput = function () { change('body', $('body').value); grow(); };
    $('shared').onchange = function () {
      change('shared', $('shared').checked);
      flush();
      toast($('shared').checked ? 'Shared with the team (read only for them)' : 'Only you can see this note now');
    };
    $('pin').onclick = function () { var on = !current.pinned; setPinned(on); change('pinned', on); flush(); };
    $('task-input').onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); linkTask(); } };
    $('task-input').onblur = linkTask;
    $('task-x').onclick = unlinkTask;
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); flush(); }
    });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(true); });
    window.addEventListener('pagehide', function () { flush(true); });
    window.addEventListener('beforeunload', function (e) {
      if (Object.keys(dirty).length) { flush(true); }
    });
  }

  function start() {
    wire();
    api('GET', '/auth/me').then(function (r) {
      var u = r.user;
      $('me-name').textContent = u.name;
      $('me-title').textContent = u.title || '';
      $('me-avatar').textContent = initials(u.name);
      if (u.color) $('me-avatar').style.background = u.color;
      return api('GET', '/notes');
    }).then(function (list) {
      notes = list;
      $('app').hidden = false;
      var id = parseInt((location.hash || '').slice(1), 10);
      if (id && notes.some(function (n) { return n.id === id; })) open(id); else renderList();
    }).catch(function (e) {
      if (e.message !== 'signed out') { $('app').hidden = false; toast(e.message, true); }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
