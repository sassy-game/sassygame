// The light: one WebGL layer behind the whole prototype.
// Screens describe their lights (glow, cone, door, disc); the engine glides from one description to the next,
// lets every light breathe and drift a little, warps it like light through silk, and follows the finger.
// Without WebGL the CSS lights from the static frames stay in place.
window.Light = (function () {
  var MAX = 8;
  var FRAG = [
    'precision highp float;',
    'uniform vec2 uRes; uniform float uT; uniform float uFlow; uniform float uPx; uniform float uDim;',
    'uniform vec3 uBase; uniform vec3 uNight;',
    'uniform vec4 uA[' + MAX + ']; uniform vec4 uB[' + MAX + ']; uniform vec4 uC[' + MAX + '];',
    'uniform vec4 uLit; uniform vec3 uLitA; uniform vec3 uLitB;',
    'float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }',
    'float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);',
    '  return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x), mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y); }',
    'float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 4; i++){ s += a*noise(p); p = p*2.03 + 17.; a *= .5; } return s; }',
    'void main(){',
    '  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);',
    '  vec2 n = p / uPx * .0042;',
    '  vec2 w = vec2(fbm(n + vec2(uT*.045, uT*.03)), fbm(n + vec2(-uT*.035, uT*.05) + 31.)) - .5;',
    '  vec3 base = mix(uNight, uBase, uDim);',
    '  vec3 col = base;',
    '  for (int i = 0; i < ' + MAX + '; i++){',
    '    vec4 a = uA[i]; vec4 b = uB[i]; vec4 c = uC[i];',
    '    if (b.a <= .002) continue;',
    '    vec2 q = p + w * uFlow * uPx * c.w;',
    '    vec3 hot = vec3(1., .84, .78);',
    '    if (c.x < .5) {',                                   // glow: a = centre, radii
    '      float r = length((q - a.xy) / a.zw);',
    '      float m = exp(-r*r*3.2) * (1. - smoothstep(.78, 1., r));',
    '      col += (b.rgb * m + hot * pow(m, 5.) * .16) * b.a;',
    '    } else if (c.x < 1.5) {',                           // cone: a = apex, length, half angle; c.y = direction, c.z = profile
    '      vec2 d = q - a.xy; float th = c.y;',
    '      float al = dot(d, vec2(sin(th), cos(th))); float ac = dot(d, vec2(cos(th), -sin(th)));',
    '      float t = al / a.z;',
    '      float e = abs(ac) / max(al * tan(a.w), 1.);',
    '      float m = 1. - smoothstep(0., 1., e); m *= m;',
    '      m *= step(0., al) * mix(smoothstep(0., 1., t), (1. - .9*smoothstep(0., 1., t)) * smoothstep(0., .05, t), c.z) * (1. - smoothstep(.95, 1.25, t));',
    '      col += (b.rgb * m + hot * pow(m, 4.) * .1) * b.a;',
    '    } else if (c.x < 2.5) {',                           // door: a = left, top, width, height
    '      vec2 h = a.zw * .5; vec2 dd = abs(p - a.xy - h) - h;',
    '      float sd = length(max(dd, 0.)) + min(max(dd.x, dd.y), 0.);',
    '      float inside = 1. - smoothstep(-1.5, 1.5, sd);',
    '      float halo = exp(-max(sd, 0.) / (a.z * .55 + 26.*uPx)) * .55;',
    '      float sd2 = length(max(abs(q - a.xy - h) - h, 0.));',
    '      halo = max(halo, exp(-sd2 / (a.z * .8 + 30.*uPx)) * .4);',
    '      float grad = mix(1., .7, clamp((p.y - a.y) / a.w, 0., 1.));',
    '      col += (b.rgb * (inside * .8 * grad + halo * (1. - inside)) + hot * inside * .1 * grad) * b.a;',
    '    } else {',                                          // disc: hides what is behind it, lit rim. c.y = 1 lights the top only
    '      vec2 d = p - a.xy; float sd = length(d) - a.z;',
    '      float inside = 1. - smoothstep(-1.5*uPx, 1.5*uPx, sd);',
    '      col = mix(col, base, inside * min(1., b.a * 1.4));',
    '      float up = mix(1., smoothstep(-.15, .9, -d.y / max(length(d), 1.)), c.y);',
    '      float rim = exp(-abs(sd) / (1.6*uPx)) * 1.1 + (1. - inside) * exp(-max(sd, 0.) / (26.*uPx)) * .42 + inside * exp(-max(-sd, 0.) / (20.*uPx)) * .2;',
    '      col += (b.rgb * rim + hot * exp(-abs(sd) / (1.1*uPx)) * .35) * b.a * up;',
    '    }',
    '  }',
    '  float L = uLit.w * (1. - smoothstep(uLit.z - 46.*uPx, uLit.z + 46.*uPx, distance(p + w * 30. * uPx, uLit.xy)));',
    '  vec3 lit = mix(uLitA, uLitB, clamp(p.y / uRes.y, 0., 1.)) * (1. + w.x * .22);',
    '  col = mix(col, lit, L);',
    '  float g = hash(floor(p / max(1., 1.3*uPx)) + floor(uT * 14.) * 7.31) - .5;',
    '  col += g * (.028 + .07 * dot(col, vec3(.3, .5, .2)));',
    '  gl_FragColor = vec4(col, 1.);',
    '}'
  ].join('\n');
  var VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }';

  var WORLD = { questions: [232, 160, 180], games: [224, 22, 47], room: [185, 166, 232] };
  var CRIMSON = [200, 16, 46], MIX = [0, .22, .45, .68, .9];
  var LITS = { games: [[200, 16, 46], [150, 12, 34]], questions: [[232, 160, 180], [205, 122, 148]], room: [[185, 166, 232], [150, 130, 214]] };
  var TYPES = { glow: 0, cone: 1, door: 2, disc: 3 };
  var FIELDS = ['x', 'y', 'rx', 'ry', 'len', 'ang', 'dir', 'w', 'h', 'r', 'int', 'cr', 'cg', 'cb', 'warp', 'drift', 'breath'];

  var canvas, gl, U, cur = [], frame = { left: 0, top: 0, width: 390, height: 844, k: 1, scroll: 0 }, scale = .6, running = false;
  var dim = { from: 1, to: 1, t0: 0, dur: 1 }, lit = { from: 0, to: 0, t0: 0, dur: 1, x: 195, y: 400, a: LITS.games[0], b: LITS.games[1], grow: true };
  var ptr = { x: 195, y: 420, tx: 195, ty: 420, on: 0, onT: 0, rgb: [224, 22, 47] }, reduce = false, slow = 0, last = 0;
  var gain = 1;   // every light times this: the motion layer makes it beat (pulse)

  function colour(world, depth) {
    var c = WORLD[world] || WORLD.games, m = MIX[(depth || 1) - 1] || 0;
    return [(c[0] + (CRIMSON[0] - c[0]) * m) / 255, (c[1] + (CRIMSON[1] - c[1]) * m) / 255, (c[2] + (CRIMSON[2] - c[2]) * m) / 255];
  }
  function ease(t) { return t >= 1 ? 1 : 1 - Math.pow(1 - t, 3.2); }
  function vh() { return frame.height; }

  // Turn a screen's description of one light into plain numbers in design units (390 wide).
  function resolve(L) {
    var rgb = colour(L.world, L.depth), o = { id: L.id, t: L.t };
    o.x = L.x != null ? L.x : 195;
    o.y = L.yf != null ? L.yf * vh() / frame.k : (L.y || 0);
    o.rx = L.rx != null ? L.rx : (L.r || 0); o.ry = L.ry != null ? L.ry : (L.r || 0);
    o.len = L.len || 0; o.ang = L.ang || 0; o.dir = L.dir || 0; o.w = L.w || 0; o.h = L.h || 0; o.r = L.r || 0;
    o.int = L.int != null ? L.int : 1; o.cr = rgb[0]; o.cg = rgb[1]; o.cb = rgb[2];
    o.warp = L.warp != null ? L.warp : (L.t === 'glow' ? 1 : L.t === 'cone' ? .5 : .3);
    o.drift = L.drift != null ? L.drift : (L.t === 'glow' ? 7 : 0);
    o.breath = L.breath != null ? L.breath : (L.t === 'disc' ? 0 : .035);
    o.fixed = !!L.fixed; o.top = L.top ? 1 : 0; o.prof = L.prof || 0; o.touch = !!L.touch;
    return o;
  }
  function at(item, now) {
    var t = ease(Math.min(1, (now - item.t0) / item.dur)), o = { id: item.id, t: item.t, fixed: item.to.fixed, top: item.to.top, prof: item.to.prof, seed: item.seed };
    for (var i = 0; i < FIELDS.length; i++) { var f = FIELDS[i]; o[f] = item.from[f] + (item.to[f] - item.from[f]) * t; }
    return o;
  }

  function set(scene, ms) {
    var now = performance.now(), next = [], lights = (scene && scene.lights) || [];
    if (reduce) ms = 1; else if (ms == null) ms = 1000;
    lights.forEach(function (L) {
      var to = resolve(L), old = null;
      for (var i = 0; i < cur.length; i++) if (cur[i].id === L.id && cur[i].t === L.t && !cur[i].dead) old = cur[i];
      var from;
      if (old) from = at(old, now);
      else { from = resolve(Object.assign({}, L, L.from || {})); from.int = 0; }
      next.push({ id: L.id, t: L.t, from: from, to: to, t0: now, dur: L.ms || ms, seed: old ? old.seed : Math.random() * 60 });
    });
    cur.forEach(function (o) {
      if (o.dead || lights.some(function (L) { return L.id === o.id && L.t === o.t; })) return;
      var s = at(o, now), to = Object.assign({}, s, { int: 0 });
      if (next.length < MAX) next.push({ id: o.id, t: o.t, from: s, to: to, t0: now, dur: Math.max(1, ms * .55), seed: o.seed, dead: true });
    });
    cur = next.slice(0, MAX);
    var d = scene && scene.dim != null ? scene.dim : 1;
    dim = { from: value(dim, now), to: d, t0: now, dur: Math.max(1, ms * .6) };
    if (scene && scene.world) ptr.rgb = colour(scene.world, scene.depth).map(function (v) { return v * 255; });
    kick();
  }
  function value(tw, now) { return tw.from + (tw.to - tw.from) * ease(Math.min(1, (now - tw.t0) / tw.dur)); }

  // Lights on: the world colour grows from a point until it fills the screen. Lights back: it fades.
  function flood(world, x, yf, ms) {
    var now = performance.now(), on = !!world;
    if (on) { var c = LITS[world] || LITS.games; lit.a = c[0]; lit.b = c[1]; lit.x = x != null ? x : 195; lit.y = (yf != null ? yf : .5) * vh() / frame.k; }
    lit.from = on ? 0 : value(lit, now); lit.to = on ? 1 : 0; lit.grow = on; lit.t0 = now; lit.dur = reduce ? 1 : (ms || (on ? 620 : 420));
    kick();
  }

  function init(el) {
    canvas = el;
    reduce = window.SG_MOTION ? window.SG_MOTION.calm : !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    try { gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' }); } catch (e) { gl = null; }
    if (!gl) return false;
    var mk = function (type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    try {
      var prog = gl.createProgram();
      gl.attachShader(prog, mk(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
      gl.useProgram(prog);
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      var loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      U = {};
      ['uRes', 'uT', 'uFlow', 'uPx', 'uDim', 'uBase', 'uNight', 'uA', 'uB', 'uC', 'uLit', 'uLitA', 'uLitB'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    } catch (e) { if (window.console) console.warn('Light: shader failed', e); gl = null; return false; }
    window.addEventListener('pointerdown', function (e) { point(e); ptr.on = 1; ptr.x = ptr.tx; ptr.y = ptr.ty; kick(); }, { passive: true });
    window.addEventListener('pointermove', point, { passive: true });
    window.addEventListener('pointerup', function () { ptr.on = 0; }, { passive: true });
    window.addEventListener('pointercancel', function () { ptr.on = 0; }, { passive: true });
    document.addEventListener('visibilitychange', kick);
    return true;
  }
  function point(e) { ptr.tx = (e.clientX - frame.left) / frame.k; ptr.ty = (e.clientY - frame.top - frame.scroll) / frame.k; }

  // Where the phone column is: the canvas covers it and nothing else.
  // rect = the column in the viewport; scroll = how far the screen's top edge sits from the column's top edge.
  function place(rect, scroll) {
    if (rect) { frame.left = rect.left; frame.top = rect.top; frame.width = rect.width; frame.height = rect.height; frame.k = rect.width / 390; }
    if (scroll != null) frame.scroll = scroll;
    if (!canvas) return;
    canvas.style.left = frame.left + 'px'; canvas.style.top = frame.top + 'px'; canvas.style.width = frame.width + 'px'; canvas.style.height = frame.height + 'px';
    var dpr = Math.max(scale > .5 ? 1 : .7, Math.min(window.devicePixelRatio || 1, 3) * scale), w = Math.round(frame.width * dpr), h = Math.round(frame.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    kick();
  }

  function kick() { if (gl && !running && !document.hidden) { running = true; requestAnimationFrame(draw); } }

  function draw(now) {
    running = false;
    if (!gl || document.hidden) return;
    var dt = last ? now - last : 16; last = now;
    // Slow phone: render the light at a lower resolution. It is soft, so this is barely visible.
    if (dt > 30 && dt < 200) { if (++slow > 40 && scale > .34) { scale -= .12; slow = 0; place(); } } else if (slow > 0) slow--;
    var px = canvas.width / 390, t = now / 1000, A = new Float32Array(MAX * 4), B = new Float32Array(MAX * 4), C = new Float32Array(MAX * 4);
    var top = frame.scroll, n = 0, alive = [];
    ptr.x += (ptr.tx - ptr.x) * .12; ptr.y += (ptr.ty - ptr.y) * .12; ptr.onT += ((ptr.on ? 1 : 0) - ptr.onT) * (ptr.on ? .14 : .04);
    var lean = reduce ? 0 : 1, mx = (ptr.x - 195) * .035 * lean, my = (ptr.y - vh() / frame.k / 2) * .02 * lean;
    cur.forEach(function (item) {
      var done = now - item.t0 >= item.dur;
      if (item.dead && done) return;
      alive.push(item);
      if (n >= MAX - 1) return;
      var o = at(item, now), s = item.seed, mv = reduce ? 0 : 1;
      var bx = Math.sin(t * .23 + s) * o.drift * mv + (o.t === 'glow' ? mx : mx * .4), by = Math.cos(t * .19 + s * 1.7) * o.drift * mv + (o.t === 'glow' ? my : 0);
      var br = 1 + Math.sin(t * .7 + s * 2.1) * o.breath * mv, i4 = n * 4, y0 = (o.y * frame.k + top) / frame.k;
      if (o.t === 'glow') { A[i4] = (o.x + bx) * px; A[i4 + 1] = (y0 + by) * px; A[i4 + 2] = Math.max(1, o.rx * br * px); A[i4 + 3] = Math.max(1, o.ry * br * px); }
      else if (o.t === 'cone') { A[i4] = (o.x + bx) * px; A[i4 + 1] = y0 * px; A[i4 + 2] = Math.max(1, o.len * px); A[i4 + 3] = o.ang * br; C[i4 + 1] = o.dir + Math.sin(t * .31 + s) * .018 * mv; C[i4 + 2] = o.prof; }
      else if (o.t === 'door') { A[i4] = o.x * px; A[i4 + 1] = y0 * px; A[i4 + 2] = Math.max(.5, o.w * px); A[i4 + 3] = o.h * px; }
      else { A[i4] = o.x * px; A[i4 + 1] = (y0 + (o.top ? o.r : 0)) * px; A[i4 + 2] = o.r * px; C[i4 + 1] = o.top; }
      B[i4] = o.cr; B[i4 + 1] = o.cg; B[i4 + 2] = o.cb; B[i4 + 3] = o.int * (o.t === 'disc' ? 1 : (1 + Math.sin(t * .9 + s) * .04 * mv) * gain);
      C[i4] = TYPES[o.t]; C[i4 + 3] = o.warp;
      n++;
    });
    cur = alive;
    if (ptr.onT > .01 && n < MAX) {   // the warm trace under a finger
      var j = n * 4; A[j] = ptr.x * px; A[j + 1] = (ptr.y * frame.k + top) / frame.k * px; A[j + 2] = A[j + 3] = 120 * px;
      B[j] = ptr.rgb[0] / 255; B[j + 1] = ptr.rgb[1] / 255; B[j + 2] = ptr.rgb[2] / 255; B[j + 3] = .34 * ptr.onT; C[j] = 0; C[j + 3] = 1.4;
    }
    var lv = value(lit, now), diag = Math.sqrt(390 * 390 + Math.pow(vh() / frame.k, 2)) * 1.15;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, canvas.width, canvas.height); gl.uniform1f(U.uT, reduce ? 0 : t); gl.uniform1f(U.uFlow, reduce ? 0 : 46); gl.uniform1f(U.uPx, px);
    gl.uniform1f(U.uDim, value(dim, now)); gl.uniform3f(U.uBase, 20 / 255, 11 / 255, 18 / 255); gl.uniform3f(U.uNight, 9 / 255, 4 / 255, 7 / 255);
    gl.uniform4fv(U.uA, A); gl.uniform4fv(U.uB, B); gl.uniform4fv(U.uC, C);
    gl.uniform4f(U.uLit, lit.x * px, (lit.y * frame.k + top) / frame.k * px, (lit.grow ? lv : 1) * diag * px, lit.grow ? (lv > 0 ? 1 : 0) : lv);
    gl.uniform3f(U.uLitA, lit.a[0] / 255, lit.a[1] / 255, lit.a[2] / 255); gl.uniform3f(U.uLitB, lit.b[0] / 255, lit.b[1] / 255, lit.b[2] / 255);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (!reduce || cur.some(function (i2) { return now - i2.t0 < i2.dur; }) || now - lit.t0 < lit.dur || now - dim.t0 < dim.dur) { running = true; requestAnimationFrame(draw); }
  }

  return { init: init, set: set, flood: flood, place: place, colour: colour, pulse: function (v) { gain = reduce ? 1 : v; }, get ok() { return !!gl; } };
})();
