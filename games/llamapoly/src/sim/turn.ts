// One turn of Llamapoly: roll, move, land, pay. Every choice is asked of a Decider (the kid's
// buttons, or the computer llama in ai.ts), and everything that happens is sent to `show` so the
// screen can animate it. Tests pass a `show` that does nothing and play whole games in Node.
import { SPACES, PEN, START_PAY, PEN_FINE, TRAINS, UTILS, isOwnable } from './board';
import { CARDS, Deck, FREE_CARD } from './cards';
import { Game, BANK, HOTEL, say, youGrammar, rent, bankrupt, alive, netWorth, countBuildings, money } from './rules';

export interface Auction {
  space: number;
  high: number;
  highPid: number; // -1 = no bids yet
  /** Players still bidding. */
  bidders: number[];
}

export type PenChoice = 'pay' | 'card' | 'roll';

export interface Decider {
  /** Before rolling ('before') and after the turn ('after'): build, mortgage, trade. */
  manage(g: Game, pid: number, when: 'before' | 'after'): Promise<void>;
  pen(g: Game, pid: number): Promise<PenChoice>;
  buy(g: Game, pid: number, space: number): Promise<boolean>;
  /** A new, higher bid, or 0 to drop out. */
  bid(g: Game, pid: number, a: Auction): Promise<number>;
  /** They owe `owed` but have less cash: sell or mortgage to get it (or don't, and go broke). */
  raise(g: Game, pid: number, owed: number, to: number): Promise<void>;
  /** Rolled doubles: about to roll again (the kid presses the button). */
  again?(g: Game, pid: number): Promise<void>;
}

export type Ev =
  | { t: 'roll'; pid: number; dice: [number, number] }
  | { t: 'move'; pid: number; path: number[] } // the spaces stepped on, in order
  | { t: 'jump'; pid: number; to: number } // straight there (to the Pen)
  | { t: 'card'; pid: number; deck: Deck; text: string }
  | { t: 'msg'; text: string }
  | { t: 'cash'; pid: number; amount: number } // + got money, − paid
  | { t: 'auction'; a: Auction }
  | { t: 'broke'; pid: number }
  | { t: 'over'; winner: number };

export interface Env {
  decider(pid: number): Decider;
  show(g: Game, ev: Ev): Promise<void>;
  rng(): number;
}

const die = (env: Env) => 1 + Math.floor(env.rng() * 6);

async function msg(g: Game, env: Env, text: string) {
  say(g, text);
  await env.show(g, { t: 'msg', text: youGrammar(text) });
}

/** Moves money. Returns false if the payer went broke instead. */
export async function pay(g: Game, env: Env, from: number, amount: number, to: number): Promise<boolean> {
  const p = g.players[from];
  if (amount <= 0) return true;
  if (p.cash < amount) await env.decider(from).raise(g, from, amount, to);
  if (p.cash < amount) {
    const name = to === BANK ? 'the bank' : g.players[to].name;
    bankrupt(g, from, to);
    await env.show(g, { t: 'broke', pid: from });
    await msg(g, env, to === BANK ? `Everything ${p.name} owned goes back to the bank.` : `${name} gets everything ${p.name} owned!`);
    checkOver(g);
    return false;
  }
  p.cash -= amount;
  await env.show(g, { t: 'cash', pid: from, amount: -amount });
  if (to !== BANK) {
    g.players[to].cash += amount;
    await env.show(g, { t: 'cash', pid: to, amount });
  }
  return true;
}

async function collect(g: Game, env: Env, pid: number, amount: number) {
  g.players[pid].cash += amount;
  await env.show(g, { t: 'cash', pid, amount });
}

/** The game ends when one llama is left, or when the kid runs out (then the richest llama wins). */
export function checkOver(g: Game) {
  const left = alive(g);
  if (left.length <= 1) g.winner = left[0]?.id ?? 0;
  else if (g.players.some((p) => p.human) && g.players.every((p) => !p.human || p.out)) {
    g.winner = left.reduce((a, b) => (netWorth(g, b.id) > netWorth(g, a.id) ? b : a)).id;
  }
  return g.winner >= 0;
}

async function goToPen(g: Game, env: Env, pid: number) {
  const p = g.players[pid];
  p.pos = PEN;
  p.inPen = true;
  p.penTries = 0;
  await env.show(g, { t: 'jump', pid, to: PEN });
  await msg(g, env, `🚧 ${p.name} goes to the Llama Pen!`);
}

