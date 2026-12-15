// Juno, motion layer: "pulse". See juno.css for the idea.
// The prototype draws its own light (light.js). This script gives that light a heartbeat and draws, on one
// canvas over the page, the warmth a touch leaves behind, the breath between screens and what a match sets off.
(function () {
  'use strict';
  var FX = window.SGFX, win = window, doc = document, html = doc.documentElement, app = doc.getElementById('app'), Light = win.Light;
  if (!FX || !app) return;
  // The prototype's own switch: html.calm (it reloads the page when the reviewer changes it).
  FX.motion(function () { return !html.classList.contains('calm'); });

  var L = FX.layer('heat', 860, 'screen'), c = L.ctx, rand = FX.rand, TAU = Math.PI * 2;
  var HOT = [255, 222, 204];

  /* ---- Where we are: the phone column, the world's colour, how deep the cards are ---------------------- */
  var box = { left: 0, top: 0, width: 390, height: 844 }, rgb = [224, 22, 47], depth = 1, screen = null;
  function measure() { var r = app.getBoundingClientRect(); box = { left: r.left, top: r.top, width: r.width, height: r.height }; }
  function read() {
    var root = app.firstElementChild;
    if (!root) return;
    depth = FX.clamp(+root.getAttribute('data-depth') || 1, 1, 5);
    var world = root.getAttribute('data-world') || '';
    if (Light && Light.colour) rgb = Light.colour(world, depth).map(function (v) { return Math.round(v * 255); });
    tint();
  }
  // A soft round patch of light, drawn once per colour and then stamped: far cheaper than a gradient per stamp.
  function patch(col) {
    var s = doc.createElement('canvas'), g = s.getContext('2d'), grad;
    s.width = s.height = 128;
    grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(' + col.join(',') + ',1)'); grad.addColorStop(.35, 'rgba(' + col.join(',') + ',.5)');
    grad.addColorStop(.7, 'rgba(' + col.join(',') + ',.13)'); grad.addColorStop(1, 'rgba(' + col.join(',') + ',0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
    return s;
  }
  var warmPatch = patch(rgb), hotPatch = patch(HOT), tinted = rgb.join();
  function tint() { if (rgb.join() !== tinted) { tinted = rgb.join(); warmPatch = patch(rgb); } }
  function stamp(img, x, y, r, a) { if (a <= .004) return; c.globalAlpha = Math.min(1, a); c.drawImage(img, x - r, y - r, r * 2, r * 2); }

  /* ---- The heart ----------------------------------------------------------------------------------------- */
  // Tempo: calm on the first level, quicker with every level; a held button quickens it; a match makes it race, then it settles.
  var bpm = 54, rush = 0, phase = 0, holding = false, beatCss = 0, rings = [];
  function heart(dt) {
    var want = 47 + depth * 7 + (holding ? 26 : 0) + rush * 44;
    bpm += (want - bpm) * Math.min(1, dt / 500);
    rush *= Math.pow(.5, dt / 2800);
    var before = phase;
    phase = (phase + dt / 60000 * bpm) % 1;
    if (before < .07 && phase >= .07) rings.push({ t: 0, a: .05 + rush * .12 });      // each first beat sends one soft ring through the room
    var lub = Math.exp(-Math.pow((phase - .07) / .034, 2)), dub = Math.exp(-Math.pow((phase - .27) / .046, 2)) * .6;
    var secs = Math.round(600 / bpm) / 10;                                             // the styles follow in steps of a tenth of a second
    if (secs !== beatCss) { beatCss = secs; html.style.setProperty('--fx-beat', secs + 's'); }
    return lub + dub;
  }

  /* ---- Warmth: where the hand has been stays warm for a while -------------------------------------------- */
  var heat = [], last = null, LIFE = FX.framed ? 1900 : 2800, still = 0;
  function warm(x, y, r, a) { heat.push({ x: x, y: y, r: r, a: a, t: performance.now() }); if (heat.length > 150) heat.shift(); }
  function inside(x, y) { return x >= box.left && x <= box.left + box.width && y >= box.top && y <= box.top + box.height; }
  FX.onMove(function (x, y, down) {
    if (!FX.on || !inside(x, y)) { last = null; return; }
    if (last && Math.hypot(x - last.x, y - last.y) < 11) return;
    last = { x: x, y: y }; still = 0;
    warm(x, y, down ? 34 : 22, down ? .5 : .26);
  });
  FX.onDown(function (x, y, target) { if (FX.on && !FX.bar(target) && inside(x, y)) { warm(x, y, 40, .7); still = 0; } });

  /* ---- Breath, motes, bloom ------------------------------------------------------------------------------- */
  var breaths = [], motes = [], blooms = [];
  function exhale(x, y) { breaths.push({ x: x, y: y, t: 0 }); }
  function rise(rect, n) {
    n = FX.framed ? Math.ceil(n / 2) : n;
    for (var i = 0; i < n; i++) motes.push({ x: rand(rect.left, rect.right), y: rand(rect.top + rect.height * .3, rect.bottom), vy: -rand(24, 90), sway: rand(3, 12), ph: rand(0, TAU), r: rand(1, 2.6), life: rand(900, 2100), age: 0 });
  }
  // What the prototype tells us through its classes: a pick, a match, a held button.
  var known = new WeakSet();
  new MutationObserver(function () {
    holding = !!app.querySelector('.hold.is-holding');
    if (!FX.on) return;
    Array.prototype.forEach.call(app.querySelectorAll('.half.is-picked, .duo.is-same'), function (el) {
      if (known.has(el)) return;
      known.add(el);
      var r = el.getBoundingClientRect();
      if (el.classList.contains('is-same')) {
        rush = 1;
        blooms.push({ x: r.left + r.width / 2, y: r.top + r.height / 2, t: 0 });
        rise(r, 34);
        FX.buzz([18, 90, 18, 260, 18, 90, 18]);                                        // two heartbeats in the hand
      } else {
        rise(r, 12); warm(r.left + r.width / 2, r.top + r.height / 2, 90, .5);
      }
    });
    run.kick();
  }).observe(app, { attributes: true, attributeFilter: ['class'], subtree: true });

  // A new screen: read its world and depth, let the titles arrive word by word, breathe out from where the hand was.
  FX.watch(app, function () {
    var root = app.firstElementChild;
    measure(); read();
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('.say-xl, .say-lg'), function (t) { if (!t.children.length || t.hasAttribute('data-fx-words')) FX.words(t); });
    if (root !== screen) {
      screen = root;
      if (FX.on) {
        var near = FX.ptr.has && performance.now() - FX.ptr.t < 1500 && inside(FX.ptr.x, FX.ptr.y);
        exhale(near ? FX.ptr.x : box.left + box.width / 2, near ? FX.ptr.y : box.top + box.height * .46);
      }
    }
    run.kick();
  });
  win.addEventListener('resize', measure);
  new MutationObserver(read).observe(app, { attributes: true, attributeFilter: ['data-depth', 'data-world'], subtree: true });

  /* ---- Drawing ---------------------------------------------------------------------------------------------- */
  var run = FX.loop(function (dt, now) {
    var beat = heart(dt), n, o, k;
    if (Light && Light.pulse) Light.pulse(1 + beat * (.12 + rush * .16));
    L.clear();
    c.save();
    c.beginPath(); c.rect(box.left, box.top, box.width, box.height); c.clip();
    var cx = box.left + box.width / 2, cy = box.top + box.height * .44;

    // the pulse, as a ring that crosses the room and is gone
    for (n = rings.length - 1; n >= 0; n--) {
      o = rings[n]; o.t += dt / 1500;
      if (o.t >= 1) { rings.splice(n, 1); continue; }
      k = 1 - Math.pow(1 - o.t, 2.4);
      c.globalAlpha = 1;
      c.strokeStyle = 'rgba(' + rgb.join(',') + ',' + o.a * (1 - o.t) + ')'; c.lineWidth = 26 + 60 * k;
      c.beginPath(); c.arc(cx, cy, 40 + k * box.height * .62, 0, TAU); c.stroke();
    }

    // a hand that rests in one place warms it more and more
    if (FX.ptr.down && inside(FX.ptr.x, FX.ptr.y)) {
      still += dt;
      if (still > 160) { warm(FX.ptr.x + rand(-3, 3), FX.ptr.y + rand(-3, 3), Math.min(84, 34 + still * .035), .3); still = 110; }
    }
    // warmth: white-hot where it is new, the world's colour as it cools, then nothing
    while (heat.length && now - heat[0].t > LIFE) heat.shift();
    for (n = 0; n < heat.length; n++) {
      o = heat[n]; k = (now - o.t) / LIFE;
      var size = o.r * (1 + k * 1.3), left = Math.pow(1 - k, 1.7);
      stamp(warmPatch, o.x, o.y, size * 1.25, o.a * left);
      if (k < .3) stamp(hotPatch, o.x, o.y, size * .6, o.a * .8 * (1 - k / .3));
    }

    // a breath between screens: mist that opens from where the hand was, and clears
    for (n = breaths.length - 1; n >= 0; n--) {
      o = breaths[n]; o.t += dt / 1100;
      if (o.t >= 1) { breaths.splice(n, 1); continue; }
      k = 1 - Math.pow(1 - o.t, 3);
      stamp(hotPatch, o.x, o.y, 60 + k * box.height * .8, .2 * Math.pow(1 - o.t, 1.6));
      stamp(warmPatch, o.x, o.y, 40 + k * box.height * .55, .34 * Math.pow(1 - o.t, 2));
    }

    // a match: the light blooms between the two cards, twice, like the beat it sets off
    for (n = blooms.length - 1; n >= 0; n--) {
      o = blooms[n]; o.t += dt / 2200;
      if (o.t >= 1) { blooms.splice(n, 1); continue; }
      for (var pulse = 0; pulse < 2; pulse++) {
        var t = (o.t - pulse * .16) / .84;
        if (t <= 0 || t >= 1) continue;
        k = 1 - Math.pow(1 - t, 3);
        stamp(hotPatch, o.x, o.y, 30 + k * 150, .55 * Math.pow(1 - t, 2));
        stamp(warmPatch, o.x, o.y, 60 + k * box.width * .9, .6 * Math.pow(1 - t, 1.5));
      }
    }

    // motes of warm light that rise from a choice
    for (n = motes.length - 1; n >= 0; n--) {
      o = motes[n]; o.age += dt;
      if (o.age >= o.life) { motes.splice(n, 1); continue; }
      o.y += o.vy * dt / 1000; o.ph += dt / 420;
      k = Math.sin(Math.PI * o.age / o.life);
      stamp(warmPatch, o.x + Math.sin(o.ph) * o.sway, o.y, o.r * 7, k * .5);
      stamp(hotPatch, o.x + Math.sin(o.ph) * o.sway, o.y, o.r * 2.2, k * .9);
    }
    c.restore(); c.globalAlpha = 1;
    return true;
  });
  FX.onChange(function (on) {
    if (on) { measure(); read(); run.kick(); }
    else { heat.length = 0; motes.length = 0; blooms.length = 0; breaths.length = 0; rings.length = 0; if (Light && Light.pulse) Light.pulse(1); html.style.removeProperty('--fx-beat'); }
  });
})();
