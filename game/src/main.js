// Emberfall Duels — an original two-hero card battler.
// You are the Ember Warden. Spend mana to summon creatures and cast spells,
// trade attacks through the rival's guards, and bring the Ashen Rival to 0 life
// before your own flame goes out. Static files only: no network, no library.

const POOL = [
  { id:'imp',    name:'Ember Imp',    cost:1, atk:2, hp:1, suit:'♥', glyph:'♨', c:['#ff9a3c','#c23b12'], kind:'minion', rush:true,  text:'Rush — can attack the turn it arrives.' },
  { id:'sprite', name:'Tide Sprite',  cost:1, atk:1, hp:3, suit:'♣', glyph:'≈', c:['#2ec4b6','#14586e'], kind:'minion', text:'On arrival: restore 2 life to your hero.', onPlay:'heal2' },
  { id:'pup',    name:'Stone Pup',    cost:2, atk:2, hp:3, suit:'♦', glyph:'⬢', c:['#b08968','#5e4630'], kind:'minion', guard:true, text:'Guard — enemies must attack this first.' },
  { id:'archer', name:'Gale Archer',  cost:2, atk:3, hp:2, suit:'♠', glyph:'➶', c:['#7cc7ff','#2b4c9b'], kind:'minion', text:'A clean shot from the high wind.' },
  { id:'fox',    name:'Night Fox',    cost:3, atk:4, hp:2, suit:'♠', glyph:'☾', c:['#6b4a9e','#241239'], kind:'minion', rush:true, text:'Rush — can attack the turn it arrives.' },
  { id:'cleric', name:'Sun Cleric',   cost:3, atk:2, hp:4, suit:'♥', glyph:'☀', c:['#ffd28a','#d97b16'], kind:'minion', text:'On arrival: restore 4 life to your hero.', onPlay:'heal4' },
  { id:'golem',  name:'Moss Golem',   cost:3, atk:3, hp:5, suit:'♣', glyph:'♧', c:['#5da85d','#274d27'], kind:'minion', guard:true, text:'Guard — enemies must attack this first.' },
  { id:'knight', name:'Storm Knight', cost:4, atk:4, hp:4, suit:'♦', glyph:'⚔', c:['#9db4ff','#3c3f8f'], kind:'minion', text:'Plate that hums before thunder.' },
  { id:'phoenix',name:'Ash Phoenix',  cost:5, atk:5, hp:4, suit:'♥', glyph:'✦', c:['#ffb03c','#a31d5e'], kind:'minion', rush:true, text:'Rush — can attack the turn it arrives.' },
  { id:'titan',  name:'Iron Titan',   cost:6, atk:6, hp:7, suit:'♦', glyph:'♜', c:['#c9ccd6','#4a4e69'], kind:'minion', guard:true, text:'Guard — enemies must attack this first.' },
  { id:'bolt',   name:'Ember Bolt',   cost:1, suit:'♥', glyph:'⚡', c:['#ff7a3c','#7a2d12'], kind:'spell', text:'Deal 3 damage to any hero or creature.', spell:'bolt' },
  { id:'ward',   name:'Aegis Ward',   cost:2, suit:'♣', glyph:'⛨', c:['#2ec4b6','#0b2a2e'], kind:'spell', text:'Gain 6 shield. Shield absorbs damage first.', spell:'ward' },
  { id:'insight',name:'Deep Insight', cost:2, suit:'♠', glyph:'✎', c:['#b18fe0','#3a2160'], kind:'spell', text:'Draw 2 cards.', spell:'draw' },
  { id:'nova',   name:'Ember Nova',   cost:4, suit:'♥', glyph:'✸', c:['#ff5a5a','#6e1030'], kind:'spell', text:'Deal 2 damage to every enemy creature.', spell:'nova' },
];
const byId = Object.fromEntries(POOL.map(c => [c.id, c]));
const DECK_RECIPE = ['imp','imp','sprite','sprite','pup','pup','archer','archer','fox','cleric','golem','golem',
  'knight','knight','phoenix','titan','bolt','bolt','ward','insight','insight','nova','archer','fox'];

let uid = 1;
let S = null;           // whole game state
let soundOn = true;
let audio = null;

function rng(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
function shuffle(deck, rand) { for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; } return deck; }
function makeDeck(rand) { return shuffle(DECK_RECIPE.map(id => ({ ...byId[id], uid: uid++ })), rand); }
function hero(name, sub, hp) { return { name, sub, hp, maxHp: hp, shield: 0, mana: 0, maxMana: 0, hand: [], deck: [], board: [], fatigue: 0 }; }

