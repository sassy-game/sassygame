let session;
let roomSession;
const galleryPacks = structuredClone(DATA.packs);
let gallery = { kind: 'questions', level: 1, backed: true };
let suppressCardClick = 0;
let dragging;
const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
let motionOverride = storage.get('motion', false);
const motionOn = () => !mediaMotion.matches || motionOverride;
const restartMotion = (element, frames, options, channel) => {
  if (!element || !motionOn()) return;
  if (channel) {
    for (const animation of element.getAnimations()) {
      if (animation.id === channel) animation.cancel();
    }
  }
  const animation = element.animate(frames, options);
  if (channel) animation.id = channel;
  return animation;
};
const giveWeight = {
  landing: 'cubic-bezier(.16,.76,.26,1)',
  exit: 'cubic-bezier(.43,.01,.89,.54)',
};
function animateDeal(reverse = false) {
  const subject = app.querySelector('[data-live], .pick-layout, .handoff-panel, .finish-panel');
  const direction = reverse ? -1 : 1;
  if (subject?.classList.contains('handoff-panel')) {
    restartMotion(subject, [
      { opacity: .28, transform: 'translateY(12px) scale(.989)' },
      { opacity: 1, transform: 'none' },
    ], { duration: 460, easing: giveWeight.landing }, 'travel');
    return;
  }
  restartMotion(subject, [
    { transform: `translate3d(${direction * 36}px, 52px, 0) rotate(${direction * 10}deg) rotateX(13deg) scale(.91)`, opacity: .25 },
    { transform: `translate3d(${direction * 15}px, 13px, 0) rotate(${direction * 5}deg) rotateX(4deg) scale(.985)`, opacity: .96, offset: .46 },
    { transform: `translate3d(${-direction * 2}px, -5px, 0) rotate(${-direction * .7}deg) scale(1.012)`, opacity: 1, offset: .79 },
    { transform: 'none', opacity: 1 },
  ], { duration: 560, easing: giveWeight.landing }, 'travel');
}
function animateShuffle() {
  const stage = app.querySelector('.card-stage');
  if (!stage || !motionOn()) return;
  stage.classList.remove('shuffling');
  void stage.offsetWidth;
  stage.classList.add('shuffling');
  const anchor = stage.querySelector('[data-live]');
  const motion = restartMotion(anchor, [
    { transform: 'none' },
    { transform: 'translate3d(28px, -7px, 0) rotate(8deg) scale(.97)', offset: .29 },
    { transform: 'translate3d(-21px, 5px, 0) rotate(-7deg) scale(.96)', offset: .58 },
    { transform: 'translate3d(3px, -2px, 0) rotate(1deg)', offset: .85 },
    { transform: 'none' },
  ], { duration: 590, easing: 'ease-in-out' }, 'travel');
  if (motion) motion.onfinish = () => stage.classList.remove('shuffling');
}
function throwGhost(direction) {
  const original = app.querySelector('[data-live]');
  for (const old of app.querySelectorAll('.flight')) old.remove();
  if (!original || !motionOn()) return;
  const box = original.getBoundingClientRect();
  const width = original.offsetWidth;
  const height = original.offsetHeight;
  const clone = original.cloneNode(true);
  clone.classList.add('flight');
  clone.removeAttribute('data-live');
  clone.setAttribute('aria-hidden', 'true');
  clone.inert = true;
  Object.assign(clone.style, {
    left: box.left + (box.width - width) / 2 + 'px', top: box.top + (box.height - height) / 2 + 'px',
    width: width + 'px', height: height + 'px', transform: 'none',
  });
  clone.style.setProperty('--card-radius', getComputedStyle(original).getPropertyValue('--card-radius'));
  const lift = original.style.getPropertyValue('--drag-angle') || '0deg';
  app.append(clone);
  const animation = clone.animate([
    { transform: `rotate(${lift})`, opacity: 1 },
    { transform: `translate3d(${direction * 40}px, -9px, 0) rotate(calc(${lift} + ${direction * 5}deg)) scale(.98)`, opacity: .94, offset: .31 },
    { transform: `translate3d(${direction * Math.max(365, box.width * 1.2)}px, -38px, 0) rotate(${direction * 32}deg) scale(.91)`, opacity: 0 },
  ], { duration: 400, easing: giveWeight.exit, fill: 'forwards' });
  animation.onfinish = () => clone.remove();
}
function updateFlip(card, back) {
  if (!card) return;
  card.classList.toggle('is-backed', back);
  card.setAttribute('aria-pressed', String(back));
  const value = card.querySelector('.card-copy').textContent;
  const level = Number(card.closest('.card-stage').dataset.depth);
  card.setAttribute('aria-label', liveCardLabel(back, card.dataset.action, value, level));
  card.querySelector('.card-face')?.setAttribute('aria-hidden', String(back));
}
function toggleCard() {
  const card = app.querySelector('.playing-card[data-action="flip"]');
  if (!card) return;
  card.closest('.card-stage')?.classList.remove('drawing', 'shuffling');
  const back = !card.classList.contains('is-backed');
  if (session && routeParts()[0] === 'play') session.backed = back;
  if (routeParts()[0] === 'cards') gallery.backed = back;
  updateFlip(card, back);
}
const shuffle = indexes => {
  const result = [...indexes];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};
