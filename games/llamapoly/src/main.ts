// Llamapoly: the kid against 1-3 computer llamas. This file runs the screens and the kid's choices;
// the rules are in sim/ (no DOM), the board drawing in ui/view.ts.
import { BUILD, startPwa, reloadForUpdate } from '../../../shared/pwa';
import { gameStorage } from '../../../shared/storage';
import { goToArcade } from '../../../shared/home';
import { unlock } from '../../../shared/sfx';
import { SPACES, GROUPS, PEN_FINE, mortgageValue, unmortgageCost } from './sim/board';
import {
  Game, Trade, BANK, HOTEL, newGame, ownedBy, money, whyNotBuild, build, canSell, sell, canMortgage, mortgage,
  canUnmortgage, unmortgage, raisable, netWorth, tradeable, whyNotTrade, applyTrade, alive, hasSet, rent, tradeFees,
} from './sim/rules';
import { playTurn, Decider, Env, Ev, PenChoice, Auction } from './sim/turn';
import { aiDecider, aiAccepts } from './sim/ai';
import { buildBoard, render, setDice, setMsg, floatCash, deedCard, shownPos, setCurrent, token } from './ui/view';
import { sfx } from './ui/sfx';

const store = gameStorage('llamapoly');
const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;
let updateReady = false;
let fast = store.load<boolean>('fast') ?? false;
const wait = (ms: number) => new Promise((r) => setTimeout(r, fast ? ms * 0.45 : ms));

// ---- layout ----
function fit() {
  const sideW = Math.min(400, Math.max(260, window.innerWidth * 0.32));
  const size = Math.floor(Math.min(window.innerHeight - 14, window.innerWidth - sideW - 30));
  document.documentElement.style.setProperty('--b', `${Math.max(280, size)}px`);
}
window.addEventListener('resize', fit);
fit();
$('#build').textContent = `build ${BUILD}`;
window.addEventListener('pointerdown', unlock);

// ---- buttons in the side panel ----
interface Btn { v: string; label: string; cls?: string; off?: boolean }
const btnHtml = (b: Btn) => `<button class="btn ${b.cls ?? ''}" data-v="${b.v}" ${b.off ? 'disabled' : ''}>${b.label}</button>`;

let resolveAsk: ((v: string) => void) | null = null;
function ask(prompt: string, btns: Btn[]): Promise<string> {
  $('#prompt').textContent = prompt;
  $('#actions').innerHTML = btns.map(btnHtml).join('');
  return new Promise((r) => (resolveAsk = r));
}
function clearAsk(prompt = '') {
  $('#prompt').textContent = prompt;
  $('#actions').innerHTML = '';
  resolveAsk = null;
}
$('#actions').addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b || b.disabled || !resolveAsk) return;
  const r = resolveAsk;
  clearAsk();
  r(b.dataset.v!);
});

// ---- pop-ups ----
const modalEl = $('#modal');
let modalClick: ((v: string, el: HTMLElement) => void) | null = null;
function openModal(html: string, onClick: (v: string, el: HTMLElement) => void) {
  // Redrawing a pop-up that's already open (after a tap inside it) shouldn't play the pop-in again.
  const scroll = modalEl.querySelector('.box')?.scrollTop ?? 0;
  modalEl.innerHTML = `<div class="box${modalEl.hidden ? '' : ' still'}">${html}</div>`;
  modalEl.querySelector('.box')!.scrollTop = scroll;
  modalEl.hidden = false;
  modalClick = onClick;
}
function closeModal() {
  modalEl.hidden = true;
  modalEl.innerHTML = '';
  modalClick = null;
}
modalEl.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('[data-v]') as HTMLElement | null;
  if (b && !(b as HTMLButtonElement).disabled && modalClick) modalClick(b.dataset.v!, b);
  else if (e.target === modalEl && infoOpen) closeModal();
});
/** A pop-up with buttons: resolves with the button pressed. */
function choose(html: string, btns: Btn[]): Promise<string> {
  return new Promise((r) => openModal(`${html}<div class="row">${btns.map(btnHtml).join('')}</div>`, (v) => {
    closeModal();
    r(v);
  }));
}

// Enter / Space presses the main button (for the Mac).
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Enter' && e.code !== 'Space') return;
  const b = (modalEl.hidden ? $('#actions') : modalEl).querySelector('button:not(:disabled)') as HTMLButtonElement | null;
  if (b) { e.preventDefault(); b.click(); }
});