function newGame(difficulty = 'normal', seed = Date.now() % 100000) {
  const rand = rng(seed);
  const foeHp = difficulty === 'easy' ? 24 : difficulty === 'hard' ? 36 : 30;
  S = {
    screen: 'play', difficulty, turn: 1, active: 'you', selected: null, targeting: null,
    log: 'Your move. Play a card, then end your turn.',
    you: hero('Ember Warden', 'Keeper of the last flame', 30),
    foe: hero('Ashen Rival', 'Heir of the cold hearth', foeHp),
    stats: { dealt: 0, taken: 0, played: 0 },
    rand,
  };
  S.you.deck = makeDeck(rand); S.foe.deck = makeDeck(rand);
  for (let i = 0; i < 4; i++) { draw(S.you); draw(S.foe); }
  startTurn('you', true);
  render();
}

function draw(h) {
  if (h.deck.length === 0) { h.fatigue++; damageHero(h, h.fatigue, 'fatigue'); return; }
  if (h.hand.length < 8) h.hand.push(h.deck.pop()); else h.deck.pop();
}
function startTurn(who, first = false) {
  const h = S[who];
  S.active = who; S.selected = null; S.targeting = null;
  h.maxMana = Math.min(10, h.maxMana + 1);
  h.mana = h.maxMana + (who === 'foe' && S.difficulty === 'hard' && S.turn > 3 ? 1 : 0);
  h.board.forEach(m => { m.ready = true; });
  if (!first) draw(h);
  if (who === 'you') S.log = `Turn ${S.turn} — ${h.mana} mana. Your move.`;
}
function damageHero(h, n, why = '') {
  const absorbed = Math.min(h.shield, n);
  h.shield -= absorbed; h.hp -= (n - absorbed);
  if (h === S.foe) S.stats.dealt += n; else S.stats.taken += n;
  if (why) S.log = `${h.name} takes ${n} ${why} damage.`;
  checkEnd();
}
function damageMinion(m, n) { m.hp -= n; }
function sweep() {
  for (const who of ['you', 'foe']) {
    const dead = S[who].board.filter(m => m.hp <= 0);
    if (dead.length) S.log = dead.map(m => m.name).join(', ') + ' falls.';
    S[who].board = S[who].board.filter(m => m.hp > 0);
  }
}
function checkEnd() {
  if (S.screen !== 'play') return;
  if (S.foe.hp <= 0) { S.screen = 'win'; S.log = 'The Ashen Rival\'s flame goes out.'; tone(660, .3); tone(880, .45, .15); }
  else if (S.you.hp <= 0) { S.screen = 'loss'; S.log = 'Your flame gutters and dies.'; tone(220, .5); }
}

function tone(freq, dur = .12, delay = 0) {
  if (!soundOn) return;
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(.12, audio.currentTime + delay);
    g.gain.exponentialRampToValueAtTime(.001, audio.currentTime + delay + dur);
    o.connect(g).connect(audio.destination);
    o.start(audio.currentTime + delay); o.stop(audio.currentTime + delay + dur);
  } catch { /* sound is decoration */ }
}
function floater(text, x, y, color = '#ff8f6b') {
  const el = document.createElement('div');
  el.className = 'floater'; el.textContent = text; el.style.left = x + 'px'; el.style.top = y + 'px'; el.style.color = color;
  document.body.appendChild(el); setTimeout(() => el.remove(), 1050);
}

