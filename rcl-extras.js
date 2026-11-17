// Rough Cut Lab extras: a show/hide eye button on every password field.
// The buttons live in their own layer on <body> and never touch the app's own markup,
// so they can't interfere with the app.
(function () {
  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.8 17.8 0 0 1-3.2 4.2M6.6 6.6C3.9 8.4 2 12 2 12s3.6 7 10 7a9.9 9.9 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  var pairs = [];

  function setState(input, btn, show) {
    input.type = show ? 'text' : 'password';
    btn.innerHTML = show ? EYE_OFF : EYE;
    btn.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    btn.title = show ? 'Hide password' : 'Show password';
  }

  function attach(input) {
    input.setAttribute('data-rcl-pw', '');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'rcl-eye';
    btn.tabIndex = -1;
    setState(input, btn, false);
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function () {
      setState(input, btn, input.type === 'password');
      input.focus();
    });
    document.body.appendChild(btn);
    pairs.push({ input: input, btn: btn });
  }

  function scan() {
    var found = document.querySelectorAll('input[type=password]:not([data-rcl-pw])');
    for (var i = 0; i < found.length; i++) attach(found[i]);
    pairs = pairs.filter(function (p) {
      if (document.contains(p.input)) return true;
      p.btn.remove();
      return false;
    });
  }

  function place() {
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i], r = p.input.getBoundingClientRect();
      var visible = r.width > 0 && r.height > 0 && getComputedStyle(p.input).visibility !== 'hidden';
      p.btn.style.display = visible ? 'grid' : 'none';
      if (!visible) continue;
      // Fade in and out together with the field (pages animate in).
      var o = 1;
      for (var el = p.input; el && el !== document.body; el = el.parentElement) o *= parseFloat(getComputedStyle(el).opacity) || 0;
      p.btn.style.opacity = String(o);
      p.btn.style.left = (r.right - 38) + 'px';
      p.btn.style.top = (r.top + r.height / 2 - 16) + 'px';
      // Keep the button inside the same stacking layer as a modal on top of it.
      var layer = p.input.closest('.modal-wrap, .panel, .tour-card');
      p.btn.style.zIndex = layer ? '2147483000' : '1000';
    }
    requestAnimationFrame(place);
  }

  function start() {
    new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
    scan();
    requestAnimationFrame(place);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
