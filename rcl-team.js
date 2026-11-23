// Rough Cut Labs · Team performance: a ranked list of people and a detail panel for each.
// Only for administrators and Creative Heads (the API refuses anyone without "See all team
// work" or "Manage people"). Data: GET /api/admin/overview?days=N
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var S = { days: 90, data: null, sel: null, sort: 'score' };
  try { var sv = parseInt(localStorage.getItem('rcl-ov-days'), 10); if ([30, 90, 365].indexOf(sv) !== -1) S.days = sv; } catch (e) {}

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
  function fmtDate(d) { if (!d) return ''; return new Date(d.slice(0, 10) + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }
  function hrs(h) { return h === null || h === undefined ? '–' : h < 1 ? '< 1 h' : h < 48 ? Math.round(h) + ' h' : Math.round(h / 24) + ' d'; }
  function avatar(p, cls) { var a = el('span', 'ov-av' + (cls ? ' ' + cls : ''), initials(p.name)); if (p.color) a.style.background = p.color; return a; }
  function ring(score) {
    var w = el('div', 'ov-ring' + (score === null ? ' none' : ''));
    w.style.setProperty('--v', score === null ? 0 : score);
    w.appendChild(el('b', null, score === null ? '–' : String(score)));
    return w;
  }
  function doesWork(p) { return p.doer || p.open || p.finished; }

  // ---------- team figures (everyone who does work) ----------
  function team(d) {
    var w = d.people.filter(doesWork);
    var fin = w.reduce(function (a, p) { return a + p.finished; }, 0);
    function wavg(key) {   // average weighted by finished tasks
      var num = 0, den = 0;
      w.forEach(function (p) { if (p[key] !== null && p[key] !== undefined && p.finished) { num += p[key] * p.finished; den += p.finished; } });
      return den ? num / den : null;
    }
    return { workers: w, finished: fin, score: wavg('score'), first_pass: wavg('first_pass'), on_time: wavg('on_time'), avg_versions: wavg('avg_versions'), avg_days: wavg('avg_days'),
      overdue: w.reduce(function (a, p) { return a + p.overdue; }, 0), open: w.reduce(function (a, p) { return a + p.open; }, 0) };
  }
  function kpi(label, value, note, warn) {
    var k = el('article', 'tm-kpi' + (warn ? ' warn' : ''));
    k.appendChild(el('span', null, label)); k.appendChild(el('b', null, value)); if (note) k.appendChild(el('small', null, note));
    return k;
  }
  function renderSummary(d) {
    var t = team(d), box = $('summary'); box.innerHTML = '';
    box.appendChild(kpi('Team quality score', t.score === null ? '–' : String(Math.round(t.score)), 'out of 100, weighted by finished tasks'));
    box.appendChild(kpi('Finished', String(t.finished), 'in the last ' + (S.days === 365 ? 'year' : S.days + ' days')));
    box.appendChild(kpi('First pass', pct(t.first_pass), 'approved without changes'));
    box.appendChild(kpi('On time', pct(t.on_time), 'by the deadline'));
    box.appendChild(kpi('Overdue now', String(t.overdue), plural(t.open, 'open task') + ' across the team', t.overdue > 0));
  }

  // ---------- list ----------
  function sortedPeople(d) {
    var k = S.sort;
    return d.people.slice().sort(function (a, b) {
      if (k === 'name') return a.name.localeCompare(b.name);
      var av, bv;
      if (k === 'score') { if ((a.score === null) !== (b.score === null)) return a.score === null ? 1 : -1; av = a.score || 0; bv = b.score || 0; }
      else { av = a[k] || 0; bv = b[k] || 0; }
      return (bv - av) || a.name.localeCompare(b.name);
    });
  }
  function renderList(d) {
    var box = $('list'); box.innerHTML = '';
    var list = sortedPeople(d);
    $('list-sub').textContent = plural(list.length, 'person').replace('persons', 'people');
    list.forEach(function (p, i) {
      var b = el('button', 'tm-row' + (p.id === S.sel ? ' on' : '')); b.type = 'button'; b.setAttribute('role', 'option'); b.setAttribute('aria-selected', p.id === S.sel ? 'true' : 'false');
      b.appendChild(el('span', 'tm-rank', S.sort === 'name' ? '' : String(i + 1)));
      b.appendChild(avatar(p));
      var who = el('div', 'ov-who'), nm = el('b'); nm.appendChild(el('span', 'tm-nm', p.name));
      if (p.overdue) nm.appendChild(el('span', 'tm-badge', p.overdue + ' late'));
      who.appendChild(nm); who.appendChild(el('span', null, p.title || (doesWork(p) ? 'Team member' : 'Approver')));
      if (p.score !== null) { var bar = el('div', 'tm-bar'), fill = el('i'); fill.style.width = p.score + '%'; bar.appendChild(fill); who.appendChild(bar); }
      b.appendChild(who);
      b.appendChild(el('span', 'tm-score' + (p.score === null ? ' none' : ''), p.score === null ? (doesWork(p) ? 'new' : '–') : String(p.score)));
      b.addEventListener('click', function () { S.sel = p.id; renderList(d); renderDetail(d); if (window.innerWidth <= 900) $('detail').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
      box.appendChild(b);
    });
  }

  // ---------- detail ----------
  function metric(label, value, cmp, bad) {
    var m = el('div', 'tm-m' + (bad ? ' bad' : ''));
    m.appendChild(el('span', null, label)); m.appendChild(el('b', null, value));
    if (cmp) m.appendChild(el('em', cmp.cls, cmp.text));
    return m;
  }
  // "vs team": higher is better unless lowerBetter
  function vs(mine, theirs, kind, lowerBetter) {
    if (mine === null || mine === undefined || theirs === null || theirs === undefined) return null;
    var diff = mine - theirs;
    if (kind === 'pct') { var pts = Math.round(diff * 100); if (!pts) return { cls: '', text: 'same as team' }; return { cls: (pts > 0) !== !!lowerBetter ? 'up' : 'down', text: (pts > 0 ? '+' : '') + pts + ' pts vs team' }; }
    var r = Math.round(diff * 10) / 10; if (!r) return { cls: '', text: 'same as team' };
    return { cls: (r > 0) !== !!lowerBetter ? 'up' : 'down', text: (r > 0 ? '+' : '') + r.toFixed(1) + ' vs team' };
  }
  function card(title, sub) {
    var c = el('article', 'ov-card'), h = el('header', 'ov-card-head'), d = el('div');
    d.appendChild(el('h2', null, title)); if (sub) d.appendChild(el('p', null, sub)); h.appendChild(d); c.appendChild(h);
    return c;
  }
  function taskRow(t, tags) {
    var a = el('a', 'tm-task'); a.href = '/#/board?task=' + t.id;
    var w = el('div', 't'); w.appendChild(el('b', null, t.title));
    w.appendChild(el('span', null, [t.client, t.project].filter(Boolean).join(' · ') || 'No client'));
    a.appendChild(w);
    var tg = el('div', 'tm-tags');
    tags.forEach(function (x) { tg.appendChild(el('span', 'tm-tag' + (x[1] ? ' ' + x[1] : ''), x[0])); });
    a.appendChild(tg);
    return a;
  }
  function renderDetail(d) {
    var box = $('detail'); box.innerHTML = '';
    var p = d.people.filter(function (x) { return x.id === S.sel; })[0];
    if (!p) { box.appendChild(el('p', 'tm-note', 'Pick a person to see how their work is going.')); return; }
    var T = team(d), work = doesWork(p);
    var mine = d.tasks.filter(function (t) { return (t.assignee_ids || [t.assignee_id]).indexOf(p.id) !== -1; });
    var since = new Date(Date.now() - d.days * 86400000).toISOString();

    var head = el('div', 'ov-card tm-head');
    head.appendChild(avatar(p));
    var who = el('div'); who.appendChild(el('h2', null, p.name));
    who.appendChild(el('p', null, (p.title || (work ? 'Team member' : 'Approver')) + (p.approver && work ? ' · also approves work' : '')));
    head.appendChild(who);
    if (work) {
      var big = el('div', 'tm-big'); big.appendChild(ring(p.score));
      big.appendChild(el('small', null, p.score === null ? 'No finished work in this period yet' : 'Quality score' + (T.score !== null ? ' · team ' + Math.round(T.score) : '')));
      head.appendChild(big);
    }
    box.appendChild(head);

    if (work) {
      var k = el('div', 'tm-kpis');
      k.appendChild(metric('Finished', String(p.finished)));
      k.appendChild(metric('First pass', pct(p.first_pass), vs(p.first_pass, T.first_pass, 'pct')));
      k.appendChild(metric('On time', pct(p.on_time), vs(p.on_time, T.on_time, 'pct')));
      k.appendChild(metric('Versions per task', p.avg_versions === null ? '–' : p.avg_versions.toFixed(1), vs(p.avg_versions, T.avg_versions, 'n', true)));
      k.appendChild(metric('Open now', String(p.open)));
      k.appendChild(metric('Overdue now', String(p.overdue), null, p.overdue > 0));
      k.appendChild(metric('Changes requested', String(p.changes_received), null));
      k.appendChild(metric('Days to finish', p.avg_days === null ? '–' : p.avg_days.toFixed(1), vs(p.avg_days, T.avg_days, 'n', true)));
      box.appendChild(k);

      var cols = el('div', 'tm-cols');
      var wk = card('Finished each week', 'Last 8 weeks'), bars = el('div', 'tm-weeks'), max = Math.max.apply(null, p.trend.concat([1]));
      p.trend.forEach(function (v, i) {
        var c = el('div', 'tm-wk'); c.appendChild(el('b', null, v ? String(v) : ''));
        var b = el('i', v ? '' : 'zero'); b.style.height = Math.max(3, Math.round(80 * v / max)) + 'px'; c.appendChild(b);
        c.appendChild(el('span', null, fmtDate(d.weeks[i].start))); bars.appendChild(c);
      });
      wk.appendChild(bars); cols.appendChild(wk);

      var att = card('Needs attention', 'Open tasks that are late, blocked or sent back'), al = el('div', 'tm-tasks');
      var open = mine.filter(function (t) { return t.stage !== 'delivered' && (t.overdue || t.blocked || t.stage === 'changes_requested'); })
        .sort(function (a, b) { return (a.due_date || '9') < (b.due_date || '9') ? -1 : 1; });
      open.slice(0, 6).forEach(function (t) {
        var tags = []; if (t.overdue) tags.push(['Overdue ' + fmtDate(t.due_date), 'bad']); if (t.blocked) tags.push(['Blocked', 'bad']); if (t.stage === 'changes_requested') tags.push(['Changes requested', '']);
        al.appendChild(taskRow(t, tags));
      });
      if (!open.length) al.appendChild(el('p', 'tm-note', 'Nothing is late or stuck.'));
      att.appendChild(al); cols.appendChild(att);
      box.appendChild(cols);

      var rec = card('Recently finished', 'Delivered or approved in this period');
      var rl = el('div', 'tm-tasks');
      var done = mine.filter(function (t) { return t.finished_at && t.finished_at >= since; }).sort(function (a, b) { return a.finished_at < b.finished_at ? 1 : -1; });
      done.slice(0, 8).forEach(function (t) {
        var tags = [[t.changes ? plural(t.changes, 'change') : 'First pass', t.changes ? '' : 'good']];
        if (t.due_date) tags.push(t.finished_at.slice(0, 10) <= t.due_date ? ['On time', 'good'] : ['Late', 'bad']);
        tags.push([fmtDate(t.finished_at), '']);
        rl.appendChild(taskRow(t, tags));
      });
      if (!done.length) rl.appendChild(el('p', 'tm-note', 'Nothing finished in this period yet.'));
      rec.appendChild(rl); box.appendChild(rec);
    }

    if (p.approver) {
      var ap = card('Reviews', 'How they handle the approvals waiting for them');
      var g = el('div', 'tm-kpis');
      g.appendChild(metric('Reviews given', String(p.reviews_given)));
      g.appendChild(metric('Approved', String(p.approved_given)));
      g.appendChild(metric('Sent back', String(p.reviews_given - p.approved_given)));
      g.appendChild(metric('Answers in', hrs(p.review_hours)));
      ap.appendChild(g); box.appendChild(ap);
    }
    box.appendChild(el('p', 'tm-foot', 'Quality score = 50% first-pass + 35% on-time + 15% fewer versions, from tasks finished in the last ' + (S.days === 365 ? 'year' : S.days + ' days') + '. It is a guide for conversations, not a verdict: small samples swing a lot.'));
  }

  // ---------- load ----------
  function load() {
    document.querySelectorAll('.ov-seg button').forEach(function (b) { b.classList.toggle('on', +b.dataset.days === S.days); b.setAttribute('aria-selected', +b.dataset.days === S.days ? 'true' : 'false'); });
    $('main').classList.add('loading');
    return api('/admin/overview?days=' + S.days).then(function (d) {
      S.data = d;
      if (!d.people.some(function (p) { return p.id === S.sel; })) {
        var first = sortedPeople(d)[0]; S.sel = first ? first.id : null;
      }
      renderSummary(d); renderList(d); renderDetail(d);
      $('error').hidden = true;
    }).catch(function (e) {
      if (e.message === 'signed out') return;
      $('error').textContent = e.message; $('error').hidden = false;
    }).then(function () { $('main').classList.remove('loading'); });
  }

  function start() {
    api('/auth/me').then(function (r) {
      var u = r.user, perms = u.permissions || [];
      if (perms.indexOf('work.oversee') === -1 && perms.indexOf('users.manage') === -1) { location.href = '/#/my-work'; return; }
      $('me-name').textContent = u.name; $('me-title').textContent = u.title || '';
      $('me-avatar').textContent = initials(u.name); if (u.color) $('me-avatar').style.background = u.color;
      document.querySelectorAll('.rcl-overview-link, .rcl-team-link').forEach(function (a) { a.hidden = false; });
      $('app').hidden = false;
      load();
    }).catch(function (e) { if (e.message !== 'signed out') { $('app').hidden = false; $('error').textContent = e.message; $('error').hidden = false; } });
    document.querySelectorAll('.ov-seg button').forEach(function (b) {
      b.addEventListener('click', function () { S.days = +b.dataset.days; try { localStorage.setItem('rcl-ov-days', String(S.days)); } catch (e) {} load(); });
    });
    $('sort').addEventListener('change', function () { S.sort = this.value; if (S.data) renderList(S.data); });
    setInterval(function () { if (document.visibilityState === 'visible') load(); }, 60000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
