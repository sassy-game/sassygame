// Juno, live prototype. One page: screens come from screens.js (cut from the design frames),
// the light behind them is one continuous layer (light.js), and this file wires the flows.
(function () {
  var doc = document, html = doc.documentElement, app = doc.getElementById('app');
  var SC = window.JUNO_SCREENS || {}, L = window.Light;
  SC.cards = { cls: 'b is-screen', world: 'games', depth: '', title: 'Cards: the six decks', html: '' };
  if (L.init(doc.getElementById('light'))) html.classList.add('gl');

  var root = null, slug = null, cleanup = [], flooded = false;
  var PI = Math.PI, H = function (y) { return y / 844; };
  var $ = function (sel, el) { return (el || root).querySelector(sel); };
  var $$ = function (sel, el) { return Array.prototype.slice.call((el || root).querySelectorAll(sel)); };
  var buzz = function (p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} };
  var later = function (fn, ms) { var t = setTimeout(fn, ms); cleanup.push(function () { clearTimeout(t); }); };
  var go = function (s) { if (location.hash === '#/' + s) show(s); else location.hash = '#/' + s; };

  // Demo content, from the seed.
  var Q = window.SG_CARDS || [];
  var LEVELS = ['Light', 'Closer', 'Personal', 'Intimate', 'Deep'];
  var CHOICES = [
    { p: 'First date', a: 'Candlelit dinner', b: 'Midnight walk' }, { p: 'A kiss', a: 'Slow', b: 'Sudden' },
    { p: 'A night in', a: 'Film and a blanket', b: 'Music and dancing' }, { task: 'Tell your partner three things you like about them today.' },
    { p: 'Touch', a: 'Neck', b: 'Back' }, { p: 'A trip for two', a: 'Mountain cabin', b: 'City hotel' },
    { p: 'Morning', a: 'Breakfast in bed', b: 'One more hour under the covers' }, { task: "Look into each other's eyes for 30 seconds without speaking." },
    { p: 'Flirting', a: 'With words', b: 'With a look' }, { p: 'End of the night', a: 'A bath for two', b: 'A massage' }];
  var DARES = ['Whisper something you have never told your partner into their ear.', 'Dance for one song as if nobody were watching.',
    'Give your partner a two-minute shoulder massage.', 'Describe in three words what you are feeling right now.',
    'Kiss your partner wherever they choose.', 'Blindfold your partner and let them guess what is in your hand.'];
  var DRAWS = ['Write your partner a short love note and read it aloud.', 'Make a drink together that neither of you has tried.',
    'Play a song that reminds you of your first meeting.', 'Each of you names one wish for next week.',
    'Turn off the lights and talk only in whispers for five minutes.', 'Swap roles: tonight the one who never plans the evening, plans it.'];
  var GUESS = [{ q: 'What would I choose: mountains or sea?', a: 'Mountains', b: 'Sea' }, { q: 'Am I more of a morning or a night person?', a: 'Morning', b: 'Night' },
    { q: 'Do I prefer surprises or plans?', a: 'Surprises', b: 'Plans' }];
  var STEPS = ['Pick new names and one sentence that describes you.', 'The one who walks in has to start the conversation.',
    'Ask each other three questions as if meeting for the first time.', 'When the timer rings, reveal your secret.'];
  var G = { qi: 3, ci: 1, turn: 1, p1: null, p2: null, open: false, di: 2, dturn: 2, ri: 4, left: 3, gi: 2, s1: 2, s2: 1, min: 20, step: 2, bokeh: null, gk: 0, gl: 2, duo: null };

  // ---- Lights per screen (design units, 390 wide; yf = share of the screen height) -------------------
  var bokeh = function () {
    var spots = [[100, 160, 100], [290, 262, 145], [240, 104, 46], [78, 372, 75], [343, 430, 30]];
    return spots.map(function (s, k) {
      var rx = G.bokeh ? 40 + Math.random() * 310 : s[0], ry = G.bokeh ? 90 + Math.random() * 360 : s[1];
      return { id: 'b' + k, t: 'glow', x: rx, yf: H(ry), r: G.bokeh ? 26 + Math.random() * 130 : s[2], world: 'games', int: k % 2 ? .6 : 1, drift: 12 };
    });
  };
  var SCENES = {
    'age-gate': function () { return { world: 'games', lights: [{ id: 'sky', t: 'glow', x: 195, yf: H(268), r: 330, world: 'games' }, { id: 'limb', t: 'disc', x: 195, yf: H(252), r: 350, top: 1, world: 'games' }] }; },
    'home': function () { return { world: 'games', lights: [{ id: 'sky', t: 'glow', x: 195, y: 206, r: 272, world: 'games' }, { id: 'limb', t: 'disc', x: 195, y: 186, r: 330, top: 1, world: 'games' }] }; },
    'world': function () { return { world: 'games', lights: [{ id: 'sky', t: 'glow', x: 430, y: 170, r: 290, world: 'games' }] }; },
    'pack': function () { return { world: 'questions', depth: 3, lights: [{ id: 'sky', t: 'glow', x: 250, y: 196, r: 240, world: 'questions', depth: 3 }] }; },
    'play-questions': function () {
      var lv = Q[G.qi][0];
      return { world: 'questions', depth: lv, lights: [{ id: 'sky', t: 'glow', x: 257, y: [150, 260, 370, 480, 590][lv - 1], r: [235, 215, 195, 175, 155][lv - 1], world: 'questions', depth: lv, drift: 10 }] };
    },
    'play-choice': function (pick) {
      return { world: 'games', lights: [
        { id: 'c1', t: 'cone', x: 195, yf: H(372), len: 316, ang: .5, dir: PI, world: 'games', int: pick === 1 ? .12 : pick === 0 ? 1.5 : 1 },
        { id: 'c2', t: 'cone', x: 195, yf: H(528), len: 316, ang: .5, dir: 0, world: 'games', int: pick === 0 ? .12 : pick === 1 ? 1.5 : 1 }] };
    },
    'play-pass': function () { return { world: 'games', dim: 0, lights: [{ id: 'ember', t: 'glow', x: 195, yf: .3, r: 104, world: 'games', int: .5, drift: 0, warp: .4, breath: .12 }] }; },
    'play-reveal': function (mode) {
      // The two lights sit behind the two cards: apart while they are face down, level when the button is held,
      // one light when the choices match.
      var same = G.p1 === G.p2, d = G.duo || { x1: 118, x2: 272, y: 430 }, a, b;
      if (mode === 'near') { a = [d.x1, d.y, 135]; b = [d.x2, d.y, 135]; }
      else if (mode === 'open') { a = same ? [178, d.y, 200] : [d.x1 - 34, d.y, 130]; b = same ? [212, d.y, 200] : [d.x2 + 34, d.y, 130]; }
      else { a = [d.x1, d.y - 150, 120]; b = [d.x2, d.y + 150, 120]; }
      return { world: 'games', lights: [
        { id: 'g1', t: 'glow', x: a[0], y: a[1], r: a[2], world: 'games', from: { y: 40 } },
        { id: 'g2', t: 'glow', x: b[0], y: b[1], r: b[2], world: 'games', from: { y: 720 } }] };
    },
    'play-surprise-card': function () { return { world: 'games', flood: 'games', lights: [] }; },
    'play-guess': function (open) {
      return { world: 'games', lights: [{ id: 'sky', t: 'glow', x: 195, yf: H(262), r: open ? 250 : 215, world: 'games' },
        { id: 'moon', t: 'disc', x: open ? 470 : 195, yf: H(268), r: 118, world: 'games', int: open ? 0 : 1 }] };
    },
    'play-challenge': function () { return { world: 'games', lights: [{ id: 'beam', t: 'cone', x: G.dturn === 2 ? 215 : 175, yf: H(-14), len: 680, ang: .25, dir: G.dturn === 2 ? -.07 : .07, prof: 1, world: 'games' }] }; },
    'play-draw': function () { return { world: 'games', lights: bokeh() }; },
    'room': function () {
      return { world: 'room', lights: [{ id: 'sky', t: 'glow', x: 289, y: 190, r: 260, world: 'room', int: .45 },
        { id: 'door', t: 'door', x: 250, y: 78, w: 78, h: 204, world: 'room' }, { id: 'spill', t: 'glow', x: 289, y: 322, rx: 135, ry: 46, world: 'room', int: .7, drift: 0 }] };
    },
    'room-play': function (frac) {
      var w = Math.max(2, 118 * (frac == null ? 1 : frac));
      return { world: 'room', lights: [{ id: 'door', t: 'door', x: 236, y: 96, w: w, h: 300, world: 'room' },
        { id: 'spill', t: 'glow', x: 236 + w / 2 + 14, y: 442, rx: 60 + w, ry: 50, world: 'room', int: .25 + .5 * (w / 118), drift: 0 }] };
    },
    'store': function () { return { world: 'games', lights: [{ id: 'sky', t: 'glow', x: 429, y: 120, r: 230, world: 'games', int: .55 }] }; },
    'checkout': function () { return { world: 'questions', depth: 3, lights: [{ id: 'sky', t: 'glow', x: 250, yf: H(196), r: 235, world: 'questions', depth: 3, int: .4 }] }; },
    'sign-in': function () { return { world: 'games', lights: [{ id: 'sky', t: 'glow', x: 421, yf: H(190), r: 280, world: 'games' }] }; },
    'install': function () { return { world: 'games', lights: [{ id: 'sky', t: 'glow', x: 78, y: 130, r: 210, world: 'games', int: .5 }] }; },
    'article': function () { return { world: 'games', lights: [] }; },
    'cards': function () {
      var k = KINDS[G.gk].k, w = KINDS[G.gk].w, d = G.gl, L;
      if (k === 'glow') L = [{ id: 'sky', t: 'glow', x: 257, yf: H([150, 230, 310, 390, 470][d - 1]), r: [235, 220, 205, 190, 175][d - 1], world: w, depth: d, drift: 10 }];
      else if (k === 'pair') L = [{ id: 'c1', t: 'cone', x: 195, yf: H(400), len: 330, ang: .5, dir: PI, world: w, depth: d }, { id: 'c2', t: 'cone', x: 195, yf: H(470), len: 330, ang: .5, dir: 0, world: w, depth: d }];
      else if (k === 'eclipse') L = [{ id: 'sky', t: 'glow', x: 195, yf: H(404), r: 270, world: w, depth: d }, { id: 'moon', t: 'disc', x: 195, yf: H(404), r: 178, world: w, depth: d }];
      else if (k === 'beam') L = [{ id: 'beam', t: 'cone', x: 205, yf: H(-14), len: 700, ang: .27, dir: -.05, prof: 1, world: w, depth: d }];
      else if (k === 'bokeh') L = bokeh();
      else L = [{ id: 'sky', t: 'glow', x: 240, yf: H(330), r: 260, world: w, depth: d, int: .45 }, { id: 'door', t: 'door', x: 92, yf: H(196), w: 94, h: 330, world: w, depth: d },
        { id: 'spill', t: 'glow', x: 139, yf: H(566), rx: 150, ry: 46, world: w, depth: d, int: .6, drift: 0 }];
      return { world: w, depth: d, lights: L };
    },
    'quiet': function () { return { world: 'games', lights: [{ id: 'sky', t: 'glow', x: 410, y: 30, r: 230, world: 'games', int: .34 }] }; }
  };
  SCENES['sign-in-code'] = SCENES['sign-in'];
  var scene = function (s, arg) { return (SCENES[s] || SCENES.quiet)(arg); };
  var light = function (arg, ms) {
    var sc = scene(slug, arg);
    L.set(sc, ms);
    if (sc.flood && !flooded) { flooded = true; L.flood(sc.flood, 195, .62); }
    if (!sc.flood && flooded) { flooded = false; L.flood(null); }
  };
  var place = function () {
    if (!root) return;
    var a = app.getBoundingClientRect();
    L.place(a, root.getBoundingClientRect().top - a.top);
  };

  // ---- Small helpers ---------------------------------------------------------------------------------
  var swap = function (el, text) {
    if (!el || el.textContent === String(text)) return;
    el.classList.remove('swap'); void el.offsetWidth;
    el.textContent = text; el.classList.add('swap');
  };
  // Press and hold. The wait is the point: let go early and nothing happens.
  var hold = function (btn, ms, onStart, onCancel, onDone) {
    var timer = null, done = false;
    var start = function (e) { if (done || timer) return; if (e.cancelable) e.preventDefault(); btn.classList.add('is-holding'); onStart(); buzz(8); timer = setTimeout(function () { done = true; timer = null; btn.classList.remove('is-holding', 'hold'); buzz([18, 50, 28]); onDone(); }, ms); };
    var stop = function () { if (!timer) return; clearTimeout(timer); timer = null; btn.classList.remove('is-holding'); onCancel(); };
    btn.addEventListener('pointerdown', start); btn.addEventListener('pointerup', stop); btn.addEventListener('pointerleave', stop); btn.addEventListener('pointercancel', stop);
    btn.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !done) { done = true; btn.classList.remove('hold'); onDone(); } });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    cleanup.push(function () { clearTimeout(timer); });
  };
  var CHECK = '<i class="ico ico--sm ico-check"></i>';

  // ---- Cards -------------------------------------------------------------------------------------------
  var C = window.Cards;
  var KINDS = [
    { k: 'glow', w: 'questions', name: 'Questions', say: Q.map(function (q) { return q[1]; }) },
    { k: 'pair', w: 'games', name: 'This or that', say: CHOICES.filter(function (c) { return c.p; }).map(function (c) { return c.p + ': ' + c.a.toLowerCase() + ' or ' + c.b.toLowerCase() + '?'; }) },
    { k: 'eclipse', w: 'games', name: 'Guess', say: GUESS.map(function (g) { return g.q; }) },
    { k: 'beam', w: 'games', name: 'Challenge', say: DARES },
    { k: 'bokeh', w: 'games', name: 'Surprise', say: DRAWS },
    { k: 'door', w: 'room', name: 'Game Room', say: STEPS }];
  var gone = function (el) { if (el) el.style.display = 'none'; };
  // Clears a play screen's stage for a deck: the words now live on the cards. Returns the deck's place.
  var table = function (hint) {
    var st = $('.stage');
    st.className = 'stage stage--deck'; st.removeAttribute('style');
    st.innerHTML = '<div aria-live="polite"></div><p class="cap deck__hint"></p>';
    st.lastChild.textContent = hint || '';
    gone($('.rail')); gone($('.shade'));
    return st.firstChild;
  };
  var deckOf = function (host, o) { var d = new C.Deck(host, o); cleanup.push(function () { d.destroy(); }); return d; };
  var live = function (host) { cleanup.push(C.tilt(host)); };
  // One card standing on its own above the text (the locked answer, the hidden pick).
  var solo = function (o, cw, top) {
    var box = doc.createElement('div'), card = C.make(o);
    box.className = 'solo'; box.style.setProperty('--cw', cw); if (top) box.style.setProperty('--top', top);
    card.classList.add('is-top'); box.appendChild(card);
    root.insertBefore(box, $('.top')); live(box);
    return card;
  };

  // ---- What each screen does ---------------------------------------------------------------------------
  var BEH = {
    'age-gate': function () {
      var yes = $('.btn--lit');
      yes.classList.remove('btn--focus');
      yes.addEventListener('click', function () { buzz(15); L.set({ world: 'games', lights: [{ id: 'sky', t: 'glow', x: 195, yf: H(200), r: 520, world: 'games', int: 1.3 }, { id: 'limb', t: 'disc', x: 195, yf: H(330), r: 350, top: 1, world: 'games' }] }, 700); later(function () { go('home'); }, 520); });
      $$('.langs button').forEach(function (b) { b.addEventListener('click', function () { $$('.langs button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); }); });
    },
    'home': function () { var first = $('.pane'); if (first) first.setAttribute('href', '#/pack'); },
    'world': function () {
      var tabs = $$('.utabs button'), tiles = $$('.tile');
      tabs.forEach(function (b, k) { b.addEventListener('click', function () {
        tabs.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        tiles.forEach(function (t, j) { t.hidden = k !== 0 && j !== k - 1; t.classList.remove('swap'); void t.offsetWidth; t.classList.add('swap'); });
      }); });
    },
    'pack': function () {
      fav();
      // The deck, fanned out in the light: the pack starts at level 2 and ends at level 5.
      var fan = doc.createElement('a'), cards = [2, 3, 3, 4, 5].map(function (d) { var c = C.make({ back: true, kind: 'glow', world: 'questions', depth: d }); c.classList.add('is-top'); fan.appendChild(c); return c; });
      fan.className = 'fan'; fan.href = '#/play-questions'; fan.setAttribute('aria-label', 'Try two cards for free');
      root.insertBefore(fan, $('.top')); live(fan);
      later(function () { cards.forEach(function (c, i) { c.style.transitionDelay = i * 70 + 'ms'; C.set(c, { rz: (i - 2) * 13 + 'deg' }); }); }, 260);
    },
    'room': function () {
      fav();
      $$('.box').forEach(function (box) { box.parentElement.addEventListener('click', function () { var on = box.classList.toggle('on'); box.innerHTML = on ? CHECK : ''; box.setAttribute('aria-checked', on ? 'true' : 'false'); buzz(8); }); });
      var num = $('.fig'), cta = $('a.btn--lit'), btns = $$('.ic--ring');
      var put = function () { swap(num, G.min); cta.textContent = 'Start: ' + G.min + ' minutes'; btns[0].disabled = G.min <= 10; btns[1].disabled = G.min >= 30; btns[0].style.opacity = G.min <= 10 ? .35 : 1; btns[1].style.opacity = G.min >= 30 ? .35 : 1; };
      btns[0].addEventListener('click', function () { G.min = Math.max(10, G.min - 5); put(); });
      btns[1].addEventListener('click', function () { G.min = Math.min(30, G.min + 5); put(); });
      put(); G.step = 0;
    },
    'room-play': function () {
      var total = G.min * 60, leftS = total, paused = false, fig = $('.fig'), bar = $('.bar i'), subs = $$('.sub'), cap = $('.stage .cap'), text = $('.stage h1'), next = $('.dock .btn--lit'), back = $('.dock .ic--ring'), pause = $('.top .ic:last-child');
      var note = doc.createElement('span'); note.className = 'demo-note'; note.textContent = 'Demo: the clock runs 20 times faster'; subs[0].parentElement.appendChild(note);
      var ghost = $('.ghost'), k = app.clientWidth / 390;
      if (ghost) { ghost.style.left = 236 * k + 'px'; ghost.style.top = 96 * k + 'px'; ghost.style.width = 118 * k + 'px'; ghost.style.height = 300 * k + 'px'; }
      var fmt = function (s) { var m = Math.floor(s / 60), r = s % 60; return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r; };
      var put = function (ms) {
        fig.textContent = fmt(leftS); subs[0].textContent = 'left of ' + G.min + ' minutes'; bar.style.width = (leftS / total * 100) + '%';
        if (ghost) ghost.style.opacity = leftS ? 1 : .4;
        light(leftS / total, ms);
      };
      var step = function () { swap(cap, 'Step ' + (G.step + 1) + ' of ' + STEPS.length); swap(text, STEPS[G.step]); $('.top__mid small').textContent = 'Step ' + (G.step + 1) + ' of ' + STEPS.length; next.textContent = G.step === STEPS.length - 1 ? 'Finish' : 'Next step'; back.style.opacity = G.step ? 1 : .35; };
      var iv = setInterval(function () {
        if (paused || !leftS) return;
        leftS = Math.max(0, leftS - 20); put(1000);
        if (!leftS) { buzz([60, 80, 60]); G.step = STEPS.length - 1; step(); }
      }, 1000);
      cleanup.push(function () { clearInterval(iv); });
      pause.addEventListener('click', function () { paused = !paused; pause.style.opacity = paused ? .45 : 1; pause.setAttribute('aria-label', paused ? 'Resume the timer' : 'Pause the timer'); });
      next.addEventListener('click', function () { if (G.step === STEPS.length - 1) return go('home'); G.step++; step(); });
      back.addEventListener('click', function () { if (G.step) { G.step--; step(); } });
      step(); put(1200);
    },
    'play-questions': function () {
      var host = table('Swipe the card, or use the buttons'), last = Q.length - 1;
      var face = function (i) { var lv = Q[i][0]; return { depth: lv, n: i + 1, cap: 'Level ' + lv + ' of 5: ' + LEVELS[lv - 1], say: Q[i][1] }; };
      var deck = deckOf(host, { world: 'questions', kind: 'glow', onSwipe: function (d) { return move(d < 0 ? 1 : -1, d); } });
      var ui = function () {
        $('[data-h="counter"]').textContent = (G.qi + 1) + ' of ' + Q.length;
        $('[data-h="nextLabel"]').textContent = G.qi === last ? 'Finish' : 'Next card';
        root.dataset.depth = Q[G.qi][0];
        $('.pline i').style.width = Math.round((G.qi + 1) / Q.length * 100) + '%';
        var b = $('[data-act="back"]'); b.disabled = G.qi === 0; b.style.opacity = G.qi === 0 ? .4 : 1;
      };
      function move(d, dir) {
        if (d < 0 && G.qi === 0) return false;
        if (d > 0 && G.qi === last) { deck.toss(dir || -1); G.qi = 0; later(function () { go('pack'); }, 380); return; }
        var was = Q[G.qi][0];
        if (d > 0) {
          deck.toss(dir || -1); G.qi++;
          var c = deck.deal(face(G.qi), { left: last - G.qi });
          if (Q[G.qi][0] > was) { C.heat(c); buzz([10, 40, 22]); } else buzz(6);   // a level deeper: the card flares
        } else { deck.tuck(); G.qi--; deck.deal(face(G.qi), { from: 'left', left: last - G.qi }); buzz(6); }
        ui(); light(null, 1100);
      }
      $('[data-act="next"]').addEventListener('click', function () { move(1); });
      $('[data-act="back"]').addEventListener('click', function () { move(-1); });
      fav(); ui();
      deck.restack(Math.min(3, last - G.qi + 1));
      later(function () { deck.deal(face(G.qi), { left: last - G.qi }); }, 320);
    },
    'play-choice': function () {
      var c = CHOICES[G.ci], halves = $$('.half'), cards = [], busy = false;
      $('.top__mid small').textContent = (G.ci + 1) + ' of ' + CHOICES.length;
      $('h1').textContent = c.p;
      $('.sub').textContent = 'Player ' + G.turn + ' chooses. Player ' + (3 - G.turn) + ', look away.';
      halves.forEach(function (h, k) {
        var card = C.make({ wide: true, kind: 'pair', world: 'games', cap: k ? 'That' : 'This', say: k ? c.b : c.a });
        card.classList.add('is-top'); C.set(card, { rz: (k ? 2.4 : -2.4) + 'deg' });
        h.textContent = ''; h.classList.add('half--card'); h.setAttribute('aria-label', (k ? 'That: ' : 'This: ') + (k ? c.b : c.a));
        h.appendChild(card); cards.push(card);
      });
      var size = function () { var h = halves[0]; root.style.setProperty('--cw', Math.max(150, Math.min(300, h.clientWidth - 56, (h.clientHeight - 26) * 1.6)).toFixed(1) + 'px'); };
      size(); window.addEventListener('resize', size); cleanup.push(function () { window.removeEventListener('resize', size); });
      live(root);
      halves.forEach(function (h, k) { h.addEventListener('click', function () {
        if (busy) return; busy = true;
        G['p' + G.turn] = k; h.classList.add('is-picked'); h.setAttribute('aria-pressed', 'true'); halves[1 - k].classList.add('is-out'); buzz(14);
        light(k, 420);
        later(function () { C.set(cards[k], { flip: '180deg' }); }, 460);   // the pick turns face down before the phone changes hands
        later(function () { go(G.turn === 1 ? 'play-pass' : 'play-reveal'); }, 980);
      }); });
    },
    'play-pass': function () {
      $('.top__mid small').textContent = (G.ci + 1) + ' of ' + CHOICES.length;
      C.set(solo({ back: true, kind: 'pair', world: 'games' }, 'min(104px, 15vh)', '30%'), { dim: .3 });   // the pick, face down in the dark
      $('.dock .btn').addEventListener('click', function () { G.turn = 2; go('play-choice'); });
    },
    'play-reveal': function () {
      var c = CHOICES[G.ci], picks = $$('.stage .say'), btn = $('.dock .btn'), h1 = $('.stage h1'), lede = $('.stage .lede'), cards = [];
      if (G.p1 == null) { G.p1 = 0; G.p2 = 0; }
      var same = G.p1 === G.p2, grid = picks[0].parentElement.parentElement, duo = doc.createElement('div');
      $('.top__mid small').textContent = (G.ci + 1) + ' of ' + CHOICES.length;
      $('.stage > .cap').textContent = c.p;
      duo.className = 'duo';
      [G.p1, G.p2].forEach(function (p, k) {
        var col = doc.createElement('div'), lab = doc.createElement('span'), card = C.make({ sm: true, kind: 'pair', world: 'games', say: p ? c.b : c.a });
        lab.className = 'cap'; lab.textContent = 'Player ' + (k + 1);
        card.classList.add('is-top'); C.set(card, { flip: '180deg', rz: (k ? 4 : -4) + 'deg' });
        col.appendChild(lab); col.appendChild(card); duo.appendChild(col); cards.push(card);
      });
      grid.parentElement.replaceChild(duo, grid); live(duo);
      // where the two cards are, in design units, so the lights can sit behind them
      var k0 = app.clientWidth / 390, r0 = root.getBoundingClientRect(), mid = function (el) { var r = el.getBoundingClientRect(); return [(r.left + r.width / 2 - r0.left) / k0, (r.top + r.height / 2 - r0.top) / k0]; };
      var m1 = mid(cards[0]), m2 = mid(cards[1]); G.duo = { x1: m1[0], x2: m2[0], y: m1[1] };
      h1.textContent = 'Both chosen'; lede.textContent = 'Hold the button to turn both cards.';
      btn.innerHTML = '<span>Hold to reveal</span>'; btn.classList.add('hold');
      var open = function () {
        duo.classList.remove('is-near');
        cards.forEach(function (card, k) { later(function () { C.set(card, { flip: '0deg' }); C.hop(card, 60); buzz(10); }, k * 180); });
        later(function () {
          var cw = cards[0].offsetWidth;
          cards.forEach(function (card, k) { C.set(card, same ? { x: (k ? -1 : 1) * cw * .2 + 'px', rz: (k ? 7 : -7) + 'deg' } : { x: (k ? 1 : -1) * cw * .06 + 'px', rz: (k ? 2 : -2) + 'deg' }); });
          if (same) duo.classList.add('is-same');
          swap(h1, same ? 'Same choice' : 'Different choices');
          lede.textContent = same ? 'Tell each other why, then go on.' : 'Talk it through, then go on.'; lede.classList.remove('swap'); void lede.offsetWidth; lede.classList.add('swap');
        }, 640);
        btn.innerHTML = '<span>Next card</span>'; light('open', 900);
        later(function () { btn.addEventListener('click', nextCard); }, 700);
      };
      hold(btn, 900, function () { duo.classList.add('is-near'); light('near', 900); }, function () { duo.classList.remove('is-near'); light(null, 500); }, open);
    },
    'play-surprise-card': function () {
      var c = CHOICES[G.ci];
      if (!c.task) { G.ci = 3; c = CHOICES[3]; }
      $('.top__mid small').textContent = (G.ci + 1) + ' of ' + CHOICES.length;
      var host = table('Surprise cards turn up between the choices. Skipping is always fine.'), out = false;
      var deck = deckOf(host, { world: 'games', kind: 'bokeh', lit: true, onSwipe: function (d) { leave(d); } });
      var leave = function (dir) { if (out) return; out = true; deck.toss(dir || 0); later(nextCard, 360); };
      $$('.dock .btn').forEach(function (b) { b.addEventListener('click', function () { leave(0); }); });
      later(function () { deck.deal({ cap: 'Surprise card. Player 1 does it.', say: c.task }, { left: 0 }); }, 300);
      buzz([30, 60, 30]);
    },
    'play-guess': function () {
      var c = GUESS[G.gi % GUESS.length], truth = Math.random() < .5 ? 0 : 1, opts = $$('.stage .btn'), lock = $('p.cap[style*="absolute"]') || $$('.cap')[0], nums = $$('b.num'), busy = false;
      $('.stage h1').textContent = c.q; opts[0].textContent = c.a; opts[1].textContent = c.b;
      nums[0].textContent = G.s1; nums[1].textContent = G.s2;
      // The answer is a card lying face down in front of the eclipse. A guess turns it over.
      var cw = 'min(150px, 20vh)', card = solo({ sm: true, kind: 'eclipse', world: 'games', cap: 'Player 2 answered', say: truth ? c.b : c.a }, cw);
      C.set(card, { flip: '180deg' });
      lock.style.top = 'calc(31.75% + ' + cw + ' * .7 + 12px)'; lock.style.flexDirection = 'row'; lock.style.justifyContent = 'center';
      opts.forEach(function (o, k) { o.addEventListener('click', function () {
        if (busy) return; busy = true;
        var right = k === truth; if (right) G.s1++;
        light(true, 900); buzz(right ? [20, 40, 40] : 30);
        C.set(card, { flip: '0deg' }); C.hop(card, 70);
        lock.innerHTML = '<span class="swap" style="color: var(--bone)">' + (right ? 'Right. A point for Player 1.' : 'Not this time.') + '</span>';
        swap(nums[0], G.s1); o.classList.add('btn--lit'); opts[1 - k].style.opacity = .35;
        later(function () { G.gi++; show('play-guess'); }, 2600);
      }); });
    },
    'play-challenge': function () {
      var host = table('Not tonight? Skip it. No score, no penalty.'), small = $('.top__mid small'), btns = $$('.dock .btn'), busy = false;
      var face = function () { return { n: G.di + 1, cap: 'Player ' + G.dturn + "'s turn", say: DARES[G.di] }; };
      var deck = deckOf(host, { world: 'games', kind: 'beam', onSwipe: function (d) { return step(true, d); } });
      function step(skip, dir) {
        if (busy) return false; busy = true; later(function () { busy = false; }, 560);
        if (dir) deck.toss(dir); else if (skip) deck.tuck(true); else deck.toss(0);   // done: the card rises into the light
        G.di = (G.di + 1) % DARES.length; G.dturn = 3 - G.dturn; buzz(skip ? 8 : [12, 40, 20]);
        small.textContent = (G.di + 1) + ' of ' + DARES.length;
        later(function () { deck.deal(face(), { left: 3 }); light(null, 900); }, skip ? 140 : 280);
      }
      btns[0].addEventListener('click', function () { step(true); });
      btns[1].addEventListener('click', function () { step(false); });
      small.textContent = (G.di + 1) + ' of ' + DARES.length;
      deck.restack(3);
      later(function () { deck.deal(face(), { left: 3 }); }, 320);
    },
    'play-draw': function () {
      var host = table("Every draw is random. Skip any card you don't want."), small = $('.top__mid small'), btns = $$('.dock .btn'), busy = true;
      var face = function () { return { cap: 'Your card', say: DRAWS[G.ri] }; };
      var deck = deckOf(host, { world: 'games', kind: 'bokeh', onSwipe: function (d) { return draw(false, d); }, onTap: function () { deck.flip(); buzz(8); } });
      var mix = function () { var ms = deck.shuffle(); later(function () { deck.deal(face(), { left: 3 }); busy = false; }, Math.max(120, ms - 200)); };
      function draw(skip, dir) {
        if (busy) return false; busy = true;
        var n = G.ri; while (n === G.ri) n = Math.floor(Math.random() * DRAWS.length);
        G.ri = n; G.left = G.left > 1 ? G.left - 1 : DRAWS.length - 1; G.bokeh = true; buzz([10, 30, 10]);
        if (skip) deck.tuck(true); else deck.toss(dir || (Math.random() < .5 ? -1 : 1));
        small.textContent = G.left + ' cards left'; light(null, 1100);
        later(mix, 200);
      }
      btns[0].addEventListener('click', function () { draw(true); });
      btns[1].addEventListener('click', function () { draw(false); });
      small.textContent = G.left + ' cards left';
      deck.restack(3);
      later(mix, 340);
    },
    // Every deck and every level in one place: what the card faces and backs look like, and how they move.
    'cards': function () {
      var n = 0, cur = null, seq = 0;
      root.dataset.world = KINDS[G.gk].w;
      root.innerHTML = '<header class="top top--sub"><a class="ic" href="#/home" aria-label="Back to home"><i class="ico ico-back"></i></a><span class="top__mid">The cards<small>Six decks, five levels</small></span><span style="width: 44px; flex: none"></span></header>' +
        '<div class="kinds" role="tablist" aria-label="Deck">' + KINDS.map(function (x, i) { return '<button type="button" role="tab" aria-selected="' + (i === G.gk) + '">' + x.name + '</button>'; }).join('') + '</div>' +
        '<main class="stage stage--deck"><div aria-live="polite"></div><p class="cap deck__hint">Drag the card away. Tap it to turn it over.</p></main>' +
        '<footer class="dock dock--col"><div class="lvls" role="group" aria-label="Level"><span class="sub">Level</span>' + [1, 2, 3, 4, 5].map(function (v) { return '<button type="button" aria-pressed="' + (v === G.gl) + '" aria-label="Level ' + v + ' of 5">' + v + '</button>'; }).join('') + '</div>' +
        '<div style="display: flex; gap: 12px"><button class="btn btn--line" type="button" style="flex: 1">Shuffle</button><button class="btn btn--lit" type="button" style="flex: 1">Next card</button></div></footer>';
      var deck = deckOf($('.stage > div'), { world: KINDS[G.gk].w, kind: KINDS[G.gk].k, depth: G.gl, onSwipe: function (d) { next(d); }, onTap: function () { deck.flip(); buzz(8); } });
      var face = function () { var say = KINDS[G.gk].say; cur = { depth: G.gl, n: n % say.length + 1, cap: 'Level ' + G.gl + ' of 5: ' + LEVELS[G.gl - 1], say: say[n % say.length] }; n++; return cur; };
      var next = function (dir) { deck.toss(dir || -1); deck.deal(face(), { left: 3 }); buzz(6); };
      var tabs = $$('.kinds button'), lvls = $$('.lvls button'), acts = $$('.dock .btn');
      tabs.forEach(function (b, i) { b.addEventListener('click', function () {
        if (i === G.gk) return;
        var dir = i > G.gk ? -1 : 1; G.gk = i; n = 0;
        tabs.forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
        root.dataset.world = KINDS[i].w;
        deck.toss(dir); deck.dress({ world: KINDS[i].w, kind: KINDS[i].k, depth: G.gl });
        light(null, 1100); buzz(8);
        var turn = ++seq;
        later(function () { if (turn === seq) deck.deal(face(), { left: 3, faceDown: true }); }, 160);   // the back first, then the face
        later(function () { if (turn === seq) deck.flip(true); }, 900);
      }); });
      lvls.forEach(function (b, i) { b.addEventListener('click', function () {
        G.gl = i + 1;
        lvls.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        deck.dress({ depth: G.gl });
        if (deck.top && cur) { cur.depth = G.gl; cur.cap = 'Level ' + G.gl + ' of 5: ' + LEVELS[G.gl - 1]; C.fill(deck.top, deck.base(cur)); C.heat(deck.top); }
        light(null, 900); buzz(8);
      }); });
      acts[0].addEventListener('click', function () { deck.shuffle(); buzz([8, 30, 8, 30, 8]); });
      acts[1].addEventListener('click', function () { next(); });
      deck.restack(3);
      later(function () { deck.deal(face(), { left: 3 }); }, 320);
    },
    'store': function () {
      var tabs = $$('.utabs button'), worlds = [null, 'questions', 'games', 'room'];
      tabs.forEach(function (b, k) { b.addEventListener('click', function () {
        tabs.forEach(function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
        $$('.main > section[data-world], .main > .pane').forEach(function (s) { s.hidden = !!worlds[k] && s.dataset.world !== worlds[k]; s.classList.remove('swap'); void s.offsetWidth; s.classList.add('swap'); });
      }); });
    },
    'checkout': function () {
      var pay = $('.sheet .btn--lit'), close = $('.sheet .ic');
      close.addEventListener('click', function () { go('pack'); });
      $('.scrim').addEventListener('click', function () { go('pack'); });
      pay.addEventListener('click', function () { pay.innerHTML = '<span class="spinner"></span>Paying'; pay.disabled = true; buzz(12); later(function () { go('my-games'); }, 1100); });
      var box = $('.sheet .box'); box.parentElement.addEventListener('click', function () { var on = box.classList.toggle('on'); box.innerHTML = on ? CHECK : ''; pay.disabled = !on; pay.style.opacity = on ? 1 : .4; });
    },
    'account': function () {
      var radios = $$('.radio');
      radios.forEach(function (r) { r.parentElement.addEventListener('click', function () { radios.forEach(function (x) { x.classList.toggle('on', x === r); }); }); });
    },
    'sign-in': function () {
      var box = $('.box'), send = $('.btn--lit');
      box.parentElement.addEventListener('click', function (e) { if (e.target.closest('a')) return; var on = box.classList.toggle('on'); box.innerHTML = on ? CHECK : ''; });
      send.addEventListener('click', function () { go('sign-in-code'); });
    },
    'sign-in-code': function () {
      var cells = $$('.code > span'), btn = $('.btn--lit'), digits = ['8', '1', '7'];
      digits.forEach(function (d, k) { later(function () {
        var c = cells[3 + k]; c.textContent = d; c.className = 'pop';
        if (k < 2) { cells[4 + k].className = 'cur'; cells[4 + k].innerHTML = '<span class="caret" style="height: 34px"></span>'; }
        else { btn.disabled = false; btn.classList.add('hold'); }
      }, 900 + k * 320); });
      btn.addEventListener('click', function () { if (!btn.disabled) go('home'); });
      $$('.btn--plain')[1].addEventListener('click', function () { go('sign-in'); });
    }
  };
  function nextCard() {
    G.ci++; G.turn = 1; G.p1 = G.p2 = null;
    if (G.ci >= CHOICES.length) { G.ci = 0; return go('world'); }
    go(CHOICES[G.ci].task ? 'play-surprise-card' : 'play-choice');
  }
  function fav() {
    $$('.ic').forEach(function (b) { if (!b.querySelector('.ico-heart')) return; b.addEventListener('click', function () { var on = b.classList.toggle('fav-on'); b.setAttribute('aria-pressed', on ? 'true' : 'false'); buzz(10); }); });
  }

  // ---- Showing a screen ----------------------------------------------------------------------------------
  function wire(el) {
    $$('a[href="#"]', el).forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); }); });
    $$('[data-act^="show"]', el).forEach(function (btn) { btn.addEventListener('click', function () {
      var key = 'is' + btn.dataset.act.slice(4);
      $$('[data-if]', el).forEach(function (x) { x.hidden = x.dataset.if !== key; x.classList.remove('swap'); void x.offsetWidth; x.classList.add('swap'); });
      $$('[role="tab"]', btn.parentElement).forEach(function (b) { b.setAttribute('aria-selected', b === btn ? 'true' : 'false'); });
    }); });
    var items = $$('.top, .pline, .main > *, .stage > *, .dock, .half, :scope > div[style*="relative"], :scope > p', el);
    items.slice(0, 16).forEach(function (n, k) { n.setAttribute('data-in', ''); n.style.setProperty('--i', k); });
  }
  function paint(s) {
    var def = SC[s];
    cleanup.forEach(function (fn) { fn(); }); cleanup = [];
    app.innerHTML = '';
    var el = doc.createElement('div');
    el.className = def.cls + ' enter';
    if (def.world) el.dataset.world = def.world;
    if (def.depth) el.dataset.depth = def.depth;
    el.innerHTML = def.html;
    app.appendChild(el); app.scrollTop = 0;
    root = el; slug = s;
    wire(el);
    if (BEH[s]) BEH[s]();
    place(); light(null, root.dataset.first ? 1 : 1100);
    doc.title = 'SASSYGAME design option Juno: ' + def.title;
    if (window.SG_BAR_SCREEN) window.SG_BAR_SCREEN(s);
  }
  function show(s) {
    if (!SC[s]) s = 'home';
    if (!root) return paint(s);
    root.classList.add('leave');
    var out = root;
    setTimeout(function () { if (root === out) paint(s); }, 170);
  }
  function route() { show(location.hash.replace(/^#\/?/, '') || 'home'); }

  // The device asks for less motion: say so, and let the reviewer play the motion anyway (or stop it again).
  (function () {
    var M = window.SG_MOTION, note = doc.getElementById('motion');
    if (!M || !M.asks || !note) return;
    note.firstChild.textContent = M.calm ? 'Animations are off: this device asks for less motion.' : 'Animations are playing.';
    note.lastChild.textContent = M.calm ? 'Play them' : 'Turn off';
    note.lastChild.addEventListener('click', function () { try { localStorage.setItem('sg-motion', M.calm ? 'play' : 'calm'); } catch (e) {} location.reload(); });
    note.hidden = false;
  })();

  window.addEventListener('hashchange', route);
  window.addEventListener('resize', function () { place(); if (slug) light(null, 1); });
  app.addEventListener('scroll', place, { passive: true });
  route();
})();
