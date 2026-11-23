// Rough Cut Labs · Assets: every file version (Drive link) on the work a person can see,
// grouped by client, project and task. Data: GET /api/assets
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = { data: null, scope: 'mine' };
  try { if (localStorage.getItem('rcl-assets-scope') === 'all') S.scope = 'all'; } catch (e) {}

  function api(path) {
    return fetch('/api' + path, { credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } }).then(function (r) {
      if (r.status === 401) { location.href = '/'; throw new Error('signed out'); }
      return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; });
    });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = text; return e; }
  function initials(n) { return (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join(''); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function when(iso) {
    var d = new Date(iso); if (isNaN(d)) return '';
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
  }
  var STATUS = { in_review: ['In review', 'review'], approved: ['Approved', 'ok'], changes_requested: ['Changes requested', 'warn'], superseded: ['Replaced', 'mute'], rejected: ['Rejected', 'warn'], delivered: ['Delivered', 'ok'] };
  function status(a) { return STATUS[a.status] || [a.status.replace(/_/g, ' '), 'mute']; }
  var KIND = { folder: 'Folder', video: 'Video', image: 'Image', doc: 'Document', file: 'File', link: 'Link' };
  function kindLabel(k) { return KIND[k] || (k ? k.charAt(0).toUpperCase() + k.slice(1) : 'File'); }
  function safeUrl(u) { return /^https?:\/\//i.test(u || '') ? u : '#'; }

  function matches(a, q) {
    if (!q) return true;
    return (a.task_title + ' ' + (a.client || '') + ' ' + (a.project || '') + ' ' + a.version + ' ' + (a.note || '') + ' ' + (a.submitted_by || '')).toLowerCase().indexOf(q) !== -1;
  }
  function filtered() {
    var d = S.data; if (!d) return [];
    var q = $('q').value.trim().toLowerCase(), cl = $('f-client').value, pr = $('f-project').value, st = $('f-status').value;
    var latest = $('f-latest').checked, del = $('f-delivered').checked;
    return d.assets.filter(function (a) {
      if (S.scope === 'mine' && !a.mine) return false;
      if (cl && String(a.client_id || 0) !== cl) return false;
      if (pr && String(a.project_id) !== pr) return false;
      if (st && a.status !== st) return false;
      if (latest && !a.is_latest) return false;
      if (del && !a.delivered) return false;
      return matches(a, q);
    });
  }

  function card(a) {
    var c = el('article', 'as-card');
    var th = el('a', 'as-thumb' + (a.thumbnail_url ? '' : ' none'));
    th.href = safeUrl(a.link); th.target = '_blank'; th.rel = 'noopener noreferrer'; th.title = 'Open the file';
    if (a.thumbnail_url) { var img = new Image(); img.src = a.thumbnail_url; img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer'; img.onerror = function () { th.classList.add('none'); img.remove(); }; th.appendChild(img); }
    th.appendChild(el('span', 'as-kind', kindLabel(a.link_kind)));
    c.appendChild(th);
    var body = el('div', 'as-body');
    var top = el('div', 'as-line');
    top.appendChild(el('b', 'as-ver', 'v' + String(a.version).replace(/^v/i, '')));
    var st = status(a); top.appendChild(el('span', 'as-pill ' + st[1], st[0]));
    if (a.delivered) top.appendChild(el('span', 'as-pill ok', 'Delivered' + (a.delivered_to ? ' to ' + a.delivered_to : '')));
    if (a.is_latest) top.appendChild(el('span', 'as-pill mute', 'Latest'));
    body.appendChild(top);
    if (a.note) body.appendChild(el('p', 'as-note', a.note));
    var meta = el('div', 'as-meta');
    var av = el('span', 'as-av', initials(a.submitted_by)); av.title = a.submitted_by || '';
    meta.appendChild(av);
    meta.appendChild(el('span', null, (a.submitted_by || 'Someone') + ' · ' + when(a.submitted_at)));
    body.appendChild(meta);
    var act = el('div', 'as-actions');
    var open = el('a', 'btn sm primary', 'Open file'); open.href = safeUrl(a.link); open.target = '_blank'; open.rel = 'noopener noreferrer';
    var tk = el('a', 'btn sm', 'Open task'); tk.href = '/#/board?task=' + a.task_id;
    act.appendChild(open); act.appendChild(tk);
    body.appendChild(act);
    c.appendChild(body);
    return c;
  }

  function render() {
    var box = $('list'); box.innerHTML = '';
    var rows = filtered(), d = S.data;
    $('sub').textContent = d ? plural(rows.length, 'file version') + (S.scope === 'mine' ? ' on your work' : ' you can see') + ' · grouped by client, project and task' : '';
    if (!rows.length) {
      var e = el('div', 'as-empty');
      e.appendChild(el('b', null, d && !d.assets.length ? 'No files yet' : 'Nothing matches'));
      e.appendChild(el('span', null, d && !d.assets.length ? 'Versions show up here as soon as someone submits a Drive link on a task.' : (S.scope === 'mine' ? 'Try “Everything I can see”, or clear a filter.' : 'Clear a filter to see more.')));
      box.appendChild(e); return;
    }
    // client -> project -> task
    var tree = {};
    rows.forEach(function (a) {
      var ck = a.client || 'No client', pk = a.project || 'No project';
      var c = tree[ck] || (tree[ck] = { projects: {}, n: 0 }); c.n++;
      var p = c.projects[pk] || (c.projects[pk] = { tasks: {}, n: 0 }); p.n++;
      var t = p.tasks[a.task_id] || (p.tasks[a.task_id] = { title: a.task_title, stage: a.task_stage, items: [] }); t.items.push(a);
    });
    Object.keys(tree).sort(function (x, y) { return x === 'No client' ? 1 : y === 'No client' ? -1 : x.localeCompare(y); }).forEach(function (ck) {
      var c = tree[ck];
      var sec = el('section', 'as-client');
      var h = el('h2'); h.appendChild(el('span', 'as-dot')); h.appendChild(document.createTextNode(ck)); h.appendChild(el('em', null, plural(c.n, 'file')));
      sec.appendChild(h);
      Object.keys(c.projects).sort().forEach(function (pk) {
        var p = c.projects[pk];
        var ps = el('div', 'as-project');
        var ph = el('h3', null, pk); ph.appendChild(el('em', null, plural(p.n, 'file')));
        ps.appendChild(ph);
        Object.keys(p.tasks).forEach(function (tid) {
          var t = p.tasks[tid];
          var ts = el('div', 'as-task');
          var th = el('div', 'as-task-head');
          var link = el('a', null, t.title); link.href = '/#/board?task=' + tid;
          th.appendChild(link);
          th.appendChild(el('span', 'as-stage', t.stage.replace(/_/g, ' ')));
          ts.appendChild(th);
          var grid = el('div', 'as-grid');
          t.items.forEach(function (a) { grid.appendChild(card(a)); });
          ts.appendChild(grid);
          ps.appendChild(ts);
        });
        sec.appendChild(ps);
      });
      box.appendChild(sec);
    });
  }

  function fillFilters() {
    var d = S.data, seenC = {}, seenP = {}, seenS = {};
    var fc = $('f-client'), fp = $('f-project'), fs = $('f-status');
    var kc = fc.value, kp = fp.value, ks = fs.value;
    fc.length = 1; fp.length = 1; fs.length = 1;
    d.assets.forEach(function (a) {
      var ck = String(a.client_id || 0);
      if (!seenC[ck]) { seenC[ck] = a.client || 'No client'; }
      var pk = String(a.project_id);
      if (!seenP[pk]) seenP[pk] = (a.client ? a.client + ' · ' : '') + (a.project || 'No project');
      if (!seenS[a.status]) seenS[a.status] = status(a)[0];
    });
    Object.keys(seenC).sort(function (x, y) { return seenC[x].localeCompare(seenC[y]); }).forEach(function (k) { var o = el('option', null, seenC[k]); o.value = k; fc.appendChild(o); });
    Object.keys(seenP).sort(function (x, y) { return seenP[x].localeCompare(seenP[y]); }).forEach(function (k) { var o = el('option', null, seenP[k]); o.value = k; fp.appendChild(o); });
    Object.keys(seenS).forEach(function (k) { var o = el('option', null, seenS[k]); o.value = k; fs.appendChild(o); });
    fc.value = kc; fp.value = kp; fs.value = ks;
  }

  function load() {
    $('main').classList.add('loading');
    return api('/assets').then(function (d) {
      S.data = d; fillFilters(); render(); $('error').hidden = true;
      // People who only see the work they are part of have no use for the toggle.
      var any = d.assets.some(function (a) { return !a.mine; });
      document.querySelector('.as-seg').hidden = !any;
      if (!any) S.scope = 'all';
    }).catch(function (e) {
      if (e.message === 'signed out') return;
      $('error').textContent = e.message; $('error').hidden = false;
    }).then(function () { $('main').classList.remove('loading'); });
  }

  function setScope(s) {
    S.scope = s; try { localStorage.setItem('rcl-assets-scope', s); } catch (e) {}
    document.querySelectorAll('.as-seg button').forEach(function (b) { b.classList.toggle('on', b.dataset.scope === s); });
    render();
  }

  function start() {
    api('/auth/me').then(function (r) {
      var u = r.user, perms = u.permissions || [];
      $('me-name').textContent = u.name; $('me-title').textContent = u.title || ''; $('me-avatar').textContent = initials(u.name);
      if (u.color) $('me-avatar').style.background = u.color;
      if (perms.indexOf('work.oversee') !== -1 || perms.indexOf('users.manage') !== -1) document.querySelectorAll('.rcl-overview-link').forEach(function (a) { a.hidden = false; });
      if (perms.indexOf('tasks.create') !== -1) document.querySelectorAll('.rcl-import-link').forEach(function (a) { a.hidden = false; });
      $('app').hidden = false;
      load().then(function () { setScope(S.scope); });
    }).catch(function (e) { if (e.message !== 'signed out') { $('app').hidden = false; $('error').textContent = e.message; $('error').hidden = false; } });
    ['q', 'f-client', 'f-project', 'f-status', 'f-latest', 'f-delivered'].forEach(function (id) { $(id).addEventListener(id === 'q' ? 'input' : 'change', render); });
    document.querySelectorAll('.as-seg button').forEach(function (b) { b.addEventListener('click', function () { setScope(b.dataset.scope); }); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