// Tap a space to see its card (when nothing else is open).
let infoOpen = false;
let game: Game | null = null;
function showInfo(i: number) {
  if (!game || !modalEl.hidden) return;
  infoOpen = true;
  openModal(`${deedCard(game, i)}<div class="row">${btnHtml({ v: 'ok', label: 'OK', cls: 'go' })}</div>`, () => {
    infoOpen = false;
    closeModal();
  });
}

const placeList = (list: number[]) => list.map((i) => `${SPACES[i].emoji} ${SPACES[i].name}`).join(', ');

// ---- my places: build, sell, mortgage ----
function placesModal(g: Game, pid: number, note = ''): Promise<void> {
  return new Promise((done) => {
    const draw = () => {
      const p = g.players[pid];
      const mine = ownedBy(g, pid);
      const rows = mine.map((i) => {
        const s = SPACES[i];
        const d = g.deeds[i];
        const color = s.group ? GROUPS[s.group].color : s.kind === 'train' ? '#bbb' : '#9fe';
        const status = d.mortgaged ? 'mortgaged' : d.houses === HOTEL ? '🏨 hotel' : d.houses ? '🏠'.repeat(d.houses) : '';
        const rentNow = s.kind === 'prop' && !d.mortgaged ? ` · rent ${money(rent(g, i, 7))}` : '';
        const btns: Btn[] = [];
        let why = '';
        if (s.kind === 'prop' && hasSet(g, pid, s.group!)) {
          const w = whyNotBuild(g, pid, i);
          if (d.houses < HOTEL) btns.push({ v: `build:${i}`, label: `+${d.houses === 4 ? '🏨' : '🏠'} ${money(s.house!)}`, cls: 'small go', off: !!w });
          if (w && d.houses < HOTEL) why = w;
          if (canSell(g, pid, i)) btns.push({ v: `sell:${i}`, label: `Sell ${d.houses === HOTEL ? '🏨' : '🏠'} +${money(s.house! / 2)}`, cls: 'small' });
        }
        if (canMortgage(g, pid, i)) btns.push({ v: `mort:${i}`, label: `Mortgage +${money(mortgageValue(i))}`, cls: 'small blue' });
        if (d.mortgaged) btns.push({ v: `unmort:${i}`, label: `Pay back ${money(unmortgageCost(i))}`, cls: 'small', off: !canUnmortgage(g, pid, i) });
        return `<div class="place"><div class="sw" style="--c:${color}"></div><div class="pn">${s.emoji} ${s.name}<small>${status}${rentNow}</small></div>
          ${btns.map(btnHtml).join('')}${why ? `<div class="why">${why}</div>` : ''}</div>`;
      });
      openModal(
        `<h2>🏠 My places · ${money(p.cash)}</h2>${note ? `<p><b>${note}</b></p>` : ''}
        <p style="font-size:14px">Own a whole colour to build. 4 houses → 1 hotel. The bank has ${g.housesLeft} houses and ${g.hotelsLeft} hotels left.</p>
        <div class="places">${rows.join('') || '<p>You don\'t own any places yet.</p>'}</div>
        <div class="row">${btnHtml({ v: 'close', label: 'Done', cls: 'go' })}</div>`,
        (v) => {
          const [a, n] = v.split(':');
          const i = Number(n);
          if (a === 'close') { closeModal(); render(g); return done(); }
          if (a === 'build' && !whyNotBuild(g, pid, i)) { build(g, i); sfx.build(); }
          if (a === 'sell' && canSell(g, pid, i)) { sell(g, i); sfx.coin(); }
          if (a === 'mort' && canMortgage(g, pid, i)) { mortgage(g, i); sfx.coin(); }
          if (a === 'unmort' && canUnmortgage(g, pid, i)) { unmortgage(g, i); sfx.pay(); }
          render(g);
          draw();
        },
      );
    };
    draw();
  });
}