/** Walks forward `steps` spaces (or back, if negative). Passing Start going forward pays $200. */
async function walk(g: Game, env: Env, pid: number, steps: number) {
  const p = g.players[pid];
  const path: number[] = [];
  let passed = false;
  const dir = Math.sign(steps);
  for (let k = 0; k < Math.abs(steps); k++) {
    p.pos = (p.pos + dir + 40) % 40;
    path.push(p.pos);
    if (p.pos === 0 && dir > 0) passed = true;
  }
  await env.show(g, { t: 'move', pid, path });
  if (passed) {
    await collect(g, env, pid, START_PAY);
    await msg(g, env, `🏁 ${p.name} passed Start: +${money(START_PAY)}`);
  }
}

const stepsTo = (from: number, to: number) => (to - from + 40) % 40;

async function drawCard(g: Game, env: Env, pid: number, deck: Deck, dice: number) {
  const p = g.players[pid];
  const idx = g.decks[deck].shift()!;
  const card = CARDS[deck][idx];
  say(g, `${deck === 'lucky' ? '🍀' : '🌾'} ${p.name}: ${card.text}`);
  await env.show(g, { t: 'card', pid, deck, text: card.text });
  const fx = card.fx;
  if (fx.t === 'free') p.freeCards.push(deck);
  else g.decks[deck].push(idx);

  switch (fx.t) {
    case 'goto':
      await walk(g, env, pid, stepsTo(p.pos, fx.to) || 40);
      return land(g, env, pid, dice);
    case 'nearest': {
      const list = fx.kind === 'train' ? TRAINS : UTILS;
      const target = list.find((s) => s > p.pos) ?? list[0];
      await walk(g, env, pid, stepsTo(p.pos, target));
      return land(g, env, pid, dice, fx.kind === 'train' ? 'double' : 'ten');
    }
    case 'back':
      await walk(g, env, pid, -fx.n);
      return land(g, env, pid, dice);
    case 'pen':
      return goToPen(g, env, pid);
    case 'money':
      if (fx.amount > 0) return collect(g, env, pid, fx.amount);
      await pay(g, env, pid, -fx.amount, BANK);
      return;
    case 'each':
      for (const o of alive(g)) {
        if (o.id === pid) continue;
        if (fx.amount < 0) {
          if (!(await pay(g, env, pid, -fx.amount, o.id))) return;
        } else await pay(g, env, o.id, fx.amount, pid);
      }
      return;
    case 'repairs': {
      const b = countBuildings(g, pid);
      const cost = b.houses * fx.house + b.hotels * fx.hotel;
      if (cost === 0) await msg(g, env, `${p.name} has nothing to fix. Phew!`);
      else await pay(g, env, pid, cost, BANK);
      return;
    }
  }
}

/** Everyone still playing bids; the highest bid wins the place. */
export async function auction(g: Game, env: Env, space: number) {
  const order = alive(g).map((p) => p.id);
  // Start with the player after the one who said no.
  const start = order.indexOf(g.players[g.turn].id);
  const a: Auction = { space, high: 0, highPid: -1, bidders: [...order.slice(start + 1), ...order.slice(0, start + 1)] };
  await msg(g, env, `🔨 Auction for ${SPACES[space].name}!`);
  let k = 0;
  while (a.bidders.length > 0 && !(a.bidders.length === 1 && a.highPid === a.bidders[0])) {
    const pid = a.bidders[k % a.bidders.length];
    if (pid === a.highPid) { k++; continue; }
    await env.show(g, { t: 'auction', a });
    const b = await env.decider(pid).bid(g, pid, a);
    if (b > a.high && b <= g.players[pid].cash) {
      a.high = b;
      a.highPid = pid;
      k++;
    } else {
      a.bidders.splice(k % a.bidders.length, 1);
    }
  }
  if (a.highPid < 0) {
    await msg(g, env, `Nobody bid. ${SPACES[space].name} stays with the bank.`);
    return;
  }
  const w = g.players[a.highPid];
  w.cash -= a.high;
  g.deeds[space].owner = w.id;
  await env.show(g, { t: 'cash', pid: w.id, amount: -a.high });
  await msg(g, env, `🔨 ${w.name} wins ${SPACES[space].name} for ${money(a.high)}!`);
}