function savedPlay(pack, preview) {
  const key = preview ? 'preview/' + pack.slug : pack.slug;
  const entry = storage.get('progress', {})[key];
  return typeof entry === 'number' ? { position: entry } : entry || { position: 0 };
}
function createSession(pack, mode) {
  const preview = mode.startsWith('preview') && !isOwned(pack);
  const cards = preview ? pack.cards.slice(0, pack.previewCount) : pack.cards;
  const normalOrder = cards.map((_, i) => i);
  const random = pack.kind === 'surprise';
  const saved = mode.endsWith('resume') ? savedPlay(pack, preview) : { position: 0 };
  const reusableOrder = random && Array.isArray(saved.order) && saved.order.length === cards.length &&
    new Set(saved.order).size === cards.length && saved.order.every(index => normalOrder.includes(index));
  const drawn = reusableOrder && saved.drawn;
  return {
    key: pack.slug + '/' + mode, pack, preview, cards,
    order: reusableOrder ? saved.order : random ? shuffle(normalOrder) : normalOrder,
    index: Math.min(saved.position, cards.length - 1),
    backed: random && !drawn, phase: drawn ? 'drawn' : 'start', picks: [], answer: '', guess: '',
    rounds: {}, initial: true,
  };
}
const activeCard = state => state.cards[state.order[state.index]];
function rememberProgress(state) {
  storage.set('recent', [state.pack.slug, ...storage.get('recent', []).filter(slug => slug !== state.pack.slug)].slice(0, 7));
  const key = state.preview ? 'preview/' + state.pack.slug : state.pack.slug;
  const progress = storage.get('progress', {});
  const entry = { position: Math.min(state.index, state.cards.length - 1) };
  if (state.pack.kind === 'surprise') {
    entry.order = state.order;
    entry.drawn = state.phase === 'drawn';
  }
  progress[key] = entry;
  storage.set('progress', progress);
}
function resetRound(state) {
  state.backed = state.pack.kind === 'surprise';
  state.phase = 'start';
  state.picks = [];
  state.answer = '';
  state.guess = '';
}
function moveCard(delta, withThrow = true) {
  if (!session) return;
  const index = Math.max(0, Math.min(session.cards.length, session.index + delta));
  if (index === session.index) return;
  if (withThrow) throwGhost(delta > 0 ? -1 : 1);
  const level = activeCard(session)?.level || 0;
  session.index = index;
  resetRound(session);
  rememberProgress(session);
  drawPlayer();
  animateDeal(delta < 0);
  if ((activeCard(session)?.level || 0) > level) signalDepth();
}
function signalDepth() {
  if (motionOn()) app.querySelector('.card-stage')?.classList.add('depth-shift');
}
function restartDeck() {
  session.index = 0;
  session.rounds = {};
  if (session.pack.kind === 'surprise') session.order = shuffle(session.order);
  resetRound(session);
  rememberProgress(session);
  drawPlayer();
  animateShuffle();
}
const sampleFor = kind => {
  if (kind === 'scenarios') return { kind, body: local(packBy('starter-room').scenarios[0].steps[0]), index: 1, total: 4 };
  const pack = galleryPacks.find(item => item.kind === kind);
  const card = pack.cards[0];
  return { kind, body: local(card.body), level: card.level, index: 1, total: pack.cards.length };
};
function playerHead(pack, n, total, exitRoute = packRoute(pack)) {
  return `<header class="player-head"><a href="${exitRoute}" class="icon-button" aria-label="${esc(t('game', 'exitLabel'))}">${icon('close')}</a>
    <div><span>${esc(local(pack.title))}</span>${total ? `<small>${esc(t('game', 'progressLabel', { n, total }))}</small>` : ''}</div>
    <a class="icon-button player-gallery" href="#/cards" aria-label="${esc(say('gallery'))}">${icon('library')}</a></header>
    ${total ? `<div class="play-progress" role="progressbar" aria-label="${esc(t('game', 'progressLabel', { n, total }))}" aria-valuenow="${n}" aria-valuemin="0" aria-valuemax="${total}"><i style="width:${n / total * 100}%"></i></div>` : ''}`;
}
function activeTurn(state, card) {
  const asker = state.index % 2 + 1;
  if (state.pack.kind === 'guess') {
    if (state.phase === 'start') return asker;
    if (state.phase === 'pass' || state.phase === 'guess') return asker === 1 ? 2 : 1;
    return 'both';
  }
  if (state.pack.kind === 'this_or_that') {
    if (card.type === 'task' || state.phase === 'ready' || state.phase === 'revealed') return 'both';
    return state.phase === 'start' ? 1 : 2;
  }
  return asker;
}
function turnStrip(active, scores) {
  if (active === 'both' && !scores) {
    return `<div class="turn-strip shared-turn"><span><i></i><i></i>${esc(say('together'))}</span></div>`;
  }
  return `<div class="turn-strip ${scores ? 'scoreline' : ''}" role="group" aria-label="${esc(say(active === 'both' ? 'together' : 'turnOrder'))}">${[1, 2].map(n => {
    const current = active === 'both' || active === n;
    return `<span class="turn-tag role-${n}" data-active="${current}" ${current ? 'aria-current="true"' : ''}>
      <i aria-hidden="true"></i>${esc(playerName(n))}${scores ? `<b aria-label="${esc(t('game', 'guess.scores'))} ${scores[n - 1]}">${scores[n - 1]}</b>` : ''}
    </span>`;
  }).join('')}</div>`;
}
const secondaryMoves = state => `<div class="play-secondary">${button('previous', t('game', 'back'), 'text-button', state.index ? '' : 'disabled')}${button('skip', t('game', 'skip'), 'text-button')}</div>`;
function playerControls(state, primaryLabel, action = 'next', flip = false) {
  return `<div class="play-actions">
    ${flip ? button('flip', say('flip'), 'quiet flip-control') : ''}
    ${button(action, primaryLabel, 'primary')}
    ${secondaryMoves(state)}
  </div>`;
}
function playerCard(state, card, kind = state.pack.kind, other = {}) {
  return liveCard({
    kind, body: local(card.body), level: card.level, index: state.order[state.index] + 1,
    total: state.cards.length, ...other,
  }, state.backed, state.pack.kind === 'surprise' && state.phase === 'start' ? 'draw' : 'flip');
}
function privateHandoff(state, next, action) {
  return `<div class="handoff-panel panel"><span class="handoff-icon">${icon('lock')}</span><h2>${esc(t('game', 'pass.title'))}</h2><p class="handoff-recipient role-${next}">${esc(t('game', 'pass.to', { name: playerName(next) }))}</p><p class="muted">${esc(t('game', 'pass.hint'))}</p></div>${playerControls(state, t('game', 'ready'), action)}`;
}
function pairedCard(kind, label, value, state, { back = false, revealing = false } = {}) {
  const settings = { kind, body: value, label, index: state.index + 1, total: state.cards.length };
  return `<div class="paired-card ${back ? 'is-backed' : ''} ${revealing ? 'just-revealed' : ''}">
    ${back ? cardFace({ ...settings, body: '' }) : cardFace(settings)}${cardBack(kind)}
  </div>`;
}
function choiceRound(state, card) {
  const kind = state.pack.kind;
  if (card.type === 'task') {
    return `<div class="play-caption">${esc(t('game', 'thisOrThat.surprise'))}</div>
      ${playerCard(state, card, 'surprise', { special: true })}${playerControls(state, t('game', 'next'), 'next', true)}`;
  }
  if (state.phase === 'pass') return privateHandoff(state, 2, 'choice-ready');
  if (state.phase === 'ready' || state.phase === 'revealed') {
    const revealed = state.phase === 'revealed';
    return `<div class="play-caption"><strong class="${revealed ? 'reveal-result' : ''}">${esc(revealed ? t('game', state.picks[0] === state.picks[1] ? 'thisOrThat.match' : 'thisOrThat.differ') : t('game', 'thisOrThat.both'))}</strong>
      ${revealed ? '' : `<span>${esc(t('game', 'thisOrThat.bothHint'))}</span>`}</div>
      <div class="pick-layout">${[0, 1].map(i => `<div class="reveal-slot"><span class="reveal-player role-${i + 1}">${esc(playerName(i + 1))}</span>${pairedCard(kind, null, revealed ? local(card[state.picks[i]]) : '', state, { back: !revealed, revealing: revealed })}</div>`).join('')}</div>
      ${playerControls(state, t('game', revealed ? 'next' : 'thisOrThat.show'), revealed ? 'next' : 'reveal-picks')}`;
  }
  const player = state.phase === 'pick-two' ? 2 : 1;
  return `<div class="play-caption"><strong>${esc(local(card.body))}</strong><span>${esc(t('game', 'thisOrThat.pick', { name: playerName(player) }))}</span></div>
    <div class="pick-layout">${['a', 'b'].map((option, i) => `<button type="button" class="pick-button" data-action="pick" data-value="${option}" aria-label="${esc(local(card[option]))}">${pairedCard(kind, String.fromCharCode(65 + i), local(card[option]), state)}</button>`).join('')}</div>
    ${secondaryMoves(state)}`;
}
function guessRound(state, card) {
  const answerer = state.index % 2 + 1;
  const guesser = answerer === 1 ? 2 : 1;
  const options = card.a && card.b;
  const form = (action, label, submit) => options
    ? `<div class="pick-layout guess-options">${['a', 'b'].map((option, i) => `<button type="button" class="pick-button" data-action="${action}" data-value="${option}" aria-label="${esc(local(card[option]))}">${pairedCard('guess', String.fromCharCode(65 + i), local(card[option]), state)}</button>`).join('')}</div>`
    : `<form data-form="${action}" class="stack compact">
      <label>${esc(label)}<input name="answer" autocomplete="off" maxlength="140" required></label>
      <button type="submit" class="button primary">${esc(submit)}</button></form>`;
  const value = input => options ? local(card[input]) : input;
  if (state.phase === 'pass') return privateHandoff(state, guesser, 'guess-ready');
  if (state.phase === 'guess') return `<div class="play-caption"><strong>${esc(local(card.body))}</strong><span>${esc(t('game', 'guess.guessPrompt', { name: playerName(answerer) }))}</span></div>
      ${form('make-guess', say('makeGuess'), t('game', 'guess.openSaid'))}${secondaryMoves(state)}`;
  if (state.phase === 'sealed' || state.phase === 'revealed' || state.phase === 'scored') {
    const hidden = state.phase === 'sealed';
    const scored = state.phase === 'scored';
    return `<div class="play-caption"><strong>${esc(local(card.body))}</strong>${scored ? `<span class="score-result">${esc(t('game', state.rounds[state.index].right ? 'guess.gotIt' : 'guess.missed'))}</span>` : ''}</div>
      <div class="pick-layout">${pairedCard('guess', t('game', 'guess.answered'), hidden ? '' : value(state.answer), state, { back: hidden, revealing: state.phase === 'revealed' })}
      ${pairedCard('guess', t('game', 'guess.guessed'), value(state.guess), state)}</div>
      ${hidden ? playerControls(state, say('revealAnswer'), 'reveal-answer') : scored ? playerControls(state, t('game', 'next')) :
        `<div class="play-actions"><div class="split">${button('guess-wrong', t('game', 'guess.wrong'), 'quiet')}${button('guess-right', t('game', 'guess.right'), 'primary')}</div>${secondaryMoves(state)}</div>`}`;
  }
  return `<div class="play-caption"><strong>${esc(local(card.body))}</strong><span>${esc(t('game', 'guess.answer', { name: playerName(answerer) }))}</span></div>
    ${form('save-answer', say('secretAnswer'), say('hideAnswer'))}${secondaryMoves(state)}`;
}
function renderPlayer(pack, mode) {
  if (!session || session.key !== pack.slug + '/' + mode) session = createSession(pack, mode);
  const state = session;
  const card = activeCard(state);
  let body;
  if (!card) {
    body = `<div class="finish-panel panel"><span class="handoff-icon">${glyph(pack.kind)}</span><h1>${esc(t('game', state.preview ? 'locked.title' : 'end.title'))}</h1>
      <p>${esc(t('game', state.preview ? 'locked.text' : 'end.text', { n: pack.cards.length - state.cards.length }))}</p>
      ${state.preview ? link(packRoute(pack), t('game', 'locked.cta'), 'primary') : button('restart', t('game', 'playAgain'), 'primary')}
      ${state.preview ? button('restart', t('game', 'locked.again'), 'quiet') : button('previous', t('game', 'back'), 'quiet')}</div>`;
  } else if (pack.kind === 'this_or_that') {
    body = choiceRound(state, card);
  } else if (pack.kind === 'guess') {
    body = guessRound(state, card);
  } else if (pack.kind === 'surprise') {
    const sealed = state.phase === 'start';
    body = `<div class="play-caption"><strong>${esc(t('game', 'surprise.draws', { name: playerName(state.index % 2 + 1) }))}</strong><span>${esc(t('game', 'surprise.left', { n: state.cards.length - state.index - Number(!sealed) }))}</span></div>
      ${playerCard(state, card)}${playerControls(state, t('game', sealed ? 'surprise.draw' : 'surprise.drawNext'), sealed ? 'draw' : 'draw-next', !sealed)}`;
  } else {
    const challenge = pack.kind === 'challenge';
    body = `${challenge ? `<p class="skip-note">${esc(t('game', 'challenge.skipNote'))}</p>` : ''}
      ${playerCard(state, card)}
      ${challenge ? `<div class="play-actions"><div class="split">${button('skip', t('game', 'skip'), 'quiet')}${button('next', t('game', 'done'), 'primary')}</div>
      <div class="play-secondary">${button('previous', t('game', 'back'), 'text-button', state.index ? '' : 'disabled')}${button('flip', say('flip'), 'text-button')}</div></div>`
      : playerControls(state, t('game', 'next'), 'next', true)}`;
  }
  const turn = card ? activeTurn(state, card) : 'both';
  const scores = pack.kind === 'guess' && Object.values(state.rounds).reduce((points, round) => {
    points[round.player - 1] += Number(round.right);
    return points;
  }, [0, 0]);
  return `<main class="player-screen" data-turn="${turn}">${playerHead(pack, Math.min(state.index + 1, state.cards.length), state.cards.length)}
    <div id="play-body" class="play-body ${state.pack.kind === 'challenge' ? 'challenge-player' : ''}">${card ? turnStrip(turn, scores) : ''}${body}</div></main>`;
}
function drawPlayer() {
  const focused = document.activeElement?.dataset.action;
  const old = app.querySelector('.player-screen');
  if (!old || !session) return;
  const template = document.createElement('template');
  const [slug, mode] = session.key.split('/');
  template.innerHTML = renderPlayer(packBy(slug), mode);
  old.replaceWith(template.content);
  const focus = focused && app.querySelector(`[data-action="${focused}"]:not(:disabled)`);
  if (focus && !matchMedia('(pointer: coarse)').matches) focus.focus({ preventScroll: true });
}
function handlePlay(action, value) {
  const state = session;
  if (!state) return;
  switch (action) {
    case 'next':
    case 'skip': return moveCard(1);
    case 'previous': return moveCard(-1);
    case 'restart': return restartDeck();
    case 'draw-next':
      moveCard(1);
      if (activeCard(state)) handlePlay('draw');
      return;
    case 'draw':
      if (state.phase !== 'start') return;
      state.phase = 'drawn';
      state.backed = false;
      rememberProgress(state);
      {
        const card = app.querySelector('.playing-card');
        const stage = card.closest('.card-stage');
        if (motionOn()) {
          stage.classList.add('drawing');
          card.addEventListener('transitionend', () => stage.classList.remove('drawing'), { once: true });
        }
        card.dataset.action = 'flip';
        updateFlip(card, false);
        const actions = app.querySelector('.play-actions');
        actions.outerHTML = playerControls(state, t('game', 'surprise.drawNext'), 'draw-next', true);
        const left = app.querySelector('.play-caption span');
        left.textContent = t('game', 'surprise.left', { n: state.cards.length - state.index - 1 });
        animateShuffle();
      }
      return;
    case 'pick':
      state.picks.push(value);
      state.phase = state.picks.length === 1 ? 'pass' : 'ready';
      break;
    case 'choice-ready': state.phase = 'pick-two'; break;
    case 'reveal-picks':
      state.phase = 'revealed';
      state.rounds[state.index] = { match: state.picks[0] === state.picks[1] };
      break;
    case 'save-answer':
      state.answer = value;
      state.phase = 'pass';
      break;
    case 'guess-ready': state.phase = 'guess'; break;
    case 'make-guess':
      state.guess = value;
      state.phase = 'sealed';
      break;
    case 'reveal-answer': state.phase = 'revealed'; break;
    case 'guess-right':
    case 'guess-wrong':
      state.rounds[state.index] = { right: action === 'guess-right', player: state.index % 2 === 0 ? 2 : 1 };
      state.phase = 'scored';
      break;
    default: return;
  }
  drawPlayer();
  if (['choice-ready', 'guess-ready', 'pick'].includes(action)) animateDeal();
}
function galleryView() {
  const representative = sampleFor(gallery.kind);
  if (gallery.kind === 'questions') {
    const pack = galleryPacks.find(item => item.kind === 'questions' && item.cards.some(card => card.level === gallery.level));
    const index = pack.cards.findIndex(card => card.level === gallery.level);
    Object.assign(representative, { body: local(pack.cards[index].body), level: gallery.level, index: index + 1, total: pack.cards.length });
  }
  const tools = [['gallery-deal', 'deal', 'deal'], ['flip', 'flip', 'flip'], ['gallery-shuffle', 'shuffle', 'shuffle'], ['gallery-throw', 'throw', 'arrow'], ['gallery-back', 'back', 'back']];
  return breadcrumbs(`${pageHead(say('gallery'), say('galleryLead'))}
    <section class="gallery-workbench" aria-label="${esc(say('motion'))}"><div class="workbench-copy"><h2>${esc(say('motion'))}</h2><p>${esc(say('tapCard'))}</p>
      <div class="motion-tools">${tools.map(([action, label, symbol]) => `<button class="button quiet" type="button" data-action="${action}">${icon(symbol)}${esc(label === 'back' ? t('game', 'back') : say(label))}</button>`).join('')}</div>
      <p class="level-controls-label">${esc(say('depth'))}</p>
      <div class="gallery-levels" role="group" aria-label="${esc(say('depth'))}">${[1, 2, 3, 4, 5].map(level => button('gallery-level', String(level), gallery.kind === 'questions' && gallery.level === level ? 'level-button selected' : 'level-button', `data-value="${level}" aria-label="${esc(t('game', 'questions.level', { n: level }))}"`)).join('')}</div>
    </div>${liveCard(representative, gallery.backed)}</section>
    <section class="gallery-section"><h2>${esc(say('backs'))}</h2><div class="back-grid">${kinds.map(kind => `<button class="gallery-back" type="button" data-action="gallery-kind" data-value="${kind}" aria-pressed="${gallery.kind === kind}">${deckArt(kind)}<span>${esc(kindLabel(kind))}</span></button>`).join('')}</div></section>
    <section class="gallery-section"><h2>${esc(say('faces'))}</h2><div class="face-grid">${kinds.map(kind => cardFace(sampleFor(kind))).join('')}</div></section>`, { className: 'gallery-page' });
}
function handleGallery(action, value) {
  const focusAction = document.activeElement?.dataset.action === action;
  if (action === 'gallery-kind') {
    gallery.kind = value;
    gallery.backed = true;
    render({ keepScroll: true });
    app.querySelector('.gallery-workbench').scrollIntoView({ block: 'center', behavior: motionOn() ? 'smooth' : 'instant' });
  } else if (action === 'gallery-level') {
    Object.assign(gallery, { kind: 'questions', level: Number(value), backed: false });
    render({ keepScroll: true });
    animateDeal();
    signalDepth();
  } else if (action === 'gallery-deal') {
    gallery.backed = false;
    updateFlip(app.querySelector('.playing-card'), false);
    animateDeal();
  } else if (action === 'gallery-shuffle') {
    gallery.backed = true;
    updateFlip(app.querySelector('.playing-card'), true);
    animateShuffle();
  } else if (action === 'gallery-throw' || action === 'gallery-back') {
    throwGhost(action === 'gallery-back' ? 1 : -1);
    const offset = action === 'gallery-back' ? kinds.length - 1 : 1;
    gallery.kind = kinds[(kinds.indexOf(gallery.kind) + offset) % kinds.length];
    gallery.backed = false;
    render({ keepScroll: true, keepFlight: true });
    animateDeal(action === 'gallery-back');
  }
  if (focusAction) app.querySelector(`[data-action="${action}"]${value ? '[data-value="' + value + '"]' : ''}`)?.focus({ preventScroll: true });
}
const nowSeconds = state => state.deadline ? Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000)) : state.remaining;
function updateTimer() {
  const output = app.querySelector('#timer-readout');
  if (!roomSession || !output) return;
  const seconds = nowSeconds(roomSession);
  output.textContent = `${two(Math.floor(seconds / 60))}:${two(seconds % 60)}`;
  if (roomSession.deadline && !seconds) {
    roomSession.remaining = 0;
    roomSession.deadline = 0;
    render({ keepScroll: true });
  }
}
function scenarioView(pack, scenario) {
  if (!roomSession || roomSession.key !== scenario.slug) {
    roomSession = { key: scenario.slug, minutes: Math.max(scenario.timer[0], 15), phase: 'intro', step: 0, remaining: 0, deadline: 0 };
  }
  const state = roomSession;
  if (state.phase === 'intro') {
    return breadcrumbs(`<div class="scenario-head">${pageHead(local(scenario.title), local(scenario.tagline), packRoute(pack))}${deckArt('scenarios', 'scenario-art', true)}</div>
      <div class="scenario-detail stack">
        <section><h2>${esc(t('game', 'scenarios.story'))}</h2><p>${esc(local(scenario.intro))}</p></section>
        <section><h2>${esc(say('setup'))}</h2><p>${esc(local(scenario.setup))}</p></section>
        <section><h2>${esc(t('game', 'scenarios.rules'))}</h2><ul class="plain-steps">${local(scenario.rules).split('\n').map(line => `<li>${esc(line)}</li>`).join('')}</ul></section>
        <section><h2>${esc(say('steps'))}</h2><ol class="plain-steps">${scenario.steps.map(step => `<li>${esc(local(step))}</li>`).join('')}</ol></section>
        <section class="panel timer-setting"><h2>${esc(t('game', 'timer.title'))}</h2>
          <div class="time-controls">${iconButton('room-less', t('game', 'timer.less'), 'back')}<output id="minute-output">${state.minutes} min</output>${iconButton('room-more', t('game', 'timer.more'), 'arrow')}</div>
          <input id="room-minutes" type="range" min="10" max="30" value="${state.minutes}" aria-label="${esc(t('game', 'timer.setLabel'))}">
          ${button('room-start', t('game', 'scenarios.begin'), 'primary')}</section>
      </div>`, { narrow: true });
  }
  const finish = state.phase === 'done';
  const seconds = nowSeconds(state);
  return `<main class="player-screen room-player">${playerHead(pack, state.step + 1, scenario.steps.length, packRoute(pack))}
    <div class="play-body">
      ${finish ? `<div class="finish-panel panel"><h1>${esc(t('game', 'scenarios.finished'))}</h1><p>${esc(t('game', 'scenarios.finishedText'))}</p>${link(packRoute(pack), t('game', 'backToPack'), 'primary')}</div>` :
      `<div class="timer-bar"><span>${icon('clock')}<b id="timer-readout">${two(Math.floor(seconds / 60))}:${two(seconds % 60)}</b><span>${esc(t('game', !seconds ? 'timer.up' : state.deadline ? 'timer.running' : 'timer.paused'))}</span></span>
          ${seconds ? button('room-toggle', t('game', state.deadline ? 'timer.pause' : 'timer.resume'), 'quiet') : button('room-reset', t('game', 'timer.reset'), 'quiet')}</div>
        ${liveCard({ kind: 'scenarios', body: local(scenario.steps[state.step]), index: state.step + 1, total: scenario.steps.length })}
        <div class="play-actions">${button('room-next', t('game', state.step === scenario.steps.length - 1 ? 'scenarios.finish' : 'next'), 'primary')}
        <div class="play-secondary">${button('room-prev', t('game', 'back'), 'text-button', state.step ? '' : 'disabled')}${button('room-next', t('game', 'skip'), 'text-button')}${button('flip', say('flip'), 'text-button')}</div></div>`}
    </div></main>`;
}
function handleRoom(action, scenario) {
  const state = roomSession;
  if (!state) return;
  if (action === 'room-less' || action === 'room-more') {
    state.minutes = Math.max(10, Math.min(30, state.minutes + (action === 'room-less' ? -1 : 1)));
    app.querySelector('#room-minutes').value = state.minutes;
    app.querySelector('#minute-output').textContent = state.minutes + ' min';
    return;
  }
  if (action === 'room-start') {
    state.phase = 'play';
    state.remaining = state.minutes * 60;
    state.deadline = Date.now() + state.remaining * 1000;
    render();
    animateDeal();
  } else if (action === 'room-toggle' || action === 'room-reset') {
    if (action === 'room-reset') state.remaining = state.minutes * 60;
    if (state.deadline) {
      state.remaining = nowSeconds(state);
      state.deadline = 0;
    } else state.deadline = Date.now() + state.remaining * 1000;
    render({ keepScroll: true });
  } else if (action === 'room-next' || action === 'room-prev') {
    const delta = action === 'room-next' ? 1 : -1;
    if (state.step + delta < 0) return;
    throwGhost(-delta);
    if (state.step + delta >= scenario.steps.length) {
      state.phase = 'done';
      state.remaining = nowSeconds(state);
      state.deadline = 0;
    } else state.step += delta;
    render({ keepScroll: true, keepFlight: true });
    animateDeal(delta < 0);
  }
}
setInterval(updateTimer, 200);
function dragAction(direction) {
  const route = routeParts()[0];
  if (route === 'cards') handleGallery(direction < 0 ? 'gallery-throw' : 'gallery-back');
  if (route === 'play') moveCard(direction < 0 ? 1 : -1);
  if (route === 'room') {
    const [, packSlug, scenarioSlug] = routeParts();
    const pack = packBy(packSlug);
    const scenario = pack.scenarios.find(item => item.slug === scenarioSlug);
    handleRoom(direction < 0 ? 'room-next' : 'room-prev', scenario);
  }
}
function tiltCard(node, event, box = node.getBoundingClientRect()) {
  const x = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
  const y = Math.min(1, Math.max(0, (event.clientY - box.top) / box.height));
  node.style.setProperty('--tilt-x', ((.5 - y) * 9) + 'deg');
  node.style.setProperty('--tilt-y', ((x - .5) * 12) + 'deg');
  node.style.setProperty('--spot-x', (x * 100) + '%');
  node.style.setProperty('--spot-y', (y * 100) + '%');
  node.classList.add('is-touching');
}
function setDrag(node, x, y) {
  node.style.setProperty('--drag-angle', x * .057 + 'deg');
  node.style.setProperty('--drag-x', x + 'px');
  node.style.setProperty('--drag-y', y * .21 + 'px');
}
function resetDrag(node) {
  setDrag(node, 0, 0);
  node.classList.remove('is-touching');
  node.style.setProperty('--tilt-x', '0deg');
  node.style.setProperty('--tilt-y', '0deg');
}
app.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.button !== 0) return;
  const node = event.target.closest('[data-live]');
  if (!node) return;
  const card = event.target.closest('.playing-card');
  if (!card) return;
  node.closest('.card-stage')?.classList.remove('drawing', 'shuffling');
  for (const animation of node.getAnimations()) animation.cancel();
  for (const old of app.querySelectorAll('.flight')) old.remove();
  const box = node.getBoundingClientRect();
  dragging = { node, card, id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, time: performance.now(), box, moved: false };
  node.classList.remove('settling');
  card.setPointerCapture(event.pointerId);
  if (motionOn()) tiltCard(node, event, box);
});
app.addEventListener('pointermove', event => {
  if (!dragging || dragging.id !== event.pointerId) {
    const node = event.target.closest('[data-live]');
    if (node && motionOn() && event.pointerType === 'mouse') tiltCard(node, event);
    return;
  }
  const drag = dragging;
  if (!drag.node.isConnected) return;
  drag.dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (Math.abs(drag.dx) > 8) drag.moved = true;
  if (motionOn()) {
    tiltCard(drag.node, event, drag.box);
    setDrag(drag.node, drag.dx, dy);
  }
});
function endDrag(event, cancelled = false) {
  if (!dragging || dragging.id !== event.pointerId) return;
  const drag = dragging;
  dragging = null;
  if (!drag.node.isConnected) return;
  const speed = Math.abs(drag.dx) / Math.max(1, performance.now() - drag.time);
  if (drag.moved) suppressCardClick = performance.now() + 260;
  if (!cancelled && (Math.abs(drag.dx) > Math.min(104, drag.box.width * .34) || (Math.abs(drag.dx) > 46 && speed > .62))) {
    dragAction(Math.sign(drag.dx));
  }
  if (drag.node.isConnected) {
    if (drag.moved) drag.node.classList.add('settling');
    resetDrag(drag.node);
  }
}
app.addEventListener('pointerup', event => endDrag(event));
app.addEventListener('pointercancel', event => endDrag(event, true));
app.addEventListener('pointerout', event => {
  const node = event.target.closest('[data-live]');
  if (node && !dragging && !node.contains(event.relatedTarget)) resetDrag(node);
});
window.addEventListener('deviceorientation', event => {
  if (!motionOn() || dragging || typeof event.gamma !== 'number' || typeof event.beta !== 'number') return;
  const node = app.querySelector('[data-live]');
  if (!node) return;
  const horizontal = Math.max(-6, Math.min(6, event.gamma * .17));
  const vertical = Math.max(-4, Math.min(4, (event.beta - 35) * .10));
  node.classList.add('tilt-reading');
  node.style.setProperty('--tilt-y', horizontal + 'deg');
  node.style.setProperty('--tilt-x', vertical + 'deg');
  node.style.setProperty('--spot-x', (50 + horizontal * 5) + '%');
  node.style.setProperty('--spot-y', (50 - vertical * 5) + '%');
});

