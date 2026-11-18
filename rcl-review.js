// Rough Cut Labs · Timecoded review notes, shown inside the task panel above the brief.
// Type "0:12 hold the product turn longer" (a leading timecode is optional) and press Enter.
// Each note is a checkbox; ticking records the version it was fixed in.
(function () {
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;

  var state = { taskId: null, data: null, showDone: false, host: null, busy: false };
  var TC = /^\s*((?:\d{1,2}:)?\d{1,3}:\d{2}(?:[.,]\d{1,3})?)\s*[-–—:]?\s*/;

  function api(method, path, body) {
    return fetch('/api' + path, {
      method: method, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rcl-studio' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; }); });
  }

  function fmt(sec) {
    if (sec === null || sec === undefined) return '';
    var s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0');
  }

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }

  function taskIdFromPanel() {
    var key = document.querySelector('.panel .panel-head .key');
    var m = key && /(\d+)/.exec(key.textContent);
    return m ? parseInt(m[1], 10) : null;
  }

  // ---------- mounting inside the panel ----------
  function mount() {
    var panelMain = document.querySelector('.panel .panel-main');
    var id = taskIdFromPanel();
    if (!panelMain || !id) { state.host = null; state.taskId = null; return; }
    // Place it right before the "Brief" section. Fall back to the end of the panel.
    var brief = Array.prototype.find.call(panelMain.children, function (c) { return c.tagName === 'SECTION' && /^\s*Brief/.test(c.textContent); });
    var host = panelMain.querySelector(':scope > .rcl-review');
    if (!host) {
      host = el('section', 'rcl-review');
      if (brief) brief.insertAdjacentElement('beforebegin', host); else panelMain.appendChild(host);
    }
    state.host = host;
    if (state.taskId !== id) { state.taskId = id; state.data = null; state.showDone = false; load(); }
    else if (!host.firstChild) render();
  }

  function load() {
    var id = state.taskId;
    return api('GET', '/tasks/' + id + '/review-notes').then(function (d) {
      if (state.taskId !== id) return;
      state.data = d; render();
    }).catch(function () { if (state.host) state.host.hidden = true; });   // e.g. no access to this task
  }

  // ---------- rendering ----------
  function render() {
    var host = state.host;
    if (!host) return;
    host.hidden = false;
    var d = state.data;
    // Keep what you are typing across re-renders.
    var old = host.querySelector('.rcl-review-input');
    var typed = old ? old.value : '';
    var hadFocus = old && document.activeElement === old;
    host.innerHTML = '';

    var head = el('div', 'rcl-review-head');
    head.appendChild(el('b', '', 'Review notes'));
    if (d) {
      var open = d.notes.filter(function (n) { return !n.resolved; }).length;
      var total = d.notes.length;
      head.appendChild(el('span', 'rcl-review-count' + (open ? ' open' : total ? ' clear' : ''), !total ? 'None yet' : open ? open + ' open' : 'All done'));
      if (total) {
        var bar = el('span', 'rcl-review-bar');
        var fill = el('i'); fill.style.width = Math.round(((total - open) / total) * 100) + '%';
        bar.appendChild(fill); head.appendChild(bar);
      }
    }
    host.appendChild(head);

    var form = el('form', 'rcl-review-form');
    var input = el('input', 'rcl-review-input');
    input.type = 'text';
    input.placeholder = 'Add a note, e.g. 0:12 hold the product turn longer';
    input.setAttribute('aria-label', 'Add a review note');
    input.maxLength = 2000;
    input.value = typed;
    var add = el('button', 'btn sm primary', 'Add');
    add.type = 'submit';
    form.appendChild(input); form.appendChild(add);
    form.onsubmit = function (e) { e.preventDefault(); submit(input); };
    host.appendChild(form);
    var hint = el('div', 'rcl-review-hint');
    hint.textContent = 'Start with a timecode (0:12 or 1:02:03) to pin the note to a moment. Tick a note when it is fixed.';
    host.appendChild(hint);
    if (hadFocus) setTimeout(function () { input.focus(); }, 0);

    if (!d) { host.appendChild(el('div', 'rcl-review-empty', 'Loading…')); return; }
    var openNotes = d.notes.filter(function (n) { return !n.resolved; });
    var doneNotes = d.notes.filter(function (n) { return n.resolved; });
    if (!d.notes.length) host.appendChild(el('div', 'rcl-review-empty', 'No notes yet. Reviewers add notes while watching a version; the editor ticks them off as they fix them.'));
    var list = el('ul', 'rcl-review-list');
    openNotes.forEach(function (n) { list.appendChild(row(n)); });
    host.appendChild(list);

    if (doneNotes.length) {
      var toggle = el('button', 'rcl-review-toggle', (state.showDone ? 'Hide' : 'Show') + ' ' + doneNotes.length + ' done');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', state.showDone ? 'true' : 'false');
      toggle.onclick = function () { state.showDone = !state.showDone; render(); };
      host.appendChild(toggle);
      if (state.showDone) {
        var dl = el('ul', 'rcl-review-list done');
        doneNotes.forEach(function (n) { dl.appendChild(row(n)); });
        host.appendChild(dl);
      }
    }
  }

  function row(n) {
    var li = el('li', 'rcl-review-row' + (n.resolved ? ' done' : ''));
    var box = el('input'); box.type = 'checkbox'; box.checked = n.resolved;
    box.setAttribute('aria-label', (n.resolved ? 'Mark not done: ' : 'Mark done: ') + n.body);
    box.onchange = function () { patch(n.id, { resolved: box.checked }); };
    li.appendChild(box);

    var main = el('div', 'rcl-review-main');
    var line = el('div', 'rcl-review-line');
    line.appendChild(el('span', 'rcl-review-tc' + (n.timecode === null ? ' none' : ''), n.timecode === null ? 'General' : fmt(n.timecode)));
    var text = el('span', 'rcl-review-text', n.body);
    line.appendChild(text);
    main.appendChild(line);

    var meta = el('div', 'rcl-review-meta');
    var who = n.author ? n.author.name : 'Someone';
    meta.appendChild(el('span', '', who + (n.version ? ' · ' + n.version : '')));
    if (n.resolved) meta.appendChild(el('span', 'rcl-review-fixed', 'Done' + (n.resolved_version ? ' in ' + n.resolved_version : '') + (n.resolved_by ? ' by ' + n.resolved_by.name.split(' ')[0] : '')));
    else if (state.data && state.data.current_version && n.version && n.version !== state.data.current_version) meta.appendChild(el('span', 'rcl-review-carry', 'From ' + n.version + ' · still open'));
    main.appendChild(meta);
    li.appendChild(main);

    if (n.mine) {
      var del = el('button', 'rcl-review-del', '×');
      del.type = 'button'; del.title = 'Delete note'; del.setAttribute('aria-label', 'Delete note');
      del.onclick = function () { if (confirm('Delete this note?')) remove(n.id); };
      li.appendChild(del);
    }
    return li;
  }

  // ---------- actions ----------
  function submit(input) {
    var raw = input.value;
    if (!raw.trim() || state.busy) return;
    var m = TC.exec(raw);
    var tc = m ? m[1].replace(',', '.') : null;
    var body = (m ? raw.slice(m[0].length) : raw).trim();
    if (!body) { alert('Add some text after the timecode.'); return; }
    var id = state.taskId;
    state.busy = true;
    api('POST', '/tasks/' + id + '/review-notes', { timecode: tc, body: body }).then(function (d) {
      if (state.taskId === id) { state.data = d; render(); var i = state.host && state.host.querySelector('.rcl-review-input'); if (i) i.value = ''; if (i) i.focus(); }
    }).catch(function (e) { alert(e.message); }).then(function () { state.busy = false; });
  }
  function patch(noteId, body) {
    var id = state.taskId;
    api('PATCH', '/review-notes/' + noteId, body).then(function (d) { if (state.taskId === id) { state.data = d; render(); } }).catch(function (e) { alert(e.message); load(); });
  }
  function remove(noteId) {
    var id = state.taskId;
    api('DELETE', '/review-notes/' + noteId).then(function (d) { if (state.taskId === id) { state.data = d; render(); } }).catch(function (e) { alert(e.message); });
  }

  // Pick up notes other people add while this task is open.
  setInterval(function () {
    if (!state.host || !document.body.contains(state.host) || document.visibilityState !== 'visible' || state.busy) return;
    var typing = document.activeElement && document.activeElement.classList.contains('rcl-review-input') && document.activeElement.value;
    if (!typing) load();
  }, 6000);

  function start() {
    new MutationObserver(function () {
      if (state.host && !document.body.contains(state.host)) state.host = null;
      mount();
    }).observe(document.body, { childList: true, subtree: true });
    mount();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
