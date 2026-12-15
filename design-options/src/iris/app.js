const demoRecent = ['first-spark', 'how-well-do-you-know-me'];
const demoProgress = { 'first-spark': 2, 'how-well-do-you-know-me': 1 };
if (!storage.get('progress', null)) {
  storage.set('progress', demoProgress);
  storage.set('recent', demoRecent);
}
let favorites = storage.get('favorites', []);
let purchases = storage.get('purchases', []);
let email = storage.get('email', 'player@example.com');
let ageConfirmed = storage.get('age', false);
let gateReturn = '#/';
let signIn, checkout, installPrompt;
let deleteOpen = false;
let lastRoute = '';
const edits = storage.get('edits', {});
for (const pack of DATA.packs) {
  if (edits[pack.slug]) Object.assign(pack, edits[pack.slug]);
}

const routeParts = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
const go = href => {
  if (location.hash === href) render();
  else location.hash = href;
};
const isOwned = pack => pack.priceCents === 0 || purchases.some(purchase => purchase.slug === pack.slug);
const payment = pack => purchases.find(entry => entry.slug === pack.slug);
const statePrice = pack => isOwned(pack) ? t('common', pack.priceCents ? 'price.owned' : 'price.free') : price(pack.priceCents);
const countLabel = pack => t('store', pack.scenarios ? 'pack.scenarios' : 'pack.cards', { n: (pack.cards || pack.scenarios).length });
const kindWorld = { questions: 'questions', this_or_that: 'games', guess: 'games', challenge: 'games', surprise: 'games', scenarios: 'room' };
const foot = () => `<footer class="footer"><div><a href="#/install">${esc(t('common', 'footer.install'))}</a><a href="#/terms">${esc(t('common', 'footer.terms'))}</a><a href="#/age">18+</a><a href="#/admin">${esc(say('admin'))}</a></div><p>${esc(t('common', 'footer.rights'))}</p></footer>`;
const activeIntensities = pack => `${levelMeter(pack.intensity)}<span>${esc(t('common', 'intensity.levels.' + pack.intensity))}</span>`;
function summaryDeck(pack) {
  return `<a class="deck-tile" href="${packRoute(pack)}">
    <div class="tile-visual kind-${kindClass(pack.kind)}">${deckArt(pack.kind)}<span class="tile-price">${esc(statePrice(pack))}</span></div>
    <div class="tile-copy"><h3>${esc(local(pack.title))}</h3><span>${esc(countLabel(pack))}</span></div>
  </a>`;
}
const recentList = () => storage.get('recent', demoRecent).map(packBy).filter(Boolean);
function resumeRow(pack) {
  const preview = !isOwned(pack);
  const count = preview ? pack.previewCount : (pack.cards || pack.scenarios).length;
  if (!count) return summaryDeck(pack);
  const n = Math.min(count, 1 + savedPlay(pack, preview).position);
  const href = pack.scenarios ? packRoute(pack) : playRoute(pack, 'resume');
  return `<a class="resume-row kind-${kindClass(pack.kind)}" href="${href}">
    <span class="resume-symbol">${glyph(pack.kind)}</span>
    <span class="resume-copy"><strong>${esc(local(pack.title))}</strong><span>${esc(t('game', 'progressLabel', { n, total: count }))}</span><span class="mini-progress"><i style="width:${n / count * 100}%"></i></span></span>
    ${icon('chevron')}
  </a>`;
}
function homeView() {
  const first = packBy('first-spark');
  const title = say('heroTitle');
  const split = title.indexOf(',') + 1;
  return breadcrumbs(`<section class="home-hero">
    <div class="hero-copy"><p class="hero-kicker">${esc(say('heroLine'))}</p>
      <h1>${esc(title.slice(0, split))}<br><em>${esc(title.slice(split).trim())}</em></h1>
      <p class="hero-lead">${esc(say('heroLead'))}</p>
      <div class="hero-actions">${link(playRoute(first), t('landing', 'hero.cta', { title: local(first.title) }), 'primary hero-cta', 'arrow')}
        ${link('#/store', say('browseDecks'), 'hero-browse')}</div>
    </div>
    <a class="hero-art" href="#/cards" aria-label="${esc(say('gallery'))}">
      <div class="hero-paper paper-one" aria-hidden="true">${cardBack('this_or_that')}</div>
      <div class="hero-paper paper-two" aria-hidden="true">${cardBack('scenarios')}</div>
      <div class="hero-paper paper-main" aria-hidden="true">${cardBack('questions')}</div>
      <span class="hero-art-label">${esc(say('gallery'))}${icon('arrow')}</span>
    </a>
  </section>
  <section class="home-section"><div class="section-title"><h2>${esc(t('landing', 'continue.title'))}</h2><a href="#/my">${esc(t('common', 'actions.seeAll'))}${icon('chevron')}</a></div>
    <div class="resume-grid">${recentList().slice(0, 2).map(resumeRow).join('') || `<p>${esc(say('noHistory'))}</p>`}</div>
  </section>
  <section class="home-section world-section"><div class="section-title"><h2>${esc(t('landing', 'worlds.title'))}</h2></div>
    <div class="world-grid">${titles.map((world, i) => {
      const kind = ['questions', 'this_or_that', 'scenarios'][i];
      return `<a class="world-tile kind-${kindClass(kind)}" href="#/world/${world}">
        <div><h3>${esc(worldTitle(world))}</h3><p>${esc(t('common', 'worlds.' + world + '.tagline'))}</p></div>
        <span class="world-print" aria-hidden="true">${deckPrint(kind)}</span><span class="tile-arrow">${icon('arrow')}</span>
      </a>`;
    }).join('')}</div>
  </section>
  <section class="home-section journal-home"><a href="#/journal"><div class="journal-print" aria-hidden="true">${deckPrint('scenarios')}</div>
    <div><h2>THE SASSY JOURNAL</h2><p>${esc(local(DATA.posts[0].title))}</p></div>${icon('arrow')}</a></section>${foot()}`, { className: 'home' });
}
function ageView(left = false) {
  return `<main class="age-view"><div class="age-top">${brand()}${languageSelect()}</div>
    <div class="age-main"><div class="age-deck">${deckArt('questions', '', true)}<span>18+</span></div>
      <h1>${esc(left ? say('left') : t('common', 'ageGate.title'))}</h1>
      ${left ? link('#/age', t('common', 'actions.back'), 'quiet') : `<p>${esc(t('common', 'ageGate.text'))}</p>
        <div class="stack">${button('confirm-age', t('common', 'ageGate.confirm'), 'primary')}${button('leave-age', t('common', 'ageGate.leave'), 'quiet')}</div>`}</div>
    <div class="age-footer"><a href="#/terms">${esc(t('common', 'footer.terms'))}</a></div>
  </main>`;
}
function filters(parameters, active, href, label) {
  return `<nav class="filters" aria-label="${esc(label)}">${parameters.map(([id, name]) => `<a class="filter ${active === id ? 'selected' : ''}" href="${href(id)}" ${active === id ? 'aria-current="true"' : ''}>${esc(name)}</a>`).join('')}</nav>`;
}
function worldView(world, filter) {
  const packs = DATA.packs.filter(pack => pack.world === world && (!filter || pack.kind === filter));
  const worldKinds = ['', ...kinds.filter(kind => kindWorld[kind] === world)];
  const mainKind = worldKinds[1];
  return breadcrumbs(`<div class="world-head kind-${kindClass(mainKind)}">
      ${pageHead(worldTitle(world), t('common', 'worlds.' + world + '.tagline'))}
      <div class="world-head-print" aria-hidden="true">${deckPrint(mainKind)}</div>
    </div>
    ${world === 'games' ? filters(worldKinds.map(kind => [kind, kind ? kindLabel(kind) : t('store', 'catalogue.all')]), filter || '', kind => '#/world/games' + (kind ? '/' + kind : ''), t('store', 'catalogue.filters')) : ''}
    <div class="catalogue-grid">${packs.map(summaryDeck).join('') || `<p>${esc(t('store', 'world.empty'))}</p>`}</div>`);
}
function storeView(filter) {
  return breadcrumbs(`${pageHead(t('store', 'title'), t('store', 'catalogue.lead'), '')}
    ${filters([['', t('store', 'catalogue.all')], ...titles.map(world => [world, worldTitle(world)])], filter || '', world => '#/store' + (world ? '/' + world : ''), t('store', 'catalogue.world'))}
    <div class="catalogue-grid">${DATA.packs.filter(pack => !filter || pack.world === filter).map(summaryDeck).join('')}</div>`);
}
function scenarioLinks(pack) {
  return `<section class="pack-detail"><h2>${esc(t('game', 'scenarios.heading'))}</h2><div class="stack">
    ${pack.scenarios.map((scenario, i) => {
      const accessible = isOwned(pack) || i < pack.previewCount;
      return `<a class="scenario-link" href="${accessible ? roomRoute(pack, scenario) : '#/checkout/' + pack.slug}"><span class="resume-symbol kind-scenarios">${glyph('scenarios')}</span><span><strong>${esc(local(scenario.title))}</strong><small>${esc(accessible ? local(scenario.tagline) : say('lockedScenario'))}</small></span>${icon('chevron')}</a>`;
    }).join('')}</div></section>`;
}
function packView(pack) {
  const owned = isOwned(pack);
  const favorite = favorites.includes(pack.slug);
  const preview = pack.previewCount && !owned;
  const tryLabel = pack.scenarios ? say('tryScenario') : say('tryCards', { n: pack.previewCount });
  const primary = owned
    ? link(pack.scenarios ? roomRoute(pack, pack.scenarios[0]) : playRoute(pack), t('common', 'actions.play'), 'primary', 'arrow')
    : link('#/checkout/' + pack.slug, say('buyFor', { price: price(pack.priceCents) }), 'primary');
  const tryAction = preview ? link(pack.scenarios ? roomRoute(pack, pack.scenarios[0]) : playRoute(pack, 'preview'), tryLabel, 'quiet') : '';
  return breadcrumbs(`<div class="pack-top">${backLink('#/world/' + pack.world, t('store', 'pack.back'))}${iconButton('favorite', t('store', favorite ? 'pack.favouriteRemove' : 'pack.favouriteAdd'), 'heart', `aria-pressed="${favorite}"`)}</div>
    <section class="pack-hero kind-${kindClass(pack.kind)}">
      <div class="pack-visual">${deckArt(pack.kind, 'pack-art')}${button('fan', say('fan'), 'fan-switch', 'aria-expanded="false"')}</div>
      <div class="pack-info">
        <p class="kind-line">${glyph(pack.kind)}${esc(kindLabel(pack.kind))}</p>
        <h1>${esc(local(pack.title))}</h1><p class="pack-tagline">${esc(local(pack.tagline))}</p>
        <dl class="pack-facts">
          <div><dt>${esc(t('common', 'intensity.label'))}</dt><dd>${activeIntensities(pack)}</dd></div>
          <div><dt>${esc(t('store', 'pack.usage'))}</dt><dd>${esc(local(pack.usage))}</dd></div>
          <div><dt>${esc(countLabel(pack))}</dt><dd>${esc(statePrice(pack))}</dd></div>
        </dl><div class="stack pack-actions">${primary}${tryAction}</div>
      </div>
    </section>
    <div class="pack-details">
      <section class="pack-detail"><h2>${esc(say('how'))}</h2><p>${esc(local(pack.description))}</p>
        ${pack.scenarios ? '' : `<p>${esc(t('game', 'howTo.' + pack.kind))}</p>`}</section>
      ${preview ? `<section class="pack-detail"><h2>${esc(say('preview'))}</h2><p>${esc(t('store', 'pack.previewNote'))}</p>${tryAction}</section>` : ''}
      ${pack.scenarios ? scenarioLinks(pack) : ''}
    </div>`, { className: 'pack-page' });
}
function checkoutView(pack) {
  if (!checkout || checkout.slug !== pack.slug) checkout = { slug: pack.slug, input: 'DEMO10', code: 'DEMO10', error: '', paid: false };
  const discounted = checkout.code === 'DEMO10';
  const discount = discounted ? Math.round(pack.priceCents * .10) : 0;
  const total = pack.priceCents - discount;
  if (checkout.paid) return breadcrumbs(`${pageHead(t('store', 'result.paidTitle'), t('store', 'result.paidLead', { pack: local(pack.title) }), '#/store')}
    ${link(packRoute(pack), t('store', 'result.play'), 'primary')}`, { narrow: true });
  return breadcrumbs(`${pageHead(t('store', 'checkout.title'), '', packRoute(pack))}
    <section class="panel stack checkout-card">
      <div class="checkout-pack">${deckArt(pack.kind)}<div><h2>${esc(local(pack.title))}</h2><p>${esc(countLabel(pack))}</p></div></div>
      <form class="coupon" data-form="coupon"><label>${esc(t('store', 'checkout.code'))}<input name="code" value="${esc(checkout.input)}" maxlength="24" autocomplete="off"></label>
        <button class="button quiet" type="submit">${esc(t('store', 'checkout.apply'))}</button></form>
      ${checkout.error ? `<p class="notice error" role="alert">${esc(checkout.error)}</p>` : discounted ? `<p class="notice success" role="status">${icon('check')}${esc(t('store', 'checkout.applied', { code: checkout.code }))}</p>` : ''}
      <dl class="invoice"><div><dt>${esc(t('store', 'checkout.price'))}</dt><dd>${esc(price(pack.priceCents))}</dd></div>
        ${discounted ? `<div><dt>${esc(t('store', 'checkout.discount'))} (10%)</dt><dd>−${esc(price(discount))}</dd></div>` : ''}
        <div class="invoice-total"><dt>${esc(t('store', 'checkout.total'))}</dt><dd>${esc(price(total))}</dd></div></dl>
      <p class="muted">${esc(t('store', 'mock.note'))}</p>
      ${button('pay', pack.priceCents ? t('store', 'checkout.pay', { amount: price(total) }) : t('store', 'checkout.getFree'), 'primary')}</section>`, { narrow: true });
}

