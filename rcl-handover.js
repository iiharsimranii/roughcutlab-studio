// Rough Cut Labs · "Hand over" in the task panel. If you are assigned to a task and an
// administrator has given you the "Hand over their tasks" permission, a Hand over button appears
// next to Message. Pick who takes your place (and add a note if you like); you step off the task
// and they step on. The server decides who may hand over and to whom.
(function () {
  'use strict';
  if (!(location.pathname === '/' || location.pathname === '/index.html')) return;
  var ICON = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5h10M9 2l3 3-3 3M14 11H4M7 8l-3 3 3 3"/></svg>';
  var cache = {};   // task id -> { at, allowed, project, me }
  var pop = null, people = null;

  function api(path, method, body) {
    return fetch('/api' + path, { method: method || 'GET', credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio', 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Something went wrong.'); return j; }); });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function initials(n) { return (n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join(''); }
  function toast(msg) {
    var t = el('div', 'rcl-mtoast', msg); document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add('on'); });
    setTimeout(function () { t.classList.remove('on'); setTimeout(function () { t.remove(); }, 250); }, 5000);
  }

  function taskIdOf(head) { var k = head.querySelector('.key'); var m = k && /(\d+)/.exec(k.textContent); return m ? parseInt(m[1], 10) : null; }

  // Does this person have a Hand over button on this task? (cached for a few seconds)
  function info(id) {
    var c = cache[id];
    if (c && Date.now() - c.at < 6000) return Promise.resolve(c);
    return api('/tasks/' + id).then(function (t) { cache[id] = { at: Date.now(), allowed: !!(t.allowed && t.allowed.handover), project: t.project && t.project.id }; return cache[id]; })
      .catch(function () { return { allowed: false }; });
  }

  function add() {
    document.querySelectorAll('.panel .panel-head').forEach(function (head) {
      var id = taskIdOf(head), btn = head.querySelector('.rcl-task-hand');
      if (!id) { if (btn) btn.remove(); return; }
      if (btn && btn.dataset.task === String(id)) return;
      if (btn) btn.remove();
      info(id).then(function (c) {
        if (!c.allowed || head.querySelector('.rcl-task-hand') || taskIdOf(head) !== id) return;
        var b = el('button', 'btn sm rcl-task-hand'); b.type = 'button'; b.dataset.task = id; b.title = 'Hand this task over to someone else';
        b.innerHTML = ICON + '<span>Hand over</span>';
        b.addEventListener('click', function (e) { e.stopPropagation(); toggle(b, id, c); });
        var msg = head.querySelector('.rcl-task-msg');
        if (msg) msg.insertAdjacentElement('afterend', b);
        else { var save = Array.prototype.find.call(head.querySelectorAll('button'), function (x) { return /save/i.test(x.textContent); }); if (save) save.insertAdjacentElement('beforebegin', b); else head.appendChild(b); }
      });
    });
    if (pop && !document.body.contains(pop.anchor)) close();
  }

  function close() { if (pop) { pop.el.remove(); pop = null; } }

  function toggle(btn, id, c) {
    if (pop && pop.anchor === btn) { close(); return; }
    close();
    var box = el('form', 'rcl-hand-pop'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Hand over this task');
    box.addEventListener('click', function (e) { e.stopPropagation(); });
    box.appendChild(el('div', 'rcl-hand-head', 'Hand over RCL-' + id + ' to…'));
    var list = el('div', 'rcl-hand-list'); box.appendChild(list);
    var note = el('textarea', 'rcl-hand-note'); note.placeholder = 'Add a note for them (optional)'; note.rows = 2; note.maxLength = 1000; box.appendChild(note);
    var err = el('div', 'rcl-hand-err'); err.hidden = true; box.appendChild(err);
    var bar = el('div', 'rcl-hand-bar');
    var cancel = el('button', 'btn sm', 'Cancel'); cancel.type = 'button'; cancel.addEventListener('click', close);
    var go = el('button', 'btn primary sm', 'Hand over'); go.type = 'submit'; go.disabled = true;
    bar.appendChild(cancel); bar.appendChild(go); box.appendChild(bar);
    var chosen = null;
    document.body.appendChild(box);
    var r = btn.getBoundingClientRect(), w = Math.min(340, window.innerWidth - 24);
    box.style.width = w + 'px'; box.style.top = (r.bottom + 6 + window.scrollY) + 'px'; box.style.left = Math.max(12, Math.min(r.right - w, window.innerWidth - w - 12)) + 'px';
    pop = { el: box, anchor: btn };

    function render() {
      list.innerHTML = '';
      Promise.all([people ? Promise.resolve(people) : api('/people'), api('/auth/me')]).then(function (res) {
        people = res[0]; var me = res[1].user;
        var opts = people.filter(function (p) {
          return p.can_submit && p.status === 'active' && p.id !== me.id && (p.project_access === 'all' || (c.project && p.project_access.indexOf(c.project) !== -1));
        });
        if (!opts.length) { list.appendChild(el('div', 'rcl-hand-none', 'Nobody else can take this task (they need permission to submit versions and access to this project).')); return; }
        opts.forEach(function (p) {
          var row = el('button', 'rcl-hand-row'); row.type = 'button';
          var av = el('span', 'rcl-hand-av', initials(p.name)); if (p.color) av.style.background = p.color;
          var tx = el('span', 'rcl-hand-tx'); tx.appendChild(el('b', null, p.name)); tx.appendChild(el('span', null, p.title || ''));
          row.appendChild(av); row.appendChild(tx);
          row.addEventListener('click', function () { chosen = p; go.disabled = false; list.querySelectorAll('.rcl-hand-row').forEach(function (x) { x.classList.toggle('on', x === row); }); });
          list.appendChild(row);
        });
      }).catch(function (e) { list.appendChild(el('div', 'rcl-hand-none', e.message)); });
    }
    render();
    box.addEventListener('submit', function (e) {
      e.preventDefault(); if (!chosen) return;
      go.disabled = true; err.hidden = true;
      api('/tasks/' + id + '/handover', 'POST', { to: chosen.id, note: note.value.trim() }).then(function () {
        close(); delete cache[id];
        toast('Handed over to ' + chosen.name);
        document.dispatchEvent(new Event('visibilitychange'));   // refresh the studio's data now
        // If you can no longer see the task (you were its only assignee), close its panel.
        setTimeout(function () {
          api('/tasks/' + id).catch(function () { var x = document.querySelector('.panel [aria-label="Close panel"]'); if (x) x.click(); });
        }, 700);
      }).catch(function (x) { err.textContent = x.message; err.hidden = false; go.disabled = false; });
    });
  }

  var queued = false;
  function tick() { if (queued) return; queued = true; requestAnimationFrame(function () { queued = false; add(); }); }
  function start() {
    new MutationObserver(tick).observe(document.body, { childList: true, subtree: true });
    document.addEventListener('click', function (e) { if (pop && !pop.el.contains(e.target) && !pop.anchor.contains(e.target)) close(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    tick();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
