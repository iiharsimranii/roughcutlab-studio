// Rough Cut Labs · @mention picker. Type "@" in the Messages box or a task comment box to pick
// a person; ↑ ↓ to move, Enter or Tab to choose, Esc to close. The server notifies them.
(function () {
  var people = null, me = null, loading = false;
  var pop = null, target = null, matches = [], index = 0, tokenStart = -1;

  function api(path) {
    return fetch('/api' + path, { credentials: 'same-origin', headers: { 'X-Requested-With': 'rcl-studio' } })
      .then(function (r) { return r.ok ? r.json() : Promise.reject(r.status); });
  }
  function load() {
    if (people) return Promise.resolve();
    if (loading) return loading;
    loading = Promise.all([api('/people'), api('/auth/me')]).then(function (r) {
      me = r[1].user;
      people = r[0].filter(function (p) { return p.status === 'active' && p.id !== me.id; });
    }).catch(function () {}).then(function () { loading = false; });
    return loading;
  }

  // Which text boxes get the picker: the Messages composer and task comment boxes.
  function applies(el) {
    if (!el || el.tagName !== 'TEXTAREA') return false;
    if (el.id === 'input' && location.pathname.indexOf('/messages') === 0) return true;
    return !!el.closest('.panel') && /comment/i.test(el.placeholder || '');
  }

  function initials(name) { return (name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(function (p) { return p[0].toUpperCase(); }).join(''); }

  function close() { if (pop) { pop.remove(); pop = null; } matches = []; tokenStart = -1; }

  function setValue(el, value, caret) {
    // React-controlled boxes only notice changes made through the native setter plus an event.
    var set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    set.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.setSelectionRange(caret, caret);
  }

  function pick(p) {
    if (!target || tokenStart < 0) return;
    var caret = target.selectionStart;
    var before = target.value.slice(0, tokenStart), after = target.value.slice(caret);
    var insert = '@' + p.name + ' ';
    var el = target;
    close();
    setValue(el, before + insert + after.replace(/^ /, ''), (before + insert).length);
    el.focus();
  }

  function render() {
    if (!matches.length) { close(); return; }
    if (!pop) {
      pop = document.createElement('div');
      pop.className = 'rcl-mention-pop';
      pop.setAttribute('role', 'listbox');
      document.body.appendChild(pop);
    }
    pop.innerHTML = '';
    matches.forEach(function (p, i) {
      var row = document.createElement('div');
      row.className = 'rcl-mention-row' + (i === index ? ' on' : '');
      row.setAttribute('role', 'option');
      row.setAttribute('aria-selected', i === index ? 'true' : 'false');
      var av = document.createElement('span');
      av.className = 'rcl-mention-av';
      av.textContent = initials(p.name);
      av.style.background = p.color || '#8e8e93';
      var mid = document.createElement('span');
      mid.className = 'rcl-mention-mid';
      var b = document.createElement('b'); b.textContent = p.name; mid.appendChild(b);
      if (p.title) { var s = document.createElement('span'); s.textContent = p.title; mid.appendChild(s); }
      row.appendChild(av); row.appendChild(mid);
      row.addEventListener('mousedown', function (e) { e.preventDefault(); pick(p); });
      row.addEventListener('mousemove', function () { if (index !== i) { index = i; render(); } });
      pop.appendChild(row);
    });
    var r = target.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 300)) + 'px';
    pop.style.bottom = (window.innerHeight - r.top + 6) + 'px';
  }

  function update(el) {
    if (!applies(el)) { close(); return; }
    if (!people) { load().then(function () { if (people && document.activeElement === el) update(el); }); return; }
    var caret = el.selectionStart;
    var m = /(^|[\s(])@([^\s@]*(?: [^\s@]*)?)$/.exec(el.value.slice(0, caret));
    if (!m) { close(); return; }
    var q = m[2].toLowerCase();
    var found = people.filter(function (p) {
      var n = p.name.toLowerCase();
      return !q || n.indexOf(q) === 0 || n.split(' ').some(function (w) { return w.indexOf(q) === 0; });
    }).slice(0, 6);
    // A space only continues the name when it still matches someone ("@Rohan M").
    if (!found.length) { close(); return; }
    target = el;
    tokenStart = caret - m[2].length - 1;
    if (found.map(function (p) { return p.id; }).join() !== matches.map(function (p) { return p.id; }).join()) index = 0;
    matches = found;
    render();
  }

  document.addEventListener('input', function (e) { if (applies(e.target)) { load(); update(e.target); } }, true);
  document.addEventListener('focusin', function (e) { if (applies(e.target)) load(); });
  document.addEventListener('click', function (e) { if (pop && !pop.contains(e.target)) close(); });
  document.addEventListener('keyup', function (e) {
    if (pop && (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') && applies(e.target)) update(e.target);
  });
  document.addEventListener('keydown', function (e) {
    if (!pop || e.target !== target) return;
    var stop = function () { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
    if (e.key === 'ArrowDown') { stop(); index = (index + 1) % matches.length; render(); }
    else if (e.key === 'ArrowUp') { stop(); index = (index - 1 + matches.length) % matches.length; render(); }
    else if (e.key === 'Enter' || e.key === 'Tab') { stop(); pick(matches[index]); }
    else if (e.key === 'Escape') { stop(); close(); }
  }, true);
  window.addEventListener('resize', close);
  // Fetch the list of people as soon as the page is ready, so the first "@" is instant.
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(load, 1500); }); else setTimeout(load, 1500);
})();
