// Rough Cut Labs · Messages page.
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var me = null;
  var convs = [];
  var current = null;          // open conversation id
  var messages = [];           // messages in the open conversation
  var tasks = {};              // task id → {id, title, stage_label, client} the reader can see
  var lastId = 0;
  var people = null;
  var allTasks = null;
  var chosen = [];
  var polling = false;

  function api(method, path, body) {
    return fetch('/api' + path, {
      method: method,
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'rcl-studio' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).then(function (r) {
      if (r.status === 401) { try { window.top.location.href = '/'; } catch (x) { location.href = '/'; } throw new Error('signed out'); }
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; });
    });
  }

  function toast(msg, err) {
    var t = document.createElement('div');
    t.className = 'toast' + (err ? ' err' : '');
    t.textContent = msg;
    $('toast-wrap').appendChild(t);
    setTimeout(function () { t.remove(); }, 3500);
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function initials(name) {
    return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join('');
  }

  function time(iso) { return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function shortWhen(iso) {
    var d = new Date(iso), now = new Date();
    if (d.toDateString() === now.toDateString()) return time(iso);
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { day: 'numeric', month: 'short' });
  }
  function dayLabel(iso) {
    var d = new Date(iso), now = new Date();
    if (d.toDateString() === now.toDateString()) return 'Today';
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'Yesterday';
    return d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  }

  function avatarFor(c, node) {
    node.innerHTML = '';
    node.className = 'msg-avatar';
    if (c.kind === 'team') {
      node.classList.add('team');
      node.innerHTML = '<img src="/rcl-icon.png" alt="">';
      return node;
    }
    var others = c.members.filter(function (p) { return p.id !== me.id; });
    if (c.task_id) {
      node.classList.add('task');
      node.innerHTML = '<svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="3.4" height="11" rx="1"/><rect x="6.3" y="2.5" width="3.4" height="7" rx="1"/><rect x="10.6" y="2.5" width="3.4" height="9" rx="1"/></svg>';
      node.title = 'Task chat';
      return node;
    }
    if (c.kind === 'group') {
      node.classList.add('group');
      node.textContent = String(others.length + 1);
      node.title = others.length + 1 + ' people';
      return node;
    }
    var p = others[0] || me;
    node.textContent = initials(p.name);
    node.style.background = p.color || '#8e8e93';
    return node;
  }

  // ---------- conversation list ----------
  function renderConvs() {
    var list = $('convs');
    var q = $('search').value.trim().toLowerCase();
    list.innerHTML = '';
    convs.filter(function (c) { return !q || c.name.toLowerCase().indexOf(q) !== -1; }).forEach(function (c) {
      var b = el('button', 'msg-conv' + (c.id === current ? ' on' : '') + (c.unread ? ' unread' : ''));
      b.type = 'button';
      b.setAttribute('role', 'listitem');
      b.appendChild(avatarFor(c, el('span')));
      var mid = el('span', 'msg-conv-mid');
      var top = el('span', 'msg-conv-top');
      top.appendChild(el('b', '', c.name));
      top.appendChild(el('span', 'msg-conv-time', c.last ? shortWhen(c.last.at) : ''));
      mid.appendChild(top);
      var preview = c.last ? (c.last.mine ? 'You: ' : (c.kind !== 'direct' && c.last.author ? c.last.author.split(' ')[0] + ': ' : '')) + c.last.text
        : (c.kind === 'team' ? 'Everyone in the studio' : 'No messages yet');
      var bottom = el('span', 'msg-conv-bottom');
      bottom.appendChild(el('span', 'msg-conv-preview', preview));
      if (c.unread) bottom.appendChild(el('span', 'msg-badge', String(c.unread)));
      mid.appendChild(bottom);
      b.appendChild(mid);
      b.onclick = function () { open(c.id); };
      list.appendChild(b);
    });
    renderDirectory(list, q);
  }

  // Everyone in the studio, so you can open a chat with anyone in one click. If you already
  // have a private chat with them it opens with its full history; otherwise a new one starts.
  function directChatWith(personId) {
    return convs.find(function (c) {
      return c.kind === 'direct' && c.members.some(function (p) { return p.id === personId; });
    });
  }
  function renderDirectory(list, q) {
    if (!people) return;
    var head = el('div', 'msg-section', 'People');
    list.appendChild(head);
    var shown = people.filter(function (p) { return !q || (p.name + ' ' + (p.title || '')).toLowerCase().indexOf(q) !== -1; });
    if (!people.length) {
      var e = el('div', 'msg-dir-empty');
      e.appendChild(document.createTextNode('Nobody else is in the studio yet. '));
      var a = el('a', '', 'Invite teammates in Settings');
      a.href = '/#/settings';
      e.appendChild(a);
      list.appendChild(e);
      return;
    }
    if (!shown.length) { list.appendChild(el('div', 'msg-dir-empty', 'Nobody matches.')); return; }
    shown.forEach(function (p) {
      var existing = directChatWith(p.id);
      var b = el('button', 'msg-conv msg-person-row' + (existing && existing.id === current ? ' on' : ''));
      b.type = 'button';
      var av = el('span', 'msg-avatar', initials(p.name));
      av.style.background = p.color || '#8e8e93';
      b.appendChild(av);
      var mid = el('span', 'msg-conv-mid');
      mid.appendChild(el('b', 'msg-person-name', p.name));
      mid.appendChild(el('span', 'msg-conv-preview', p.title || ''));
      b.appendChild(mid);
      b.appendChild(el('span', 'msg-person-action', existing ? 'Open chat' : 'Message'));
      b.onclick = function () { openPerson(p.id); };
      list.appendChild(b);
    });
  }
  function openPerson(personId) {
    var existing = directChatWith(personId);
    if (existing) { open(existing.id); return Promise.resolve(); }
    return api('POST', '/messages/conversations', { people: [personId] }).then(function (c) {
      return loadConvs().then(function () { open(c.id); });
    }).catch(function (e) { toast(e.message, true); });
  }

  function loadConvs() {
    return api('GET', '/messages/conversations').then(function (list) {
      convs = list;
      if (current) {
        var c = convs.find(function (x) { return x.id === current; });
        if (c) c.unread = 0;
      }
      renderConvs();
    });
  }

  // ---------- chat ----------
  function open(id) {
    current = id;
    messages = []; tasks = {}; lastId = 0;
    var c = convs.find(function (x) { return x.id === id; });
    if (history.replaceState) history.replaceState(null, '', id ? '#' + id : location.pathname);
    document.body.classList.toggle('notes-open', !!id);
    $('empty').hidden = !!id;
    $('chat').hidden = !id;
    closePicker();
    if (!id) { renderConvs(); return; }
    if (c) {
      c.unread = 0;
      avatarFor(c, $('chat-avatar'));
      $('chat-name').textContent = c.name;
      $('chat-sub').textContent = c.task_id ? 'Task chat · ' + c.members.map(function (p) { return p.id === me.id ? 'You' : p.name.split(' ')[0]; }).join(', ')
        : c.kind === 'team' ? 'Everyone in the studio'
        : c.kind === 'group' ? c.members.map(function (p) { return p.id === me.id ? 'You' : p.name.split(' ')[0]; }).join(', ')
        : (c.members.find(function (p) { return p.id !== me.id; }) || {}).title || '';
    }
    renderConvs();
    $('thread').innerHTML = '';
    api('GET', '/messages/conversations/' + id).then(function (r) {
      if (current !== id) return;
      add(r.messages, r.tasks, true);
      markRead();
    }).catch(function (e) { toast(e.message, true); });
    if (window.matchMedia('(min-width: 901px)').matches) $('input').focus();
  }

  function add(list, newTasks, scroll) {
    Object.assign(tasks, newTasks || {});
    var atBottom = isAtBottom();
    list.forEach(function (m) {
      if (messages.some(function (x) { return x.id === m.id; })) return;
      messages.push(m);
      if (m.id > lastId) lastId = m.id;
    });
    renderThread();
    if (scroll || atBottom) scrollDown();
  }

  function isAtBottom() {
    var s = $('scroll');
    return s.scrollHeight - s.scrollTop - s.clientHeight < 80;
  }
  function scrollDown() { var s = $('scroll'); s.scrollTop = s.scrollHeight; }

  // Message text with RCL-12 turned into links (only for tasks this reader can see) and
  // @Name highlighted when it matches a person (full name, or a first name only one person has).
  function mentionNames() {
    var list = (people || []).concat(me ? [me] : []).filter(function (p) { return p && p.name; });
    var firsts = {};
    list.forEach(function (p) { var f = p.name.split(' ')[0].toLowerCase(); firsts[f] = (firsts[f] || 0) + 1; });
    var names = [];
    list.forEach(function (p) {
      names.push({ text: p.name, id: p.id });
      var f = p.name.split(' ')[0];
      if (firsts[f.toLowerCase()] === 1 && f !== p.name) names.push({ text: f, id: p.id });
    });
    return names.sort(function (a, b) { return b.text.length - a.text.length; });
  }
  function esc(t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function richText(body, node) {
    var names = mentionNames();
    var alt = names.map(function (n) { return esc(n.text); }).join('|');
    var re = new RegExp((alt ? '(?<![\\w@])@(' + alt + ')(?![\\w])|' : '') + '\\bRCL-(\\d{1,7})\\b', 'giu');
    var i = 0, m;
    while ((m = re.exec(body))) {
      if (m.index > i) node.appendChild(document.createTextNode(body.slice(i, m.index)));
      if (alt && m[1] !== undefined) {
        var hit = names.find(function (n) { return n.text.toLowerCase() === m[1].toLowerCase(); });
        node.appendChild(el('span', 'msg-mention' + (hit && me && hit.id === me.id ? ' me' : ''), m[0]));
      } else {
        var id = alt ? m[2] : m[1];
        var t = tasks[id];
        if (t) {
          var a = el('a', 'msg-ref', 'RCL-' + t.id);
          a.href = '/#/board?task=' + t.id;
          a.title = t.title;
          node.appendChild(a);
        } else {
          node.appendChild(el('span', 'msg-ref-plain', m[0]));
        }
      }
      i = re.lastIndex;
    }
    if (i < body.length) node.appendChild(document.createTextNode(body.slice(i)));
  }

  function taskCards(body) {
    var seen = {}, out = [];
    (body.match(/\bRCL-(\d{1,7})\b/gi) || []).forEach(function (s) {
      var id = s.replace(/\D/g, '');
      if (seen[id] || !tasks[id]) return;
      seen[id] = true;
      var t = tasks[id];
      var a = el('a', 'msg-task');
      a.href = '/#/board?task=' + t.id;
      var head = el('span', 'msg-task-head');
      head.appendChild(el('span', 'msg-task-key', 'RCL-' + t.id));
      head.appendChild(el('span', 'msg-task-stage stage-' + t.stage, t.stage_label));
      a.appendChild(head);
      a.appendChild(el('span', 'msg-task-title', t.title));
      if (t.client) a.appendChild(el('span', 'msg-task-client', t.client));
      out.push(a);
    });
    return out;
  }

  function renderThread() {
    var thread = $('thread');
    var c = convs.find(function (x) { return x.id === current; }) || { kind: 'direct' };
    thread.innerHTML = '';
    if (!messages.length) {
      thread.appendChild(el('div', 'msg-thread-empty', c.kind === 'team' ? 'Say hello to the whole studio.' : 'No messages yet. Say hello.'));
      return;
    }
    var lastDay = '', prev = null;
    messages.forEach(function (m, idx) {
      var day = new Date(m.at).toDateString();
      if (day !== lastDay) { thread.appendChild(el('div', 'msg-day', dayLabel(m.at))); lastDay = day; prev = null; }
      var next = messages[idx + 1];
      var sameAsPrev = prev && prev.author && m.author && prev.author.id === m.author.id && (new Date(m.at) - new Date(prev.at)) < 5 * 60000;
      var sameAsNext = next && next.author && m.author && next.author.id === m.author.id && new Date(next.at).toDateString() === day && (new Date(next.at) - new Date(m.at)) < 5 * 60000;
      var row = el('div', 'msg-row' + (m.mine ? ' mine' : '') + (sameAsPrev ? ' cont' : '') + (sameAsNext ? '' : ' last'));
      if (!m.mine && c.kind !== 'direct') {
        var av = el('span', 'msg-avatar sm');
        if (!sameAsNext && m.author) { av.textContent = initials(m.author.name); av.style.background = m.author.color || '#8e8e93'; }
        else av.classList.add('spacer');
        row.appendChild(av);
      }
      var col = el('div', 'msg-col');
      if (!m.mine && !sameAsPrev && c.kind !== 'direct' && m.author) col.appendChild(el('span', 'msg-author', m.author.name));
      var bubble = el('div', 'msg-bubble' + (m.deleted ? ' deleted' : ''));
      if (m.deleted) bubble.textContent = 'Message deleted';
      else richText(m.body, bubble);
      bubble.title = new Date(m.at).toLocaleString();
      col.appendChild(bubble);
      if (!m.deleted) taskCards(m.body).forEach(function (card) { col.appendChild(card); });
      if (!sameAsNext) col.appendChild(el('span', 'msg-time', time(m.at)));
      row.appendChild(col);
      if (m.mine && !m.deleted) {
        var del = el('button', 'msg-del', '×');
        del.type = 'button';
        del.title = 'Delete message';
        del.setAttribute('aria-label', 'Delete message');
        del.onclick = function () { removeMsg(m); };
        row.insertBefore(del, row.firstChild);
      }
      thread.appendChild(row);
      prev = m;
    });
  }

  function markRead() {
    if (!current || !lastId || document.visibilityState !== 'visible') return;
    api('POST', '/messages/conversations/' + current + '/read', { last_id: lastId }).catch(function () {});
  }

  function send(e) {
    if (e) e.preventDefault();
    var text = $('input').value.trim();
    if (!text || !current) return;
    var id = current;
    $('input').value = '';
    grow(); updateSend();
    api('POST', '/messages/conversations/' + id, { body: text }).then(function (r) {
      if (current !== id) return;
      add([r.message], r.tasks, true);
      loadConvs();
    }).catch(function (err) {
      $('input').value = text; grow(); updateSend();
      toast(err.message, true);
    });
  }

  function removeMsg(m) {
    if (!confirm('Delete this message for everyone?')) return;
    api('DELETE', '/messages/' + m.id).then(function () {
      m.deleted = true; m.body = '';
      renderThread();
      loadConvs();
    }).catch(function (e) { toast(e.message, true); });
  }

  function poll() {
    if (polling || document.visibilityState !== 'visible') return;
    polling = true;
    var id = current;
    var p = loadConvs();
    if (id) {
      p = p.then(function () {
        return api('GET', '/messages/conversations/' + id + '?after=' + lastId).then(function (r) {
          if (current !== id) return;
          if (r.messages.length) { add(r.messages, r.tasks); markRead(); }
        });
      });
    }
    p.catch(function () {}).then(function () { polling = false; });
  }

  // ---------- composer ----------
  function grow() {
    var t = $('input');
    t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 180) + 'px';
  }
  function updateSend() { $('send').disabled = !$('input').value.trim(); }

  function setDraft(text) {
    var t = $('input');
    if (t.value.indexOf(text) === -1) t.value = (t.value ? t.value.replace(/\s*$/, ' ') : '') + text + ' ';
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
    grow(); updateSend();
    // Show the task card right away, before the message is sent.
    var m = /^RCL-(\d+)$/i.exec(text.trim());
    if (m && !tasks[m[1]]) {
      api('GET', '/tasks/' + m[1]).then(function (t) {
        tasks[t.id] = { id: t.id, title: t.title, stage: t.stage, stage_label: STAGE_NAMES[t.stage] || t.stage, client: t.client && t.client.name };
      }).catch(function () {});
    }
  }

  function insertAtCursor(text) {
    var t = $('input');
    var s = t.selectionStart ?? t.value.length, e = t.selectionEnd ?? t.value.length;
    var before = t.value.slice(0, s), after = t.value.slice(e);
    var pad = before && !/\s$/.test(before) ? ' ' : '';
    t.value = before + pad + text + ' ' + after;
    var pos = (before + pad + text + ' ').length;
    t.focus();
    t.setSelectionRange(pos, pos);
    grow(); updateSend();
  }

  // ---------- task picker ----------
  function openPicker() {
    $('picker').hidden = false;
    $('link-task').setAttribute('aria-expanded', 'true');
    $('picker-search').value = '';
    $('picker-search').focus();
    var load = allTasks ? Promise.resolve() : api('GET', '/tasks').then(function (t) { allTasks = t; });
    load.then(renderPicker).catch(function (e) { toast(e.message, true); });
  }
  function closePicker() {
    $('picker').hidden = true;
    $('link-task').setAttribute('aria-expanded', 'false');
  }
  var STAGE_ORDER = ['in_progress', 'in_review', 'changes_requested', 'ready_to_deliver', 'planned', 'backlog', 'delivered'];
  var STAGE_NAMES = { backlog: 'Backlog', planned: 'Planned', in_progress: 'In Progress', in_review: 'In Review',
    changes_requested: 'Changes Requested', ready_to_deliver: 'Ready to Deliver', delivered: 'Delivered' };

  // Every task you can see, grouped by stage (active work first). Scroll to browse, or type to narrow.
  function renderPicker() {
    var raw = $('picker-search').value.trim().toLowerCase();
    var q = raw.replace(/^rcl-?/, '');
    var list = $('picker-list');
    list.innerHTML = '';
    $('picker-count').textContent = '';
    if (!allTasks) { list.appendChild(el('div', 'msg-picker-empty', 'Loading tasks…')); return; }
    if (!allTasks.length) {
      var e = el('div', 'msg-picker-empty');
      e.appendChild(el('b', '', 'No tasks yet'));
      e.appendChild(el('span', '', 'Tasks you create on the Team Board show up here.'));
      var a = el('a', '', 'Go to the Team Board');
      a.href = '/#/board';
      e.appendChild(a);
      list.appendChild(e);
      return;
    }
    var items = allTasks.filter(function (t) {
      if (!q) return true;
      return String(t.id) === q || String(t.id).indexOf(q) === 0 || (t.title || '').toLowerCase().indexOf(raw) !== -1
        || ((t.client && t.client.name) || '').toLowerCase().indexOf(raw) !== -1
        || ((t.project && t.project.name) || '').toLowerCase().indexOf(raw) !== -1;
    });
    if (!items.length) { list.appendChild(el('div', 'msg-picker-empty', 'No tasks match “' + $('picker-search').value.trim() + '”.')); return; }
    var groups = {};
    items.forEach(function (t) { (groups[t.stage] = groups[t.stage] || []).push(t); });
    STAGE_ORDER.concat(Object.keys(groups).filter(function (s) { return STAGE_ORDER.indexOf(s) === -1; })).forEach(function (stage) {
      if (!groups[stage]) return;
      var head = el('div', 'msg-picker-group');
      head.appendChild(el('span', '', STAGE_NAMES[stage] || stage));
      head.appendChild(el('span', 'msg-picker-group-n', String(groups[stage].length)));
      list.appendChild(head);
      groups[stage].forEach(addPickerItem);
    });
    $('picker-count').textContent = items.length === allTasks.length ? allTasks.length + ' tasks' : items.length + ' of ' + allTasks.length + ' tasks';
  }

  function addPickerItem(t) {
    var list = $('picker-list');
      var b = el('button', 'menu-item msg-picker-item');
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.appendChild(el('span', 'msg-task-key', 'RCL-' + t.id));
      var mid = el('span', 'msg-picker-mid');
      mid.appendChild(el('span', 'msg-picker-title', t.title));
      var sub = [t.client && t.client.name, t.project && t.project.name].filter(Boolean).join(' · ');
      if (sub) mid.appendChild(el('span', 'msg-picker-sub', sub));
      b.appendChild(mid);
      b.onclick = function () {
        tasks[t.id] = tasks[t.id] || { id: t.id, title: t.title, stage: t.stage, stage_label: STAGE_NAMES[t.stage] || t.stage, client: t.client && t.client.name };
        closePicker();
        insertAtCursor('RCL-' + t.id);
      };
      list.appendChild(b);
  }

  // ---------- new conversation ----------
  function loadPeople() {
    if (people) return Promise.resolve();
    return api('GET', '/people').then(function (p) {
      people = p.filter(function (x) { return x.id !== me.id && x.status === 'active'; });
    });
  }

  function openNew() {
    chosen = [];
    $('people-search').value = '';
    $('group-name').value = '';
    $('new-wrap').hidden = false;
    $('people-search').focus();
    loadPeople().then(renderPeople).catch(function (e) { toast(e.message, true); });
  }
  function closeNew() { $('new-wrap').hidden = true; }
  function renderPeople() {
    var q = $('people-search').value.trim().toLowerCase();
    var box = $('people');
    box.innerHTML = '';
    var list = (people || []).filter(function (p) { return !q || (p.name + ' ' + (p.title || '')).toLowerCase().indexOf(q) !== -1; });
    if (!list.length) box.appendChild(el('div', 'msg-picker-empty', people && !people.length ? 'Nobody else is in the studio yet. Invite people from Settings.' : 'Nobody matches.'));
    list.forEach(function (p) {
      var on = chosen.indexOf(p.id) !== -1;
      var b = el('button', 'msg-person' + (on ? ' on' : ''));
      b.type = 'button';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      var av = el('span', 'msg-avatar', initials(p.name));
      av.style.background = p.color || '#8e8e93';
      b.appendChild(av);
      var mid = el('span', 'msg-picker-mid');
      mid.appendChild(el('span', 'msg-picker-title', p.name));
      if (p.title) mid.appendChild(el('span', 'msg-picker-sub', p.title));
      b.appendChild(mid);
      b.appendChild(el('span', 'msg-check', on ? '✓' : ''));
      b.onclick = function () {
        if (on) chosen = chosen.filter(function (x) { return x !== p.id; }); else chosen.push(p.id);
        renderPeople();
      };
      box.appendChild(b);
    });
    $('group-name').hidden = chosen.length < 2;
    $('start').disabled = !chosen.length;
    $('new-count').textContent = !chosen.length ? 'Choose one person for a private chat, or several for a group.'
      : chosen.length === 1 ? 'Private chat' : 'Group of ' + (chosen.length + 1) + ' (including you)';
  }
  function startChat() {
    if (!chosen.length) return;
    $('start').disabled = true;
    api('POST', '/messages/conversations', { people: chosen, name: $('group-name').value }).then(function (c) {
      closeNew();
      return loadConvs().then(function () { open(c.id); });
    }).catch(function (e) { $('start').disabled = false; toast(e.message, true); });
  }

  // ---------- start ----------
  function wire() {
    $('compose').onclick = openNew;
    $('new-close').onclick = closeNew;
    $('new-wrap').onclick = function (e) { if (e.target === $('new-wrap')) closeNew(); };
    $('people-search').oninput = renderPeople;
    $('start').onclick = startChat;
    $('search').oninput = renderConvs;
    $('back').onclick = function () { open(null); };
    $('composer').onsubmit = send;
    $('input').oninput = function () { grow(); updateSend(); };
    $('input').onkeydown = function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    };
    $('link-task').onclick = function () { if ($('picker').hidden) openPicker(); else closePicker(); };
    $('picker-search').oninput = renderPicker;
    $('picker-search').onkeydown = function (e) {
      if (e.key === 'Escape') { closePicker(); $('input').focus(); }
      if (e.key === 'Enter') { e.preventDefault(); var first = $('picker-list').querySelector('button'); if (first) first.click(); }
    };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (!$('new-wrap').hidden) closeNew(); else if (!$('picker').hidden) closePicker(); }
    });
    document.addEventListener('click', function (e) {
      if (!$('picker').hidden && !e.target.closest('.msg-picker-wrap')) closePicker();
    });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { poll(); markRead(); } });
    setInterval(poll, 3000);
  }

  function start() {
    wire();
    api('GET', '/auth/me').then(function (r) {
      me = r.user;
      $('me-name').textContent = me.name;
      $('me-title').textContent = me.title || '';
      $('me-avatar').textContent = initials(me.name);
      if (me.color) $('me-avatar').style.background = me.color;
      return Promise.all([loadConvs(), loadPeople()]);
    }).then(function () {
      $('app').hidden = false;
      renderConvs();
      route(true);
      window.addEventListener('hashchange', function () { route(false); });
    }).catch(function (e) {
      if (e.message !== 'signed out') { $('app').hidden = false; toast(e.message, true); }
    });
  }


  // Links from elsewhere in the studio (also used by the chat window, which changes the hash):
  //   #12                      open conversation 12
  //   #to=5&draft=RCL-7        chat with person 5, with "RCL-7" typed in
  //   #c=12&draft=RCL-7        conversation 12, with "RCL-7" typed in
  //   #task=7                  the task's own chat, with "RCL-7" typed in
  //   #list                    back to the list of conversations
  function route(first) {
    var hash = (location.hash || '').slice(1);
    var params = hash.indexOf('=') !== -1 ? new URLSearchParams(hash) : null;
    var id = params ? 0 : parseInt(hash, 10);
    if (hash === 'list') { open(0); return; }
    if (params) {
      var draft = params.get('draft') || '';
      var go;
      if (params.get('task')) {
        var taskId = parseInt(params.get('task'), 10);
        draft = draft || 'RCL-' + taskId;
        go = api('POST', '/messages/task/' + taskId).then(function (c) { return loadConvs().then(function () { open(c.id); }); });
      } else if (params.get('to')) go = openPerson(parseInt(params.get('to'), 10));
      else if (params.get('c')) { open(parseInt(params.get('c'), 10)); go = Promise.resolve(); }
      if (go) go.then(function () { if (draft) setDraft(draft); }).catch(function (e) { toast(e.message, true); });
    }
    else if (id && convs.some(function (c) { return c.id === id; })) { if (id !== current) open(id); }
    else if (first && window.matchMedia('(min-width: 901px)').matches && convs.length) open(convs[0].id);
  }

  // Inside the chat window (an iframe): links to the rest of the studio open in the main page.
  var EMBED = document.documentElement.classList.contains('rcl-embed');
  if (EMBED) {
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href');
      if (!href || href.charAt(0) === '#' || /^\/messages/.test(href) || a.target === '_blank') return;
      e.preventDefault();
      try { window.top.location.href = href; } catch (x) { location.href = href; }
    }, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
