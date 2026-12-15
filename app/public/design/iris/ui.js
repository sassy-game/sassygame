const app = document.querySelector('#app');
const languageCodes = ['et', 'en', 'ru'];
const queryLanguage = new URLSearchParams(location.search).get('lang');
const storage = {
  get(key, fallback) {
    try { return JSON.parse(localStorage.getItem('sassygame.' + key)) ?? fallback; }
    catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem('sassygame.' + key, JSON.stringify(value)); }
    catch { /* The prototype also runs when a browser blocks persistent storage. */ }
  },
};
let language = languageCodes.includes(queryLanguage) ? queryLanguage : storage.get('language', 'et');
const words = {
  gallery: ['Kaardigalerii', 'Card gallery', 'Галерея карт'],
  backs: ['Kuus kaardiselga', 'Six card backs', 'Шесть рубашек'],
  faces: ['Kaartide esiküljed', 'Card faces', 'Лицевые стороны'],
  depth: ['Viis küsimusetaset', 'Five depths', 'Пять уровней'],
  motion: ['Kaart liikumises', 'Card in motion', 'Карта в движении'],
  galleryLead: ['Vali kaardiselg, pööra kaart ja proovi liikumist.', 'Choose a deck, turn over a card, and try the moves.', 'Выберите колоду, переверните карту и попробуйте движения.'],
  deal: ['Jaga', 'Deal', 'Раздать'],
  flip: ['Pööra kaart', 'Turn over', 'Перевернуть'],
  throw: ['Viska', 'Throw', 'Сбросить'],
  shuffle: ['Sega', 'Shuffle', 'Перемешать'],
  fan: ['Ava lehvik', 'Fan deck', 'Разложить веером'],
  stack: ['Sulge lehvik', 'Stack deck', 'Собрать колоду'],
  pauseMotion: ['Animatsioonid on selles seadmes peatatud', 'Animations are paused on this device', 'Анимация на этом устройстве приостановлена'],
  playMotion: ['Esita animatsioonid', 'Play them', 'Включить'],
  heroTitle: ['Lähemale, pärast pimedat.', 'Closer, after dark.', 'Ближе, после заката.'],
  heroLead: ['Üks telefon teie kahe vahel. Küsige, arvake ja avastage, kuhu õhtu teid viib.', 'One phone between you. Take turns asking, guessing, and finding out where the night takes you.', 'Один телефон на двоих. Спрашивайте, угадывайте и узнайте, куда вас заведёт этот вечер.'],
  browseDecks: ['Sirvi kõiki pakke', 'Browse all packs', 'Все наборы'],
  together: ['Mõlemad', 'Both players', 'Оба игрока'],
  turnOrder: ['Mängijate järjekord', 'Whose turn', 'Чей ход'],
  heroLine: ['Mäng kahele', 'A game for two', 'Игра для двоих'],
  how: ['Kuidas mängida', 'How it plays', 'Как играть'],
  preview: ['Tasuta proov', 'Free preview', 'Бесплатная проба'],
  tryCards: ['Proovi tasuta: {n} kaarti', 'Try {n} cards for free', 'Попробовать бесплатно: {n} карты'],
  tryScenario: ['Proovi stsenaariumi tasuta', 'Try a scenario for free', 'Попробовать сценарий бесплатно'],
  buyFor: ['Osta hinnaga {price}', 'Buy for {price}', 'Купить за {price}'],
  player: ['Mängija {n}', 'Player {n}', 'Игрок {n}'],
  revealAnswer: ['Näita vastust', 'Reveal answer', 'Открыть ответ'],
  secretAnswer: ['Sinu salajane vastus', 'Your secret answer', 'Ваш тайный ответ'],
  makeGuess: ['Sinu pakkumine', 'Your guess', 'Ваша догадка'],
  hideAnswer: ['Peida vastus', 'Hide answer', 'Скрыть ответ'],
  readyReveal: ['Vastus on peidus', 'The answer is hidden', 'Ответ скрыт'],
  setup: ['Loo meeleolu', 'Set the scene', 'Подготовьте обстановку'],
  steps: ['Sammud', 'Steps', 'Шаги'],
  demoSignIn: ['Prototüübi e-posti näidis', 'Demo e-mail flow', 'Демонстрация входа'],
  left: ['SASSYGAME on suletud', 'You’ve left SASSYGAME', 'Вы вышли из SASSYGAME'],
  admin: ['Haldus', 'Admin', 'Управление'],
  noHistory: ['Siin kuvatakse sinu viimati mängitud pakid.', 'Your most recently played packs appear here.', 'Здесь появятся последние сыгранные наборы.'],
  tapCard: ['Puuduta kaarti, et see pöörata', 'Tap the card to turn it over', 'Коснитесь карты, чтобы перевернуть'],
  lockedScenario: ['Ava täispakk', 'Unlock the full pack', 'Открыть весь набор'],
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const local = field => field?.[language] ?? field?.en ?? '';
const fmt = (value, fields = {}) => String(value ?? '').replace(/\{(\w+)\}/g, (match, key) => fields[key] ?? match);
const t = (area, key, fields) => fmt(key.split('.').reduce((item, part) => item?.[part], COPY[area]?.[language]), fields);
const say = (key, fields) => fmt(words[key]?.[languageCodes.indexOf(language)], fields);
const playerName = n => say('player', { n });
const two = n => String(n).padStart(2, '0');
const price = cents => (cents / 100).toLocaleString(language === 'en' ? 'en-IE' : language, {
  style: 'currency', currency: 'EUR', currencyDisplay: 'symbol',
});
const titles = ['questions', 'games', 'room'];
const kinds = ['questions', 'this_or_that', 'guess', 'challenge', 'surprise', 'scenarios'];
const kindClass = kind => kind.replaceAll('_', '-');
const kindLabel = kind => {
  if (kind === 'questions') return t('common', 'nav.questions');
  if (kind === 'scenarios') return t('common', 'nav.room');
  return t('store', 'kinds.' + kind);
};
const packBy = slug => DATA.packs.find(pack => pack.slug === slug);
const packRoute = pack => '#/pack/' + pack.slug;
const playRoute = (pack, mode = '') => '#/play/' + pack.slug + (mode ? '/' + mode : '');
const roomRoute = (pack, scenario) => '#/room/' + pack.slug + '/' + scenario.slug;
const worldTitle = world => t('common', 'worlds.' + world + '.title');
const svg = (paths, attrs = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${attrs}>${paths}</svg>`;
const icons = {
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  back: '<path d="M20 12H5m6-6-6 6 6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  store: '<path d="M4 8h16l1 13H3L4 8Z"/><path d="M8 9V7a4 4 0 1 1 8 0v2"/>',
  library: '<rect x="7" y="3" width="13" height="17" rx="2"/><path d="M4 7v13a2 2 0 0 0 2 2h10m-5-12h5m-5 4h3"/>',
  account: '<circle cx="12" cy="8" r="3.5"/><path d="M4 21v-1a8 8 0 0 1 16 0v1"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18 15 15 0 0 1 0-18Z"/>',
  heart: '<path d="M20.8 8.5c0-2.6-2-4.1-4-4.1-2.1 0-3.6 1.4-4.8 3-1.2-1.6-2.7-3-4.8-3-2 0-4 1.5-4 4.1 0 4 5 7.5 8.8 11 3.8-3.5 8.8-7 8.8-11Z"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  lock: '<rect x="5.5" y="10.5" width="13" height="10" rx="2"/><path d="M8.5 10.5V7a3.5 3.5 0 1 1 7 0v3.5m-3.5 4v2"/>',
  flip: '<path d="M5 10a7 7 0 0 1 13-2l2 3m0-5v5h-5m4 3a7 7 0 0 1-13 2l-2-3m0 5v-5h5"/>',
  shuffle: '<path d="M3 7h3c5 0 7 10 12 10h3m-4-4 4 4-4 4M3 17h3c1.8 0 3.2-1.3 4.5-3m3-4c1.3-1.7 2.7-3 4.5-3h3m-4-4 4 4-4 4"/>',
  deal: '<rect x="6" y="5" width="12" height="15" rx="2"/><path d="M9 2h9a3 3 0 0 1 3 3v10"/>',
  share: '<path d="M12 14V3m-4 4 4-4 4 4M7 11H5v10h14V11h-2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  menu: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
};
const icon = name => svg(icons[name] || icons.arrow);
const glyphs = {
  questions: '<ellipse cx="9.5" cy="12" rx="5.2" ry="7.5" transform="rotate(32 9.5 12)"/><ellipse cx="14.5" cy="12" rx="5.2" ry="7.5" transform="rotate(-32 14.5 12)"/>',
  this_or_that: '<path d="m3 12 5-7 5 7-5 7Zm8 0 5-7 5 7-5 7Z"/>',
  guess: '<path d="M2 12c3.5-5 6.8-7 10-7s6.5 2 10 7c-3.5 5-6.8 7-10 7s-6.5-2-10-7Z"/><circle cx="12" cy="12" r="3.2"/>',
  challenge: '<path d="m3 13 9-9-2 7h7l-6 9 1-7Zm13-5 3-3m-1 7 4-1"/>',
  surprise: '<path d="M12 2c1 6 4 9 10 10-6 1-9 4-10 10C11 16 8 13 2 12c6-1 9-4 10-10Z"/>',
  scenarios: '<path d="M5 21V10a7 7 0 1 1 14 0v11M8 21V10a4 4 0 0 1 8 0v11M3 21h18m-9-6v6"/>',
};
const glyph = kind => svg(glyphs[kind] || glyphs.surprise);
const deckPrints = {
  questions: '<path class="ink-a" d="M22 229C45 170 128 53 198 65c41 7 60 41 47 81-18 50-78 102-141 114-45 8-84-5-92-37-15-57 71-141 143-149 54-7 92 43 70 87-23 45-99 71-151 58-43-11-46-53-20-88 25-35 77-53 118-40"/><path class="ink-b" d="M258 91c-23 59-106 176-176 164-41-7-60-41-47-81 18-50 78-102 141-114 45-8 84 5 92 37 15 57-71 141-143 149-54 7-92-43-70-87 23-45 99-71 151-58 43 11 46 53 20 88-25 35-77 53-118 40"/><path class="ink-c" d="M10 192C77 39 186 20 246 100M270 126C202 282 92 299 34 218"/><circle class="print-dot" cx="139" cy="159" r="3"/>',
  this_or_that: '<path class="ink-a" d="M13 57c57 0 112 31 127 72 15-41 70-72 127-72-9 49-64 77-127 118-63-41-118-69-127-118Z"/><path class="ink-b" d="M267 263c-57 0-112-31-127-72-15 41-70 72-127 72 9-49 64-77 127-118 63 41 118 69 127 118Z"/><path class="ink-c" d="M29 70c30 61 73 42 111 92 39-50 81-31 111-92M251 250c-30-61-73-42-111-92-39 50-81 31-111 92"/><circle class="print-dot" cx="140" cy="160" r="4"/>',
  guess: '<path class="ink-a" d="M-10 162Q140 19 290 162 140 301-10 162Z"/><path class="ink-c" d="M-26 174Q140 22 306 174M-26 152Q140 307 306 152"/><circle class="ink-b" cx="140" cy="160" r="54"/><circle class="ink-c" cx="140" cy="160" r="42"/><circle class="ink-a" cx="140" cy="160" r="27"/><circle class="print-dot" cx="153" cy="148" r="5"/>',
  challenge: '<path class="ink-a" d="M247 14 67 178l72-7L32 304 213 144l-75 7L247 14Z"/><path class="ink-b" d="m226 31-133 121 32-1M55 278l140-124-37 5"/><path class="ink-c" d="M230 61 146 253M132 64 59 247"/><circle class="print-dot" cx="227" cy="78" r="3"/><circle class="print-dot" cx="53" cy="243" r="3"/>',
  surprise: '<path class="ink-a" d="M140 14C153 112 175 142 267 159c-92 17-114 47-127 147C127 206 105 176 13 159 105 142 127 112 140 14Z"/><path class="ink-b" d="M140 74c11 52 26 74 75 86-49 12-64 34-75 86-11-52-26-74-75-86 49-12 64-34 75-86Z"/><path class="ink-c" d="m71 86 138 146m0-146L71 232"/><circle class="print-dot" cx="140" cy="160" r="4"/><circle class="print-dot" cx="218" cy="88" r="3"/><circle class="print-dot" cx="62" cy="233" r="3"/>',
  scenarios: '<path class="ink-a" d="M39 285V124a101 101 0 0 1 202 0v161M64 285V128a76 76 0 0 1 152 0v157"/><path class="ink-b" d="M91 285V135a49 49 0 0 1 98 0v150"/><path class="ink-c" d="M14 284V119a126 126 0 0 1 252 0v165M114 285V145a26 26 0 0 1 52 0v140"/><path class="print-line" d="M46 286h188"/><circle class="print-dot" cx="159" cy="196" r="4"/>',
};
const deckPrint = kind => `<svg class="deck-print" viewBox="0 0 280 320" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${deckPrints[kind] || deckPrints.surprise}</svg>`;
const brand = () => `<a class="brand" href="#/" aria-label="SASSYGAME"><img src="./assets/logo.svg" alt="sassygame" width="135" height="37"></a>`;
const link = (href, label, style = '', arrow = '') => `<a class="button ${style}" href="${esc(href)}">${esc(label)}${arrow ? icon(arrow) : ''}</a>`;
const button = (action, label, style = '', attrs = '') => `<button type="button" class="button ${style}" data-action="${action}" ${attrs}>${esc(label)}</button>`;
const iconButton = (action, label, name, attrs = '') => `<button type="button" class="icon-button" data-action="${action}" aria-label="${esc(label)}" ${attrs}>${icon(name)}</button>`;
const languageSelect = () => `<label class="locale">${icon('globe')}<select data-lang aria-label="${esc(t('common', 'nav.language'))}">${languageCodes.map(code => `<option ${language === code ? 'selected' : ''} value="${code}">${code.toUpperCase()}</option>`).join('')}</select></label>`;
const levelMeter = (level, extra = '') => `<span class="meter ${extra}" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => `<i class="${i < level ? 'filled' : ''}"></i>`).join('')}</span>`;
function cardBack(kind) {
  return `<div class="card-side card-back kind-${kindClass(kind)}"><span class="back-frame" aria-hidden="true"></span>${deckPrint(kind)}<span class="back-seal" aria-hidden="true">${glyph(kind)}</span></div>`;
}
function cardFace({ kind, body, level = 0, index = 1, total = 0, special = false, label = '', hidden = false }) {
  return `<div class="card-side card-face kind-${kindClass(kind)} ${special ? 'task-face' : ''}" ${hidden ? 'aria-hidden="true"' : ''}>
    <div class="face-meta"><span>${glyph(kind)}${label !== null ? `<span>${esc(label || kindLabel(kind))}</span>` : ''}</span><span>${total ? `${two(index)} / ${two(total)}` : two(index)}</span></div>
    <div class="card-copy ${body.length > 95 ? 'long-copy' : ''}">${esc(body)}</div>
    <div class="face-foot">${level ? `<span>${esc(t('game', 'questions.level', { n: level }))}</span>${levelMeter(level)}` : `<span class="maker">sassygame</span>${glyph(kind)}`}</div>
  </div>`;
}
function deckArt(kind, style = '', spread = false) {
  const classes = `deck-art ${style} kind-${kindClass(kind)} ${spread ? 'is-fanned' : ''}`;
  return `<div class="${classes}" aria-hidden="true"><div class="deck-leaf leaf-one">${cardBack(kind)}</div><div class="deck-leaf leaf-two">${cardBack(kind)}</div><div class="deck-leaf leaf-top">${cardBack(kind)}</div></div>`;
}
function liveCardLabel(back, action, body, level) {
  const label = action === 'draw' ? t('game', 'surprise.draw') : say('flip');
  if (back) return label;
  return [label, body, level && t('game', 'questions.level', { n: level })].filter(Boolean).join('. ');
}
function liveCard(settings, back = false, action = 'flip') {
  return `<div class="card-stage ${settings.level ? 'depth-' + settings.level : ''}" data-depth="${settings.level || 0}">
    <div class="deck-shadow" aria-hidden="true"></div>
    <div class="card-motion" data-live>
      <button class="playing-card ${back ? 'is-backed' : ''}" type="button" data-action="${action}" aria-label="${esc(liveCardLabel(back, action, settings.body, settings.level))}" aria-pressed="${back}">
        ${cardFace({ ...settings, hidden: back })}${cardBack(settings.kind)}
      </button>
    </div>
  </div>`;
}
const header = active => `<header class="site-header"><div class="header-inner">${brand()}${nav(active, true)}<a class="header-gallery" href="#/cards">${icon('library')}<span>${esc(say('gallery'))}</span></a>${languageSelect()}</div></header>`;
function nav(active, desktop = false) {
  const items = [['home', '#/', 'home'], ['store', '#/store', 'store'], ['myGames', '#/my', 'library'], ['account', '#/account', 'account']];
  return `<nav class="${desktop ? 'desktop-nav' : 'tabs'}" aria-label="SASSYGAME"><div class="tabs-inner">${items.map(([name, href, symbol]) => `<a href="${href}" ${active === name ? 'aria-current="page"' : ''}>${icon(symbol)}<span>${esc(t('common', 'nav.' + name))}</span></a>`).join('')}</div></nav>`;
}
const backLink = (href, label = t('common', 'actions.back')) => `<a class="back-link" href="${href}">${icon('back')}${esc(label)}</a>`;
const pageHead = (title, lead = '', back = '#/', backLabel) => `<div class="page-head">${back ? backLink(back, backLabel) : ''}<h1>${esc(title)}</h1>${lead ? `<p>${esc(lead)}</p>` : ''}</div>`;
const breadcrumbs = (body, info = {}) => `<main class="shell ${info.narrow ? 'narrow' : ''} ${info.className || ''}" id="main">${body}</main>`;
const simpleMarkdown = value => value.split(/\n\n+/).map(line => line.startsWith('## ')
  ? '<h2>' + esc(line.slice(3)) + '</h2>' : '<p>' + esc(line) + '</p>').join('');