// ---- trading with a computer llama ----
function tradeModal(g: Game, pid: number): Promise<void> {
  const others = alive(g).filter((p) => p.id !== pid);
  let t: Trade = { from: pid, to: others[0].id, give: [], get: [], giveCash: 0, getCash: 0 };
  let say = 'Tap places to swap, and add money if you like.';
  return new Promise((done) => {
    const chips = (owner: number, picked: number[], side: string) =>
      tradeable(g, owner)
        .map((i) => {
          const s = SPACES[i];
          const c = s.group ? GROUPS[s.group].color : '#bbb';
          return `<button class="chip ${picked.includes(i) ? 'on' : ''}" style="--c:${c}" data-v="${side}:${i}">${s.emoji} ${s.name}${g.deeds[i].mortgaged ? ' (M)' : ''}</button>`;
        })
        .join('') || '<small>Nothing to trade</small>';
    const stepper = (side: string, amount: number) =>
      `<div class="stepper">💵 ${money(amount)} ${['-50', '-10', '+10', '+50'].map((d) => btnHtml({ v: `${side}cash:${d}`, label: d, cls: 'small' })).join('')}</div>`;
    const draw = () => {
      const them = g.players[t.to];
      const fees = tradeFees(g, t);
      openModal(
        `<h2>🤝 Trade</h2>
        <div class="row">${others.map((o) => btnHtml({ v: `with:${o.id}`, label: `${o.name}`, cls: `small ${o.id === t.to ? 'go' : ''}` })).join('')}</div>
        <div class="trade">
          <div><h3>You give (${money(g.players[pid].cash)})</h3><div class="chips">${chips(pid, t.give, 'give')}</div>${stepper('give', t.giveCash)}</div>
          <div><h3>You get from ${them.name} (${money(them.cash)})</h3><div class="chips">${chips(t.to, t.get, 'get')}</div>${stepper('get', t.getCash)}</div>
        </div>
        ${fees.from ? `<p style="font-size:13px">Mortgaged places cost a 10% fee: you pay ${money(fees.from)}.</p>` : ''}
        <p>${say}</p>
        <div class="row">${btnHtml({ v: 'ask', label: `Ask ${them.name}`, cls: 'go' })}${btnHtml({ v: 'close', label: 'Close', cls: 'no' })}</div>`,
        (v) => {
          const [a, n] = v.split(':');
          const num = Number(n);
          const flip = (list: number[]) => (list.includes(num) ? list.filter((x) => x !== num) : [...list, num]);
          if (a === 'close') { closeModal(); render(g); return done(); }
          if (a === 'with') { t = { from: pid, to: num, give: [], get: [], giveCash: 0, getCash: 0 }; say = 'Tap places to swap, and add money if you like.'; }
          if (a === 'give') t.give = flip(t.give);
          if (a === 'get') t.get = flip(t.get);
          if (a === 'givecash') t.giveCash = Math.max(0, Math.min(g.players[pid].cash, t.giveCash + num));
          if (a === 'getcash') t.getCash = Math.max(0, Math.min(g.players[t.to].cash, t.getCash + num));
          if (a === 'ask') {
            const why = whyNotTrade(g, t);
            if (why) say = `⚠️ ${why}`;
            else if (aiAccepts(g, t)) {
              applyTrade(g, t);
              sfx.buy();
              render(g);
              say = `🎉 ${them.name}: "Deal!"`;
              t = { ...t, give: [], get: [], giveCash: 0, getCash: 0 };
            } else {
              sfx.pay();
              say = `🙅 ${them.name}: "No thanks! Maybe if you add a bit more?"`;
            }
          }
          draw();
        },
      );
    };
    draw();
  });
}

/** A computer llama asks the kid for a trade. */
async function askHuman(g: Game, t: Trade): Promise<boolean> {
  const them = g.players[t.from];
  const gives = [t.give.length ? placeList(t.give) : '', t.giveCash ? money(t.giveCash) : ''].filter(Boolean).join(' + ');
  const wants = [t.get.length ? placeList(t.get) : '', t.getCash ? money(t.getCash) : ''].filter(Boolean).join(' + ');
  sfx.card();
  const v = await choose(
    `<h2>${token(them.color)} ${them.name} wants to trade!</h2>
    <p>${them.name} gives you: <b>${gives || 'nothing'}</b></p><p>${them.name} wants: <b>${wants || 'nothing'}</b></p>
    ${t.get.map((i) => deedCard(g, i, false)).join('')}`,
    [{ v: 'yes', label: '🤝 Deal!', cls: 'go' }, { v: 'no', label: 'No thanks', cls: 'no' }],
  );
  return v === 'yes';
}

// ---- the kid's choices ----
let penChoice: PenChoice = 'roll';

async function sideMenu(g: Game, pid: number, v: string) {
  if (v === 'places') await placesModal(g, pid);
  else if (v === 'trade') await tradeModal(g, pid);
  else if (v === 'menu') await pauseMenu();
}
const extraBtns = (g: Game): Btn[] => [
  { v: 'places', label: '🏠 My places' },
  { v: 'trade', label: '🤝 Trade', off: alive(g).length < 2 },
  { v: 'menu', label: '⏸️' },
];

