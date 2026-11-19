/* Task panel: a stage tracker under the header (Planned → In Progress → In Review → … → Delivered)
   and a one-line summary (version, deadline). Reads the task from the API; decoration only. */
(function () {
  'use strict';
  var STAGES = [['backlog', 'Backlog'], ['planned', 'Planned'], ['in_progress', 'In progress'], ['in_review', 'In review'],
    ['changes_requested', 'Changes'], ['ready_to_deliver', 'Ready'], ['delivered', 'Delivered']];
  var cache = {}, busy = false, timer = null;

  function taskId() { var m = /[?&]task=(\d+)/.exec(location.hash); return m ? +m[1] : null; }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function build(t) {
    var idx = 0;
    STAGES.forEach(function (s, i) { if (s[0] === t.stage) idx = i; });
    var track = el('div', 'rcl-track');
    track.setAttribute('role', 'img');
    track.setAttribute('aria-label', 'Stage: ' + STAGES[idx][1]);
    track.dataset.stage = t.stage;
    var row = el('div', 'rcl-steps');
    STAGES.forEach(function (s, i) {
      var step = el('div', 'rcl-step' + (i < idx ? ' done' : i === idx ? ' now' : '') + (s[0] === 'changes_requested' && i === idx ? ' warn' : ''));
      step.appendChild(el('i', 'dot'));
      step.appendChild(el('span', 'lbl', s[1]));
      row.appendChild(step);
    });
    track.appendChild(row);
    var bits = [], subs = t.submissions || [];
    if (subs.length) bits.push('Version ' + subs.length);
    if (t.blocked) bits.push('Blocked');
    if (t.due_date) bits.push('Due ' + t.due_date);
    if (bits.length) track.appendChild(el('div', 'rcl-track-meta', bits.join('  ·  ')));
    return track;
  }

  function sync() {
    var panel = document.querySelector('aside.panel'), id = taskId();
    if (!panel || !id) return;
    var head = panel.querySelector('.panel-head');
    if (!head) return;
    var have = panel.querySelector('.rcl-track');
    if (have && have.dataset.task === String(id) && cache[id] && Date.now() - cache[id].at < 4000) return;
    if (busy) return;
    busy = true;
    fetch('/api/tasks/' + id, { credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (t) {
        busy = false;
        if (!t || taskId() !== id) return;
        cache[id] = { at: Date.now() };
        var p = document.querySelector('aside.panel'), h = p && p.querySelector('.panel-head');
        if (!h) return;
        var old = p.querySelector('.rcl-track'), fresh = build(t);
        fresh.dataset.task = String(id);
        if (old) old.replaceWith(fresh); else h.insertAdjacentElement('afterend', fresh);
      }).catch(function () { busy = false; });
  }

  function later() { clearTimeout(timer); timer = setTimeout(sync, 250); }
  new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      var n = muts[i].target;
      if (n.nodeType === 1 && n.closest && n.closest('.rcl-track')) continue;
      later(); return;
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('hashchange', later);
  later();
})();
