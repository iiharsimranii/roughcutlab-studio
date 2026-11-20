// Rough Cut Labs: tags the studio's controls with a pixel icon (drawn by rcl-icons.css).
// Only adds a data attribute, so the app's own markup and behaviour stay untouched.
(function () {
  var BY_HREF = {
    '#/my-work': 'inbox', '#/approvals': 'approve', '#/board': 'board', '#/planner': 'calendar',
    '#/saved': 'bookmark', '#/settings': 'gear', '/notes': 'note', '/messages': 'chat', '/import': 'upload', '/overview': 'chart', '/library': 'grid', '/team': 'users', '/assign': 'briefcase',
  };
  var BY_TEXT = { 'take the tour': 'help', 'notifications': 'bell', 'export report': 'download', 'new task': 'plus', 'import calendar': 'upload', 'overview': 'chart' };

  function key(el) {
    var href = el.getAttribute('href');
    if (href) {
      href = href.replace(/^https?:\/\/[^/]+/, '').replace(/^\/(?=#)/, '');
      if (BY_HREF[href]) return BY_HREF[href];
    }
    var t = (el.textContent || '').trim().toLowerCase().replace(/\s*\d+$/, '');
    for (var k in BY_TEXT) if (t.indexOf(k) === 0) return BY_TEXT[k];
    return null;
  }

  function tag() {
    document.querySelectorAll('.sidebar .nav-item, .sidebar .btn.new-task, .topbar .btn').forEach(function (el) {
      var k = key(el);
      if (k && el.getAttribute('data-rcl-icon') !== k) el.setAttribute('data-rcl-icon', k);
    });
    document.querySelectorAll('.me .icon-btn').forEach(function (el) {
      if (!el.hasAttribute('data-rcl-icon')) el.setAttribute('data-rcl-icon', 'logout');
    });
  }

  function start() {
    tag();
    new MutationObserver(tag).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