const human: Decider = {
  async manage(g, pid, when) {
    const p = g.players[pid];
    for (;;) {
      render(g);
      if (when === 'before') {
        store.save('game', g); // the start of the kid's turn is a safe spot to come back to
        const btns: Btn[] = p.inPen
          ? [
              { v: 'roll', label: '🎲 Try for doubles', cls: 'big' },
              { v: 'pay', label: `Pay ${money(PEN_FINE)}`, off: p.cash < PEN_FINE },
              ...(p.freeCards.length ? [{ v: 'card', label: '🎟️ Use free card' }] : []),
            ]
          : [{ v: 'roll', label: '🎲 Roll the dice!', cls: 'big' }];
        setMsg(p.inPen ? `You're in the Pen! Roll doubles to get out (try ${p.penTries + 1} of 3).` : 'Your turn!');
        const v = await ask(p.inPen ? '🚧 How do you get out?' : 'Your turn!', [...btns, ...extraBtns(g)]);
        if (v === 'roll' || v === 'pay' || v === 'card') { penChoice = v; return; }
        await sideMenu(g, pid, v);
      } else {
        const v = await ask('Build, trade, or end your turn.', [{ v: 'end', label: '✅ End turn', cls: 'big' }, ...extraBtns(g)]);
        if (v === 'end') return;
        await sideMenu(g, pid, v);
      }
    }
  },
  async pen() {
    return penChoice;
  },
  async again(g, pid) {
    for (;;) {
      const v = await ask('Doubles! Roll again!', [{ v: 'roll', label: '🎲 Roll again!', cls: 'big' }, { v: 'places', label: '🏠 My places' }]);
      if (v === 'roll') return;
      await placesModal(g, pid);
    }
  },
  async buy(g, pid, i) {
    const s = SPACES[i];
    for (;;) {
      const p = g.players[pid];
      const v = await choose(
        `<h2>Buy ${s.name}?</h2>${deedCard(g, i, false)}<p>You have ${money(p.cash)}.${p.cash < s.price! ? ' Not enough! Mortgage something?' : ''}</p>`,
        [
          { v: 'yes', label: `🎉 Buy for ${money(s.price!)}`, cls: 'go', off: p.cash < s.price! },
          { v: 'no', label: 'No (auction it)', cls: 'no' },
          { v: 'places', label: '🏠 My places' },
        ],
      );
      if (v === 'places') { await placesModal(g, pid, `${s.name} costs ${money(s.price!)}.`); continue; }
      if (v === 'yes') sfx.buy();
      return v === 'yes';
    }
  },
  async bid(g, pid, a: Auction) {
    const p = g.players[pid];
    const s = SPACES[a.space];
    const top = a.highPid >= 0 ? `Top bid: <b>${money(a.high)}</b> by ${g.players[a.highPid].name}` : 'No bids yet.';
    const steps = a.high === 0 ? [10, 50, 100] : [a.high + 10, a.high + 50, a.high + 100];
    const v = await choose(
      `<h2>🔨 Auction: ${s.name}</h2>${deedCard(g, a.space, false)}<p>${top}</p><p>You have ${money(p.cash)}. It usually costs ${money(s.price!)}.</p>`,
      [...steps.map((n) => ({ v: String(n), label: `Bid ${money(n)}`, cls: 'go', off: n > p.cash })), { v: '0', label: 'Drop out', cls: 'no' }],
    );
    return Number(v);
  },
  async raise(g, pid, owed, to) {
    const who = to === BANK ? 'the bank' : g.players[to].name;
    for (;;) {
      const p = g.players[pid];
      const canGet = p.cash + raisable(g, pid) >= owed;
      const v = await choose(
        `<h2>😬 Not enough money!</h2><p>You need to pay <b>${money(owed)}</b> to ${who}, but you have ${money(p.cash)}.</p>
        <p>${canGet ? 'Sell houses or mortgage places to get the money.' : "Even selling everything isn't enough..."}</p>`,
        [
          { v: 'pay', label: `Pay ${money(owed)}`, cls: 'go', off: p.cash < owed },
          ...(p.cash < owed ? [{ v: 'places', label: '🏠 My places' }] : []),
          ...(canGet ? [] : [{ v: 'give', label: '😢 Give up', cls: 'no' }]),
        ],
      );
      if (v === 'places') await placesModal(g, pid, `You need ${money(owed)}.`);
      else return;
    }
  },
};

