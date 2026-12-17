// The game state and the rules that change it. Plain data and functions (no DOM), so the
// tests can play whole games in Node. The turn order and the dice live in turn.ts.
import {
  SPACES, GROUPS, GroupId, OWNABLE, TRAINS, UTILS, START_CASH, BANK_HOUSES, BANK_HOTELS,
  groupMembers, isOwnable, mortgageValue, unmortgageCost,
} from './board';
import { CARDS, Deck, FREE_CARD } from './cards';

export const BANK = -1;
/** houses = 5 means a hotel. */
export const HOTEL = 5;

export interface Player {
  id: number;
  name: string;
  human: boolean;
  color: string;
  cash: number;
  pos: number;
  inPen: boolean;
  /** How many turns they've tried to roll doubles in the Pen. */
  penTries: number;
  /** "Get out of the Pen free" cards they hold (which pile each came from). */
  freeCards: Deck[];
  out: boolean;
}

export interface Deed {
  owner: number; // player id, or BANK
  houses: number; // 0-4 houses, 5 = hotel
  mortgaged: boolean;
}

export interface Game {
  players: Player[];
  deeds: Record<number, Deed>;
  /** Whose turn it is (index into players). */
  turn: number;
  decks: Record<Deck, number[]>;
  housesLeft: number;
  hotelsLeft: number;
  log: string[];
  /** -1 while playing. */
  winner: number;
  turns: number;
}

export interface Seat {
  name: string;
  human: boolean;
  color: string;
}