// ---------- playing cards ----------
function playCard(who, cardUid) {
  const h = S[who], i = h.hand.findIndex(c => c.uid === cardUid);
  if (i < 0) return false;
  const card = h.hand[i];
  if (card.cost > h.mana) { if (who === 'you') S.log = 'Not enough mana for ' + card.name + '.'; render(); return false; }
  if (card.kind === 'minion' && h.board.length >= 5) { if (who === 'you') S.log = 'Your board is full (5 creatures).'; render(); return false; }
  if (card.kind === 'spell' && card.spell === 'bolt' && who === 'you' && !S.targeting) {
    S.selected = cardUid; S.targeting = 'bolt'; S.log = 'Ember Bolt: choose a hero or creature to strike for 3.'; render(); return true;
  }
  h.mana -= card.cost; h.hand.splice(i, 1);
  if (who === 'you') S.stats.played++;
  if (card.kind === 'minion') {
    const m = { ...card, maxHp: card.hp, ready: !!card.rush, justPlayed: !card.rush };
    h.board.push(m);
    S.log = `${h.name} summons ${card.name} (${card.atk}/${card.hp})${card.rush ? ' — it can attack now!' : ''}.`;
    if (card.onPlay === 'heal2') { h.hp = Math.min(h.maxHp, h.hp + 2); S.log += ` ${h.name} restores 2 life.`; }
    if (card.onPlay === 'heal4') { h.hp = Math.min(h.maxHp, h.hp + 4); S.log += ` ${h.name} restores 4 life.`; }
    tone(who === 'you' ? 520 : 330);
  } else {
    castSpell(who, card);
  }
  S.selected = null; S.targeting = null;
  sweep(); checkEnd(); render();
  return true;
}
function castSpell(who, card, target = null) {
  const h = S[who], enemy = S[who === 'you' ? 'foe' : 'you'];
  if (card.spell === 'ward') { h.shield += 6; S.log = `${h.name} raises an Aegis Ward (+6 shield).`; }
  if (card.spell === 'draw') { draw(h); draw(h); S.log = `${h.name} draws 2 cards.`; }
  if (card.spell === 'nova') { enemy.board.forEach(m => damageMinion(m, 2)); S.log = `Ember Nova scorches every enemy creature for 2.`; }
  if (card.spell === 'bolt') {
    if (target && target.hero) { damageHero(target.hero, 3); S.log = `Ember Bolt hits ${target.hero.name} for 3.`; }
    else if (target && target.minion) { damageMinion(target.minion, 3); S.log = `Ember Bolt hits ${target.minion.name} for 3.`; }
    else { damageHero(enemy, 3); S.log = `Ember Bolt hits ${enemy.name} for 3.`; }
  }
  tone(740, .16);
}
function resolveBolt(target) {
  const card = S.you.hand.find(c => c.uid === S.selected);
  if (!card) return;
  S.you.mana -= card.cost;
  S.you.hand = S.you.hand.filter(c => c.uid !== card.uid);
  S.stats.played++;
  castSpell('you', card, target);
  S.selected = null; S.targeting = null;
  sweep(); checkEnd(); render();
}

// ---------- combat ----------
function guardsOf(who) { return S[who].board.filter(m => m.guard); }
function attack(who, attackerUid, target) {
  const h = S[who], enemyWho = who === 'you' ? 'foe' : 'you', enemy = S[enemyWho];
  const a = h.board.find(m => m.uid === attackerUid);
  if (!a || !a.ready) return;
  const guards = guardsOf(enemyWho);
  if (guards.length && !(target.minion && target.minion.guard)) {
    if (who === 'you') { S.log = 'A Guard blocks the way — attack the Guard first.'; render(); }
    return;
  }
  a.ready = false;
  if (target.hero) {
    damageHero(enemy, a.atk);
    S.log = `${a.name} strikes ${enemy.name} for ${a.atk}.`;
  } else {
    const d = target.minion;
    damageMinion(d, a.atk); damageMinion(a, d.atk);
    S.log = `${a.name} (${a.atk}/${a.hp}) trades with ${d.name} (${d.atk}/${d.hp}).`;
  }
  tone(180, .14);
  S.selected = null;
  sweep(); checkEnd(); render();
}

