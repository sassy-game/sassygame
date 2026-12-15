// Cleo, motion layer: "trace". See cleo.css for the idea.
// The design is a React app: this script reads its elements (where they are, what they say) and draws on one
// canvas over the page. It never changes an element inside #root.
(function () {
  'use strict';
  var FX = window.SGFX, doc = document, root = doc.getElementById('root');
  if (!FX || !root) return;
  // The design keeps its own switch: a saved choice wins, otherwise the device's setting.
  FX.motion(function () { var v = FX.store('sassygame_play_animations'); return v === 'true' ? true : v === 'false' ? false : !FX.asksCalm(); });

  var L = FX.layer('trace', 860, 'screen'), c = L.ctx, rand = FX.rand, TAU = Math.PI * 2;
  var RED = '240, 46, 78', HOT = '255, 176, 186';
  function easeOut(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInOut(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  /* ---- The outline of an element: a rounded rectangle, measured along its edge ------------------------- */
  // How an element is turned and scaled on the page: its own transforms and those of everything it sits in.
  // Cards here lie at a slight angle and turn over, so the box the browser reports is not their edge.
  function pose(el) {
    var ang = 0, sx = 1, sy = 1;
    for (var a = el; a && a !== doc.body; a = a.parentElement) {
      var cs = getComputedStyle(a);
      if (cs.rotate && /^-?[\d.]+deg$/.test(cs.rotate)) ang += parseFloat(cs.rotate) * Math.PI / 180;
      if (cs.scale && cs.scale !== 'none') { var p = cs.scale.split(' '); sx *= parseFloat(p[0]) || 1; sy *= parseFloat(p[1] || p[0]) || 1; }
      if (cs.transform && cs.transform !== 'none') {
        var m = new DOMMatrixReadOnly(cs.transform);
        ang += Math.atan2(m.b, m.a); sx *= Math.hypot(m.a, m.b); sy *= Math.hypot(m.c, m.d);
      }
    }
    return [ang, sx, sy];
  }
  // The outline is kept in the element's own space (x, y from its centre) with the turn beside it.
  function shape(el) {
    var r = el.getBoundingClientRect(), p = pose(el);
    var w = (el.offsetWidth || r.width) * p[1], h = (el.offsetHeight || r.height) * p[2];
    var rad = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2);
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, a: p[0], cos: Math.cos(p[0]), sin: Math.sin(p[0]),
      x: -w / 2, y: -h / 2, w: w, h: h, r: rad, len: Math.max(1, 2 * (w + h - 4 * rad) + TAU * rad) };
  }
  function outline(s) {
    c.save(); c.translate(s.cx, s.cy); c.rotate(s.a);
    c.beginPath();
    c.moveTo(s.x + s.r, s.y);
    c.arcTo(s.x + s.w, s.y, s.x + s.w, s.y + s.h, s.r); c.arcTo(s.x + s.w, s.y + s.h, s.x, s.y + s.h, s.r);
    c.arcTo(s.x, s.y + s.h, s.x, s.y, s.r); c.arcTo(s.x, s.y, s.x + s.w, s.y, s.r);
    c.closePath();
    c.restore();   // the path keeps its turned points; the line drawn on it is not turned again
  }
  // The point at distance d along the outline, clockwise from the left end of the top edge, in page coordinates.
  function at(s, d) {
    var p = local(s, d);
    return [s.cx + p[0] * s.cos - p[1] * s.sin, s.cy + p[0] * s.sin + p[1] * s.cos];
  }
  function local(s, d) {
    d = ((d % s.len) + s.len) % s.len;
    var top = s.w - 2 * s.r, side = s.h - 2 * s.r, q = Math.PI * s.r / 2, a;
    if (d < top) return [s.x + s.r + d, s.y]; d -= top;
    if (d < q) { a = -Math.PI / 2 + d / s.r; return [s.x + s.w - s.r + Math.cos(a) * s.r, s.y + s.r + Math.sin(a) * s.r]; } d -= q;
    if (d < side) return [s.x + s.w, s.y + s.r + d]; d -= side;
    if (d < q) { a = d / s.r; return [s.x + s.w - s.r + Math.cos(a) * s.r, s.y + s.h - s.r + Math.sin(a) * s.r]; } d -= q;
    if (d < top) return [s.x + s.w - s.r - d, s.y + s.h]; d -= top;
    if (d < q) { a = Math.PI / 2 + d / s.r; return [s.x + s.r + Math.cos(a) * s.r, s.y + s.h - s.r + Math.sin(a) * s.r]; } d -= q;
    if (d < side) return [s.x, s.y + s.h - s.r - d]; d -= side;
    a = Math.PI + d / Math.max(s.r, .001);
    return [s.x + s.r + Math.cos(a) * s.r, s.y + s.r + Math.sin(a) * s.r];
  }
  function nearest(s, x, y) {
    var best = 0, far = 1e12;
    for (var i = 0; i < 80; i++) { var d = s.len * i / 80, p = at(s, d), dd = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y); if (dd < far) { far = dd; best = d; } }
    return best;
  }
  // Strokes the outline from distance d0 for `run` pixels (run may be negative: against the clock).
  function stroke(s, d0, run, width, alpha, colour, glow) {
    if (run < 0) { d0 += run; run = -run; }
    run = Math.min(run, s.len);
    d0 = ((d0 % s.len) + s.len) % s.len;
    c.lineWidth = width; c.lineCap = 'round';
    c.strokeStyle = 'rgba(' + colour + ',' + alpha + ')';
    c.shadowColor = 'rgba(' + RED + ',' + (glow ? .9 : 0) + ')'; c.shadowBlur = glow || 0;
    c.setLineDash([run, s.len + 10]);
    outline(s); c.lineDashOffset = -d0; c.stroke();
    if (d0 + run > s.len) { outline(s); c.lineDashOffset = -(d0 - s.len); c.stroke(); }   // the part that passes the start
    c.setLineDash([]); c.shadowBlur = 0;
  }
  // A head of light with a tail behind it. dir: 1 with the clock, -1 against it.
  function comet(s, d, dir, tail, power) {
    stroke(s, d, -dir * tail, 1, .32 * power, RED);
    stroke(s, d, -dir * tail * .45, 1.4, .6 * power, RED);
    stroke(s, d, -dir * tail * .13, 2, power, HOT, 12);
    var p = at(s, d);
    heads.push(p);
    dot(p[0], p[1], 9, .5 * power);
  }
  function dot(x, y, r, a) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + HOT + ',' + a + ')'); g.addColorStop(1, 'rgba(' + RED + ',0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  function live(el) {
    if (!el || !el.isConnected) return false;
    var r = el.getBoundingClientRect();
    return r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < L.h && r.right > 0 && r.left < L.w;
  }
  function frame() { return root.querySelector('.sassy-phone-frame') || root; }

  /* ---- What the line is doing --------------------------------------------------------------------------- */
  var heads = [], runs = [], blooms = [], rings = [], rest = null, sweep = null, scan = null, bond = null, hover = null, lastLook = 0;

  // The plaque the eye is on: the largest one that is really in view. Without one, the main action.
  function main() {
    var best = null, area = 0;
    Array.prototype.forEach.call(root.querySelectorAll('.sassy-plaque'), function (el) {
      var r = el.getBoundingClientRect(), a = r.width * r.height;
      if (a < 12000 || a <= area || r.bottom < 40 || r.top > L.h - 40) return;
      var hit = doc.elementFromPoint(FX.clamp(r.left + r.width / 2, 1, L.w - 1), FX.clamp(r.top + r.height / 2, 1, L.h - 1));
      if (hit && (el.contains(hit) || hit.contains(el))) { best = el; area = a; }
    });
    if (best) return best;
    var b = root.querySelector('.sassy-primary-button:not(:disabled)');
    return live(b) ? b : null;
  }
  function arrive() {
    if (!FX.on) return;
    var el = main();
    rest = el ? { el: el, d: 0, in: 0 } : null;
    if (el) runs.push({ el: el, d0: 0, dir: 1, laps: 1, t: 0, dur: 1500, tail: .2 });
    run.kick();
  }
  // A touch: two heads leave the nearest point of the edge, run round both ways and meet on the far side.
  FX.onDown(function (x, y, target) {
    if (!FX.on || FX.bar(target) || !target.closest) return;
    var el = target.closest('button, a, [role="button"], .sassy-plaque');
    if (!el || !root.contains(el)) return;
    var s = shape(el), d0 = nearest(s, x, y), dur = FX.clamp(s.len * .7, 380, 720);
    runs.push({ el: el, d0: d0, dir: 1, laps: .5, t: 0, dur: dur, tail: .16, meet: true });
    runs.push({ el: el, d0: d0, dir: -1, laps: .5, t: 0, dur: dur, tail: .16 });
    run.kick();
  });
  FX.onMove(function (x, y) {
    var now = performance.now();
    if (now - lastLook < 90) return;
    lastLook = now;
    var hit = doc.elementFromPoint(x, y), el = hit && hit.closest && hit.closest('.sassy-plaque');
    hover = el && root.contains(el) ? el : null;
  });
  window.addEventListener('hashchange', function () {
    if (!FX.on) return;
    sweep = { t: 0 }; rest = null; bond = null;
    setTimeout(arrive, 460);
    run.kick();
  });

  // Dust in the light: a few motes that only show when the line or a finger comes near.
  var motes = [];
  for (var i = 0; i < (FX.framed ? 7 : 14); i++) motes.push({ x: Math.random(), y: Math.random(), vx: rand(-.006, .006), vy: rand(-.01, -.002), r: rand(.7, 1.6), ph: rand(0, TAU) });

  // The words the design shows at two moments of the reveal.
  var seen = new WeakSet();
  function fresh(el) { if (!el || seen.has(el)) return false; seen.add(el); return true; }
  function saying(text) {
    var list = root.querySelectorAll('p');
    for (var i = 0; i < list.length; i++) if (list[i].textContent.indexOf(text) >= 0) return list[i];
    return null;
  }
  function pair() {
    return Array.prototype.filter.call(root.querySelectorAll('.preserve-3d'), function (el) { var r = el.getBoundingClientRect(); return r.height > 150 && live(el); });
  }
  FX.watch(root, function () {
    if (!FX.on) return;
    if (!rest && !sweep && root.firstChild && !runs.length) arrive();
    scan = saying('Holding breath') ? (scan || { t: 0 }) : null;
    var same = saying('exact same wavelength');
    if (fresh(same)) {
      setTimeout(function () {
        var two = pair();
        if (FX.on && two.length === 2) { bond = { a: two[0], b: two[1], t: 0 }; FX.buzz([16, 50, 26]); run.kick(); }
      }, 650);
    }
    // two different choices: each card gets its own lap, and the two run opposite ways
    var differ = saying('Two different instincts');
    if (fresh(differ)) {
      setTimeout(function () {
        if (!FX.on) return;
        pair().forEach(function (el, i) { runs.push({ el: el, d0: 0, dir: i ? -1 : 1, laps: 1, t: 0, dur: 1500, tail: .22 }); });
        run.kick();
      }, 650);
    }
    if (rest && !rest.el.isConnected) { rest = null; setTimeout(arrive, 300); }
    run.kick();
  });

  /* ---- Drawing --------------------------------------------------------------------------------------------- */
  var run = FX.loop(function (dt, now) {
    var s, k, f = frame().getBoundingClientRect();
    L.clear(); heads = [];

    // the line at rest: a short length of light going slowly round the main plaque
    if (rest && live(rest.el)) {
      s = shape(rest.el);
      rest.d += dt / 9000 * s.len; rest.in = Math.min(1, rest.in + dt / 1800);
      if (!runs.length) comet(s, rest.d, 1, s.len * .14, .5 * rest.in);
    }
    // the edge of a plaque catches the light where the pointer is
    if (hover && live(hover) && FX.ptr.has && now - FX.ptr.t < 2600) {
      s = shape(hover);
      var mid = nearest(s, FX.ptr.x, FX.ptr.y), lit = Math.min(1, (2600 - (now - FX.ptr.t)) / 600);
      stroke(s, mid - 46, 92, 1.2, .5 * lit, RED); stroke(s, mid - 16, 32, 1.6, .8 * lit, HOT, 8);
      c.save(); outline(s); c.clip(); dot(FX.ptr.x, FX.ptr.y, 80, .1 * lit); c.restore();
    }
    // touches and arrivals
    runs = runs.filter(function (r) { return r.t < 1 && r.el.isConnected; });
    runs.forEach(function (r) {
      r.t = Math.min(1, r.t + dt / r.dur);
      if (!live(r.el)) return;
      s = shape(r.el); k = easeInOut(r.t);
      var d = r.d0 + r.dir * k * s.len * r.laps, fadeOut = r.t > .82 ? (1 - r.t) / .18 : 1;
      comet(s, d, r.dir, s.len * r.tail * Math.min(1, k * 3), fadeOut);
      if (r.t >= 1 && r.meet) { var p = at(s, d); blooms.push({ x: p[0], y: p[1], t: 0 }); }
    });
    blooms = blooms.filter(function (b) { return b.t < 1; });
    blooms.forEach(function (b) { b.t += dt / 420; dot(b.x, b.y, 10 + 26 * easeOut(b.t), .9 * (1 - b.t)); });

    // a new screen: one hairline crosses the frame
    if (sweep) {
      sweep.t += dt / 560;
      if (sweep.t >= 1) sweep = null;
      else {
        var x = f.left + f.width * easeInOut(sweep.t), a = Math.sin(sweep.t * Math.PI);
        var g = c.createLinearGradient(x - 70, 0, x, 0);
        g.addColorStop(0, 'rgba(' + RED + ',0)'); g.addColorStop(1, 'rgba(' + RED + ',' + .13 * a + ')');
        c.fillStyle = g; c.fillRect(x - 70, Math.max(0, f.top), 70, Math.min(L.h, f.height));
        c.strokeStyle = 'rgba(' + HOT + ',' + .9 * a + ')'; c.lineWidth = 1.2; c.shadowColor = 'rgba(' + RED + ',.9)'; c.shadowBlur = 14;
        c.beginPath(); c.moveTo(x, Math.max(0, f.top)); c.lineTo(x, Math.min(L.h, f.bottom)); c.stroke(); c.shadowBlur = 0;
        heads.push([x, FX.ptr.has ? FX.ptr.y : L.h / 2]);
      }
    }
    // before the reveal: the line reads the two face-down cards, top to bottom, again and again
    if (scan) {
      var two = pair();
      if (two.length) {
        var r1 = two[0].getBoundingClientRect(), r2 = two[two.length - 1].getBoundingClientRect();
        var left = Math.min(r1.left, r2.left) - 8, right = Math.max(r1.right, r2.right) + 8, top = Math.min(r1.top, r2.top) - 6, bottom = Math.max(r1.bottom, r2.bottom) + 6;
        scan.t = (scan.t + dt / 620) % 1;   // the design holds this moment for about two thirds of a second: one full pass
        var y = top + (bottom - top) * easeInOut(scan.t), pw = Math.sin(scan.t * Math.PI);
        var band = c.createLinearGradient(0, y - 52, 0, y);
        band.addColorStop(0, 'rgba(' + RED + ',0)'); band.addColorStop(1, 'rgba(' + RED + ',' + .16 * pw + ')');
        c.fillStyle = band; c.fillRect(left, y - 52, right - left, 52);
        c.strokeStyle = 'rgba(' + HOT + ',' + pw + ')'; c.lineWidth = 1.3; c.shadowColor = 'rgba(' + RED + ',.9)'; c.shadowBlur = 14;
        c.beginPath(); c.moveTo(left, y); c.lineTo(right, y); c.stroke(); c.shadowBlur = 0;
        heads.push([(left + right) / 2, y]);
      }
    }
    // the same choice: the line ties the two cards into one loop, then the loop pulses and lets go
    if (bond) {
      if (!live(bond.a) || !live(bond.b)) bond = null;
      else {
        bond.t += dt;
        var ra = bond.a.getBoundingClientRect(), rb = bond.b.getBoundingClientRect();
        var cx = (ra.left + ra.width / 2 + rb.left + rb.width / 2) / 2, cy = (ra.top + ra.height / 2 + rb.top + rb.height / 2) / 2;
        var half = Math.abs(rb.left + rb.width / 2 - ra.left - ra.width / 2) / 2 + ra.width * .66, tall = ra.height * .64;
        half = Math.min(half, Math.max(60, Math.min(cx - f.left, f.right - cx) - 4));
        var drawn = easeInOut(Math.min(1, bond.t / 1500)), hold = bond.t - 1500, n = 150, upto = Math.round(n * drawn);
        var power = hold < 0 ? 1 : hold < 1400 ? .7 + .3 * Math.cos(hold / 1400 * TAU * 2) : Math.max(0, 1 - (hold - 1400) / 900);
        if (hold > 2300) bond = null;
        else {
          var pts = [];
          for (var j = 0; j <= upto; j++) { var th = j / n * TAU; pts.push([cx + half * Math.sin(th), cy + tall * Math.sin(th * 2)]); }
          [[3.4, .22, RED, 16], [1.5, .8, RED, 0], [.8, .9, HOT, 0]].forEach(function (pass) {
            c.lineWidth = pass[0]; c.strokeStyle = 'rgba(' + pass[2] + ',' + pass[1] * power + ')'; c.lineJoin = 'round';
            c.shadowColor = 'rgba(' + RED + ',.9)'; c.shadowBlur = pass[3];
            c.beginPath(); pts.forEach(function (p, j) { if (j) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke();
          });
          c.shadowBlur = 0;
          if (drawn < 1 && pts.length) { var h = pts[pts.length - 1]; heads.push(h); dot(h[0], h[1], 10, .8); }
          if (hold >= 0 && !bond.rang) { bond.rang = true; for (var q = 0; q < 3; q++) rings.push({ x: cx, y: cy, t: -q * .22 }); }
        }
      }
    }
    rings = rings.filter(function (g) { return g.t < 1; });
    rings.forEach(function (g) {
      g.t += dt / 1100;
      if (g.t <= 0) return;
      c.strokeStyle = 'rgba(' + RED + ',' + .55 * (1 - g.t) + ')'; c.lineWidth = 1.2;
      c.beginPath(); c.arc(g.x, g.y, 24 + 230 * easeOut(g.t), 0, TAU); c.stroke();
    });

    // dust: lit by whatever light is near
    if (FX.ptr.has && now - FX.ptr.t < 1800) heads.push([FX.ptr.x, FX.ptr.y]);
    motes.forEach(function (m) {
      m.x += m.vx * dt / 1000; m.y += m.vy * dt / 1000; m.ph += dt / 900;
      if (m.y < 0) m.y += 1; if (m.x < 0) m.x += 1; if (m.x > 1) m.x -= 1;
      var x = f.left + m.x * f.width, y = f.top + m.y * Math.min(f.height, L.h), lit = 0;
      for (var i = 0; i < heads.length; i++) { var dx = heads[i][0] - x, dy = heads[i][1] - y; lit = Math.max(lit, 1 - Math.sqrt(dx * dx + dy * dy) / 120); }
      var alpha = .07 + .05 * Math.sin(m.ph) + .8 * Math.max(0, lit);
      c.fillStyle = 'rgba(' + (lit > .1 ? HOT : '255, 214, 220') + ',' + alpha + ')';
      c.beginPath(); c.arc(x, y, m.r * (1 + lit), 0, TAU); c.fill();
    });
    return true;
  });
  FX.onChange(function (on) { if (on) { setTimeout(arrive, 300); run.kick(); } });
})();
