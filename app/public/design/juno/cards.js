// Juno cards: the card object, and the deck that deals, turns, throws, tucks and shuffles it.
// A card's place is a handful of CSS variables (--x, --y, --rz, --flip, --s); the stylesheet glides
// between them. One-off flourishes (the hop of a dealt card, the riffle of a shuffle) run on top
// through the separate translate / rotate properties, so the two never fight.
window.Cards = (function () {
  var doc = document;
  var reduce = window.SG_MOTION ? window.SG_MOTION.calm : !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var SUIT = {
    glow: '<circle cx="8" cy="8" r="3.4"/><circle cx="8" cy="8" r="6.6" fill="none" stroke="currentColor" opacity=".5"/>',
    pair: '<circle cx="5.8" cy="8" r="4.3" opacity=".6"/><circle cx="10.2" cy="8" r="4.3" opacity=".6"/>',
    eclipse: '<path d="M10.6 2.4a6 6 0 1 0 0 11.2 4.9 4.9 0 0 1 0-11.2z"/>',
    beam: '<path d="M8 1.2 13.2 15H2.8z"/>',
    bokeh: '<circle cx="5" cy="5.4" r="3"/><circle cx="11.6" cy="8.6" r="2" opacity=".7"/><circle cx="6.2" cy="12.6" r="1.4" opacity=".5"/>',
    door: '<path d="M5 2h6v12H5z"/><path d="M2 14.5h12" fill="none" stroke="currentColor" opacity=".5"/>'
  };
  var POSE = [[.078, .95, .2], [.15, .9, .42], [.215, .852, .6]];   // stack: drop (share of the width), scale, dimming
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var clamp = function (v) { return Math.max(-1, Math.min(1, v)); };
  var suit = function (kind) { return '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">' + (SUIT[kind] || SUIT.glow) + '</svg>'; };
  var set = function (c, v) { for (var k in v) c.style.setProperty('--' + k, v[k]); };
  var drop = function (i) { return 'calc(var(--cw) * ' + POSE[i][0] + ')'; };

  function face(o) {
    var ix = (o.n != null ? '<b>' + esc(o.n) + '</b>' : '') + suit(o.kind), ticks = '';
    for (var k = 1; k <= 5; k++) ticks += '<i' + (o.depth && k <= o.depth ? ' class="on"' : '') + '></i>';
    return '<i class="card__ix" aria-hidden="true">' + ix + '</i>' +
      '<div class="card__body">' + (o.cap ? '<p class="card__cap">' + esc(o.cap) + '</p>' : '') +
      '<p class="card__say' + (String(o.say || '').length > 84 ? ' card__say--long' : '') + '">' + esc(o.say || '') + '</p></div>' +
      '<div class="card__foot">' + (o.depth ? '<i class="card__heat" role="img" aria-label="Level ' + o.depth + ' of 5">' + ticks + '</i>' : '<span></span>') +
      '<i class="card__ix card__ix--b" aria-hidden="true">' + ix + '</i></div><i class="card__sheen"></i>';
  }
  // o: kind (glow, pair, eclipse, beam, bokeh, door), world, depth 1-5, n, cap, say; wide, sm, lit, back (no face at all)
  function fill(c, o) {
    if (o.world) c.dataset.world = o.world;
    if (o.depth) c.dataset.depth = o.depth; else c.removeAttribute('data-depth');
    if (o.kind) {
      c.dataset.kind = o.kind;
      c.querySelector('.sig').className = 'sig sig--' + o.kind;
      c.querySelector('.card__pat').className = 'card__pat card__pat--' + o.kind;
    }
    var f = c.querySelector('.card__f');
    if (f && (o.say != null || o.cap != null)) f.innerHTML = face(o);
  }
  function make(o) {
    var c = doc.createElement('div');
    c.className = 'card' + (o.wide ? ' card--wide' : '') + (o.sm ? ' card--sm' : '') + (o.lit ? ' card--lit' : '') + (o.back ? ' card--back' : '');
    c.innerHTML = '<div class="card__in">' + (o.back ? '' : '<div class="card__f"></div>') + '<div class="card__b" aria-hidden="true"><i class="sig"></i><i class="card__pat"></i><i class="s"></i></div></div>';
    fill(c, o);
    return c;
  }
  function hop(c, cw) {
    if (reduce || !c.animate) return;
    c.animate([{ translate: '0 0' }, { translate: '0 ' + (-cw * .1) + 'px' }, { translate: '0 0' }], { duration: 660, easing: 'cubic-bezier(.3, .6, .3, 1)' });
  }
  // A level deeper than the last card: the card flares once and its marks light up one by one.
  function heat(c) {
    var f = c && c.querySelector('.card__f');
    if (!f || reduce || !f.animate) return;
    f.animate([{ filter: 'brightness(1) saturate(1)' }, { filter: 'brightness(1.55) saturate(1.35)', offset: .35 }, { filter: 'brightness(1) saturate(1)' }], { duration: 900, delay: 260, easing: 'ease-out' });
  }

  // The tilt: cards lean toward the finger or the mouse, and sway a little when left alone.
  // Writes --tx and --ty (-1..1) on the host; the stylesheet turns them into lean, sheen and rim light.
  function tilt(host) {
    if (reduce) return function () {};
    var tx = 0, ty = 0, px = 0, py = 0, moved = -1e9, t0 = performance.now(), raf = 0, dead = false;
    var onMove = function (e) {
      var r = host.getBoundingClientRect(); if (!r.width) return;
      px = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2)); py = clamp((e.clientY - (r.top + r.height / 2)) / (r.height / 2)); moved = performance.now();
    };
    var onTurn = function (e) { if (e.gamma == null || e.beta == null) return; px = clamp(e.gamma / 26); py = clamp((e.beta - 44) / 30); moved = performance.now(); };
    var loop = function (now) {
      if (dead) return;
      var idle = now - moved > 2600, t = (now - t0) / 1000;
      var gx = idle ? Math.sin(t * .55) * .42 : px, gy = idle ? Math.cos(t * .41) * .3 : py;
      tx += (gx - tx) * .07; ty += (gy - ty) * .07;
      host.style.setProperty('--tx', tx.toFixed(3)); host.style.setProperty('--ty', ty.toFixed(3));
      raf = requestAnimationFrame(loop);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('deviceorientation', onTurn, { passive: true });
    raf = requestAnimationFrame(loop);
    return function () { dead = true; cancelAnimationFrame(raf); window.removeEventListener('pointermove', onMove); window.removeEventListener('deviceorientation', onTurn); };
  }

  // ---- The deck ---------------------------------------------------------------------------------------
  // o: world, kind, lit, max (largest card width), onSwipe(dir) (return false to refuse), onTap()
  function Deck(host, o) {
    var self = this;
    this.host = host; this.o = o || {}; this.stack = []; this.top = null; this.faceUp = true; this.cw = 280; this.run = 0;
    host.classList.add('deck');
    if (this.o.world) host.dataset.world = this.o.world;
    this.size = function () {
      var w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
      self.cw = Math.max(140, Math.min(self.o.max || 340, w - 60, (h - 12) / 1.58));
      host.style.setProperty('--cw', self.cw.toFixed(1) + 'px');
    };
    this.size();
    if (window.ResizeObserver) { this.ro = new ResizeObserver(this.size); this.ro.observe(host); }
    this.stopTilt = tilt(host);

    var drag = null;
    var down = function (e) {
      if (!self.top || !self.top.contains(e.target)) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, vx: 0, lx: e.clientX, lt: performance.now(), on: false };
    };
    var move = function (e) {
      if (!drag || e.pointerId !== drag.id || !self.top) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y, now = performance.now();
      if (!drag.on) {
        if (Math.abs(dx) < 8) { if (Math.abs(dy) > 16) drag = null; return; }
        if (!self.o.onSwipe) { drag = null; return; }
        drag.on = true; host.classList.add('is-drag');
        try { host.setPointerCapture(e.pointerId); } catch (x) {}
      }
      drag.vx = (e.clientX - drag.lx) / Math.max(1, now - drag.lt); drag.lx = e.clientX; drag.lt = now; drag.dx = dx;
      set(self.top, { x: dx + 'px', y: dy * .25 + 'px', rz: dx * .055 + 'deg' });
    };
    var up = function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = drag; drag = null; host.classList.remove('is-drag');
      if (!d.on) { if (e.type === 'pointerup' && self.o.onTap) self.o.onTap(); return; }
      var dir = Math.abs(d.dx) > self.cw * .3 || Math.abs(d.vx) > .55 ? (d.dx < 0 ? -1 : 1) : 0;
      if (!dir || self.o.onSwipe(dir) === false) { if (self.top) set(self.top, { x: '0px', y: '0px', rz: '0deg' }); }
    };
    host.addEventListener('pointerdown', down); host.addEventListener('pointermove', move);
    host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up);
  }
  Deck.prototype.base = function (data) {
    var o = { kind: this.o.kind, world: this.o.world, lit: this.o.lit };
    for (var k in data) o[k] = data[k];
    return o;
  };
  // Shows n face-down cards under the top card (0 to 3).
  Deck.prototype.restack = function (n) {
    var host = this.host, self = this;
    n = Math.max(0, Math.min(3, n == null ? 3 : n));
    while (this.stack.length > n) (function (x) { x.style.opacity = 0; setTimeout(function () { if (x.parentNode) x.parentNode.removeChild(x); }, 420); })(this.stack.pop());
    while (this.stack.length < n) {
      var c = make(this.base({ depth: this.o.depth }));
      set(c, { flip: '180deg', y: drop(Math.min(2, this.stack.length)), s: POSE[Math.min(2, this.stack.length)][1] - .04, dim: .9, zi: 1 });
      c.classList.add('is-under'); c.style.opacity = 0; host.insertBefore(c, host.firstChild); this.stack.push(c);
      void c.offsetWidth; c.style.opacity = 1;
    }
    this.stack.forEach(function (c, i) {
      if (!c.classList.contains('is-under')) setTimeout(function () { if (self.stack.indexOf(c) > -1) c.classList.add('is-under'); }, 560);   // a card coming back: cover it once it has landed
      c.classList.remove('is-top');
      set(c, { x: '0px', y: drop(i), rz: (i % 2 ? .9 : -.8) + 'deg', s: POSE[i][1], flip: '180deg', dim: POSE[i][2], zi: 4 - i });
    });
  };
  // Deals a card to the top. how: left (cards still in the deck after this one), faceDown, from ('left' or 'right': it comes back from the side, face up)
  Deck.prototype.deal = function (data, how) {
    how = how || {};
    var host = this.host, side = how.from === 'left' ? -1 : how.from === 'right' ? 1 : 0, c;
    if (side || !this.stack.length) {
      c = make(this.base(data));
      set(c, side ? { x: side * (host.clientWidth * .5 + this.cw) + 'px', y: (-this.cw * .1) + 'px', rz: side * 22 + 'deg', flip: '0deg', zi: 6 }
        : { y: (this.cw * .5) + 'px', s: .9, flip: '180deg', zi: 6 });
      c.style.opacity = 0; host.appendChild(c); void c.offsetWidth;
    } else { c = this.stack.shift(); fill(c, this.base(data)); }
    this.top = c; this.faceUp = !how.faceDown; this.run++;
    host.classList.remove('is-bare', 'is-riffle');
    c.classList.remove('is-gone', 'is-under'); c.classList.add('is-top'); c.style.opacity = 1;
    set(c, { x: '0px', y: '0px', rz: '0deg', s: 1, flip: this.faceUp ? '0deg' : '180deg', dim: 0, zi: 6 });
    if (!side) hop(c, this.cw);
    this.restack(how.left == null ? 3 : how.left);
    return c;
  };
  // Throws the top card away. dir: -1 left, 1 right, 0 up into the light.
  Deck.prototype.toss = function (dir) {
    var c = this.top, host = this.host; if (!c) return;
    this.top = null; c.classList.remove('is-top'); c.classList.add('is-gone'); host.classList.add('is-bare');
    set(c, dir ? { x: dir * (host.clientWidth * .5 + this.cw) + 'px', y: (-this.cw * .12) + 'px', rz: dir * 26 + 'deg', zi: 7 }
      : { y: (-host.clientHeight * .7 - this.cw) + 'px', rz: '7deg', s: 1.12, zi: 7 });
    c.style.opacity = 0;
    setTimeout(function () { if (c.parentNode) c.parentNode.removeChild(c); }, 560);
  };
  // Puts the top card back: on top of the deck (to go a card back), or under it (a card skipped).
  Deck.prototype.tuck = function (under) {
    var c = this.top; if (!c) return;
    this.top = null; c.classList.remove('is-top');
    if (under) { set(c, { zi: 0 }); this.stack.push(c); if (this.stack.length > 3) { var x = this.stack.splice(2, 1)[0]; if (x.parentNode) x.parentNode.removeChild(x); } }
    else { this.stack.unshift(c); if (this.stack.length > 3) { var y = this.stack.pop(); if (y.parentNode) y.parentNode.removeChild(y); } }
    var n = this.stack.length; this.restack(n);
  };
  Deck.prototype.flip = function (up) {
    var c = this.top; if (!c) return;
    this.faceUp = up == null ? !this.faceUp : !!up;
    set(c, { flip: this.faceUp ? '0deg' : '180deg' }); hop(c, this.cw * .6);
  };
  // A riffle: the cards fan apart, cross and gather again. Returns how long it takes.
  // (The steps go through the same pose variables as everything else. Animating the separate rotate
  //  property on a turned card made Chrome draw its empty face as well as its back.)
  Deck.prototype.shuffle = function () {
    var all = this.stack.slice(), cw = this.cw, host = this.host, self = this, run = ++this.run;
    if (this.top) all.unshift(this.top);
    if (reduce || !all.length) return 0;
    var steps = [[.38, 10], [-.32, -8], [.12, 3]], gap = 170, total = steps.length * gap + all.length * 50;
    host.classList.add('is-bare', 'is-riffle');
    all.forEach(function (c, i) {
      var d = i % 2 ? 1 : -1;
      steps.forEach(function (s, k) {
        setTimeout(function () { if (self.run === run && c.parentNode) set(c, { x: d * s[0] * cw + 'px', rz: d * s[1] + 'deg' }); }, k * gap + i * 50);
      });
    });
    setTimeout(function () {
      host.classList.remove('is-riffle');
      if (self.run !== run) return;   // a card was dealt in the meantime: it put everything in place
      if (self.top) { set(self.top, { x: '0px', rz: '0deg' }); host.classList.remove('is-bare'); }
      self.restack(self.stack.length);
    }, total);
    return total + 240;
  };
  // Restyles the whole deck (another pack kind, another world, another level).
  Deck.prototype.dress = function (o) {
    for (var k in o) this.o[k] = o[k];
    if (o.world) this.host.dataset.world = o.world;
    var b = this.base({ depth: this.o.depth });
    this.stack.forEach(function (c) { fill(c, b); });
  };
  Deck.prototype.destroy = function () { if (this.ro) this.ro.disconnect(); this.stopTilt(); };

  return { make: make, fill: fill, set: set, tilt: tilt, heat: heat, hop: hop, Deck: Deck, reduce: reduce };
})();