// ---------- rival AI ----------
function aiTurn() {
  if (S.screen !== 'play') return;
  const foe = S.foe;
  let guard = 0;
  const step = () => {
    if (S.screen !== 'play' || guard++ > 24) return finishAi();
    // play the most expensive affordable card; bolt goes at a big threat or your face
    const affordable = foe.hand.filter(c => c.cost <= foe.mana && (c.kind !== 'minion' || foe.board.length < 5))
      .sort((a, b) => b.cost - a.cost);
    if (affordable.length) {
      const card = affordable[0];
      if (card.spell === 'bolt') {
        foe.mana -= card.cost; foe.hand = foe.hand.filter(c => c.uid !== card.uid);
        const threat = [...S.you.board].sort((a, b) => b.atk - a.atk)[0];
        castSpell('foe', card, threat && threat.atk >= 4 ? { minion: threat } : { hero: S.you });
        sweep(); checkEnd(); render();
      } else if (card.spell === 'nova' && S.you.board.length < 2) {
        // hold the nova for a wider board; play something else if possible
        const other = affordable.find(c => c.spell !== 'nova');
        if (!other) return aiAttack(step);
        playCard('foe', other.uid);
      } else {
        playCard('foe', card.uid);
      }
      return setTimeout(step, 620);
    }
    aiAttack(step);
  };
  const aiAttack = (next) => {
    const ready = foe.board.filter(m => m.ready && m.atk > 0);
    if (!ready.length) return finishAi();
    const a = ready[0];
    const guards = guardsOf('you');
    let target;
    if (guards.length) target = { minion: guards.sort((x, y) => x.hp - y.hp)[0] };
    else {
      const killable = S.you.board.filter(m => m.hp <= a.atk && m.atk >= 3).sort((x, y) => y.atk - x.atk)[0];
      target = killable && S.difficulty !== 'easy' ? { minion: killable } : { hero: S.you };
    }
    attack('foe', a.uid, target);
    setTimeout(next, 620);
  };
  const finishAi = () => {
    if (S.screen !== 'play') { render(); return; }
    S.turn++;
    startTurn('you');
    render();
  };
  setTimeout(step, 650);
}
function endTurn() {
  if (S.active !== 'you' || S.screen !== 'play') return;
  S.selected = null; S.targeting = null;
  startTurn('foe');
  S.log = 'The Ashen Rival takes his turn…';
  render();
  aiTurn();
}

// ---------- rendering ----------
const app = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

