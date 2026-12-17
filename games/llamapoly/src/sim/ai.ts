// The computer llamas. Simple rules of thumb: buy when there's money to spare, chase colour sets,
// build on full sets, keep some cash for rent, and only trade when it helps them.
import { SPACES, GroupId, GROUPS, OWNABLE, groupMembers, mortgageValue, unmortgageCost } from './board';
import {
  Game, BANK, Trade, hasSet, ownedBy, whyNotBuild, build, canSell, sell, canMortgage, mortgage,
  canUnmortgage, unmortgage, whyNotTrade, tradeable, applyTrade, say, alive,
} from './rules';
import { Auction, Decider, PenChoice } from './turn';

const unowned = (g: Game) => OWNABLE.filter((i) => g.deeds[i].owner === BANK).length;

/** Cash to keep for rent. Less early on, when buying matters most. */
function reserve(g: Game) {
  return unowned(g) > 14 ? 60 : unowned(g) > 6 ? 150 : 250;
}

/** Owning space i would finish a colour set for pid. */
function completes(g: Game, pid: number, i: number) {
  const grp = SPACES[i].group;
  if (!grp) return false;
  return groupMembers(grp).every((m) => m === i || g.deeds[m].owner === pid);
}

/** Someone else owns all the rest of this colour, so taking it blocks their set. */
function blocks(g: Game, pid: number, i: number) {
  const grp = SPACES[i].group;
  if (!grp) return false;
  const others = groupMembers(grp).filter((m) => m !== i).map((m) => g.deeds[m].owner);
  return others.every((o) => o !== BANK && o !== pid && o === others[0]);
}

/** How much a place is worth to pid. */
function worth(g: Game, pid: number, i: number) {
  const s = SPACES[i];
  let v = s.price!;
  if (completes(g, pid, i)) v *= 1.6;
  else if (blocks(g, pid, i)) v *= 1.3;
  else if (s.group && groupMembers(s.group).some((m) => g.deeds[m].owner === pid)) v *= 1.15;
  return v;
}

/** Builds evenly on full sets and pays back mortgages when there's spare cash. */
export function aiManage(g: Game, pid: number) {
  const p = g.players[pid];
  const keep = reserve(g) + 100;
  for (const i of ownedBy(g, pid)) {
    if (g.deeds[i].mortgaged && p.cash - unmortgageCost(i) > keep + 200 && canUnmortgage(g, pid, i)) unmortgage(g, i);
  }
  for (let guard = 0; guard < 60; guard++) {
    // Build on the cheapest-to-build place that's allowed, best sets (most rent) first.
    const options = ownedBy(g, pid)
      .filter((i) => whyNotBuild(g, pid, i) === null && p.cash - SPACES[i].house! >= keep)
      .sort((a, b) => g.deeds[a].houses - g.deeds[b].houses || SPACES[b].rent![3] - SPACES[a].rent![3]);
    if (!options.length) break;
    build(g, options[0]);
  }
}

/** Sells and mortgages until it has `owed`. Mortgages lone places first, then sells houses. */
export function aiRaise(g: Game, pid: number, owed: number) {
  const p = g.players[pid];
  const inSet = (i: number) => !!SPACES[i].group && hasSet(g, pid, SPACES[i].group!);
  for (let guard = 0; guard < 200 && p.cash < owed; guard++) {
    const lone = ownedBy(g, pid).filter((i) => !inSet(i) && canMortgage(g, pid, i)).sort((a, b) => mortgageValue(a) - mortgageValue(b));
    if (lone.length) { mortgage(g, lone[0]); continue; }
    const houses = ownedBy(g, pid).filter((i) => canSell(g, pid, i)).sort((a, b) => SPACES[a].house! - SPACES[b].house!);
    if (houses.length) { sell(g, houses[0]); continue; }
    const rest = ownedBy(g, pid).filter((i) => canMortgage(g, pid, i));
    if (rest.length) { mortgage(g, rest[0]); continue; }
    break;
  }
}

/** Value of a set of places to pid, counting what finishing or breaking colour sets means. */
function setScore(owners: Record<number, number>, pid: number) {
  let score = 0;
  for (const grp of Object.keys(GROUPS) as GroupId[]) {
    const m = groupMembers(grp);
    const total = m.reduce((s, i) => s + SPACES[i].price!, 0);
    const mine = m.filter((i) => owners[i] === pid).length;
    if (mine === m.length) score += total * 1.5;
    // Another player having a whole set is bad news for us.
    const firstOwner = owners[m[0]];
    if (firstOwner !== pid && firstOwner !== BANK && m.every((i) => owners[i] === firstOwner)) score -= total * 1.2;
  }
  return score;
}

