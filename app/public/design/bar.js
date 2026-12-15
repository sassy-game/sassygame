// Review bar on top of every design screen: switch option, jump to a screen, open the phone view, hide.
// It is neutral on purpose and belongs to no design. Inside the phone frames of the overview it stays away.
(function () {
  var doc = document, html = doc.documentElement;
  if (window.self !== window.top) {
    html.classList.add('in-frame');
    // A phone has no scrollbar that takes width. Without this a desktop browser leaves the design 375 px, not 390.
    var bare = doc.createElement('style');
    bare.textContent = 'html{scrollbar-width:none}html::-webkit-scrollbar,body::-webkit-scrollbar{display:none}';
    doc.head.appendChild(bare);
    return;
  }
  var O = window.SG_OPTIONS || [];
  var body = doc.body, optId = body.dataset.option, screen = body.dataset.screen || 'home';
  var root = body.dataset.root || '../';
  var cur = O.filter(function (o) { return o.id === optId; })[0];
  if (!cur) return;
  var KEY = 'sg-options-bar-hidden';

  var css = '.sgbar,.sgbar *{box-sizing:border-box}' +
    '.sgbar{position:relative;z-index:1000;align-self:stretch;width:100%;background:#151718;color:#fff;font:600 13px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif}' +
    '.sgbar__in{max-width:1280px;margin:0 auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px 16px;padding:8px clamp(10px,3vw,32px)}' +
    '.sgbar__l,.sgbar__r{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px}' +
    '.sgbar__t{font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:rgba(255,255,255,.6)}' +
    '.sgbar nav{display:flex;gap:4px;padding:4px;border-radius:999px;background:rgba(255,255,255,.08)}' +
    '.sgbar nav a,.sgbar nav span{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 12px;border-radius:999px;color:#fff;text-decoration:none;white-space:nowrap}' +
    '.sgbar nav a:hover{background:rgba(255,255,255,.1)}' +
    '.sgbar nav a[aria-current]{background:#fff;color:#151718}' +
    '.sgbar nav span{color:rgba(255,255,255,.4);cursor:not-allowed}' +
    '.sgbar i{font-style:normal;display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:rgba(255,255,255,.15);font-size:11px;font-weight:700}' +
    '.sgbar a[aria-current] i{background:#151718;color:#fff}' +
    /* width:auto, because a design's own stylesheet may make every select 100% wide */
    '.sgbar select{width:auto;height:36px;max-width:210px;padding:0 10px;border:1px solid rgba(255,255,255,.2);border-radius:999px;background:#151718;color:#fff;font:inherit}' +
    '.sgbar__b{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border:0;border-radius:999px;background:none;color:rgba(255,255,255,.8);font:inherit;text-decoration:none;cursor:pointer}' +
    '.sgbar__b:hover{background:rgba(255,255,255,.1);color:#fff}' +
    /* The pill sits above the bottom tab bar that every design has, so it never covers a tab. */
    '.sgpill{position:fixed;left:12px;bottom:96px;z-index:1000;display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 16px;border:1px solid rgba(255,255,255,.15);border-radius:999px;background:#151718;color:#fff;font:600 13px/1 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.4);cursor:pointer}' +
    '@media (max-width:900px){.sgbar__t,.sgbar__wide{display:none}}' +
    '.sgbar nav{max-width:100%;overflow-x:auto}.sgbar__n{font-weight:inherit}' +
    '@media (max-width:520px){.sgbar nav a,.sgbar nav span{padding:0 9px}.sgbar select{max-width:132px}}' +
    /* Five options do not fit a 360 px phone with their names: there only the open one keeps its name. */
    '@media (max-width:430px){.sgbar nav a:not([aria-current]) .sgbar__n,.sgbar nav span .sgbar__n{display:none}}';
  var st = doc.createElement('style'); st.textContent = css; doc.head.appendChild(st);

  var hrefFor = function (o, slug) {
    var hit = o.screens.filter(function (s) { return s.slug === slug; })[0] || o.screens[0];
    return hit ? root + hit.href : '#';
  };
  var el = function (tag, attrs, text) {
    var n = doc.createElement(tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  };

  var bar = el('div', { 'class': 'sgbar', 'data-design-bar': '' });
  var inner = el('div', { 'class': 'sgbar__in' });
  var left = el('div', { 'class': 'sgbar__l' }), right = el('div', { 'class': 'sgbar__r' });
  left.appendChild(el('span', { 'class': 'sgbar__t' }, 'Design options'));
  var nav = el('nav', { 'aria-label': 'Design options' });
  O.forEach(function (o) {
    var item = o.ready ? el('a', { href: hrefFor(o, screen), title: o.name + ': ' + o.tagline, 'aria-label': o.letter + ', ' + o.name })
      : el('span', { title: o.name + ': on its way', 'aria-disabled': 'true' });
    if (o.id === optId) item.setAttribute('aria-current', 'page');
    item.appendChild(el('i', { 'aria-hidden': 'true' }, o.letter));
    item.appendChild(el('b', { 'class': 'sgbar__n' }, o.name));
    nav.appendChild(item);
  });
  left.appendChild(nav);

  var sel = el('select', { 'aria-label': cur.name + ': go to a screen' });
  cur.screens.forEach(function (s) {
    var op = el('option', { value: root + s.href }, s.title);
    if (s.slug === screen) op.selected = true;
    sel.appendChild(op);
  });
  sel.addEventListener('change', function () { location.href = sel.value; if (sel.value.indexOf('#') > -1) setTimeout(function () { location.reload(); }, 30); });
  left.appendChild(sel);

  var phone = el('a', { 'class': 'sgbar__b sgbar__wide', href: root + '?o=' + optId + '&s=' + screen }, 'Phone view, side by side');
  var hide = el('button', { 'class': 'sgbar__b', type: 'button' }, 'Hide');
  right.appendChild(phone); right.appendChild(hide);
  inner.appendChild(left); inner.appendChild(right); bar.appendChild(inner);

  var pill = el('button', { 'class': 'sgpill', type: 'button', 'data-design-bar': '' }, 'Design options');
  var show = function (hidden) {
    bar.style.display = hidden ? 'none' : '';
    pill.style.display = hidden ? '' : 'none';
    try { localStorage.setItem(KEY, hidden ? '1' : '0'); } catch (e) {}
  };
  hide.addEventListener('click', function () { show(true); });
  pill.addEventListener('click', function () { show(false); });
  body.insertBefore(bar, body.firstChild);
  body.appendChild(pill);
  var hidden = false;
  try { hidden = localStorage.getItem(KEY) === '1'; } catch (e) {}
  show(hidden);

  // The comment button (feedback.js) sits next to the bar on every design screen.
  var fb = doc.createElement('script'); fb.src = root + 'feedback.js'; fb.defer = true; doc.head.appendChild(fb);

  // The live prototype tells the bar which screen it is on.
  window.SG_BAR_SCREEN = function (slug) {
    screen = slug;
    body.dataset.screen = slug;   // the comment button reads it
    Array.prototype.forEach.call(sel.options, function (op) { op.selected = op.value === root + (cur.screens.filter(function (s) { return s.slug === slug; })[0] || {}).href; });
    phone.href = root + '?o=' + optId + '&s=' + slug;
    Array.prototype.forEach.call(nav.querySelectorAll('a'), function (a, k) {
      var o = O.filter(function (x) { return x.ready; })[k];
      if (o) a.href = hrefFor(o, slug);
    });
  };

  // A design made elsewhere is one page with its own hash routes: follow them, so the bar always knows the screen.
  if (cur.ext) {
    var parts = function (href) {
      var i = href.indexOf('#'), before = i > -1 ? href.slice(0, i) : href, q = before.indexOf('?');
      return { q: q > -1 ? before.slice(q) : '', h: i > -1 ? href.slice(i) : '#/' };
    };
    var follow = function () {
      var h = location.hash || '#/', q = location.search, best = null, score = 0;
      cur.screens.forEach(function (s) {
        var p = parts(s.href), n = p.h === h ? 4 : p.h === h.split('?')[0] ? 2 : 0;
        if (n && p.q === q) n += 1;
        if (n > score) { best = s; score = n; }
      });
      if (best) window.SG_BAR_SCREEN(best.slug);
    };
    window.addEventListener('hashchange', follow);
    follow();
  }
})();
