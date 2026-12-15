// Shared helpers for the motion layers: one layer per design option, in this folder (<id>.css + <id>.js).
// A layer never changes a design's own files. It adds a stylesheet, overlay canvases and a few elements of its own.
// Everything a layer does is gated by html.fx-on, which follows the design's own "less motion" switch.
window.SGFX = (function () {
  'use strict';
  var win = window, doc = document, html = doc.documentElement;
  var framed = win.self !== win.top;                       // inside one of the overview's phones: run lighter
  var mq = win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var probe = function () { return !(mq && mq.matches); };
  var on = false, shown = true, subs = [], loops = [];

  function sync() {
    var v = false;
    try { v = !!probe(); } catch (e) {}
    if (v === on) return;
    on = v;
    html.classList.toggle('fx-on', on);
    subs.forEach(function (fn) { fn(on); });
    if (on) loops.forEach(function (l) { l.kick(); });
  }
  // The design tells how its own switch reads; anything that can flip it makes us look again.
  function motion(fn) { probe = fn; sync(); }
  new MutationObserver(sync).observe(html, { attributes: true, attributeFilter: ['class'] });
  win.addEventListener('storage', sync);
  doc.addEventListener('click', function () { setTimeout(sync, 60); }, true);
  if (mq && mq.addEventListener) mq.addEventListener('change', sync);
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) loops.forEach(function (l) { l.kick(); }); });
  if ('IntersectionObserver' in win) {
    // In the overview a phone that is off screen stops drawing.
    new IntersectionObserver(function (es) {
      shown = es[es.length - 1].isIntersecting;
      if (shown) loops.forEach(function (l) { l.kick(); });
    }).observe(html);
  }

  // A drawing loop that sleeps: step(dt, now) returns false when there is nothing left to draw; kick() wakes it.
  function loop(step) {
    var running = false, last = 0, skip = false;
    function tick(now) {
      running = false;
      if (!on || !shown || doc.hidden) return;
      if (framed) { skip = !skip; if (skip) { running = true; requestAnimationFrame(tick); return; } }
      var dt = last ? Math.min(64, now - last) : 16;
      last = now;
      if (step(dt, now) !== false) { running = true; requestAnimationFrame(tick); } else last = 0;
    }
    var l = { kick: function () { if (!running && on && shown && !doc.hidden) { running = true; requestAnimationFrame(tick); } } };
    loops.push(l);
    return l;
  }

  // A canvas over the whole window that never takes a touch. The review bar (z-index 1000) stays above it.
  function layer(name, z, blend) {
    var c = doc.createElement('canvas');
    c.className = 'fx-layer fx-layer--' + name;
    c.setAttribute('aria-hidden', 'true');
    c.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:' + (z || 900) + (blend ? ';mix-blend-mode:' + blend : '');
    doc.body.appendChild(c);
    var L = { el: c, ctx: c.getContext('2d'), w: 0, h: 0, k: 1 };
    L.size = function () {
      var w = html.clientWidth || win.innerWidth, h = win.innerHeight;
      var k = Math.min(win.devicePixelRatio || 1, framed ? 1.25 : 2);
      k = Math.min(k, Math.sqrt(2400000 / Math.max(1, w * h)));          // a large window gets a softer canvas, not a slower one
      L.w = w; L.h = h; L.k = k;
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      L.ctx.setTransform(k, 0, 0, k, 0, 0);
    };
    L.clear = function () { L.ctx.clearRect(0, 0, L.w, L.h); };
    L.size();
    win.addEventListener('resize', L.size);
    subs.push(function (v) { if (!v) L.clear(); });
    return L;
  }

  // The finger or the mouse, in window coordinates. Touch keeps reporting while the page scrolls.
  var ptr = { x: -1, y: -1, down: false, has: false, t: 0 }, moves = [], downs = [], ups = [];
  function moved(x, y) { ptr.x = x; ptr.y = y; ptr.has = true; ptr.t = performance.now(); for (var i = 0; i < moves.length; i++) moves[i](x, y, ptr.down); }
  var opt = { passive: true, capture: true };
  win.addEventListener('pointerdown', function (e) { ptr.down = true; moved(e.clientX, e.clientY); for (var i = 0; i < downs.length; i++) downs[i](e.clientX, e.clientY, e.target, e); }, opt);
  win.addEventListener('pointermove', function (e) { if (e.pointerType === 'touch' && !ptr.down) return; moved(e.clientX, e.clientY); }, opt);
  win.addEventListener('pointerup', function (e) { ptr.down = false; for (var i = 0; i < ups.length; i++) ups[i](e.clientX, e.clientY, e.target, e); }, opt);
  win.addEventListener('touchmove', function (e) { var t = e.touches[0]; if (t) moved(t.clientX, t.clientY); }, opt);
  win.addEventListener('touchend', function (e) { if (!e.touches.length) ptr.down = false; }, opt);
  win.addEventListener('touchcancel', function (e) { if (!e.touches.length) ptr.down = false; }, opt);
  win.addEventListener('blur', function () { ptr.down = false; });

  // Runs fn now and after every change of the tree under root (once per frame; our own changes do not count).
  function watch(root, fn) {
    var queued = false, mo;
    function run() {
      queued = false;
      mo.disconnect();
      try { fn(); } catch (e) { if (win.console) console.warn('fx:', e); }
      mo.observe(root, { childList: true, subtree: true });
    }
    mo = new MutationObserver(function () { if (!queued) { queued = true; requestAnimationFrame(run); } });
    run();
    return run;
  }

  // Marks an element once it scrolls into view: .fx-see while waiting, .fx-seen from then on.
  var io = 'IntersectionObserver' in win ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('fx-seen'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -6% 0px' }) : null;
  function seen(el, i) {
    if (!el || el.fxSee) return;
    el.fxSee = true;
    el.classList.add('fx-see');
    if (i != null) el.style.setProperty('--fx-i', i);
    if (io) io.observe(el); else el.classList.add('fx-seen');
  }

  // Wraps every word of a heading in a span (.fx-w, with --fx-i = its number) so words can arrive one by one.
  function words(el) {
    if (!el || el.hasAttribute('data-fx-words')) return 0;
    el.setAttribute('data-fx-words', '');
    var n = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (c) {
        if (c.nodeType === 1) { walk(c); return; }
        if (c.nodeType !== 3 || !c.nodeValue.trim()) return;
        var frag = doc.createDocumentFragment();
        c.nodeValue.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(doc.createTextNode(part)); return; }
          var s = doc.createElement('span');
          s.className = 'fx-w'; s.style.setProperty('--fx-i', n++); s.textContent = part;
          frag.appendChild(s);
        });
        node.replaceChild(frag, c);
      });
    })(el);
    return n;
  }

  // Adds a class for a moment; adding it again restarts its animation.
  function flash(el, cls, ms) {
    if (!el) return;
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    clearTimeout(el['fxT' + cls]);
    el['fxT' + cls] = setTimeout(function () { el.classList.remove(cls); }, ms);
  }
  // An element of our own on <body>, removed again after ms.
  function put(cls, css, ms, inner) {
    var el = doc.createElement('div');
    el.className = cls; el.setAttribute('aria-hidden', 'true');
    if (css) el.style.cssText = css;
    if (inner) el.innerHTML = inner;
    doc.body.appendChild(el);
    if (ms) setTimeout(function () { el.remove(); }, ms);
    return el;
  }

  function rand(a, b) { return a + Math.random() * (b - a); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rgb(text, fallback) {
    // '#rrggbb' or 'rgb(r, g, b)' as [r, g, b]
    var m = /#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(text || '');
    if (m) return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
    m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(text || '');
    return m ? [+m[1], +m[2], +m[3]] : fallback;
  }
  function store(key) { try { return win.localStorage.getItem(key); } catch (e) { return null; } }
  // True for a touch on the review bar: that bar is not part of any design, so no layer answers it.
  function bar(t) { return !!(t && t.closest && t.closest('.sgbar, .sgpill')); }
  function buzz(p) { try { if (on && navigator.vibrate) navigator.vibrate(p); } catch (e) {} }

  sync();
  return {
    framed: framed, ptr: ptr, asksCalm: function () { return !!(mq && mq.matches); },
    get on() { return on; },
    motion: motion, sync: sync, onChange: function (fn) { subs.push(fn); fn(on); },
    loop: loop, layer: layer, watch: watch, seen: seen, words: words, flash: flash, put: put,
    onMove: function (fn) { moves.push(fn); }, onDown: function (fn) { downs.push(fn); }, onUp: function (fn) { ups.push(fn); },
    rand: rand, pick: pick, clamp: clamp, rgb: rgb, store: store, buzz: buzz, bar: bar
  };
})();