/** Would the computer llama `t.to` say yes to this trade? */
export function aiAccepts(g: Game, t: Trade): boolean {
  if (whyNotTrade(g, t)) return false;
  const cashAfter = g.players[t.to].cash - t.getCash + t.giveCash;
  return tradeGain(g, t, t.to) >= 25 && cashAfter >= 40;
}

/** How much a trade helps player `me` (places + cash + colour sets). */
function tradeGain(g: Game, t: Trade, me: number) {
  const owners: Record<number, number> = {};
  for (const i of OWNABLE) owners[i] = g.deeds[i].owner;
  const before = setScore(owners, me);
  for (const i of t.give) owners[i] = t.to;
  for (const i of t.get) owners[i] = t.from;
  const after = setScore(owners, me);
  const val = (i: number) => (g.deeds[i].mortgaged ? mortgageValue(i) : SPACES[i].price!);
  const places = t.give.reduce((s, i) => s + val(i), 0) - t.get.reduce((s, i) => s + val(i), 0);
  const cash = t.giveCash - t.getCash;
  // From `to`'s side: gets `give` and `giveCash`.
  return (me === t.to ? places + cash : -places - cash) + (after - before);
}

/**
 * A trade this computer llama would like: the last place it needs for a colour set, paid for with
 * cash, or with a place the other llama needs (then both get a set).
 */
export function aiWantTrade(g: Game, pid: number): Trade | null {
  const p = g.players[pid];
  for (const grp of Object.keys(GROUPS) as GroupId[]) {
    const m = groupMembers(grp);
    const missing = m.filter((i) => g.deeds[i].owner !== pid);
    if (missing.length !== 1) continue;
    const want = missing[0];
    const other = g.deeds[want].owner;
    if (other === BANK || g.players[other].out || !tradeable(g, other).includes(want)) continue;
    const offers: Trade[] = [];
    const mine = tradeable(g, pid).filter((i) => !(SPACES[i].group === grp));
    for (const i of mine) {
      for (const extra of [0, 50, 100, 200]) offers.push({ from: pid, to: other, give: [i], get: [want], giveCash: extra, getCash: 0 });
    }
    for (const k of [1.3, 1.7, 2.2, 3]) {
      offers.push({ from: pid, to: other, give: [], get: [want], giveCash: Math.round((SPACES[want].price! * k) / 10) * 10, getCash: 0 });
    }
    const ok = offers.filter((t) => !whyNotTrade(g, t) && p.cash - t.giveCash >= 80 && tradeGain(g, t, pid) > 50);
    // The deal that's best for us that the other side would still like.
    ok.sort((a, b) => tradeGain(g, b, pid) - tradeGain(g, a, pid));
    const deal = ok.find((t) => tradeGain(g, t, other) >= 25);
    if (deal) return deal;
  }
  return null;
}

export interface AiOptions {
  /** Ask the kid about a trade a computer llama wants. Resolves to true for yes. */
  askHuman?(g: Game, t: Trade): Promise<boolean>;
}

export function aiDecider(opts: AiOptions = {}): Decider {
  const lastAsked: Record<number, number> = {};
  const lastLook: Record<number, number> = {};
  return {
    async manage(g, pid, when) {
      if (when === 'before' && alive(g).length > 1 && (lastLook[pid] ?? -99) + 6 <= g.turns) {
        lastLook[pid] = g.turns;
        const t = aiWantTrade(g, pid);
        const target = t && g.players[t.to];
        // Don't pester anyone: one try per llama pair every 10 turns.
        const key = t ? pid * 10 + t.to : 0;
        if (t && target && (lastAsked[key] ?? -99) + 10 <= g.turns) {
          lastAsked[key] = g.turns;
          const yes = target.human ? !!opts.askHuman && (await opts.askHuman(g, t)) : aiAccepts(g, t);
          if (yes && !whyNotTrade(g, t)) applyTrade(g, t);
          else if (!target.human) say(g, `${target.name} said no to ${g.players[pid].name}'s trade.`);
        }
      }
      aiManage(g, pid);
    },
    async pen(g, pid): Promise<PenChoice> {
      const p = g.players[pid];
      if (unowned(g) > 8) {
        if (p.freeCards.length) return 'card';
        if (p.cash > 300) return 'pay';
      }
      return 'roll'; // later in the game the Pen is a safe place to sit
    },
    async buy(g, pid, i) {
      const p = g.players[pid];
      const price = SPACES[i].price!;
      if (price > p.cash) return false;
      if (completes(g, pid, i) || blocks(g, pid, i)) return p.cash - price >= 20;
      return p.cash - price >= reserve(g);
    },
    async bid(g, pid, a: Auction) {
      const p = g.players[pid];
      const max = Math.min(worth(g, pid, a.space) * 0.95, p.cash - reserve(g) / 2);
      const next = a.high + (a.high < 100 ? 10 : 20);
      return next <= max ? next : 0;
    },
    async raise(g, pid, owed) {
      aiRaise(g, pid, owed);
    },
  };
}