export function shuffle<T>(a: T[], rng: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function newGame(seats: Seat[], rng: () => number = Math.random): Game {
  const deeds: Record<number, Deed> = {};
  for (const i of OWNABLE) deeds[i] = { owner: BANK, houses: 0, mortgaged: false };
  return {
    players: seats.map((s, id) => ({
      id, name: s.name, human: s.human, color: s.color, cash: START_CASH, pos: 0,
      inPen: false, penTries: 0, freeCards: [], out: false,
    })),
    deeds,
    turn: 0,
    decks: {
      lucky: shuffle(CARDS.lucky.map((_, i) => i), rng),
      hay: shuffle(CARDS.hay.map((_, i) => i), rng),
    },
    housesLeft: BANK_HOUSES,
    hotelsLeft: BANK_HOTELS,
    log: [],
    winner: -1,
    turns: 0,
  };
}

const YOU_VERBS: Record<string, string> = {
  pays: 'pay', rolls: 'roll', goes: 'go', takes: 'take', has: 'have', jumps: 'jump', stays: 'stay',
  uses: 'use', walks: 'walk', wins: 'win', gets: 'get', "doesn't": "don't",
};
/** The kid's player is called "You": "You pays" → "You pay", "pays You" → "pays you". */
export function youGrammar(text: string) {
  return text
    .replace(/\bYou (\S+)/g, (m, w: string) => (YOU_VERBS[w] ? `You ${YOU_VERBS[w]}` : m))
    .replace(/([a-z,]) You\b/g, '$1 you');
}

export function say(g: Game, text: string) {
  text = youGrammar(text);
  g.log.push(text);
  if (g.log.length > 60) g.log.splice(0, g.log.length - 60);
}

export const deed = (g: Game, i: number) => g.deeds[i];
export const ownedBy = (g: Game, pid: number) => OWNABLE.filter((i) => g.deeds[i].owner === pid);
export const alive = (g: Game) => g.players.filter((p) => !p.out);
export const money = (n: number) => `$${n}`;

export function hasSet(g: Game, pid: number, group: GroupId) {
  return groupMembers(group).every((i) => g.deeds[i].owner === pid);
}
const groupOf = (i: number) => SPACES[i].group!;
const groupBuilt = (g: Game, group: GroupId) => groupMembers(group).some((i) => g.deeds[i].houses > 0);

/** The rent someone pays for landing on space i. `dice` is the roll (for the power places). */
export function rent(g: Game, i: number, dice: number): number {
  const d = g.deeds[i];
  if (!d || d.owner === BANK || d.mortgaged) return 0;
  const s = SPACES[i];
  if (s.kind === 'prop') {
    if (d.houses > 0) return s.rent![d.houses];
    return s.rent![0] * (hasSet(g, d.owner, s.group!) ? 2 : 1);
  }
  if (s.kind === 'train') {
    const n = TRAINS.filter((t) => g.deeds[t].owner === d.owner).length;
    return 25 * 2 ** (n - 1);
  }
  const n = UTILS.filter((u) => g.deeds[u].owner === d.owner).length;
  return dice * (n === 2 ? 10 : 4);
}

// ---- building ----

/** Why player pid can't build on space i right now, or null if they can. */
export function whyNotBuild(g: Game, pid: number, i: number): string | null {
  const s = SPACES[i];
  const d = g.deeds[i];
  if (s.kind !== 'prop') return 'You can only build on streets.';
  if (d.owner !== pid) return "That's not yours.";
  if (!hasSet(g, pid, s.group!)) return `You need all the ${GROUPS[s.group!].label} places first.`;
  const members = groupMembers(s.group!);
  if (members.some((m) => g.deeds[m].mortgaged)) return 'Pay back the mortgages in this colour first.';
  if (d.houses >= HOTEL) return 'It already has a hotel!';
  const least = Math.min(...members.map((m) => g.deeds[m].houses));
  if (d.houses > least) return 'Build evenly: add to the other places in this colour first.';
  if (g.players[pid].cash < s.house!) return 'Not enough money.';
  if (d.houses === 4 && g.hotelsLeft === 0) return 'The bank has no hotels left.';
  if (d.houses < 4 && g.housesLeft === 0) return 'The bank has no houses left.';
  return null;
}

/** Adds a house (or turns 4 houses into a hotel). Check whyNotBuild first. */
export function build(g: Game, i: number) {
  const d = g.deeds[i];
  g.players[d.owner].cash -= SPACES[i].house!;
  if (d.houses === 4) {
    g.hotelsLeft--;
    g.housesLeft += 4;
  } else g.housesLeft--;
  d.houses++;
}

export function canSell(g: Game, pid: number, i: number) {
  const d = g.deeds[i];
  if (!d || d.owner !== pid || d.houses === 0) return false;
  const most = Math.max(...groupMembers(groupOf(i)).map((m) => g.deeds[m].houses));
  return d.houses === most; // sell evenly too
}

/** Sells one house (or a hotel back down to 4 houses) to the bank for half what it cost. Returns the cash. */
export function sell(g: Game, i: number): number {
  const d = g.deeds[i];
  const half = SPACES[i].house! / 2;
  let got = 0;
  if (d.houses === HOTEL) {
    g.hotelsLeft++;
    // The hotel turns back into 4 houses, if the bank has them. If not, sell the missing houses too.
    const back = Math.min(4, g.housesLeft);
    g.housesLeft -= back;
    got = half * (1 + (4 - back));
    d.houses = back;
  } else {
    g.housesLeft++;
    d.houses--;
    got = half;
  }
  g.players[d.owner].cash += got;
  return got;
}

// ---- mortgages ----

export function canMortgage(g: Game, pid: number, i: number) {
  const d = g.deeds[i];
  if (!d || d.owner !== pid || d.mortgaged) return false;
  return SPACES[i].kind !== 'prop' || !groupBuilt(g, groupOf(i));
}
export function mortgage(g: Game, i: number) {
  const d = g.deeds[i];
  d.mortgaged = true;
  g.players[d.owner].cash += mortgageValue(i);
}
export function canUnmortgage(g: Game, pid: number, i: number) {
  const d = g.deeds[i];
  return !!d && d.owner === pid && d.mortgaged && g.players[pid].cash >= unmortgageCost(i);
}
export function unmortgage(g: Game, i: number) {
  const d = g.deeds[i];
  g.players[d.owner].cash -= unmortgageCost(i);
  d.mortgaged = false;
}

// ---- worth ----

/** How much more cash the player could get by selling every building and mortgaging everything. */
export function raisable(g: Game, pid: number) {
  let n = 0;
  for (const i of ownedBy(g, pid)) {
    const d = g.deeds[i];
    if (d.houses) n += (SPACES[i].house! / 2) * d.houses;
    if (!d.mortgaged) n += mortgageValue(i);
  }
  return n;
}

/** Cash plus what everything they own is worth (for the scores at the end). */
export function netWorth(g: Game, pid: number) {
  let n = g.players[pid].cash;
  for (const i of ownedBy(g, pid)) {
    const d = g.deeds[i];
    n += d.mortgaged ? mortgageValue(i) : SPACES[i].price!;
    n += SPACES[i].house ? SPACES[i].house! * d.houses : 0;
  }
  return n;
}

export function countBuildings(g: Game, pid: number) {
  let houses = 0, hotels = 0;
  for (const i of ownedBy(g, pid)) {
    const h = g.deeds[i].houses;
    if (h === HOTEL) hotels++;
    else houses += h;
  }
  return { houses, hotels };
}

// ---- going broke ----

/**
 * The player can't pay. Their buildings go back to the bank (for half price), then everything goes
 * to whoever they owed: another player gets the cash, places (still mortgaged if they were) and
 * Pen cards; the bank puts the places back up for sale.
 */
export function bankrupt(g: Game, pid: number, creditor: number) {
  const p = g.players[pid];
  for (const i of ownedBy(g, pid)) while (g.deeds[i].houses > 0) sell(g, i);
  if (creditor !== BANK) {
    const c = g.players[creditor];
    c.cash += p.cash;
    for (const i of ownedBy(g, pid)) g.deeds[i].owner = creditor;
    c.freeCards.push(...p.freeCards);
  } else {
    for (const i of ownedBy(g, pid)) g.deeds[i] = { owner: BANK, houses: 0, mortgaged: false };
    for (const deck of p.freeCards) g.decks[deck].push(FREE_CARD[deck]);
  }
  p.cash = 0;
  p.freeCards = [];
  p.out = true;
  p.inPen = false;
  say(g, `💥 ${p.name} ran out of money!`);
  const left = alive(g);
  if (left.length === 1) g.winner = left[0].id;
}

// ---- trading ----

export interface Trade {
  from: number;
  to: number;
  give: number[]; // places `from` gives
  get: number[]; // places `from` gets
  giveCash: number;
  getCash: number;
}

/** Places that can be traded: no buildings anywhere in their colour (sell those first). */
export function tradeable(g: Game, pid: number) {
  return ownedBy(g, pid).filter((i) => SPACES[i].kind !== 'prop' || !groupBuilt(g, groupOf(i)));
}

/** The 10% a player pays the bank for each mortgaged place they receive. */
export function mortgageFee(i: number) {
  return Math.ceil(mortgageValue(i) * 0.1);
}

export function tradeFees(g: Game, t: Trade) {
  const fee = (list: number[]) => list.filter((i) => g.deeds[i].mortgaged).reduce((s, i) => s + mortgageFee(i), 0);
  return { from: fee(t.get), to: fee(t.give) };
}

export function whyNotTrade(g: Game, t: Trade): string | null {
  const a = g.players[t.from], b = g.players[t.to];
  if (!t.give.length && !t.get.length && !t.giveCash && !t.getCash) return 'Pick something to trade.';
  const ta = tradeable(g, t.from), tb = tradeable(g, t.to);
  if (!t.give.every((i) => ta.includes(i)) || !t.get.every((i) => tb.includes(i))) return 'Sell the houses first.';
  const fees = tradeFees(g, t);
  if (a.cash - t.giveCash + t.getCash - fees.from < 0 || t.giveCash > a.cash) return youGrammar(`${a.name} doesn't have that much money.`);
  if (b.cash - t.getCash + t.giveCash - fees.to < 0 || t.getCash > b.cash) return `${b.name} doesn't have that much money.`;
  return null;
}

export function applyTrade(g: Game, t: Trade) {
  const a = g.players[t.from], b = g.players[t.to];
  const fees = tradeFees(g, t);
  for (const i of t.give) g.deeds[i].owner = t.to;
  for (const i of t.get) g.deeds[i].owner = t.from;
  a.cash += t.getCash - t.giveCash - fees.from;
  b.cash += t.giveCash - t.getCash - fees.to;
  say(g, `🤝 ${a.name} and ${b.name} made a trade.`);
}

export { isOwnable };
