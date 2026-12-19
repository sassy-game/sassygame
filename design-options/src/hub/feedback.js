// Comment button for the reviewers: say what you like or what should change, optionally pin it to a place on the
// screen, and it goes to the team's Telegram through /api/feedback. Neutral on purpose, like the review bar.
// The words are in Estonian: the reviewers are Estonian. Nothing a visitor types is ever put into the page as HTML.
(function () {
  var doc = document, win = window;
  if (win.self !== win.top || win.SG_FEEDBACK) return;   // not inside the overview's phones, and only once
  win.SG_FEEDBACK = true;

  var me = doc.currentScript || doc.querySelector('script[src$="feedback.js"]');
  // Inside the app the comment goes to the app's own route (options.js sets SG_FEEDBACK_API); on the stand-alone
  // site it goes to the function next to this script.
  var API = window.SG_FEEDBACK_API ? new URL(window.SG_FEEDBACK_API, location.href).href : new URL('api/feedback', me ? me.src : location.href).href;
  var NAME_KEY = 'sg-fb-name';
  var MOODS = [['like', 'Meeldib', 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z'],
               ['dislike', 'Ei meeldi', 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM9 9l6 6M15 9l-6 6'],
               ['change', 'Muuda', 'M4 20h4L19 9l-4-4L4 16z']];
  var PIN = 'M12 21s-6-5.3-6-11a6 6 0 0 1 12 0c0 5.7-6 11-6 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z';

  var css = '[data-sgfb],[data-sgfb] *{box-sizing:border-box}[data-sgfb][hidden],[data-sgfb] [hidden]{display:none!important}' +
    '.sgfb-pill,.sgfb-sheet,.sgfb-tip{font:500 15px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-font-smoothing:antialiased;letter-spacing:0}' +
    '.sgfb-pill{position:fixed;right:12px;bottom:96px;z-index:1001;display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:0 18px 0 14px;border:0;border-radius:999px;background:#fff;color:#000;font-weight:600;box-shadow:0 12px 30px -8px rgba(0,0,0,.6);cursor:pointer}' +
    // On a phone only the round speech bubble shows, so it hides less of the screen under it; the word stays for screen readers.
    '@media (max-width:699px){.sgfb-pill{justify-content:center;width:48px;height:48px;min-height:48px;padding:0}.sgfb-word{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}}' +
    '.sgfb svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}' +
    '.sgfb-sheet{position:fixed;left:0;right:0;bottom:0;z-index:1003;display:flex;flex-direction:column;gap:14px;max-height:92vh;max-height:92dvh;overflow-y:auto;padding:10px 20px calc(20px + env(safe-area-inset-bottom));border-radius:28px 28px 0 0;background:#1c1c1e;color:#fff;box-shadow:0 -20px 60px rgba(0,0,0,.5)}' +
    '@media (min-width:700px){.sgfb-sheet{left:auto;right:20px;bottom:20px;width:400px;padding-top:18px;border-radius:24px}.sgfb-grab{display:none}}' +
    '.sgfb-grab{width:38px;height:5px;margin:0 auto;border-radius:3px;background:rgba(255,255,255,.3)}' +
    '.sgfb-head{display:flex;align-items:center;justify-content:space-between;gap:12px}' +
    '.sgfb-head h2{margin:0;font-size:20px;font-weight:600;line-height:1.2}' +
    '.sgfb-x{display:grid;place-items:center;width:44px;height:44px;border:0;border-radius:50%;background:rgba(255,255,255,.1);color:#fff;cursor:pointer}' +
    '.sgfb-mood{display:flex;gap:8px}' +
    '.sgfb-mood button{flex:1;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:46px;padding:0 6px;border:1px solid rgba(255,255,255,.22);border-radius:999px;background:none;color:#fff;font:inherit;font-size:14px;cursor:pointer}' +
    '.sgfb-mood button[aria-pressed="true"]{border-color:#fff;background:#fff;color:#000}' +
    '.sgfb-mood svg{width:18px;height:18px}' +
    '.sgfb-mark{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;padding:0 14px;border:1px dashed rgba(255,255,255,.3);border-radius:14px;background:none;color:#fff;font:inherit;font-size:15px;cursor:pointer}' +
    '.sgfb-place{display:flex;align-items:center;gap:10px;min-height:52px;padding:4px 4px 4px 14px;border-radius:14px;background:rgba(255,77,94,.14);font-size:14px}' +
    '.sgfb-place span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.sgfb-place button{min-height:44px;padding:0 12px;border:0;border-radius:10px;background:none;color:#fff;font:inherit;font-size:14px;font-weight:600;cursor:pointer}' +
    '.sgfb-field{display:flex;flex-direction:column;gap:6px}' +
    '.sgfb-field label{font-size:13px;color:rgba(255,255,255,.6)}' +
    '.sgfb-in{width:100%;min-height:48px;padding:12px 14px;border:1px solid rgba(255,255,255,.16);border-radius:14px;background:#000;color:#fff;font:400 16px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;resize:none}' +
    '.sgfb-in:focus,.sgfb button:focus-visible{outline:2px solid #ff4d5e;outline-offset:2px}' +
    '.sgfb-hp{position:absolute!important;left:-9999px!important;width:1px!important;height:1px!important;opacity:0!important}' +
    '.sgfb-send{min-height:54px;border:0;border-radius:999px;background:#c8102e;color:#fff;font:inherit;font-size:16px;font-weight:600;cursor:pointer}' +
    '.sgfb-send[disabled]{opacity:.5;cursor:default}' +
    '.sgfb-msg{min-height:20px;margin:0;font-size:14px;color:rgba(255,255,255,.76)}' +
    '.sgfb-msg.is-bad{color:#ff8a95}' +
    '.sgfb-tip{position:fixed;left:12px;right:12px;top:12px;z-index:1004;display:flex;align-items:center;justify-content:space-between;gap:12px;width:max-content;max-width:calc(100vw - 24px);margin:0 auto;padding:8px 8px 8px 18px;border-radius:999px;background:#fff;color:#000;box-shadow:0 12px 30px -8px rgba(0,0,0,.6)}' +
    '.sgfb-tip button{min-height:40px;padding:0 14px;border:0;border-radius:999px;background:#000;color:#fff;font:inherit;font-weight:600;cursor:pointer}' +
    '.sgfb-box{position:absolute;z-index:1002;border:2px solid #ff4d5e;border-radius:12px;pointer-events:none;transition:all .12s ease-out}' +
    '.sgfb-box.is-dim{box-shadow:0 0 0 200vmax rgba(0,0,0,.45)}' +
    'html.sgfb-picking,html.sgfb-picking *{cursor:crosshair!important}' +
    // iPhone Safari sends a tap on plain text or a picture as a click only when the thing looks clickable
    '@media (pointer:coarse){html.sgfb-picking,html.sgfb-picking *{cursor:pointer!important}}' +
    '@media (prefers-reduced-motion:reduce){.sgfb-box{transition:none}}';

  var el = function (tag, attrs, text) {
    var n = doc.createElement(tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  };
  var icon = function (d) {
    var s = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    var p = doc.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d); s.appendChild(p);
    return s;
  };
  var clip = function (t, n) { t = (t || '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };

  var st = el('style', { 'data-sgfb': '' }); st.textContent = css; doc.head.appendChild(st);

  // ---- the button and the sheet ----
  var pill = el('button', { 'class': 'sgfb sgfb-pill', type: 'button', 'data-sgfb': '', 'aria-haspopup': 'dialog' });
  pill.appendChild(icon('M4 5h16v11H9l-5 4z')); pill.appendChild(el('span', { 'class': 'sgfb-word' }, 'Kommentaar'));
  pill.title = 'Jäta kommentaar';

  var sheet = el('form', { 'class': 'sgfb sgfb-sheet', role: 'dialog', 'aria-labelledby': 'sgfb-title', 'data-sgfb': '', novalidate: '' });
  sheet.hidden = true;
  sheet.appendChild(el('span', { 'class': 'sgfb-grab', 'aria-hidden': 'true' }));
  var head = el('div', { 'class': 'sgfb-head' });
  head.appendChild(el('h2', { id: 'sgfb-title' }, 'Jäta kommentaar'));
  var close = el('button', { 'class': 'sgfb-x', type: 'button', 'aria-label': 'Sulge' }); close.appendChild(icon('M6 6l12 12M18 6L6 18'));
  head.appendChild(close); sheet.appendChild(head);

  var mood = '', moodBox = el('div', { 'class': 'sgfb-mood', role: 'group', 'aria-label': 'Hinnang' });
  MOODS.forEach(function (m) {
    var b = el('button', { type: 'button', 'aria-pressed': 'false', 'data-mood': m[0] });
    b.appendChild(icon(m[2])); b.appendChild(doc.createTextNode(m[1]));
    b.addEventListener('click', function () {
      mood = mood === m[0] ? '' : m[0];
      Array.prototype.forEach.call(moodBox.children, function (x) { x.setAttribute('aria-pressed', x.dataset.mood === mood ? 'true' : 'false'); });
    });
    moodBox.appendChild(b);
  });
  sheet.appendChild(moodBox);

  var markBtn = el('button', { 'class': 'sgfb-mark', type: 'button' });
  markBtn.appendChild(icon(PIN)); markBtn.appendChild(doc.createTextNode('Märgi koht lehel'));
  var placeRow = el('div', { 'class': 'sgfb-place' }); placeRow.hidden = true;
  placeRow.appendChild(icon(PIN));
  var placeText = el('span'); placeRow.appendChild(placeText);
  var placeAgain = el('button', { type: 'button' }, 'Muuda'); placeRow.appendChild(placeAgain);
  var placeOff = el('button', { type: 'button', 'aria-label': 'Eemalda koht' }); placeOff.appendChild(icon('M6 6l12 12M18 6L6 18'));
  placeRow.appendChild(placeOff);
  sheet.appendChild(markBtn); sheet.appendChild(placeRow);

  var field = function (id, label, input) {
    var f = el('div', { 'class': 'sgfb-field' });
    f.appendChild(el('label', { 'for': id }, label)); f.appendChild(input); sheet.appendChild(f);
    return input;
  };
  var text = field('sgfb-text', 'Mida arvad?', el('textarea', { id: 'sgfb-text', 'class': 'sgfb-in', rows: '3', maxlength: '4000', placeholder: 'Võib lühidalt.' }));
  var who = field('sgfb-name', 'Sinu nimi', el('input', { id: 'sgfb-name', 'class': 'sgfb-in', type: 'text', maxlength: '60', autocomplete: 'given-name' }));
  // A field only robots fill in.
  var trap = el('input', { 'class': 'sgfb-hp', type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true' });
  sheet.appendChild(trap);
  var msg = el('p', { 'class': 'sgfb-msg', role: 'status', 'aria-live': 'polite' });
  var send = el('button', { 'class': 'sgfb-send', type: 'submit' }, 'Saada');
  sheet.appendChild(msg); sheet.appendChild(send);
  try { who.value = localStorage.getItem(NAME_KEY) || ''; } catch (e) {}

  // ---- marking a place on the page ----
  var place = null, box = null, tip = null, picking = false;
  var showBox = function (r, dim) {
    if (!box) { box = el('div', { 'class': 'sgfb-box', 'data-sgfb': '', 'aria-hidden': 'true' }); doc.body.appendChild(box); }
    box.className = 'sgfb-box' + (dim ? ' is-dim' : '');
    box.style.left = (r.left + win.scrollX - 4) + 'px'; box.style.top = (r.top + win.scrollY - 4) + 'px';
    box.style.width = (r.width + 8) + 'px'; box.style.height = (r.height + 8) + 'px';
    box.hidden = false;
  };
  var hideBox = function () { if (box) box.hidden = true; };
  var ours = function (t) { return !t || !t.closest || t.closest('[data-sgfb],[data-design-bar]'); };
  var target = function (t) {
    var big = win.innerWidth * win.innerHeight * 0.85;
    // A link or a button as a whole first (a card is a link), then the text or picture under the finger.
    var c = t.closest('a,button,[role="button"],input,select,textarea,label') ||
      t.closest('h1,h2,h3,h4,p,li,img,figure,[class*="card"],[class*="tile"],[class*="row"],[class*="chip"]');
    var r = (c || t).getBoundingClientRect();
    return c && r.width * r.height < big ? c : t;
  };
  var path = function (n) {
    var parts = [];
    while (n && n.nodeType === 1 && n !== doc.body && parts.length < 12) {
      if (n.id && /^[A-Za-z][\w-]*$/.test(n.id)) { parts.unshift('#' + n.id); break; }
      var tag = n.tagName.toLowerCase(), i = 1, s = n;
      while ((s = s.previousElementSibling)) if (s.tagName === n.tagName) i++;
      parts.unshift(tag + ':nth-of-type(' + i + ')');
      n = n.parentElement;
    }
    return (parts[0] && parts[0].charAt(0) === '#' ? '' : 'body>') + parts.join('>');
  };
  var describe = function (n) {
    var said = n.getAttribute('aria-label') || n.getAttribute('alt') || n.innerText || n.textContent || '';
    var label = clip(said, 60);
    if (!label) label = n.tagName === 'IMG' ? 'pilt' : n.tagName.toLowerCase();
    var r = n.getBoundingClientRect();
    return { label: label, snippet: clip(n.innerText || n.textContent || '', 140), sel: path(n),
             y: Math.round(r.top + win.scrollY), h: Math.round(r.height) };
  };
  var stopPicking = function () {
    picking = false;
    doc.documentElement.classList.remove('sgfb-picking');
    if (tip) { tip.remove(); tip = null; }
    doc.removeEventListener('mousemove', onMove, true);
    doc.removeEventListener('click', onPick, true);
    doc.removeEventListener('pointerdown', onDown, true);
    doc.removeEventListener('pointerup', onUp, true);
    doc.removeEventListener('keydown', onEsc, true);
  };
  var onMove = function (e) { if (!ours(e.target)) showBox(target(e.target).getBoundingClientRect(), true); };
  var onEsc = function (e) { if (e.key === 'Escape') { stopPicking(); hideBox(); open(); } };
  var pick = function (t) {
    var n = target(t);
    place = describe(n); place.node = n;
    stopPicking();
    showBox(n.getBoundingClientRect(), false);
    open();
  };
  var onPick = function (e) {
    if (ours(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    pick(e.target);
  };
  // A finger: pick on lifting it, so a tap counts even where the phone sends no click (iPhone Safari on plain text or
  // a picture). A finger that moved was scrolling, not pointing. The click that may still follow is swallowed, so a
  // tap on a link or a button only marks it and does not open it.
  var down = null;
  var onDown = function (e) { down = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY }; };
  // Only the click of that same tap: on the same spot, soon after (iPhone may send none, so a later tap elsewhere,
  // such as on the sheet that has just opened, is never eaten).
  var lift = null;
  var unswallow = function () { lift = null; doc.removeEventListener('click', swallow, true); };
  var swallow = function (e) {
    var l = lift; unswallow();
    if (l && Math.abs(e.clientX - l.x) <= 10 && Math.abs(e.clientY - l.y) <= 10) { e.preventDefault(); e.stopPropagation(); }
  };
  var onUp = function (e) {
    var d = down; down = null;
    if (!d || ours(e.target) || Math.abs(e.clientX - d.x) > 10 || Math.abs(e.clientY - d.y) > 10) return;
    e.preventDefault();
    lift = { x: e.clientX, y: e.clientY };
    doc.addEventListener('click', swallow, true);
    setTimeout(unswallow, 600);
    pick(e.target);
  };
  var startPicking = function () {
    sheet.hidden = true; picking = true;
    doc.documentElement.classList.add('sgfb-picking');
    tip = el('div', { 'class': 'sgfb sgfb-tip', 'data-sgfb': '', role: 'status' });
    tip.appendChild(el('span', null, 'Puuduta kohta, mida mõtled'));
    var cancel = el('button', { type: 'button' }, 'Tühista');
    cancel.addEventListener('click', function () { stopPicking(); if (place && place.node) showBox(place.node.getBoundingClientRect(), false); else hideBox(); open(); });
    tip.appendChild(cancel); doc.body.appendChild(tip);
    doc.addEventListener('mousemove', onMove, true);
    doc.addEventListener('click', onPick, true);
    doc.addEventListener('pointerdown', onDown, true);
    doc.addEventListener('pointerup', onUp, true);
    doc.addEventListener('keydown', onEsc, true);
  };
  markBtn.addEventListener('click', startPicking);
  placeAgain.addEventListener('click', startPicking);
  placeOff.addEventListener('click', function () { place = null; hideBox(); render(); markBtn.focus(); });

  // ---- open, close, send ----
  var render = function () {
    markBtn.hidden = !!place; placeRow.hidden = !place;
    placeText.textContent = place ? place.label : '';
  };
  var open = function () {
    render(); sheet.hidden = false; pill.hidden = true;
    setTimeout(function () { text.focus(); }, 30);
  };
  var shut = function () {
    sheet.hidden = true; pill.hidden = false; hideBox();
    if (picking) stopPicking();
    pill.focus();
  };
  pill.addEventListener('click', open);
  close.addEventListener('click', shut);
  sheet.addEventListener('keydown', function (e) { if (e.key === 'Escape') shut(); });

  var option = function () {
    var id = doc.body.dataset.option || '', all = win.SG_OPTIONS || [];
    var o = all.filter(function (x) { return x.id === id; })[0];
    var slug = doc.body.dataset.screen || '';
    var s = o && o.screens.filter(function (x) { return x.slug === slug; })[0];
    return { option: o ? { id: o.id, letter: o.letter, name: o.name } : { id: id || 'overview', letter: '', name: id ? id : 'Ülevaade' },
             screen: { slug: slug, title: s ? s.title : clip(doc.title.replace(/^SASSYGAME[^:]*:\s*/, ''), 80) } };
  };
  var showLink = function () {
    var u = new URL(location.href);
    u.searchParams.delete('sgfb');
    if (place) u.searchParams.set('sgfb', JSON.stringify({ s: place.sel, y: place.y }));
    return u.href;
  };
  var say = function (t, bad) { msg.textContent = t; msg.className = 'sgfb-msg' + (bad ? ' is-bad' : ''); };

  sheet.addEventListener('submit', function (e) {
    e.preventDefault();
    var words = text.value.trim();
    if (!words && !mood) { say('Kirjuta paar sõna või vali hinnang.', true); text.focus(); return; }
    var name = who.value.trim();
    try { localStorage.setItem(NAME_KEY, name); } catch (err) {}
    var o = option(), w = win.innerWidth;
    var data = { text: words, mood: mood, name: name, option: o.option, screen: o.screen, url: location.href, link: showLink(),
                 title: doc.title, device: w < 600 ? 'phone' : w < 1000 ? 'tablet' : 'desktop', width: w, website: trap.value,
                 place: place ? { label: place.label, snippet: place.snippet, sel: place.sel, y: place.y, h: place.h } : null };
    send.disabled = true; say('Saadan…');
    var ctl = win.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (ctl) ctl.abort(); }, 15000);
    fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { status: r.status, j: j }; }); })
      .then(function (res) {
        clearTimeout(timer); send.disabled = false;
        if (res.status === 200 && res.j.ok) {
          say('Aitäh! Kommentaar on saadetud.');
          text.value = ''; mood = ''; place = null; render();
          Array.prototype.forEach.call(moodBox.children, function (x) { x.setAttribute('aria-pressed', 'false'); });
          setTimeout(function () { say(''); shut(); }, 1600);
        } else if (res.j.error === 'not_configured') {
          say('Saatmine pole veel seadistatud. Kirjuta Dimile otse.', true);
        } else if (res.status === 429) {
          say('Liiga palju kommentaare korraga. Proovi mõne minuti pärast.', true);
        } else {
          say('Ei õnnestunud saata. Proovi uuesti.', true);
        }
      })
      .catch(function () { clearTimeout(timer); send.disabled = false; say('Ei õnnestunud saata. Kontrolli internetti ja proovi uuesti.', true); });
  });

  doc.body.appendChild(pill);
  doc.body.appendChild(sheet);

  // ---- a link from Telegram ("Näita kohta") opens the page with the place marked ----
  var q = new URLSearchParams(location.search).get('sgfb');
  if (q) {
    var want = null;
    try { want = JSON.parse(q); } catch (e) {}
    var tries = 0;
    var find = function () {
      var n = null;
      try { n = want && want.s ? doc.querySelector(want.s) : null; } catch (e) {}
      if (n) {
        n.scrollIntoView({ block: 'center' });
        setTimeout(function () { showBox(n.getBoundingClientRect(), false); setTimeout(hideBox, 6000); }, 300);
      } else if (++tries < 15) {
        setTimeout(find, 200);   // designs that draw their screens late
      } else if (want && typeof want.y === 'number') {
        win.scrollTo(0, Math.max(0, want.y - win.innerHeight / 3));
      }
    };
    if (want) setTimeout(find, 150);
  }
})();
