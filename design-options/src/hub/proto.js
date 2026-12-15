// Makes the static design screens clickable: tabs, the questions player and desktop board scaling.
(function () {
  var doc = document;

  // Links that lead nowhere yet must not jump to the top of the page.
  doc.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href="#"]');
    if (a) e.preventDefault();
  });

  // Tabs: a button with data-act="showX" shows the block with data-if="isX".
  doc.querySelectorAll('[data-act^="show"]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = 'is' + btn.dataset.act.slice(4);
      doc.querySelectorAll('[data-if]').forEach(function (el) { el.hidden = el.dataset.if !== key; });
      btn.parentElement.querySelectorAll('[role="tab"]').forEach(function (b) { b.setAttribute('aria-selected', b === btn ? 'true' : 'false'); });
    });
  });

  // Questions player (both directions share the cards; each shows depth its own way).
  var q = doc.querySelector('[data-proto="questions"]');
  if (q && window.SG_CARDS) {
    var cards = window.SG_CARDS, names = ['Light', 'Closer', 'Personal', 'Intimate', 'Deep'];
    var tops = [150, 260, 370, 480, 590], sizes = [470, 430, 390, 350, 310];
    var i = 3, isB = q.classList.contains('b');
    var set = function (name, text) { q.querySelectorAll('[data-h="' + name + '"]').forEach(function (el) { el.textContent = text; }); };
    var marks = function (sel, test) { q.querySelectorAll(sel).forEach(function (el, k) { el.className = test(k) ? 'on' : ''; }); };
    var render = function () {
      var level = cards[i][0], last = cards.length - 1;
      set('counter', (i + 1) + ' of ' + cards.length);
      set('n', i + 1);
      set('text', cards[i][1]);
      set('nextLabel', i === last ? 'Finish' : 'Next card');
      set('levelName', isB ? 'Level ' + level + ' of 5: ' + names[level - 1] : 'Level ' + level + ': ' + names[level - 1]);
      if (isB) {
        q.dataset.depth = level;
        var glow = q.querySelector('.lt .glow');
        if (glow) { glow.style.top = tops[level - 1] + 'px'; glow.style.width = sizes[level - 1] + 'px'; }
        var line = q.querySelector('.pline i');
        if (line) line.style.width = Math.round((i + 1) / cards.length * 100) + '%';
        marks('.rail i', function (k) { return k === level - 1; });
      } else {
        marks('.prog i', function (k) { return k <= i; });
        marks('.depth__track i', function (k) { return k < level; });
      }
      var back = q.querySelector('[data-act="back"]');
      if (back) { back.disabled = i === 0; back.style.opacity = i === 0 ? 0.4 : 1; }
    };
    q.addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      if (b.dataset.act === 'next') i = i === cards.length - 1 ? 0 : i + 1;
      if (b.dataset.act === 'back') i = Math.max(0, i - 1);
      render();
    });
  }

  // Desktop boards: scale the drawn width to the window.
  var fit = doc.querySelector('body.proto--desk > .fit');
  if (fit) {
    var w = parseInt(fit.style.width, 10), h = parseInt(fit.style.height, 10);
    var scale = function () {
      // A board whose content outgrew its drawn height (other fonts, an added row) grows instead of being cut off.
      if (fit.scrollHeight > h) { h = fit.scrollHeight; fit.style.height = h + 'px'; }
      var k = Math.min(1, doc.documentElement.clientWidth / w);
      fit.style.transform = 'scale(' + k + ')';
      fit.style.marginBottom = (h * k - h) + 'px';
      fit.style.marginLeft = k === 1 ? Math.max(0, (doc.documentElement.clientWidth - w) / 2) + 'px' : '0';
    };
    scale();
    window.addEventListener('resize', scale);
  }
})();
