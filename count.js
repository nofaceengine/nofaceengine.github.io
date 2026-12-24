/* Counts visits, and where people stop, so the page can be made better. No cookies, no visitor ID, nothing anyone types:
   each thing below is added to a daily total.
   ?me=1 once on a device stops counting it (?me=0 undoes it); a [data-count-off] button does the same for a visitor. */
(function () {
  var me = document.currentScript, have = {}, sent = {}, human = false, field = '', page = location.pathname.replace(/(index)?(\.html)?$/, '').replace(/^\//, '') || 'home';

  function off(v) {
    try {
      if (v === undefined) return !!localStorage.getItem('count-off');
      if (v) localStorage.setItem('count-off', '1'); else localStorage.removeItem('count-off');
    } catch (e) { return false; }
  }
  var mark = /[?&]me=([01])/.exec(location.search);
  if (mark) off(mark[1] === '1');
  document.querySelectorAll('[data-count-off]').forEach(function (b) {
    var words = b.textContent;
    function show() { b.textContent = off() ? "Your visits aren't counted. Count them again" : words; }
    b.addEventListener('click', function () { off(!off()); if (off()) { have = {}; sent = {}; field = ''; } show(); });
    show();
  });

  var add = window.count = function (what) { have[what] = 1; if (what === 'sent') { human = true; flush(); } };

  function source() {
    var tag = /[?&](?:utm_source|from|src)=([\w.-]{1,30})/.exec(location.search), host = '';
    try { host = new URL(document.referrer).hostname.replace(/^www\./, ''); } catch (e) {}
    if (tag) return tag[1].toLowerCase();
    if (host) return host === location.hostname.replace(/^www\./, '') ? '' : host;
    return /TikTok|musical_ly|Bytedance/i.test(navigator.userAgent) ? 'tiktok.com' : /LinkedInApp/.test(navigator.userAgent) ? 'linkedin.com' : 'direct';
  }

  // what this page view adds up to so far; only the difference from what was already sent goes out
  function now() {
    var all = {}, k, from = source();
    if (!human) { if (performance.now() > 3000) all.untouched = 1; return all; }
    for (k in have) all[k] = 1;
    all.visit = 1;
    if (from) all['from: ' + from] = 1;
    if (field && !have.sent) all['stop: ' + field] = 1;
    return all;
  }
  function flush() {
    if (off() || navigator.webdriver) return;
    var all = now(), diff = {}, k, any = false;
    for (k in all) if (!sent[k]) { diff[k] = 1; any = true; }
    for (k in sent) if (!all[k]) { diff[k] = -1; any = true; }
    if (any && navigator.sendBeacon(me.dataset.to, JSON.stringify({ s: me.dataset.site, p: page, d: innerWidth < 768 ? 'phone' : 'computer', e: diff }))) sent = all;
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
  addEventListener('pagehide', flush);

  // email scanners open links in real browsers and scroll at once: a person is someone still doing things after 3 seconds
  ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'].forEach(function (t) {
    addEventListener(t, function (e) { if (e.isTrusted && performance.now() > 3000) human = true; }, { passive: true, capture: true });
  });

  // a part of the page is seen once its heading has been on screen for a second
  if (window.IntersectionObserver) {
    var see = new IntersectionObserver(function (list) {
      list.forEach(function (x) {
        clearTimeout(x.target.seeing);
        if (x.isIntersecting) x.target.seeing = setTimeout(function () { add('saw: ' + x.target.closest('section').id); see.unobserve(x.target); }, 1000);
      });
    });
    document.querySelectorAll('section[id]').forEach(function (s) { var h = s.querySelector('h1, h2, h3'); if (h) see.observe(h); });
  }

  // "What's stopping you?": hidden until this can count the answer; one tap, then it says thanks
  if (!off()) document.querySelectorAll('[data-why]').forEach(function (w) {
    w.hidden = false;
    w.addEventListener('click', function (e) {
      var b = e.target.closest('button, a');
      if (!b) return;
      add('because: ' + b.textContent.trim().slice(0, 80));
      var p = w.querySelector('p');
      p.textContent = 'Thanks, that helps.' + (b.protocol === 'mailto:' ? ' The address is ' + decodeURIComponent(b.pathname) + ', if your email app didn\'t open.' : '');
      p.tabIndex = -1;
      setTimeout(function () { w.replaceChildren(p); if (b.localName === 'button') p.focus({ preventScroll: true }); });  // after a link has been followed
    });
  });

  function place(el) {
    var s = el.closest('section, header, footer'), c = el.closest('[class]');
    return (s ? s.id || s.localName : 'page') + (c && c !== s ? ' ' + c.getAttribute('class').split(' ')[0] : '');
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href]'), b = e.target.closest('[data-count]');
    if (b) return add(b.dataset.count);
    if (e.target.closest('[data-why]')) return;
    if (!a) {
      if (!e.target.closest('button, summary, input, select, textarea, label, video, dialog, [role=button]')) add('nothing: ' + place(e.target));
      return;
    }
    if (/(^|\.)(whop|stripe)\.com$/.test(a.hostname)) add('went to pay');
    add('click: ' + (a.protocol === 'tel:' ? 'phone' : a.protocol === 'mailto:' ? 'email' : a.dataset.plan || a.getAttribute('aria-label')
      || (a.host !== location.host ? a.host.replace(/^www\./, '') : a.hash || a.pathname)).slice(0, 80));
  }, true);
  document.addEventListener('toggle', function (e) {
    var s = e.target.open && e.target.querySelector('summary');
    if (s) add('asked: ' + s.textContent.trim().slice(0, 80));
  }, true);
  document.addEventListener('play', function (e) { if (e.target.autoplay) return; var c = e.target.closest('[id]'); add('played a video'); add('played: ' + (c ? c.id : 'video')); }, true);
  document.addEventListener('input', function (e) { if (e.target.form && e.target.name) { field = e.target.name; add('form started'); } }, true);
  document.addEventListener('invalid', function (e) { if (e.target.name) add('form error: ' + e.target.name); }, true);
  addEventListener('error', function (e) { if (e.filename && e.filename.indexOf(location.origin) === 0) add('page error: ' + String(e.message).slice(0, 60)); });
})();