function cardHtml(c, cls = '', extra = '') {
  const stats = c.kind === 'minion'
    ? `<div class="stats"><span class="atk">⚔ ${c.atk}</span><span class="life ${c.hp < (c.maxHp || c.hp) ? 'hurt' : ''}">♥ ${c.hp}</span></div>` : '';
  const tag = c.guard ? '<span class="tag">GUARD</span>' : c.rush ? '<span class="tag">RUSH</span>' : '';
  return `<div class="card ${c.kind === 'spell' ? 'spell' : ''} ${cls}" style="--c1:${c.c[0]};--c2:${c.c[1]}" ${extra}>
    <span class="cost">${c.cost}</span><span class="suit">${c.suit}</span>
    <div class="name">${esc(c.name)}</div>
    <div class="art">${c.glyph}</div>
    <div class="text">${esc(c.text)}</div>${tag}${stats}</div>`;
}
function heroHtml(who) {
  const h = S[who], isFoe = who === 'foe';
  const mana = '◆'.repeat(Math.max(0, h.mana)) + '◇'.repeat(Math.max(0, h.maxMana - h.mana));
  return `<div class="hero ${S.active === who && S.screen === 'play' ? 'active' : ''}" data-hero="${who}" title="${isFoe ? 'Click to attack / target' : ''}">
    <div class="avatar ${isFoe ? 'foe' : ''}">${isFoe ? '♞' : '♜'}</div>
    <div><h2>${esc(h.name)}</h2><div class="sub">${esc(h.sub)}</div><div class="mana" title="Mana">${mana} ${h.mana}/${h.maxMana}</div></div>
    <div class="deckinfo">Deck ${h.deck.length} · Hand ${h.hand.length}<br>Board ${h.board.length}/5</div>
    <div class="hp"><div class="num">♥ ${h.hp}</div>${h.shield ? `<div class="shield">⛨ shield ${h.shield}</div>` : ''}</div>
  </div>`;
}
function laneHtml(who) {
  const h = S[who];
  if (!h.board.length) return `<div class="lane"><span class="empty">${who === 'foe' ? 'The rival\'s creatures will stand here' : 'Your creatures will stand here — play a card below'}</span></div>`;
  const targetable = who === 'foe' && (S.targeting === 'bolt' || (S.selected && S.you.board.some(m => m.uid === S.selected && m.ready)));
  return `<div class="lane">${h.board.map(m => cardHtml(m,
    `minion ${who === 'foe' ? 'foe-card' : ''} ${who === 'you' && m.ready && S.active === 'you' ? 'ready' : ''} ${S.selected === m.uid ? 'selected' : ''} ${targetable ? 'targetable' : ''}`,
    `data-minion="${who}:${m.uid}" title="${esc(m.name)} — ${m.atk} attack, ${m.hp} life${m.guard ? ', Guard' : ''}${m.rush ? ', Rush' : ''}"`)).join('')}</div>`;
}
function render() {
  if (!S || S.screen === 'title') return renderTitle();
  const playable = c => S.active === 'you' && c.cost <= S.you.mana && (c.kind !== 'minion' || S.you.board.length < 5);
  app.innerHTML = `<div class="board">
    <div class="foehand">${S.foe.hand.map(() => '<div class="card back">✦</div>').join('') || '<span class="hint">Rival hand empty</span>'}</div>
    ${heroHtml('foe')}
    ${laneHtml('foe')}
    <div class="mid"><span class="turn">⚔ Turn ${S.turn}</span><div class="log">${esc(S.log)}</div>
      <button class="endturn" id="end" ${S.active !== 'you' || S.screen !== 'play' ? 'disabled' : ''}>End turn ▸</button></div>
    ${laneHtml('you')}
    ${heroHtml('you')}
    <div class="hand">${S.you.hand.map(c => cardHtml(c, `${playable(c) ? 'playable' : ''} ${S.selected === c.uid ? 'selected' : ''}`,
      `data-hand="${c.uid}" title="${esc(c.name)} — cost ${c.cost}${playable(c) ? ', click to play' : ''}" style="--c1:${c.c[0]};--c2:${c.c[1]};${playable(c) ? '' : 'opacity:.55'}"`)).join('') || '<span class="hint">Your hand is empty — end the turn to draw.</span>'}</div>
    <div class="hint">Click a glowing card to play it · click a ready creature (green ring), then an enemy creature or the rival hero, to attack · Guards must be attacked first · keys 1–8 play cards, Enter ends turn · <a href="#" id="sound" style="color:#e8b34b">sound ${soundOn ? 'on' : 'off'}</a> · <a href="#" id="restart" style="color:#e8b34b">restart</a></div>
  </div>
  ${S.screen === 'win' || S.screen === 'loss' ? overlayHtml() : ''}`;
  bindBoard();
}
function overlayHtml() {
  const win = S.screen === 'win';
  return `<div class="overlay"><div class="panel">
    <div class="glyph">${win ? '♛' : '☠'}</div>
    <h1>${win ? 'Victory!' : 'Defeat'}</h1>
    <p>${win ? 'The Ashen Rival kneels in cold ash. The last flame is yours — this time.'
             : 'Your flame gutters out over the cold hearth. Shuffle up and duel again.'}</p>
    <div class="statsrow">
      <span><b>${S.turn}</b>turns</span><span><b>${S.stats.dealt}</b>damage dealt</span>
      <span><b>${S.stats.played}</b>cards played</span><span><b>${Math.max(0, S.you.hp)}</b>life left</span>
    </div>
    <button class="big" id="again">Duel again</button>
  </div></div>`;
}
function renderTitle() {
  const fan = ['phoenix', 'golem', 'bolt', 'knight', 'fox'].map((id, i) =>
    cardHtml({ ...byId[id] }, '', `style="--r:${(i - 2) * 7}deg;--y:${Math.abs(i - 2) * 12}px;--c1:${byId[id].c[0]};--c2:${byId[id].c[1]}"`)).join('');
  app.innerHTML = `<div class="title">
    <div class="suits">♠ ♥ ♦ ♣</div>
    <h1>EMBERFALL<br><em>DUELS</em></h1>
    <p>A two-hero card battler. Summon creatures, hide behind Guards, spend every
       drop of mana — and snuff out the Ashen Rival before he snuffs out you.</p>
    <div class="fan">${fan}</div>
    <div class="diff">${['easy', 'normal', 'hard'].map(d =>
      `<button data-diff="${d}" class="${(S?.difficulty || 'normal') === d ? 'on' : ''}">${d[0].toUpperCase() + d.slice(1)}${d === 'easy' ? ' · rival 24♥' : d === 'hard' ? ' · rival 36♥ +mana' : ' · rival 30♥'}</button>`).join('')}</div>
    <button class="big" id="start">⚔ Start the duel</button>
    <div class="rules"><b>How to play:</b> each turn your mana grows by 1 (up to 10) and refills, and you draw a card.
      Click a card to play it. Creatures attack from the next turn unless they have <b>Rush</b>;
      <b>Guards</b> must be attacked before anything behind them. Creatures deal their ⚔ to each other when they fight.
      Bring the rival from 30♥ to 0 — but watch your own life, and your empty deck: fatigue bites.</div>
  </div>`;
  app.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { S = { screen: 'title', difficulty: b.dataset.diff }; renderTitle(); });
  document.getElementById('start').onclick = () => { tone(520); newGame(S?.difficulty || 'normal'); };
}
function bindBoard() {
  const end = document.getElementById('end');
  if (end) end.onclick = endTurn;
  const again = document.getElementById('again');
  if (again) again.onclick = () => newGame(S.difficulty);
  const sound = document.getElementById('sound');
  if (sound) sound.onclick = e => { e.preventDefault(); soundOn = !soundOn; render(); };
  const restart = document.getElementById('restart');
  if (restart) restart.onclick = e => { e.preventDefault(); newGame(S.difficulty); };

  app.querySelectorAll('[data-hand]').forEach(el => el.onclick = () => {
    if (S.active !== 'you' || S.screen !== 'play') return;
    playCard('you', Number(el.dataset.hand));
  });
  app.querySelectorAll('[data-minion]').forEach(el => el.onclick = ev => {
    if (S.active !== 'you' || S.screen !== 'play') return;
    const [who, id] = el.dataset.minion.split(':');
    const m = S[who].board.find(x => x.uid === Number(id));
    if (!m) return;
    if (S.targeting === 'bolt') { floater('-3', ev.clientX, ev.clientY); return resolveBolt({ minion: m }); }
    if (who === 'you') {
      if (!m.ready) { S.log = m.justPlayed ? m.name + ' just arrived — it attacks next turn (Rush creatures attack at once).' : m.name + ' has already attacked this turn.'; render(); return; }
      S.selected = S.selected === m.uid ? null : m.uid;
      S.log = S.selected ? `${m.name} ready — click an enemy creature or the rival hero.` : 'Attack cancelled.';
      render(); return;
    }
    const attacker = S.you.board.find(x => x.uid === S.selected && x.ready);
    if (attacker) { floater('-' + attacker.atk, ev.clientX, ev.clientY); attack('you', attacker.uid, { minion: m }); }
  });
  app.querySelectorAll('[data-hero]').forEach(el => el.onclick = ev => {
    if (S.active !== 'you' || S.screen !== 'play') return;
    const who = el.dataset.hero;
    if (S.targeting === 'bolt') { floater('-3', ev.clientX, ev.clientY); return resolveBolt({ hero: S[who] }); }
    if (who !== 'foe') return;
    const attacker = S.you.board.find(x => x.uid === S.selected && x.ready);
    if (attacker) { floater('-' + attacker.atk, ev.clientX, ev.clientY); attack('you', attacker.uid, { hero: S.foe }); }
  });
}
document.addEventListener('keydown', e => {
  if (!S || S.screen === 'title') { if (e.key === 'Enter') newGame(S?.difficulty || 'normal'); return; }
  if (S.screen !== 'play') { if (e.key === 'Enter') newGame(S.difficulty); return; }
  if (e.key === 'Enter') endTurn();
  if (e.key === 'Escape') { S.selected = null; S.targeting = null; render(); }
  const n = Number(e.key);
  if (n >= 1 && n <= S.you.hand.length && S.active === 'you') playCard('you', S.you.hand[n - 1].uid);
});