function myView(section) {
  const key = ['owned', 'favourites', 'recent'].includes(section) ? section : 'owned';
  const packs = key === 'owned' ? DATA.packs.filter(isOwned) : key === 'favourites' ? favorites.map(packBy).filter(Boolean) : recentList();
  const fallback = key === 'recent' ? say('noHistory') : t('account', 'my.' + key + 'Empty');
  return breadcrumbs(`${pageHead(t('account', 'my.title'), t('account', 'my.lead'), '')}
    ${filters(['owned', 'favourites', 'recent'].map(id => [id, t('account', 'my.' + id)]), key, id => '#/my/' + id, t('account', 'my.title'))}
    ${packs.length ? `<div class="${key === 'recent' ? 'resume-grid' : 'catalogue-grid'}">${packs.map(key === 'recent' ? resumeRow : summaryDeck).join('')}</div>` :
      `<div class="panel stack"><p>${esc(fallback)}</p>${link('#/store', t('account', 'my.toStore'), 'quiet')}</div>`}`);
}
function accountView() {
  return breadcrumbs(`${pageHead(t('account', 'profile.title'), '', '')}
    <div class="stack account-sections">
      <section class="panel account-item"><div><h2>${esc(t('account', 'profile.email'))}</h2>${email ? `<p>${esc(email)}</p>` : ''}</div>
        ${email ? '' : link('#/signin', t('account', 'login.title'), 'primary')}</section>
      <section class="panel account-item"><h2>${esc(t('account', 'profile.language'))}</h2>${languageSelect()}</section>
      <section class="panel"><h2>${esc(t('account', 'profile.purchases'))}</h2>
        ${purchases.length ? `<dl class="invoice">${purchases.map(entry => `<div><dt>${esc(local(packBy(entry.slug).title))}</dt><dd>${esc(price(entry.cents))}</dd></div>`).join('')}</dl>` :
          `<p>${esc(t('account', 'profile.purchasesEmpty'))}</p>`}</section>
      <a class="account-link" href="#/terms">${esc(t('common', 'footer.terms'))}${icon('chevron')}</a>
      <a class="account-link" href="#/install">${esc(t('common', 'footer.install'))}${icon('chevron')}</a>
      <a class="account-link" href="#/signin">${esc(t('account', 'login.title'))}${icon('chevron')}</a>
      ${email ? button('sign-out', t('account', 'profile.signOut'), 'quiet') : ''}
      ${email && !deleteOpen ? button('delete-open', t('account', 'profile.deleteStart'), 'text-button delete-button') : ''}
      ${deleteOpen ? `<form data-form="delete-account" class="panel stack"><h2>${esc(t('account', 'profile.deleteTitle'))}</h2><p>${esc(t('account', 'profile.deleteConfirmLead'))}</p>
        <label class="checkbox"><input type="checkbox" required>${esc(t('account', 'profile.deleteCheck'))}</label>
        <div class="split">${button('delete-cancel', t('common', 'actions.cancel'), 'quiet')}<button class="button primary" type="submit">${esc(t('account', 'profile.deleteConfirm'))}</button></div></form>` : ''}
    </div>`, { narrow: true });
}
function signInView() {
  const consent = esc(t('account', 'login.consent', { terms: '|terms|' })).replace('|terms|', `<a href="#/terms">${esc(t('account', 'login.termsLink'))}</a>`);
  return breadcrumbs(`${pageHead(t('account', 'login.title'), say('demoSignIn'), '#/account')}
    ${!signIn ? `<form class="panel stack" data-form="email">
      <label>${esc(t('account', 'login.email'))}<input type="email" name="email" autocomplete="email" required></label>
      <label class="checkbox"><input name="consent" type="checkbox" required><span>${consent}</span></label>
      <button type="submit" class="button primary">${esc(t('account', 'login.send'))}</button>
    </form>` : `<form class="panel stack" data-form="verify"><h2>${esc(t('account', 'login.sentTitle'))}</h2><p>${esc(signIn.email)}</p>
      <p class="notice">${esc(t('account', 'login.devCode', { code: '123456' }))}</p>
      <label>${esc(t('account', 'login.code'))}<input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required></label>
      ${signIn.error ? `<p class="notice error" role="alert">${esc(signIn.error)}</p>` : ''}
      <button type="submit" class="button primary">${esc(t('account', 'login.verify'))}</button>
      ${button('other-email', t('account', 'login.otherEmail'), 'quiet')}</form>`}`, { narrow: true });
}
function installView() {
  const platforms = [['ios', 'share', ['share', 'add', 'confirm']], ['android', 'menu', ['menu', 'add', 'confirm']]];
  return breadcrumbs(`${pageHead(t('landing', 'install.title'), t('landing', 'install.lead'))}
    <div class="stack">${installPrompt ? button('install-now', t('landing', 'install.quick.button'), 'primary') : ''}
      ${platforms.map(([platform, symbol, steps]) => `<section class="panel install-device"><span class="handoff-icon">${icon(symbol)}</span>
        <h2>${esc(t('landing', 'install.' + platform + '.title'))}</h2><p>${esc(t('landing', 'install.' + platform + '.browser'))}</p>
        <ol class="plain-steps">${steps.map(step => `<li>${esc(t('landing', 'install.' + platform + '.' + step))}</li>`).join('')}</ol></section>`).join('')}</div>`, { narrow: true });
}
function journalView(slug) {
  const post = DATA.posts.find(entry => entry.slug === slug);
  if (post) return breadcrumbs(`${pageHead(local(post.title), local(post.excerpt), '#/journal', 'THE SASSY JOURNAL')}
    <div class="article-cover" aria-hidden="true">${deckPrint('questions')}</div>
    <article class="article-body"><p class="author">${esc(post.authorName)}</p>${simpleMarkdown(local(post.body))}</article>
    <div class="catalogue-grid">${post.related.map(packBy).filter(Boolean).map(summaryDeck).join('')}</div>`, { narrow: true });
  return breadcrumbs(`${pageHead('THE SASSY JOURNAL', t('landing', 'journal.lead'))}
    <div class="journal-list">${DATA.posts.map((entry, i) => `<a href="#/journal/${entry.slug}" class="journal-tile"><div class="article-cover">${deckPrint(i ? 'scenarios' : 'questions')}</div>
      <div><h2>${esc(local(entry.title))}</h2><p>${esc(local(entry.excerpt))}</p>${icon('arrow')}</div></a>`).join('')}</div>`);
}
function termsView() {
  const terms = DATA.pages.find(page => page.key === 'terms');
  return breadcrumbs(`${pageHead(local(terms.title), '', ageConfirmed ? '#/account' : '#/age')}<article class="article-body">${simpleMarkdown(local(terms.body))}</article>`, { narrow: true });
}
function adminView(slug) {
  const pack = packBy(slug) || packBy('after-dark');
  const labels = { title: 'Pealkiri', tagline: 'Lühikirjeldus', description: 'Kirjeldus' };
  const options = { questions: 'Küsimused', this_or_that: 'See või too', guess: 'Arva ära', challenge: 'Väljakutse', surprise: 'Üllatus', scenarios: 'Stsenaariumid' };
  const worlds = { questions: 'Küsimused', games: 'Mängud', room: 'Mängutuba' };
  const cards = pack.cards || pack.scenarios.flatMap(scenario => scenario.steps.map(body => ({ body })));
  const languages = ['Eesti', 'Inglise', 'Vene'];
  const select = (name, label, entries, value) => `<label>${label}<select name="${name}">${entries.map(([key, text]) => `<option value="${key}" ${value === key ? 'selected' : ''}>${text}</option>`).join('')}</select></label>`;
  return `<div class="admin-page" lang="et">
    <header class="admin-top">${brand()}<a href="#/">${icon('back')}Avaleht</a></header>
    <main class="admin-layout">
      <aside class="admin-sidebar"><h2>Paketid</h2>${DATA.packs.map(item => `<a href="#/admin/${item.slug}" ${item === pack ? 'aria-current="page"' : ''}>${esc(item.title.et)}</a>`).join('')}</aside>
      <form class="admin-form stack" data-form="admin" data-pack="${pack.slug}">
        <div class="section-title"><div><p>Haldus</p><h1>Paketi muutmine</h1></div><button class="button primary" type="submit">Salvesta</button></div>
        <div id="admin-status" role="status"></div>
        <section class="panel stack">
          ${Object.entries(labels).map(([field, label]) => `<fieldset><legend>${label}</legend><div class="translation-grid">${languageCodes.map((code, i) => `<label>${languages[i]}${field === 'description' ? `<textarea lang="${code}" name="${field}.${code}" rows="4" required>${esc(pack[field][code])}</textarea>` : `<input lang="${code}" name="${field}.${code}" value="${esc(pack[field][code])}" required>`}</label>`).join('')}</div></fieldset>`).join('')}
          <div class="admin-fields">
            ${select('world', 'Maailm', Object.entries(worlds), pack.world)}
            ${select('kind', 'Liik', Object.entries(options), pack.kind)}
            <label>Intensiivsus<input name="intensity" type="number" min="1" max="5" value="${pack.intensity}" required></label>
            <label>Hind sentides<input name="price" type="number" min="0" max="99999" value="${pack.priceCents}" required></label>
            <label>Tasuta proovi arv<input name="preview" type="number" min="0" max="${(pack.scenarios || pack.cards).length}" value="${pack.previewCount}" required></label>
          </div>
        </section>
        <section class="panel admin-table"><h2>Kaardid</h2><table><thead><tr><th scope="col">Nr</th>${languages.map(name => `<th scope="col">${name}</th>`).join('')}</tr></thead>
          <tbody>${cards.map((card, i) => `<tr><th scope="row">${i + 1}</th>${languageCodes.map((code, j) => `<td><textarea name="card.${i}.${code}" aria-label="Kaart ${i + 1} · ${languages[j]}" lang="${code}" required rows="3">${esc(card.body[code])}</textarea></td>`).join('')}</tr>`).join('')}</tbody></table></section>
      </form>
    </main>
  </div>`;
}
function emptyView() {
  return breadcrumbs(`${pageHead(t('common', 'errors.notFound'))}${link('#/', t('common', 'nav.home'), 'primary')}`, { narrow: true });
}
function render({ keepScroll = false, keepFlight = false } = {}) {
  const parts = routeParts();
  const [route, slug, sub] = parts;
  const anchor = parts.join('/');
  const pack = packBy(slug);
  const scenario = pack?.scenarios?.find(item => item.slug === sub);
  let body;
  let active;
  let chrome = true;
  if (anchor !== lastRoute) {
    if (route !== 'play') session = null;
    if (route !== 'room' && roomSession?.phase === 'done') roomSession = null;
    if (route !== 'checkout' && route !== 'room') checkout = null;
    if (route !== 'account') deleteOpen = false;
    if (route !== 'signin') signIn = null;
    lastRoute = anchor;
  }
  if (!ageConfirmed && !['cards', 'terms', 'left', 'age', 'admin'].includes(route)) {
    gateReturn = location.hash || '#/';
    body = ageView();
    chrome = false;
  } else {
    switch (route) {
      case undefined: body = homeView(); active = 'home'; break;
      case 'age': body = ageView(); chrome = false; break;
      case 'left': body = ageView(true); chrome = false; break;
      case 'world': body = titles.includes(slug) ? worldView(slug, sub) : emptyView(); break;
      case 'pack': body = pack ? packView(pack) : emptyView(); break;
      case 'play':
        if (!pack?.cards?.length) body = emptyView();
        else if (!isOwned(pack) && !pack.previewCount) body = packView(pack);
        else {
          const mode = isOwned(pack) ? sub || '' : sub === 'resume' ? 'preview-resume' : 'preview';
          body = renderPlayer(pack, mode);
          chrome = false;
        }
        break;
      case 'cards': body = galleryView(); break;
      case 'room':
        if (!scenario) body = emptyView();
        else if (!isOwned(pack) && pack.scenarios.indexOf(scenario) >= pack.previewCount) body = checkoutView(pack);
        else {
          body = scenarioView(pack, scenario);
          chrome = roomSession.phase === 'intro';
        }
        break;
      case 'store': body = storeView(slug); active = 'store'; break;
      case 'checkout': body = pack ? checkoutView(pack) : emptyView(); break;
      case 'my': body = myView(slug); active = 'myGames'; break;
      case 'account': body = accountView(); active = 'account'; break;
      case 'signin': body = signInView(); break;
      case 'install': body = installView(); break;
      case 'journal': body = journalView(slug); break;
      case 'terms': body = termsView(); chrome = ageConfirmed; break;
      case 'admin': body = adminView(slug); chrome = false; break;
      default: body = emptyView();
    }
  }
  document.documentElement.lang = route === 'admin' ? 'et' : language;
  const flights = keepFlight ? [...app.querySelectorAll('.flight')] : [];
  app.innerHTML = (chrome ? header(active || '') : '') + body + (chrome ? nav(active || '') : '');
  app.append(...flights);
  if (!keepScroll) window.scrollTo(0, 0);
  syncMotion();
  if (route === 'play' && session?.initial) {
    session.initial = false;
    rememberProgress(session);
    if (session.pack.kind === 'surprise') animateShuffle();
    else animateDeal();
  }
}
function syncMotion() {
  document.documentElement.classList.toggle('motion-off', !motionOn());
  const note = document.querySelector('#motion-note');
  note.innerHTML = motionOn() || routeParts()[0] === 'admin' ? '' : `<div class="motion-note"><span>${esc(say('pauseMotion'))}</span>${button('motion-override', say('playMotion'), 'text-button')}</div>`;
}
function setAge() {
  ageConfirmed = true;
  storage.set('age', true);
  const target = gateReturn;
  gateReturn = '#/';
  go(target);
}
function setLanguage(code) {
  if (!languageCodes.includes(code)) return;
  language = code;
  storage.set('language', code);
  const url = new URL(location.href);
  if (url.searchParams.has('lang')) {
    url.searchParams.delete('lang');
    try { history.replaceState(null, '', url.href); }
    catch { /* Local file URLs can restrict changing the query. */ }
  }
  render({ keepScroll: true });
}

