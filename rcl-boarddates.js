// Rough Cut Labs · Team Board date window. With a long content calendar (90 days of posts) the
// board gets crowded, so this adds a "Deadline" control to the board's filter bar: pick which
// dates' tasks to show (this week, next week, this month, the next 30 days, a custom range,
// overdue, no deadline) and step forward or back a week or month at a time.
// It hides the cards outside the window; nothing is changed on the tasks themselves.
(function () {
  'use strict';
  var KEY = 'rcl-board-dates';
  var S = { mode: 'all', off: 0, from: '', to: '' };
  try { var sv = JSON.parse(localStorage.getItem(KEY) || 'null'); if (sv && typeof sv === 'object') S = { mode: sv.mode || 'all', off: +sv.off || 0, from: sv.from || '', to: sv.to || '' }; } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

  var due = {};          // task id -> due date (YYYY-MM-DD) or ''
  var loadedAt = 0, loading = false;
  var MODES = [
    ['all', 'All dates'], ['overdue', 'Overdue'], ['today', 'Today'], ['week', 'Week'], ['month', 'Month'],
    ['next7', 'Next 7 days'], ['next30', 'Next 30 days'], ['next90', 'Next 90 days'], ['custom', 'Custom range…'], ['none', 'No deadline']
  ];
  var STEP = { week: 1, month: 1 };

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function addDays(d, n) { var x = new Date(d); x.setDate(x.getDate() + n); return x; }
  function monday(d) { var x = new Date(d); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; }
  function nice(s) { return new Date(s + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }); }

  // the window as [from, to] ISO strings (inclusive); null = no limit
  function range() {
    var t = today(), m = S.mode;
    if (m === 'today') return [iso(t), iso(t)];
    if (m === 'week') { var a = addDays(monday(t), 7 * S.off); return [iso(a), iso(addDays(a, 6))]; }
    if (m === 'month') { var f = new Date(t.getFullYear(), t.getMonth() + S.off, 1), l = new Date(t.getFullYear(), t.getMonth() + S.off + 1, 0); return [iso(f), iso(l)]; }
    if (m === 'next7') return [iso(t), iso(addDays(t, 6))];
    if (m === 'next30') return [iso(t), iso(addDays(t, 29))];
    if (m === 'next90') return [iso(t), iso(addDays(t, 89))];
    if (m === 'custom') return [S.from || '', S.to || ''];
    return null;
  }
  function inWindow(id) {
    var m = S.mode;
    if (m === 'all') return true;
    var d = due[id];
    if (d === undefined) return true;          // not loaded yet: don't hide
    if (m === 'none') return !d;
    if (m === 'overdue') return !!d && d < iso(today());
    if (!d) return false;
    var r = range();
    return (!r[0] || d >= r[0]) && (!r[1] || d <= r[1]);
  }
  function label() {
    var m = S.mode, r = range();
    if (m === 'all') return '';
    if (m === 'overdue') return 'before today';
    if (m === 'none') return 'tasks without a deadline';
    if (!r) return '';
    if (r[0] && r[1]) return r[0] === r[1] ? nice(r[0]) : nice(r[0]) + ' – ' + nice(r[1]);
    if (r[0]) return 'from ' + nice(r[0]);
    if (r[1]) return 'until ' + nice(r[1]);
    return '';
  }

  // ---------- data ----------
  function load(force) {
    if (loading || (!force && Date.now() - loadedAt < 12000)) return;
    loading = true;
    fetch('/api/tasks', { credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (list) {
        if (!Array.isArray(list)) return;
        var next = {};
        list.forEach(function (t) { next[t.id] = t.due_date || ''; });
        due = next; loadedAt = Date.now(); apply();
      }).catch(function () {}).then(function () { loading = false; });
  }
  function cardId(c) {
    var vt = (c.style && c.style.viewTransitionName) || c.style.getPropertyValue('view-transition-name') || '';
    var m = /task-(\d+)/.exec(vt);
    if (m) return +m[1];
    var k = c.querySelector('.key'); m = k && /(\d+)\s*$/.exec(k.textContent);
    return m ? +m[1] : null;
  }

  // ---------- apply to the board ----------
  function onBoard() { return location.hash.indexOf('#/board') === 0 && document.querySelector('.filters') && document.querySelector('.column'); }
  var queued = false;
  function apply() {
    if (queued) return; queued = true;
    requestAnimationFrame(function () {
      queued = false;
      if (!onBoard()) return;
      ensureControl();
      var on = S.mode !== 'all', shown = 0, total = 0;
      document.documentElement.classList.toggle('rcl-dfilter', on);
      document.querySelectorAll('.column').forEach(function (col) {
        var vis = 0, all = 0;
        col.querySelectorAll('.card').forEach(function (c) {
          var id = cardId(c), ok = id === null || inWindow(id);
          c.classList.toggle('rcl-dhide', !ok); all++; if (ok) vis++;
        });
        shown += vis; total += all;
        var head = col.querySelector('.column-head'); if (!head) return;
        var mine = head.querySelector('.rcl-dn');
        if (on) { if (!mine) { mine = document.createElement('span'); mine.className = 'rcl-dn'; head.appendChild(mine); } mine.textContent = vis === all ? String(all) : vis + ' of ' + all; }
        else if (mine) mine.remove();
      });
      var cnt = document.querySelector('.rcl-dcount');
      if (cnt) cnt.textContent = on ? shown + ' of ' + total + ' tasks shown' : '';
    });
  }

  // ---------- the control ----------
  function ensureControl() {
    var bar = document.querySelector('.filters');
    if (!bar || bar.querySelector('.rcl-dates')) { sync(); return; }
    var box = document.createElement('div'); box.className = 'rcl-dates';
    var sel = document.createElement('select'); sel.className = 'filter'; sel.setAttribute('aria-label', 'Deadline window');
    MODES.forEach(function (m) { var o = document.createElement('option'); o.value = m[0]; o.textContent = m[0] === 'all' ? 'All deadlines' : (m[0] === 'custom' || m[0] === 'none' || m[0] === 'overdue' || m[0] === 'today' ? m[1] : m[1]); sel.appendChild(o); });
    var prev = btn('‹', 'Earlier'), next = btn('›', 'Later');
    var lab = document.createElement('span'); lab.className = 'rcl-dlabel';
    var f = document.createElement('input'); f.type = 'date'; f.className = 'rcl-dfrom'; f.setAttribute('aria-label', 'From date'); f.title = 'Show tasks due from this date';
    var t = document.createElement('input'); t.type = 'date'; t.className = 'rcl-dto'; t.setAttribute('aria-label', 'To date'); t.title = 'Show tasks due up to this date';
    var fl = document.createElement('span'); fl.className = 'rcl-dword'; fl.textContent = 'From';
    var tl = document.createElement('span'); tl.className = 'rcl-dword'; tl.textContent = 'to';
    var cnt = document.createElement('span'); cnt.className = 'hint rcl-dcount';
    [prev, lab, next, fl, f, tl, t, cnt].forEach(function (e) { box.appendChild(e); });
    box.insertBefore(sel, box.firstChild);
    var more = bar.querySelector('.more-btn');
    if (more) bar.insertBefore(box, more); else bar.appendChild(box);
    sel.addEventListener('change', function () { S.mode = sel.value; S.off = 0; if (S.mode === 'custom' && !S.from && !S.to) { S.from = iso(today()); S.to = iso(addDays(today(), 6)); } save(); sync(); apply(); });
    prev.addEventListener('click', function () { S.off -= STEP[S.mode] || 0; save(); sync(); apply(); });
    next.addEventListener('click', function () { S.off += STEP[S.mode] || 0; save(); sync(); apply(); });
    // picking a date switches to a custom range of your own: from the start date to the end date
    function toCustom() { if (S.mode !== 'custom') { var r = range() || ['', '']; S.from = r[0]; S.to = r[1]; S.mode = 'custom'; S.off = 0; } }
    f.addEventListener('change', function () { toCustom(); S.from = f.value; save(); sync(); apply(); });
    t.addEventListener('change', function () { toCustom(); S.to = t.value; save(); sync(); apply(); });
    sync();
  }
  function btn(txt, title) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost sm rcl-dstep'; b.textContent = txt; b.title = title; b.setAttribute('aria-label', title); return b; }
  function sync() {
    var box = document.querySelector('.rcl-dates'); if (!box) return;
    box.querySelector('select').value = S.mode;
    var stepable = !!STEP[S.mode];
    box.querySelectorAll('.rcl-dstep').forEach(function (b) { b.hidden = !stepable; });
    var custom = S.mode === 'custom', rg = range();
    box.querySelector('.rcl-dfrom').hidden = false; box.querySelector('.rcl-dto').hidden = false;
    box.querySelectorAll('.rcl-dword').forEach(function (w) { w.hidden = false; });
    box.querySelector('.rcl-dfrom').value = custom ? S.from : (rg && rg[0]) || ''; box.querySelector('.rcl-dto').value = custom ? S.to : (rg && rg[1]) || '';
    var lab = box.querySelector('.rcl-dlabel'); lab.textContent = S.mode === 'custom' ? '' : label(); lab.hidden = S.mode === 'all' || custom;
    box.classList.toggle('on', S.mode !== 'all');
  }

  function start() {
    new MutationObserver(function () { if (onBoard()) { load(false); apply(); } }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('hashchange', function () { load(true); apply(); });
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') load(true); });
    setInterval(function () { if (document.visibilityState === 'visible' && onBoard()) load(true); }, 15000);
    load(true); apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