const ai = aiDecider({ askHuman });

// ---- showing what happens ----
async function showCard(deck: 'lucky' | 'hay', text: string, mine: boolean) {
  sfx.card();
  const center = $('#center');
  center.insertAdjacentHTML(
    'beforeend',
    `<div id="cardpop" style="--cc:${deck === 'lucky' ? '#2fae5a' : '#f7941d'}"><h3>${deck === 'lucky' ? '🍀 Lucky Llama' : '🌾 Hay Bale'}</h3><p>${text}</p>
    ${mine ? '<button class="btn go">OK!</button>' : ''}</div>`,
  );
  const pop = $('#cardpop');
  if (mine) await new Promise<void>((r) => pop.querySelector('button')!.addEventListener('click', () => r()));
  else await wait(2200);
  pop.remove();
}

const env: Env = {
  decider: (pid) => (game!.players[pid].human ? human : ai),
  rng: Math.random,
  async show(g, ev: Ev) {
    const kid = g.players[g.turn].human;
    switch (ev.t) {
      case 'roll':
        sfx.dice();
        for (let k = 0; k < 7; k++) {
          setDice([1 + Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 6)], true);
          await wait(60);
        }
        setDice(ev.dice);
        setMsg(`${g.players[ev.pid].name} rolled ${ev.dice[0] + ev.dice[1]}${ev.dice[0] === ev.dice[1] ? ' (doubles!)' : ''}`);
        await wait(450);
        break;
      case 'move':
        for (const pos of ev.path) {
          shownPos[ev.pid] = pos;
          render(g);
          sfx.step();
          await wait(150);
        }
        await wait(150);
        break;
      case 'jump':
        shownPos[ev.pid] = ev.to;
        sfx.pen();
        render(g);
        await wait(400);
        break;
      case 'card':
        render(g);
        await showCard(ev.deck, ev.text, g.players[ev.pid].human);
        break;
      case 'msg':
        setMsg(ev.text);
        render(g);
        await wait(kid ? 900 : 1300);
        break;
      case 'cash':
        render(g);
        floatCash(ev.pid, ev.amount);
        if (ev.amount > 0) sfx.coin();
        else sfx.pay();
        break;
      case 'broke':
        sfx.broke();
        render(g);
        await wait(800);
        break;
      case 'auction':
      case 'over':
        render(g);
        break;
    }
  },
};

// ---- screens ----
const NAMES = ['Lulu', 'Captain Fluff', 'Dolly'];
const COLORS = ['#e63946', '#2f7de1', '#ffb703', '#9b5de5'];

async function setup() {
  let color = 0, bots = 2;
  for (;;) {
    const v = await choose(
      `<h2>New game</h2><p>Pick your llama:</p>
      <div class="picks">${COLORS.map((c, k) => `<button class="pick ${k === color ? 'on' : ''}" data-v="c${k}">${token(c)}</button>`).join('')}</div>
      <p>How many computer llamas?</p>`,
      [1, 2, 3].map((n) => ({ v: `b${n}`, label: `${'🦙'.repeat(n)} ${n}`, cls: n === bots ? 'go' : '' })).concat([{ v: 'go', label: '▶️ Start!', cls: 'big' }]),
    );
    if (v[0] === 'c') color = Number(v.slice(1));
    else if (v[0] === 'b') bots = Number(v.slice(1));
    else break;
  }
  const others = COLORS.filter((_, k) => k !== color);
  const seats = [{ name: 'You', human: true, color: COLORS[color] }, ...NAMES.slice(0, bots).map((name, k) => ({ name, human: false, color: others[k] }))];
  const g = newGame(seats);
  g.turn = Math.floor(Math.random() * seats.length); // who goes first
  store.save('game', g);
  return g;
}

