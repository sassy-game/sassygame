// Tess, motion layer: "flirt". See tess.css for the idea. Nothing here changes the design's own files:
// the layer watches #app, adds its own elements, and stops when the design's "less motion" switch is on.
(function () {
  'use strict';
  var FX = window.SGFX, doc = document, html = doc.documentElement, app = doc.getElementById('app');
  if (!FX || !app) return;
  FX.motion(function () { return !html.classList.contains('motion-off'); });
  var rand = FX.rand, TAU = Math.PI * 2;

  // The ink of whoever holds the phone: violet for player 1, rust for player 2, the brand red otherwise.
  function ink() {
    var s = app.querySelector('.player-screen'), turn = s && s.getAttribute('data-turn');
    return turn === '1' ? [89, 57, 129] : turn === '2' ? [137, 60, 37] : [170, 23, 62];
  }
  function rgba(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; }

  /* ---- Ink blush: where a finger lands the paper blushes, like watercolour, then dries. ---------------- */
  var paper = FX.layer('blush', 855, 'multiply'), blooms = [];
  function bloom(x, y, size, colour) {
    var parts = [];
    for (var i = 0; i < 7; i++) {
      var a = rand(0, TAU), d = rand(0, size * .55);
      parts.push({ dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: rand(size * .45, size), lag: rand(0, .22) });
    }
    blooms.push({ x: x, y: y, parts: parts, t: 0, life: 2.4, c: colour || ink() });
    if (blooms.length > 14) blooms.shift();
    wet.kick();
  }
  var wet = FX.loop(function (dt) {
    var c = paper.ctx, s = dt / 1000;
    paper.clear();
    blooms = blooms.filter(function (b) { return b.t < b.life; });
    blooms.forEach(function (b) {
      b.t += s;
      var fade = b.t < .2 ? b.t / .2 : Math.max(0, 1 - (b.t - .2) / (b.life - .2));
      fade = fade * fade * (3 - 2 * fade);
      b.parts.forEach(function (p) {
        var g = FX.clamp((b.t - p.lag) / .95, 0, 1);
        g = 1 - Math.pow(1 - g, 3);
        var r = p.r * (.22 + .78 * g), x = b.x + p.dx * g, y = b.y + p.dy * g;
        var grad = c.createRadialGradient(x, y, r * .1, x, y, r);
        // a wash is darkest near its edge
        grad.addColorStop(0, rgba(b.c, .09 * fade)); grad.addColorStop(.74, rgba(b.c, .15 * fade)); grad.addColorStop(1, rgba(b.c, 0));
        c.fillStyle = grad;
        c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
      });
    });
    return blooms.length > 0;
  });
  var trail = null;
  FX.onDown(function (x, y, target) {
    if (!FX.on || FX.bar(target)) { trail = null; return; }
    var control = target.closest && target.closest('button, a, .playing-card');
    bloom(x, y, control ? 62 : 40);
    trail = { x: x, y: y };
  });
  FX.onMove(function (x, y, down) {
    if (!FX.on || !down || !trail) return;
    var dx = x - trail.x, dy = y - trail.y;
    if (dx * dx + dy * dy > 64 * 64) { trail = { x: x, y: y }; bloom(x, y, 30); }
  });

  /* ---- Paper chads: the confetti of a hole punch, with a few hearts. ----------------------------------- */
  var air = FX.layer('chads', 868), chads = [];
  var INKS = ['#aa173e', '#593981', '#893c25', '#cdb6f2', '#f2b9a0', '#e9a9bb'];
  function chad(x, y, vx, vy) {
    var k = Math.random();
    chads.push({ x: x, y: y, vx: vx, vy: vy, r: rand(3, 6.4), a: rand(0, TAU), va: rand(-7, 7), f: rand(0, TAU), vf: rand(4, 9),
      shape: k < .22 ? 2 : k < .5 ? 1 : 0, c: FX.pick(INKS), life: 0, max: rand(2.4, 3.8) });
    toss.kick();
  }
  var toss = FX.loop(function (dt) {
    var c = air.ctx, s = dt / 1000;
    air.clear();
    chads = chads.filter(function (p) { return p.life < p.max && p.y < air.h + 20; });
    chads.forEach(function (p) {
      p.life += s; p.f += p.vf * s; p.a += p.va * s;
      p.vx *= 1 - 1.7 * s; p.vy = Math.min(p.vy + 640 * s, 200);
      p.x += (p.vx + Math.sin(p.f) * 34) * s; p.y += p.vy * s;
      var turn = Math.cos(p.f), flat = (turn < 0 ? -1 : 1) * Math.max(.22, Math.abs(turn));
      c.save();
      c.translate(p.x, p.y); c.rotate(p.a); c.scale(1, flat);
      c.globalAlpha = Math.min(1, (p.max - p.life) / .7);
      c.fillStyle = p.c;
      c.beginPath();
      if (p.shape === 2) {
        var r = p.r * 1.15;
        c.moveTo(0, r * .9); c.bezierCurveTo(-r * 1.6, -r * .2, -r * .6, -r * 1.3, 0, -r * .45); c.bezierCurveTo(r * .6, -r * 1.3, r * 1.6, -r * .2, 0, r * .9);
      } else if (p.shape === 1) c.rect(-p.r, -p.r * .7, p.r * 2, p.r * 1.4);
      else c.arc(0, 0, p.r, 0, TAU);
      c.fill();
      c.restore();
    });
    return chads.length > 0;
  });
  function burst(x, y, n) {
    for (var i = 0; i < n; i++) { var a = rand(-2.7, -.44), v = rand(220, 540); chad(x + rand(-10, 10), y + rand(-6, 6), Math.cos(a) * v, Math.sin(a) * v); }
  }
  function rain(n) {
    var r = app.getBoundingClientRect(), left = Math.max(0, r.left), right = Math.min(air.w, r.right);
    for (var i = 0; i < n; i++) (function (i) { setTimeout(function () { if (FX.on) chad(rand(left, right), rand(-40, -8), rand(-40, 40), rand(20, 90)); }, i * 55); })(i);
  }

  /* ---- The pen ------------------------------------------------------------------------------------------ */
  // The design sizes every <svg> itself (21 px), so each drawing of ours carries its own size.
  function squiggle(width, cls) {
    var d = 'M2 5', n = Math.max(2, Math.round((width - 4) / 12));
    for (var i = 0; i < n; i++) d += (i ? ' t' : ' q6 ' + (i % 2 ? 6 : -6)) + ' 12 0';
    var w = n * 12 + 4;
    return '<svg class="fx-squiggle ' + (cls || '') + '" style="width:' + w + 'px;height:9px" viewBox="0 0 ' + w + ' 9" aria-hidden="true"><path pathLength="1" d="' + d + '"/></svg>';
  }
  // A quick, slightly wobbly ring around something that was just chosen.
  function circle(r, colour) {
    var pad = 10, w = r.width + pad * 2, h = r.height + pad * 2, cx = w / 2, cy = h / 2, d = '', turn = rand(0, TAU), n = 54;
    for (var i = 0; i <= n; i++) {
      var k = i / n, a = -2.5 + k * 7.1, grow = 1.05 - k * .08 + Math.sin(a * 3 + turn) * .022;
      d += (i ? 'L' : 'M') + (cx + Math.cos(a) * (w / 2 - 3) * grow).toFixed(1) + ' ' + (cy + Math.sin(a) * (h / 2 - 3) * grow).toFixed(1);
    }
    var el = FX.put('fx-pen', 'left:' + (r.left - pad) + 'px;top:' + (r.top - pad) + 'px', 1200,
      '<svg style="width:' + w + 'px;height:' + h + 'px" viewBox="0 0 ' + w + ' ' + h + '"><path pathLength="1" d="' + d + '"/></svg>');
    el.style.setProperty('--fx-ink', 'rgb(' + colour.join(',') + ')');
  }
  doc.addEventListener('click', function (e) {
    if (!FX.on) return;
    var b = e.target.closest && e.target.closest('[data-action="pick"], [data-action="make-guess"], .filter');
    if (b && app.contains(b)) circle(b.getBoundingClientRect(), ink());
  }, true);

  var KISS = '<svg viewBox="0 0 120 74"><defs><filter id="fx-ink" x="-10%" y="-10%" width="120%" height="120%">' +
    '<feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="7" result="n"/>' +
    '<feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -3 2.4" result="m"/>' +
    '<feComposite in="SourceGraphic" in2="m" operator="in"/></filter></defs><g fill="#aa173e" filter="url(#fx-ink)">' +
    '<path d="M4 33C17 21 33 7 48 11C54 13 58 17 60 20C62 17 66 13 72 11C87 7 103 21 116 33C99 34.5 80 36.5 60 35.5C40 36.5 21 34.5 4 33Z"/>' +
    '<path d="M9 38C26 41.5 44 42.5 60 41.5C76 42.5 94 41.5 111 38C102 56 82 67 60 67C38 67 18 56 9 38Z"/></g></svg>';

  /* ---- What changes when the design draws a screen ------------------------------------------------------ */
  var seen = new WeakSet(), lastRoute = null;
  function fresh(el) { if (!el || seen.has(el)) return false; seen.add(el); return true; }
  var each = function (sel, fn) { Array.prototype.forEach.call(app.querySelectorAll(sel), fn); };
  FX.watch(app, function () {
    if (!FX.on) return;
    var route = location.hash.split('?')[0];
    if (route !== lastRoute) {
      lastRoute = route;
      each('.world-tile, .deck-tile, .resume-row, .panel', function (el, i) {
        el.style.setProperty('--fx-n', Math.min(i, 9)); el.style.setProperty('--fx-tilt', (i % 2 ? 4 : -4) + 'deg');
      });
      if (!app.querySelector('.player-screen')) FX.flash(app, 'fx-arrive', 2000);
    }
    // the pen underlines section titles as they come into view, and draws a heart on the cover
    each('.section-title h2', function (h) {
      if (h.querySelector('.fx-squiggle')) return;
      h.classList.add('fx-under');
      h.insertAdjacentHTML('beforeend', squiggle(Math.min(150, h.offsetWidth)));
      FX.seen(h);
    });
    var copy = app.querySelector('.hero-copy');
    if (copy && !copy.querySelector('.fx-heart')) {
      copy.insertAdjacentHTML('beforeend', '<svg class="fx-heart" viewBox="0 0 34 30" aria-hidden="true"><path pathLength="1" d="M17 27C7 19 2 13 3 8C4 3 11 1 17 9C22 1 30 3 31 8C32 14 26 20 17 27"/></svg>');
    }
    each('.handoff-recipient', function (p) {
      if (p.querySelector('.fx-squiggle')) return;
      p.classList.add('fx-under');
      p.insertAdjacentHTML('beforeend', squiggle(120, 'fx-squiggle--mid'));
    });

    if (fresh(app.querySelector('.finish-panel'))) setTimeout(function () { if (FX.on) rain(FX.framed ? 16 : 30); }, 260);
    var pair = app.querySelectorAll('.paired-card.just-revealed');
    if (pair.length === 2 && fresh(pair[0])) {
      var a = pair[0].querySelector('.card-copy'), b = pair[1].querySelector('.card-copy'), lay = pair[0].closest('.pick-layout');
      var same = a && b && a.textContent.trim() && a.textContent.trim() === b.textContent.trim();
      if (lay) lay.classList.add(same ? 'fx-match' : 'fx-differ');
      if (same) setTimeout(function () {
        if (!FX.on || !pair[0].isConnected) return;
        var r1 = pair[0].getBoundingClientRect(), r2 = pair[1].getBoundingClientRect();
        var x = (r1.left + r2.right) / 2, y = (Math.min(r1.top, r2.top) + Math.max(r1.bottom, r2.bottom)) / 2;
        FX.put('fx-kiss', 'left:' + x + 'px;top:' + y + 'px', 2800, KISS);
        bloom(x, y, 96, [170, 23, 62]);
        burst(x, y, FX.framed ? 16 : 30);
        FX.buzz([14, 50, 22]);
      }, 700);
    }
  });
})();
