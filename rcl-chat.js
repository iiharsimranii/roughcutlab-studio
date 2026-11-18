// Rough Cut Labs · floating chat, bottom-right on every page (like social media).
// A round launcher with the unread count; clicking it opens a docked chat window that
// holds the full Messages page in compact mode (messages.html?embed=1), so every feature
// (task links, @mentions, groups, task chats) works the same. Expand opens the full page.
// Any link to /messages elsewhere in the studio (the task panel's "Message" menu,
// notifications) opens the window instead of leaving the page.
(function () {
  'use strict';
  if (/^\/messages/.test(location.pathname) || window.top !== window) return;

  var POLL_MS = 10000, KEY = 'rcl-chat-open';
  var launcher, badge, dock, frame, unread = 0, signedIn = false;

  var ICON_CHAT = '<svg viewBox="0 0 16 16" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 3.5h11v7.5H7l-3 2.5V11H2.5z"/></svg>';
  var ICON_CLOSE = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  var ICON_EXPAND = '<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5h4v4M13.5 2.5L8.5 7.5M6.5 13.5h-4v-4M2.5 13.5l5-5"/></svg>';
  var ICON_DOWN = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>';

  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }

  function build() {
    launcher = el('button', 'rcl-chat-launcher', ICON_CHAT);
    launcher.type = 'button';
    launcher.setAttribute('aria-label', 'Messages');
    launcher.setAttribute('aria-expanded', 'false');
    launcher.setAttribute('data-rcl-icon', 'chat');
    launcher.title = 'Messages';
    badge = el('span', 'rcl-chat-badge');
    badge.hidden = true;
    launcher.appendChild(badge);
    launcher.addEventListener('click', function () { if (dock && !dock.hidden) close(); else open(); });

    dock = el('section', 'rcl-chat-dock');
    dock.hidden = true;
    dock.setAttribute('role', 'dialog');
    dock.setAttribute('aria-label', 'Messages');
    var head = el('header', 'rcl-chat-head');
    var title = el('button', 'rcl-chat-title');
    title.type = 'button';
    title.innerHTML = '<b>Messages</b><span></span>';
    title.title = 'Back to all conversations';
    title.addEventListener('click', function () { go('list'); });
    head.appendChild(title);
    var exp = el('button', 'rcl-chat-btn', ICON_EXPAND);
    exp.type = 'button'; exp.title = 'Open full Messages page'; exp.setAttribute('aria-label', 'Open full Messages page');
    exp.addEventListener('click', function () {
      var h = '';
      try { h = frame && frame.contentWindow.location.hash; } catch (e) {}
      location.href = '/messages' + (h && h !== '#list' ? h : '');
    });
    head.appendChild(exp);
    var min = el('button', 'rcl-chat-btn', ICON_DOWN);
    min.type = 'button'; min.title = 'Minimise'; min.setAttribute('aria-label', 'Minimise messages');
    min.addEventListener('click', close);
    head.appendChild(min);
    dock.appendChild(head);
    document.body.appendChild(dock);
    document.body.appendChild(launcher);

    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !dock.hidden && dock.contains(document.activeElement)) close(); });
    // Links to /messages anywhere in this page open the window instead.
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href^="/messages"]');
      if (!a || e.metaKey || e.ctrlKey || e.shiftKey || a.target === '_blank') return;
      e.preventDefault();
      e.stopPropagation();
      var h = a.getAttribute('href').replace(/^\/messages/, '');
      open(h.charAt(0) === '#' ? h.slice(1) : '');
    }, true);
  }

  function ensureFrame(hash) {
    if (frame) return false;
    frame = document.createElement('iframe');
    frame.className = 'rcl-chat-frame';
    frame.title = 'Messages';
    frame.src = '/messages?embed=1' + (hash ? '#' + hash : '');
    dock.appendChild(frame);
    return true;
  }
  function go(hash) {
    if (!frame) return;
    try { frame.contentWindow.location.hash = hash || 'list'; } catch (e) {}
  }

  function open(hash) {
    if (!signedIn) { location.href = '/messages' + (hash ? '#' + hash : ''); return; }
    var created = ensureFrame(hash);
    if (!created && hash) go(hash);
    dock.hidden = false;
    document.body.classList.add('rcl-chat-on');
    launcher.setAttribute('aria-expanded', 'true');
    try { sessionStorage.setItem(KEY, '1'); } catch (e) {}
    setTimeout(function () { try { frame.focus(); } catch (e) {} }, 50);
  }
  function close() {
    dock.hidden = true;
    document.body.classList.remove('rcl-chat-on');
    launcher.setAttribute('aria-expanded', 'false');
    try { sessionStorage.removeItem(KEY); } catch (e) {}
    poll();
    launcher.focus();
  }

  function showBadge() {
    badge.hidden = !unread;
    badge.textContent = unread > 99 ? '99+' : String(unread);
    launcher.setAttribute('aria-label', unread ? 'Messages, ' + unread + ' unread' : 'Messages');
    var sub = dock && dock.querySelector('.rcl-chat-title span');
    if (sub) sub.textContent = unread ? unread + ' unread' : '';
  }
  function poll() {
    if (document.visibilityState !== 'visible') return;
    fetch('/api/messages/unread', { credentials: 'same-origin' })
      .then(function (r) {
        if (r.status === 401) { signedIn = false; launcher.hidden = true; if (dock) dock.hidden = true; return null; }
        return r.ok ? r.json() : null;
      })
      .then(function (j) {
        if (!j) return;
        signedIn = true;
        launcher.hidden = false;
        unread = j.unread || 0;
        showBadge();
      })
      .catch(function () {});
  }

  function start() {
    build();
    launcher.hidden = true;   // shown once we know someone is signed in
    poll();
    setInterval(poll, POLL_MS);
    document.addEventListener('visibilitychange', poll);
    // Stay open while moving between pages in the same tab.
    var keep = false; try { keep = sessionStorage.getItem(KEY) === '1'; } catch (e) {}
    if (keep) { var t = setInterval(function () { if (signedIn) { clearInterval(t); open(); } }, 300); setTimeout(function () { clearInterval(t); }, 5000); }
    window.rclChat = { open: open, close: close };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