/** What happens on the space the player is standing on. `mod` comes from the card that sent them. */
async function land(g: Game, env: Env, pid: number, dice: number, mod?: 'double' | 'ten'): Promise<void> {
  const p = g.players[pid];
  const s = SPACES[p.pos];
  if (isOwnable(s.i)) {
    const d = g.deeds[s.i];
    if (d.owner === BANK) {
      const yes = await env.decider(pid).buy(g, pid, s.i);
      if (yes && p.cash >= s.price!) {
        p.cash -= s.price!;
        d.owner = pid;
        await env.show(g, { t: 'cash', pid, amount: -s.price! });
        await msg(g, env, `🎉 ${p.name} bought ${s.name}!`);
      } else await auction(g, env, s.i);
    } else if (d.owner !== pid) {
      const owner = g.players[d.owner];
      if (d.mortgaged) return msg(g, env, `${s.name} is mortgaged, so no rent. Lucky!`);
      let r: number;
      if (mod === 'ten') {
        const roll: [number, number] = [die(env), die(env)];
        await env.show(g, { t: 'roll', pid, dice: roll });
        r = 10 * (roll[0] + roll[1]);
      } else r = rent(g, s.i, dice) * (mod === 'double' ? 2 : 1);
      const what = d.houses === HOTEL ? ' (with a hotel!)' : d.houses ? ` (with ${d.houses} house${d.houses > 1 ? 's' : ''})` : '';
      await msg(g, env, `💸 ${p.name} pays ${owner.name} ${money(r)} rent for ${s.name}${what}.`);
      await pay(g, env, pid, r, owner.id);
    }
    return;
  }
  switch (s.kind) {
    case 'tax':
      await msg(g, env, `${s.emoji} ${s.name}! ${p.name} pays ${money(s.tax!)}.`);
      await pay(g, env, pid, s.tax!, BANK);
      return;
    case 'lucky':
    case 'hay':
      return drawCard(g, env, pid, s.kind, dice);
    case 'gopen':
      return goToPen(g, env, pid);
    case 'nap':
      return msg(g, env, `💤 ${p.name} takes a nap. Nothing happens.`);
  }
}

async function roll(g: Game, env: Env, pid: number): Promise<[number, number]> {
  const d: [number, number] = [die(env), die(env)];
  await env.show(g, { t: 'roll', pid, dice: d });
  return d;
}

/** Plays the turn of the player whose turn it is, then moves on to the next player. */
export async function playTurn(g: Game, env: Env) {
  const p = g.players[g.turn];
  if (!p.out) await turnFor(g, env, p.id);
  checkOver(g);
  if (g.winner >= 0) {
    await env.show(g, { t: 'over', winner: g.winner });
    return;
  }
  do g.turn = (g.turn + 1) % g.players.length;
  while (g.players[g.turn].out);
  g.turns++;
}

async function turnFor(g: Game, env: Env, pid: number) {
  const p = g.players[pid];
  const d = env.decider(pid);
  await d.manage(g, pid, 'before');
  if (p.out || checkOver(g)) return;

  let doubles = 0;
  if (p.inPen) {
    const choice = await d.pen(g, pid);
    if (choice === 'card' && p.freeCards.length) {
      const deck = p.freeCards.shift()!;
      g.decks[deck].push(FREE_CARD[deck]);
      p.inPen = false;
      await msg(g, env, `🎟️ ${p.name} uses a free card and walks out of the Pen.`);
    } else if (choice === 'pay' && p.cash >= PEN_FINE) {
      await pay(g, env, pid, PEN_FINE, BANK);
      p.inPen = false;
      await msg(g, env, `${p.name} pays ${money(PEN_FINE)} to get out of the Pen.`);
    } else {
      const [a, b] = await roll(g, env, pid);
      if (a === b) {
        p.inPen = false;
        await msg(g, env, `🎲 Doubles! ${p.name} jumps out of the Pen.`);
        await walk(g, env, pid, a + b);
        await land(g, env, pid, a + b);
      } else if (++p.penTries >= 3) {
        await msg(g, env, `Third try. ${p.name} has to pay ${money(PEN_FINE)} and get out.`);
        if (!(await pay(g, env, pid, PEN_FINE, BANK))) return;
        p.inPen = false;
        await walk(g, env, pid, a + b);
        await land(g, env, pid, a + b);
      } else {
        await msg(g, env, `No doubles. ${p.name} stays in the Pen.`);
      }
      if (!p.out) await d.manage(g, pid, 'after');
      return;
    }
  }

  while (!p.out && !p.inPen && g.winner < 0) {
    const [a, b] = await roll(g, env, pid);
    if (a === b && ++doubles === 3) {
      await msg(g, env, `🎲 Doubles three times in a row! Too fast!`);
      await goToPen(g, env, pid);
      break;
    }
    await walk(g, env, pid, a + b);
    await land(g, env, pid, a + b);
    if (a !== b || p.out || p.inPen) break;
    await msg(g, env, `🎲 Doubles! ${p.name} rolls again.`);
    await d.again?.(g, pid);
  }
  if (!p.out && g.winner < 0) await d.manage(g, pid, 'after');
}
