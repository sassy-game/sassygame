// Mira, motion layer: "touch". See mira.css for the idea.
// The screens are static pages. This script adds what styles cannot: strokes in the velvet, sparks from the candle,
// a card that tips under the hand, the swipe in the questions player and the turn-over on the reveal.
(function () {
  'use strict';
  var FX = window.SGFX, win = window, doc = document, html = doc.documentElement;
  var frame = doc.querySelector('.ph, .dk');
  if (!FX || !frame) return;
  function $$(sel, root) { return Array.prototype.slice.call((root || doc).querySelectorAll(sel)); }

  // This design has no switch of its own. A device that asks for less motion gets the still screens and a note;
  // the choice made there is the one the Juno prototype uses too (same key), so it is asked once for both.
  FX.motion(function () { return !FX.asksCalm() || FX.store('sg-motion') === 'play'; });
  if (FX.asksCalm()) {
    var note = doc.createElement('button'), noteText = doc.createElement('span'), noteDo = doc.createElement('b');
    note.type = 'button'; note.className = 'fx-note';
    note.appendChild(noteText); note.appendChild(noteDo);
    var say = function () {
      noteText.textContent = FX.on ? 'Animations are playing.' : 'Animations are off: this device asks for less motion.';
      noteDo.textContent = FX.on ? 'Turn off' : 'Play them';
    };
    note.addEventListener('click', function () {
      try { win.localStorage.setItem('sg-motion', FX.on ? 'calm' : 'play'); } catch (e) {}
      FX.sync(); say();
    });
    // under the screen's own top bar; on a screen that is covered by a sheet, at the top of the sheet
    var top = frame.querySelector(':scope > .bar, :scope > .topnav'), sheet = frame.querySelector('.sheet');
    if (top) top.insertAdjacentElement('afterend', note);
    else if (sheet) sheet.insertBefore(note, sheet.firstChild);
    else frame.insertBefore(note, frame.firstChild);
    FX.onChange(say);
  }

  /* ---- Marks for the styles: the order cards are dealt in, tiles that wait to be seen, titles word by word ---- */
  var big = $$('.sg-card:not(.sg-card--xs)');
  big.forEach(function (card, i) {
    card.style.setProperty('--fx-i', i);
    card.style.setProperty('--fx-from', (i % 2 ? -46 : 46) + 'px');   // dealt from the left and the right hand in turn
    card.classList.add('fx-tilt');
  });
  $$('.sg-card--xs').forEach(function (card, i) { card.style.setProperty('--fx-i', i % 5); });
  $$('.world').forEach(function (tile, i) { FX.seen(tile, i); });
  $$('.d0, .d1, .d2').forEach(function (title) { FX.words(title); });

  /* ---- One canvas over the page: strokes in the velvet, embers, sparks ---------------------------------- */
  var L = FX.layer('touch', 850), c = L.ctx, rand = FX.rand, TAU = Math.PI * 2;
  var GOLD = '240, 194, 122', PALE = '255, 232, 196';

  // Velvet keeps the trace of a hand: brushed up, the pile catches the light; brushed down, it goes dark.
  // Each move of the pointer is one short piece of a stroke, drawn as a few lines side by side, and fades as the pile rises again.
  var strokes = [], last = null, nx = 0, ny = -1, LIFE = FX.framed ? 1700 : 2500;
  var PILE = [-21, -14, -8, -3, 3, 9, 15, 22];
  FX.onMove(function (x, y, down) {
    if (!FX.on) return;
    var now = performance.now();
    if (!last || now - last.t > 240) { last = { x: x, y: y, t: now }; return; }
    var dx = x - last.x, dy = y - last.y, d = Math.hypot(dx, dy);
    if (d < 7) return;
    if (d < 150) {                                           // a longer jump is a new touch, not a stroke
      var tx = -dy / d, ty = dx / d;                         // across the stroke
      if (tx * nx + ty * ny < 0) { tx = -tx; ty = -ty; }     // keep the lines on their side when the hand turns back
      var px = nx, py = ny, m;
      nx += (tx - nx) * .55; ny += (ty - ny) * .55; m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m;
      strokes.push({ x0: last.x, y0: last.y, x1: x, y1: y, px: px, py: py, nx: nx, ny: ny, t: now,
        tone: FX.clamp(-(dx * .35 + dy) / d, -1, 1), w: down ? 1 : .62 });
      if (strokes.length > 170) strokes.shift();
    }
    last = { x: x, y: y, t: now };
    tip(x, y);
  });

  // Embers: slow gold motes that rise where the candle is. Sparks: a short burst where something was pressed or matched.
  var spot = doc.querySelector('.spot'), embers = [], sparks = [], COUNT = FX.framed ? 6 : 13;
  function born(e, anywhere) {
    var r = spot ? spot.getBoundingClientRect() : null, lit = r && r.bottom > 60 && r.top < L.h - 60;
    e.x = lit ? r.left + r.width * rand(.24, .76) : rand(0, L.w);
    e.y = lit ? r.top + r.height * rand(.4, .78) : (anywhere ? rand(0, L.h) : L.h + 8);
    e.vy = -rand(7, 22); e.sway = rand(4, 13); e.ph = rand(0, TAU); e.r = rand(.7, 1.7); e.life = rand(4200, 8200); e.age = 0;
    return e;
  }
  for (var i = 0; i < COUNT; i++) { var first = born({}, true); first.age = rand(0, first.life); embers.push(first); }
  function burst(x, y, n, power) {
    if (!FX.on) return;
    n = FX.framed ? Math.ceil(n / 2) : n;
    for (var k = 0; k < n; k++) {
      var a = rand(0, TAU), v = rand(40, 190) * (power || 1);
      sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, r: rand(.8, 2), life: rand(650, 1350), age: 0 });
    }
    run.kick();
  }
  function mote(x, y, r, a, colour) {
    c.fillStyle = 'rgba(' + GOLD + ',' + a * .22 + ')'; c.beginPath(); c.arc(x, y, r * 3.4, 0, TAU); c.fill();
    c.fillStyle = 'rgba(' + (colour || PALE) + ',' + a + ')'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }

  var lean = { x: 0, y: 0, sx: 0, sy: 0 };
  var run = FX.loop(function (dt, now) {
    var s, k, j, e;
    L.clear();

    // strokes
    while (strokes.length && now - strokes[0].t > LIFE) strokes.shift();
    c.lineCap = 'round';
    for (var n = 0; n < strokes.length; n++) {
      s = strokes[n]; k = 1 - (now - s.t) / LIFE; k = k * k * s.w;
      var light = s.tone > 0, colour = light ? '240, 178, 198' : '5, 1, 4', a = light ? .09 + .2 * s.tone : .12 + .3 * -s.tone;
      c.strokeStyle = 'rgba(' + colour + ',' + a * k * .3 + ')'; c.lineWidth = 46;                     // the flattened band
      c.beginPath(); c.moveTo(s.x0, s.y0); c.lineTo(s.x1, s.y1); c.stroke();
      for (var pass = 0; pass < 2; pass++) {                                                           // the pile, in two weights
        c.strokeStyle = 'rgba(' + colour + ',' + a * k * (pass ? .7 : 1) + ')'; c.lineWidth = pass ? 1.6 : 3;
        c.beginPath();
        for (j = pass; j < PILE.length; j += 2) { c.moveTo(s.x0 + s.px * PILE[j], s.y0 + s.py * PILE[j]); c.lineTo(s.x1 + s.nx * PILE[j], s.y1 + s.ny * PILE[j]); }
        c.stroke();
      }
    }

    // embers
    for (n = 0; n < embers.length; n++) {
      e = embers[n]; e.age += dt;
      if (e.age > e.life) born(e);
      e.y += e.vy * dt / 1000; e.ph += dt / 700;
      var glow = Math.sin(Math.PI * e.age / e.life) * (.55 + .45 * Math.sin(e.ph * 3.1));
      if (glow > .02) mote(e.x + Math.sin(e.ph) * e.sway, e.y, e.r, glow * .8);
    }
    // sparks
    for (n = sparks.length - 1; n >= 0; n--) {
      e = sparks[n]; e.age += dt;
      if (e.age > e.life) { sparks.splice(n, 1); continue; }
      var drag = Math.pow(.0025, dt / 1000);
      e.vx *= drag; e.vy = e.vy * drag - 46 * dt / 1000;                                               // they slow down and float up, like embers do
      e.x += e.vx * dt / 1000; e.y += e.vy * dt / 1000;
      mote(e.x, e.y, e.r, 1 - e.age / e.life);
    }

    // the flame leans towards the hand
    if (FX.ptr.has && now - FX.ptr.t < 4000) { lean.x = (FX.ptr.x - L.w / 2) * .07; lean.y = (FX.ptr.y - L.h / 2) * .05; }
    if (Math.abs(lean.x - lean.sx) > 1.5 || Math.abs(lean.y - lean.sy) > 1.5) {
      lean.sx = lean.x; lean.sy = lean.y;
      html.style.setProperty('--fx-lx', lean.x.toFixed(1) + 'px'); html.style.setProperty('--fx-ly', lean.y.toFixed(1) + 'px');
    }
    return true;
  });
  // On a phone that reports how it is held, the flame also leans with the phone. (Not where the browser would have to ask first.)
  if (win.DeviceOrientationEvent && typeof win.DeviceOrientationEvent.requestPermission !== 'function') {
    win.addEventListener('deviceorientation', function (e) {
      if (e.gamma == null || (FX.ptr.has && performance.now() - FX.ptr.t < 4000)) return;
      lean.x = FX.clamp(e.gamma, -30, 30) * 1.3; lean.y = FX.clamp(e.beta - 45, -30, 30) * .8;
    });
  }

  /* ---- A card tips under the hand, and the gold on it follows ------------------------------------------- */
  var q = doc.querySelector('[data-proto="questions"]'), qcard = q && q.querySelector('main > .sg-card');
  var held = null;
  function letGo() { if (!held) return; held.classList.remove('fx-held'); held.style.rotate = ''; held = null; }
  function tip(x, y) {
    var el = doc.elementFromPoint(x, y);
    el = el && el.closest ? el.closest('.sg-card.fx-tilt') : null;
    if (el && (el === qcard || el.classList.contains('fx-ghost') || el.classList.contains('fx-back'))) el = null;
    if (el !== held) { letGo(); held = el; if (el) el.classList.add('fx-held'); }
    if (!el) return;
    var r = el.getBoundingClientRect(), px = FX.clamp((x - r.left) / r.width, 0, 1), py = FX.clamp((y - r.top) / r.height, 0, 1);
    var ax = .5 - py, ay = px - .5, m = Math.hypot(ax, ay);     // the pressed side goes down
    el.style.rotate = m < .03 ? '' : ax.toFixed(3) + ' ' + ay.toFixed(3) + ' 0 ' + (Math.min(1, m * 2) * 13).toFixed(2) + 'deg';
    el.style.setProperty('--fx-foil', ((1 - px) * 100).toFixed(1) + '%');
  }
  FX.onUp(function (x, y, target, e) { if (e && e.pointerType !== 'mouse') letGo(); });
  doc.addEventListener('mouseleave', letGo);
  win.addEventListener('scroll', function () { if (held && !FX.ptr.down) letGo(); }, { passive: true });

  /* ---- Pressing: sparks from the main action, a choice that stays chosen, a heart that fills ----------- */
  FX.onDown(function (x, y, target) {
    if (!FX.on || FX.bar(target) || !target.closest) return;
    if (target.closest('.sg-btn--primary, .opt, .price-btn')) { burst(x, y, 10, .8); FX.buzz(8); }
  });
  doc.addEventListener('click', function (e) {
    if (!e.target.closest) return;
    var opt = e.target.closest('.opt');
    if (opt && opt.parentNode) $$('.opt', opt.parentNode).forEach(function (o) { o.setAttribute('aria-pressed', o === opt ? 'true' : 'false'); });
    var fav = e.target.closest('.ib[aria-label*="favourites"]');
    if (fav && FX.on) {
      fav.classList.toggle('fx-fav');
      if (fav.classList.contains('fx-fav')) { var r = fav.getBoundingClientRect(); burst(r.left + r.width / 2, r.top + r.height / 2, 9, .6); FX.buzz(10); }
    }
  });

  /* ---- The questions player: drag the card away, or press the buttons; the old card is thrown either way ---- */
  if (qcard) {
    var grip = null, swipe = 0;
    var throwAway = function (dir) {
      var g = qcard.cloneNode(true);
      g.classList.remove('fx-drag', 'fx-held', 'fx-back-home'); g.classList.add('fx-ghost');
      g.removeAttribute('aria-live'); g.setAttribute('aria-hidden', 'true');
      $$('[data-h]', g).forEach(function (n) { n.removeAttribute('data-h'); });        // the page fills these by name: the thrown card keeps its words
      g.style.left = qcard.offsetLeft + 'px'; g.style.top = qcard.offsetTop + 'px'; g.style.width = qcard.offsetWidth + 'px';
      qcard.parentNode.appendChild(g);
      var move = g.animate([
        { translate: qcard.style.translate || '0px 0px', rotate: qcard.style.rotate || '0deg', opacity: 1 },
        { translate: (dir * 430) + 'px 70px', rotate: (dir * 24) + 'deg', opacity: 0 }
      ], { duration: 520, easing: 'cubic-bezier(.4, 0, .8, .45)', fill: 'forwards' });
      move.onfinish = function () { g.remove(); };
      setTimeout(function () { g.remove(); }, 800);
      qcard.classList.remove('fx-back-home'); qcard.style.translate = ''; qcard.style.rotate = '';
    };
    // Before the page's own script changes the words (this listener runs first): copy the card as it is and throw the copy.
    doc.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-act="next"], [data-act="back"]');
      if (!b || !q.contains(b) || b.disabled || !FX.on) return;
      var next = b.dataset.act === 'next';
      throwAway(swipe || (next ? -1 : 1));
      // the next card comes up from the deck; the one before comes back from where it was thrown
      qcard.animate(next
        ? [{ opacity: 0, translate: '0px 22px', scale: .93, filter: 'brightness(.6)' }, { opacity: 1, translate: '0px 0px', scale: 1, filter: 'brightness(1)' }]
        : [{ opacity: 0, translate: '-380px 30px', rotate: '-20deg' }, { opacity: 1, translate: '0px 0px', rotate: '0deg' }],
        { duration: next ? 560 : 620, easing: 'cubic-bezier(.2, .8, .25, 1)' });
      FX.buzz(6);
    }, true);
    qcard.addEventListener('pointerdown', function (e) { if (FX.on && !e.button) grip = { x: e.clientX, y: e.clientY, dx: 0, id: e.pointerId, live: false }; });
    win.addEventListener('pointermove', function (e) {
      if (!grip || e.pointerId !== grip.id) return;
      var dx = e.clientX - grip.x, dy = e.clientY - grip.y;
      if (!grip.live) {
        if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return;      // up and down is the page scrolling, not a swipe
        grip.live = true; qcard.classList.add('fx-drag'); qcard.classList.remove('fx-back-home');
        try { qcard.setPointerCapture(grip.id); } catch (err) {}
      }
      grip.dx = dx;
      qcard.style.translate = dx.toFixed(1) + 'px ' + (Math.abs(dx) * .05).toFixed(1) + 'px'; qcard.style.rotate = (dx * .045).toFixed(2) + 'deg';
    });
    var drop = function () {
      if (!grip) return;
      var g = grip; grip = null; qcard.classList.remove('fx-drag');
      if (!g.live) return;
      var act = g.dx < -64 ? 'next' : g.dx > 64 ? 'back' : '', b = act ? q.querySelector('[data-act="' + act + '"]') : null;
      if (b && !b.disabled) { swipe = g.dx < 0 ? -1 : 1; b.click(); swipe = 0; }
      else { qcard.classList.add('fx-back-home'); qcard.style.translate = ''; qcard.style.rotate = ''; }
    };
    win.addEventListener('pointerup', drop); win.addEventListener('pointercancel', drop);
  }

  /* ---- The reveal: both cards lie face down, turn over together, and a same choice throws sparks -------- */
  if (doc.body.getAttribute('data-screen') === 'play-reveal' && FX.on) {
    var two = $$('main .sg-card');
    if (two.length === 2) {
      var NS = 'http://www.w3.org/2000/svg';
      two.forEach(function (card, n) {
        var table = card.offsetParent || card.parentNode;    // offsetLeft and offsetTop are measured from this element
        var back = doc.createElement('div'), mark = doc.createElementNS(NS, 'svg'), path = doc.createElementNS(NS, 'path');
        mark.setAttribute('class', 'mark'); mark.setAttribute('viewBox', '0 0 104 140');
        path.setAttribute('d', 'M76 4 C34 8 4 36 24 64 C36 82 60 86 56 106 C52 120 40 130 22 138 C70 134 100 104 80 76 C66 58 42 52 46 34 C50 20 62 10 76 4 Z');
        mark.appendChild(path); back.appendChild(mark);
        back.className = 'sg-card sg-card--back fx-back'; back.setAttribute('aria-hidden', 'true');
        back.style.cssText = 'position:absolute;margin:0;left:' + card.offsetLeft + 'px;top:' + card.offsetTop + 'px;width:' + card.offsetWidth + 'px;transform:' + card.style.transform;
        back.style.setProperty('--fx-i', n);
        card.classList.add('fx-face');
        table.appendChild(back);
        setTimeout(function () { back.remove(); }, 1500);
      });
      setTimeout(function () {
        if (!FX.on) return;
        two[0].parentNode.classList.add('fx-same');
        var a = two[0].getBoundingClientRect(), b = two[1].getBoundingClientRect();
        burst((a.right + b.left) / 2, (a.top + a.bottom) / 2, 30, 1.15);
        FX.buzz([14, 60, 24]);
      }, 1950);
    }
  }

  /* ---- Leaving: the table is cleared first, then the next page loads ----------------------------------- */
  doc.addEventListener('click', function (e) {
    if (!FX.on || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || !e.target.closest) return;
    var a = e.target.closest('a[href]'), href = a ? a.getAttribute('href') : '';
    if (!a || !frame.contains(a) || a.target === '_blank' || !href || href.charAt(0) === '#' || a.origin !== win.location.origin) return;
    e.preventDefault();
    html.classList.add('fx-leave');
    setTimeout(function () { win.location.href = a.href; }, 230);
  });
  win.addEventListener('pageshow', function () { html.classList.remove('fx-leave'); });

  FX.onChange(function (on) { if (on) run.kick(); else { letGo(); strokes.length = 0; sparks.length = 0; } });
})();