// ---------- screenshot states (?shot=title|play|win|loss&seed=1) ----------
function shotState(kind) {
  newGame('normal', 7);
  if (kind === 'title') { S = { screen: 'title', difficulty: 'normal' }; renderTitle(); return; }
  const put = (who, id, ready) => { const c = byId[id]; S[who].board.push({ ...c, uid: uid++, maxHp: c.hp, ready }); };
  S.turn = 6; S.you.hp = 24; S.you.shield = 4; S.foe.hp = 19;
  S.you.maxMana = 6; S.you.mana = 4; S.foe.maxMana = 6; S.foe.mana = 1;
  put('foe', 'golem', false); put('foe', 'archer', false); put('foe', 'fox', false);
  S.foe.board[0].hp = 3;
  put('you', 'knight', true); put('you', 'pup', true); put('you', 'phoenix', true);
  S.you.hand = ['bolt', 'cleric', 'nova', 'imp', 'titan'].map(id => ({ ...byId[id], uid: uid++ }));
  S.foe.hand = S.foe.hand.slice(0, 3);
  S.log = 'Turn 6 — your Phoenix can strike now. The rival\'s Moss Golem Guard blocks the way.';
  if (kind === 'win') { S.foe.hp = 0; S.screen = 'win'; S.stats = { dealt: 34, taken: 9, played: 14 }; }
  if (kind === 'loss') { S.you.hp = 0; S.screen = 'loss'; S.stats = { dealt: 21, taken: 33, played: 12 }; }
  render();
}
const params = new URLSearchParams(location.search);
if (params.get('shot')) shotState(params.get('shot'));
else { S = { screen: 'title', difficulty: 'normal' }; renderTitle(); }