function handleClick(event) {
  const control = event.target.closest('button[data-action]');
  if (!control || control.disabled) return;
  if (control.classList.contains('playing-card') && performance.now() < suppressCardClick) return;
  const { action, value } = control.dataset;
  const [route, slug, sub] = routeParts();
  const pack = packBy(slug);
  if (action === 'confirm-age') return setAge();
  if (action === 'leave-age') {
    ageConfirmed = false;
    storage.set('age', false);
    return go('#/left');
  }
  if (action === 'motion-override') {
    motionOverride = true;
    storage.set('motion', true);
    syncMotion();
    return;
  }
  if (action === 'flip') return toggleCard();
  if (action.startsWith('gallery-')) return handleGallery(action, value);
  if (action.startsWith('room-')) {
    if (pack?.scenarios) return handleRoom(action, pack.scenarios.find(scenario => scenario.slug === sub));
    return;
  }
  if (action === 'fan') {
    const deck = app.querySelector('.pack-art');
    setFan(deck, !deck.classList.contains('is-fanned'));
    return;
  }
  if (action === 'favorite' && pack) {
    const favorite = !favorites.includes(slug);
    favorites = favorite ? [...favorites, slug] : favorites.filter(entry => entry !== slug);
    storage.set('favorites', favorites);
    control.setAttribute('aria-pressed', String(favorite));
    control.setAttribute('aria-label', t('store', favorite ? 'pack.favouriteRemove' : 'pack.favouriteAdd'));
    return;
  }
  if (action === 'pay' && checkout) {
    const item = packBy(checkout.slug);
    if (!payment(item)) {
      const discount = checkout.code ? Math.round(item.priceCents * .10) : 0;
      purchases.push({ slug: item.slug, cents: item.priceCents - discount, code: checkout.code });
      storage.set('purchases', purchases);
    }
    checkout.paid = true;
    render();
    return;
  }
  if (action === 'sign-out') {
    email = '';
    storage.set('email', email);
    return go('#/signin');
  }
  if (action === 'other-email') {
    signIn = null;
    return render();
  }
  if (action === 'delete-open' || action === 'delete-cancel') {
    deleteOpen = action === 'delete-open';
    return render({ keepScroll: true });
  }
  if (action === 'install-now' && installPrompt) {
    installPrompt.prompt();
    installPrompt = null;
    return;
  }
  if (route === 'play') handlePlay(action, value);
}
function saveAdmin(form, fields) {
  const pack = packBy(form.dataset.pack);
  if (!pack) return;
  const status = app.querySelector('#admin-status');
  const translations = field => Object.fromEntries(languageCodes.map(code => [code, String(fields.get(field + '.' + code) || '')]));
  const kind = fields.get('kind');
  if (Boolean(pack.scenarios) !== (kind === 'scenarios') ||
      (kind === 'this_or_that' && pack.cards.some(card => card.type !== 'task' && (!card.a || !card.b)))) {
    status.textContent = 'Valitud liik ei sobi selle paki kaartidega.';
    return;
  }
  const update = {
    title: translations('title'), tagline: translations('tagline'), description: translations('description'),
    world: kindWorld[kind], kind,
    intensity: Number(fields.get('intensity')), priceCents: Number(fields.get('price')), previewCount: Number(fields.get('preview')),
  };
  if (pack.scenarios) {
    let i = 0;
    update.scenarios = pack.scenarios.map(scenario => ({ ...scenario, steps: scenario.steps.map(() => translations('card.' + i++)) }));
  } else {
    update.cards = pack.cards.map((card, i) => ({ ...card, level: kind === 'questions' ? card.level || 1 : undefined, body: translations('card.' + i) }));
  }
  Object.assign(pack, update);
  edits[pack.slug] = update;
  storage.set('edits', edits);
  status.textContent = 'Muudatused salvestatud.';
  app.querySelector('.admin-sidebar [aria-current]').textContent = pack.title.et;
}
app.addEventListener('pointermove', event => {
  const cover = event.target.closest('.hero-art');
  if (!cover || event.pointerType !== 'mouse' || !motionOn()) return;
  const box = cover.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - .5;
  const y = (event.clientY - box.top) / box.height - .5;
  cover.style.setProperty('--pointer-x', (x * 25) + 'px');
  cover.style.setProperty('--pointer-y', (y * 19) + 'px');
});
app.addEventListener('pointerout', event => {
  const cover = event.target.closest('.hero-art');
  if (!cover || cover.contains(event.relatedTarget)) return;
  cover.style.removeProperty('--pointer-x');
  cover.style.removeProperty('--pointer-y');
});
document.addEventListener('click', handleClick);
document.addEventListener('change', event => {
  const target = event.target;
  if (target.matches('[data-lang]')) setLanguage(target.value);
  const form = target.closest('[data-form="admin"]');
  if (form && target.name === 'kind') form.elements.world.value = kindWorld[target.value];
  if (form && target.name === 'world' && target.value !== kindWorld[form.elements.kind.value]) {
    form.elements.kind.value = Object.keys(kindWorld).find(kind => kindWorld[kind] === target.value);
  }
});
document.addEventListener('input', event => {
  if (event.target.id !== 'room-minutes' || !roomSession) return;
  roomSession.minutes = Number(event.target.value);
  app.querySelector('#minute-output').textContent = roomSession.minutes + ' min';
});
document.addEventListener('submit', event => {
  const form = event.target;
  if (!form.dataset.form) return;
  event.preventDefault();
  const fields = new FormData(form);
  switch (form.dataset.form) {
    case 'email':
      signIn = { email: String(fields.get('email')).trim(), error: '' };
      render();
      break;
    case 'verify':
      if (fields.get('code') === '123456') {
        email = signIn.email;
        storage.set('email', email);
        signIn = null;
        go('#/account');
      } else {
        signIn.error = t('account', 'login.errors.wrong');
        render({ keepScroll: true });
      }
      break;
    case 'coupon':
      checkout.input = String(fields.get('code')).trim().toUpperCase();
      checkout.code = checkout.input === 'DEMO10' ? checkout.input : '';
      checkout.error = checkout.input && !checkout.code ? t('store', 'checkout.errors.unknown') : '';
      render({ keepScroll: true });
      break;
    case 'delete-account':
      favorites = [];
      purchases = [];
      email = '';
      for (const [key, val] of Object.entries({ favorites, purchases, email, recent: [], progress: {} })) storage.set(key, val);
      deleteOpen = false;
      go('#/signin');
      break;
    case 'save-answer':
    case 'make-guess':
      {
        const answer = String(fields.get('answer')).trim();
        if (answer) handlePlay(form.dataset.form, answer);
        else form.elements.answer.focus();
      }
      break;
    case 'admin':
      saveAdmin(form, fields);
      break;
  }
});
window.addEventListener('hashchange', () => render());
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  if (routeParts()[0] === 'install') render({ keepScroll: true });
});
mediaMotion.addEventListener('change', syncMotion);
if (location.protocol !== 'file:' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
render();