function howTo() {
  return choose(
    `<h2>How to play</h2>
    <p style="text-align:left;font-size:16px">🎲 Roll the dice and walk around the board.<br>
    🏡 Land on a place nobody owns? Buy it! Or say no and everyone bids in an auction.<br>
    💸 Land on someone else's place? Pay them rent.<br>
    🌈 Own every place of one colour: rent doubles, and you can build 🏠 houses. 4 houses → a 🏨 hotel (big rent!).<br>
    🏁 Pass Start: collect $200.<br>
    🍀🌾 Lucky Llama and Hay Bale spaces: take a card.<br>
    🚧 The Llama Pen: roll doubles, pay $50, or use a free card to get out. Roll doubles 3 times in a row and you go to the Pen!<br>
    🏦 Short of money? Sell houses or mortgage places (get half the price; pay it back plus 10% later).<br>
    🤝 Trade places with other llamas to finish your colours.<br>
    🏆 Run out of money and you're out. The last llama with money wins!</p>`,
    [{ v: 'ok', label: 'Got it!', cls: 'go' }],
  );
}

async function pauseMenu() {
  for (;;) {
    const v = await choose(`<h2>⏸️ Paused</h2>`, [
      { v: 'back', label: '▶️ Back to the game', cls: 'go' },
      { v: 'speed', label: fast ? '🐇 Speed: fast' : '🐢 Speed: normal' },
      { v: 'how', label: '❓ How to play' },
      { v: 'new', label: '🆕 New game' },
      { v: 'home', label: '🏠 Arcade' },
      ...(updateReady ? [{ v: 'update', label: '✨ New version! Tap to get it', cls: 'blue' }] : []),
    ]);
    if (v === 'back') return;
    if (v === 'speed') { fast = !fast; store.save('fast', fast); }
    if (v === 'how') await howTo();
    if (v === 'home') return goToArcade();
    if (v === 'update') return reloadForUpdate();
    if (v === 'new') {
      const sure = await choose('<h2>Start a new game?</h2><p>This game will be gone.</p>', [{ v: 'yes', label: 'Yes, new game', cls: 'no' }, { v: 'no', label: 'No, keep playing', cls: 'go' }]);
      if (sure === 'yes') { store.remove('game'); location.reload(); return; }
    }
  }
}

async function title(): Promise<Game> {
  for (;;) {
    const saved = store.load<Game>('game');
    const v = await choose(
      `<div class="title">🦙 Llamapoly</div><p>Buy up llama town, build houses and hotels,<br>and be the last llama with money!</p>`,
      [
        ...(saved && saved.winner < 0 ? [{ v: 'resume', label: '▶️ Keep playing', cls: 'big' }] : []),
        { v: 'new', label: '🆕 New game', cls: saved ? 'go' : 'big' },
        { v: 'how', label: '❓ How to play' },
        { v: 'home', label: '🏠 Arcade' },
        ...(updateReady ? [{ v: 'update', label: '✨ New version! Tap to get it', cls: 'blue' }] : []),
      ],
    );
    if (v === 'resume' && saved) return saved;
    if (v === 'new') return setup();
    if (v === 'how') await howTo();
    if (v === 'home') goToArcade();
    if (v === 'update') reloadForUpdate();
  }
}

async function gameOver(g: Game) {
  store.remove('game');
  sfx.win();
  const ranked = [...g.players].sort((a, b) => (a.id === g.winner ? -1 : b.id === g.winner ? 1 : netWorth(g, b.id) - netWorth(g, a.id)));
  const w = g.players[g.winner];
  const v = await choose(
    `<div class="title">${w.human ? '🏆 You win!' : `🏆 ${w.name} wins!`}</div>
    <p>${w.human ? 'You own llama town! 🎉' : 'Good game! Want a rematch?'}</p>
    ${ranked.map((p, k) => `<p>${['🥇', '🥈', '🥉', '🎖️'][k]} ${p.name}: ${p.out ? 'out of money' : `worth ${money(netWorth(g, p.id))}`}</p>`).join('')}`,
    [{ v: 'again', label: '🔁 Play again', cls: 'big' }, { v: 'home', label: '🏠 Arcade' }],
  );
  if (v === 'home') goToArcade();
  else location.reload();
}

async function main() {
  buildBoard(showInfo);
  const g = await title();
  game = g;
  g.players.forEach((p) => (shownPos[p.id] = p.pos));
  render(g);
  while (g.winner < 0) {
    const p = g.players[g.turn];
    setCurrent(p.id);
    if (!p.human) {
      store.save('game', g);
      clearAsk(`${p.name}'s turn...`);
      setMsg(`${p.name}'s turn`);
    }
    render(g);
    await playTurn(g, env);
  }
  render(g);
  await wait(1200);
  await gameOver(g);
}

startPwa({ onUpdate: () => (updateReady = true) });
void main();

// For checking things in the browser console.
(window as unknown as { __llamapoly: unknown }).__llamapoly = { game: () => game, store };