let fanGesture;
function setFan(deck, fanned) {
  deck.classList.toggle('is-fanned', fanned);
  const control = app.querySelector('[data-action="fan"]');
  control.textContent = say(fanned ? 'stack' : 'fan');
  control.setAttribute('aria-expanded', String(fanned));
}
app.addEventListener('pointerdown', event => {
  const deck = event.target.closest('.pack-art');
  if (!deck || !event.isPrimary || event.button !== 0) return;
  fanGesture = { deck, id: event.pointerId, start: event.clientX, dx: 0 };
  deck.setPointerCapture(event.pointerId);
});
app.addEventListener('pointermove', event => {
  if (fanGesture?.id !== event.pointerId) return;
  const { deck, start } = fanGesture;
  fanGesture.dx = event.clientX - start;
  if (motionOn() && Math.abs(fanGesture.dx) > 4) {
    deck.classList.add('fanning');
    const distance = Math.min(1, Math.abs(fanGesture.dx) / 85);
    deck.style.setProperty('--fan', deck.classList.contains('is-fanned') ? 1 - distance : distance);
  }
});
function finishFan(event, cancelled = false) {
  if (fanGesture?.id !== event.pointerId) return;
  const { deck, dx } = fanGesture;
  fanGesture = null;
  if (!deck.isConnected) return;
  deck.classList.remove('fanning');
  deck.style.removeProperty('--fan');
  if (!cancelled && Math.abs(dx) >= 38) setFan(deck, !deck.classList.contains('is-fanned'));
}
app.addEventListener('pointerup', event => finishFan(event));
app.addEventListener('pointercancel', event => finishFan(event, true));

