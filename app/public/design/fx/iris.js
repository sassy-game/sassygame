// Iris, motion layer: "slip". See iris.css for the idea. Nothing here changes the design's own files:
// the layer watches #app, adds its own elements, and stops when the design's "less motion" switch is on.
(function () {
  'use strict';
  var FX = window.SGFX, doc = document, html = doc.documentElement, app = doc.getElementById('app');
  if (!FX || !app) return;
  FX.motion(function () { return !html.classList.contains('motion-off'); });
  var rand = FX.rand;

  /* ---- Living silk ------------------------------------------------------------------------------------- */
  // One WebGL canvas, moved into whichever silk panel is on screen (cover, age gate, hand-over).
  // It draws the same photo with slow folds; a finger sends a ring through the cloth.
  var silk = (function () {
    var wrap = doc.createElement('div'), canvas = doc.createElement('canvas'), shade = doc.createElement('i');
    wrap.className = 'fx-silk'; wrap.setAttribute('aria-hidden', 'true');
    wrap.appendChild(canvas); wrap.appendChild(shade);
    var gl = null, U = {}, ready = false, host = null, pos = [.5, .5], img = new Image(), rings = [], t0 = performance.now(), k = 1, lastRing = 0;
    try { gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) return { place: function () {}, kick: function () {} };
    var FRAG = [
      '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
      'uniform sampler2D uTex; uniform vec2 uRes; uniform vec2 uImg; uniform vec2 uPos; uniform float uT; uniform float uK; uniform vec3 uRing[5];',
      'void main() {',
      '  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);',
      '  float s = max(uRes.x / uImg.x, uRes.y / uImg.y);',
      '  vec2 size = uImg * s;',
      '  vec2 uv = (p - (uRes - size) * uPos) / size;',
      // two slow waves that travel along the folds, and a finer one across them
      '  float a = sin(uv.y * 8.0 + uT * .50 + sin(uv.x * 3.5 + uT * .23) * 1.5);',
      '  float b = sin(uv.x * 6.5 - uT * .37 + cos(uv.y * 4.5 - uT * .19) * 1.3);',
      '  float c = sin((uv.x + uv.y) * 11.0 + uT * .61);',
      '  vec2 d = vec2(a * .0080 + c * .0024, b * .0090 - c * .0024);',
      '  float light = a * b * .5 + c * .25;',
      '  for (int i = 0; i < 5; i++) {',
      '    vec3 r = uRing[i];',
      '    if (r.z < 0.0) continue;',
      '    vec2 q = p - r.xy;',
      '    float dist = length(q) / uK;',
      '    float ph = (dist - r.z * 230.0) / 26.0;',
      '    float env = exp(-ph * ph) * exp(-r.z * 1.5);',
      '    d += q / (length(q) + .001) * sin(ph * 2.4) * env * .017;',
      '    light += env * 1.5;',
      '  }',
      '  vec3 col = texture2D(uTex, uv + d).rgb;',
      '  col *= 1.0 + (d.x + d.y) * 9.0;',                       // a fold catches or loses the light as it moves
      '  col += vec3(1.0, .52, .58) * max(light, 0.0) * .055;',
      '  gl_FragColor = vec4(col, 1.0);',
      '}'].join('\n');
    try {
      var mk = function (type, src) { var sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
      var prog = gl.createProgram();
      gl.attachShader(prog, mk(gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }'));
      gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'p');
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      ['uTex', 'uRes', 'uImg', 'uPos', 'uT', 'uK', 'uRing'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    } catch (e) { if (window.console) console.warn('fx silk: shader failed', e); return { place: function () {}, kick: function () {} }; }

    img.onload = function () {
      var tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      ready = true; fit(); run.kick();
    };
    img.src = 'assets/oxblood-silk.webp';

    // Splits a list of CSS values at the commas that are not inside brackets.
    function layers(text) {
      var out = [], depth = 0, start = 0;
      for (var i = 0; i < text.length; i++) {
        var ch = text.charAt(i);
        if (ch === '(') depth++; else if (ch === ')') depth--;
        else if (ch === ',' && !depth) { out.push(text.slice(start, i).trim()); start = i + 1; }
      }
      out.push(text.slice(start).trim());
      return out;
    }
    function fit() {
      if (!host) return;
      var r = host.getBoundingClientRect();
      k = Math.min(window.devicePixelRatio || 1, FX.framed ? 1 : 1.5);
      k = Math.min(k, Math.sqrt(1100000 / Math.max(1, r.width * r.height)));
      var w = Math.max(2, Math.round(r.width * k)), h = Math.max(2, Math.round(r.height * k));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    }
    // The panel's own picture: a dark gradient over the photo. The gradient is copied onto the canvas, so the
    // moving silk is lit exactly as the still one.
    function place() {
      var next = FX.on ? app.querySelector('.home-hero, .age-deck, .handoff-panel') : null;
      if (next === host && (!host || wrap.parentNode === host)) { if (host) fit(); return; }
      host = next;
      wrap.classList.remove('is-live');
      if (!host) { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); return; }
      // The panel's background is a list of layers: gradients first, then the photo. Everything above the photo is copied.
      var cs = getComputedStyle(host), images = layers(cs.backgroundImage), n = 0;
      while (n < images.length && images[n].indexOf('url(') !== 0) n++;
      shade.style.backgroundImage = n ? images.slice(0, n).join(', ') : 'none';
      var where = (layers(cs.backgroundPosition)[n] || '50% 50%').split(/\s+/);
      var px = parseFloat(where[0]), py = parseFloat(where[1]);
      pos = [isNaN(px) ? .5 : px / 100, isNaN(py) ? .5 : py / 100];
      host.insertBefore(wrap, host.firstChild);
      fit(); run.kick();
    }
    function ring(x, y) {
      if (!host || !ready) return;
      var r = host.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) return;
      rings.push({ x: (x - r.left) * k, y: (y - r.top) * k, t: performance.now() });
      if (rings.length > 5) rings.shift();
      run.kick();
    }
    FX.onDown(function (x, y) { lastRing = performance.now(); ring(x, y); });
    FX.onMove(function (x, y) { var now = performance.now(); if (now - lastRing > 260) { lastRing = now; ring(x, y); } });
    window.addEventListener('resize', fit);

    var run = FX.loop(function (dt, now) {
      if (!host || !ready || !host.isConnected) return false;
      var r = host.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight) return true;      // scrolled away: wait
      var data = new Float32Array(15);
      rings = rings.filter(function (g) { return now - g.t < 3200; });
      for (var i = 0; i < 5; i++) {
        var g = rings[i];
        data[i * 3] = g ? g.x : 0; data[i * 3 + 1] = g ? g.y : 0; data[i * 3 + 2] = g ? (now - g.t) / 1000 : -1;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1i(U.uTex, 0);
      gl.uniform2f(U.uRes, canvas.width, canvas.height); gl.uniform2f(U.uImg, img.naturalWidth, img.naturalHeight);
      gl.uniform2f(U.uPos, pos[0], pos[1]); gl.uniform1f(U.uT, (now - t0) / 1000); gl.uniform1f(U.uK, k);
      gl.uniform3fv(U.uRing, data);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      wrap.classList.add('is-live');
      return true;
    });
    return { place: place, kick: run.kick };
  })();

  /* ---- Petals -------------------------------------------------------------------------------------------- */
  var sky = FX.layer('petals', 865), petals = [];
  var TONES = [['#ff91a9', '#c91440'], ['#e0355f', '#7d0f2c'], ['#ffc0af', '#d9566f'], ['#b3123c', '#5a0c22']];
  function petal(x, y, slow) {
    petals.push({ x: x, y: y, vx: rand(-14, 14), vy: rand(40, 84) * (slow ? .62 : 1), s: rand(8, 16), a: rand(0, 6.28), va: rand(-1.3, 1.3),
      f: rand(0, 6.28), vf: rand(1.5, 3.2), sw: rand(0, 6.28), life: 0, max: rand(6, 9) * (slow ? 1.5 : 1), tone: FX.pick(TONES) });
    wind.kick();
  }
  var wind = FX.loop(function (dt) {
    var c = sky.ctx, s = dt / 1000;
    sky.clear();
    petals = petals.filter(function (p) { return p.life < p.max && p.y < sky.h + 30; });
    petals.forEach(function (p) {
      p.life += s; p.sw += s * 1.3; p.f += p.vf * s; p.a += p.va * s;
      p.x += (p.vx + Math.sin(p.sw) * 26) * s;
      p.y += p.vy * s * (.82 + .18 * Math.cos(p.f));
      var turn = Math.cos(p.f), flat = (turn < 0 ? -1 : 1) * Math.max(.2, Math.abs(turn));
      c.save();
      c.translate(p.x, p.y); c.rotate(p.a); c.scale(1, flat);
      c.globalAlpha = Math.min(1, p.life * 2.2) * Math.min(1, (p.max - p.life) / 1.3) * .92;
      var g = c.createLinearGradient(0, -p.s, 0, p.s);
      g.addColorStop(0, p.tone[0]); g.addColorStop(1, p.tone[1]);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(0, -p.s);
      c.bezierCurveTo(p.s * .95, -p.s * .55, p.s * .7, p.s * .75, 0, p.s);
      c.bezierCurveTo(-p.s * .7, p.s * .75, -p.s * .95, -p.s * .55, 0, -p.s);
      c.fill();
      c.restore();
    });
    return petals.length > 0;
  });
  function shower(n) {
    if (!FX.on) return;
    var r = app.getBoundingClientRect(), left = Math.max(0, r.left), right = Math.min(sky.w, r.right);
    for (var i = 0; i < n; i++) (function (i) { setTimeout(function () { if (FX.on) petal(rand(left, right), rand(-70, -12)); }, i * 95 + rand(0, 60)); })(i);
  }
  // On the cover and at the door a single petal drifts past now and then.
  setInterval(function () {
    if (!FX.on || doc.hidden || petals.length > 3) return;
    var host = app.querySelector('.home-hero, .age-deck');
    if (!host) return;
    var r = host.getBoundingClientRect();
    if (r.bottom < 40 || r.top > window.innerHeight) return;
    petal(rand(r.left + r.width * .3, r.right), Math.max(-20, r.top - 20), true);
  }, FX.framed ? 5200 : 3400);

  /* ---- Curtain, veil, drop ----------------------------------------------------------------------------- */
  var curtain = FX.put('fx-curtain', '', 0, '<i></i><i></i>');
  function drape(part) { if (FX.on) FX.flash(curtain, part ? 'is-part' : 'is-pass', part ? 860 : 1300); }

  var veilAt = 0;
  function veil(el, delay) {
    if (!FX.on || !el) return;
    setTimeout(function () {
      var r = el.getBoundingClientRect();
      if (r.width < 40 || r.bottom < 0 || r.top > window.innerHeight) return;
      FX.put('fx-veil', 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px', 1300);
    }, delay || 0);
  }
  // A card that turns from its back to its face loses its veil.
  new MutationObserver(function (list) {
    list.forEach(function (m) {
      var el = m.target;
      if (!el.classList || !el.classList.contains('playing-card')) return;
      var was = /\bis-backed\b/.test(m.oldValue || ''), now = el.classList.contains('is-backed');
      if (was && !now && performance.now() - veilAt > 500) { veilAt = performance.now(); veil(el.closest('.card-stage') || el, 0); }
    });
  }).observe(app, { attributes: true, attributeFilter: ['class'], attributeOldValue: true, subtree: true });

  FX.onDown(function (x, y, target) {
    if (!FX.on || FX.bar(target)) return;
    if (!target.closest || !target.closest('button, a, .playing-card, .paired-card')) return;
    var at = 'left:' + x + 'px;top:' + y + 'px';
    FX.put('fx-drop', at, 1100); FX.put('fx-drop fx-drop--late', at, 1300);
  });
  // "I'm ready": the curtain is closed (the hand-over panel is the closed curtain); it parts for the next player.
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-action]');
    if (b && app.querySelector('.handoff-panel') && /-ready$/.test(b.getAttribute('data-action'))) drape(true);
  }, true);

  /* ---- What changes when the design draws a screen ------------------------------------------------------ */
  var seen = new WeakSet(), lastRoute = null;
  function fresh(el) { if (!el || seen.has(el)) return false; seen.add(el); return true; }
  FX.watch(app, function () {
    silk.place();
    if (!FX.on) return;
    var route = location.hash.split('?')[0];
    if (route !== lastRoute) {
      lastRoute = route;
      var main = app.querySelector('main');
      if (main && !main.classList.contains('player-screen')) {
        Array.prototype.forEach.call(main.children, function (el, i) { el.style.setProperty('--fx-n', Math.min(i, 7)); });
        Array.prototype.forEach.call(main.querySelectorAll('.world-tile, .deck-tile'), function (el, i) { el.style.setProperty('--fx-n', 2 + Math.min(i, 9)); });
        FX.flash(app, 'fx-arrive', 1900);
      }
    }
    Array.prototype.forEach.call(app.querySelectorAll('.hero-copy h1, .pack-hero h1, .handoff-panel h2, .finish-panel h1, .age-view h1'), FX.words);

    if (fresh(app.querySelector('.handoff-panel'))) drape(false);
    if (fresh(app.querySelector('.finish-panel'))) setTimeout(function () { shower(FX.framed ? 10 : 18); }, 300);
    var pair = app.querySelectorAll('.paired-card.just-revealed');
    if (pair.length === 2 && fresh(pair[0])) {
      veil(pair[0], 70); veil(pair[1], 210);
      var a = pair[0].querySelector('.card-copy'), b = pair[1].querySelector('.card-copy');
      if (a && b && a.textContent.trim() && a.textContent.trim() === b.textContent.trim()) {
        var lay = pair[0].closest('.pick-layout');
        if (lay) lay.classList.add('fx-match');
        setTimeout(function () { shower(FX.framed ? 12 : 24); FX.buzz([18, 60, 18]); }, 640);
      }
    }
  });
  FX.onChange(function () { silk.place(); });
})();
