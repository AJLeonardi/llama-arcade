import { describe, it, expect } from 'vitest';
import { SPACES, OWNABLE, BANK_HOUSES, groupMembers } from '../src/sim/board';
import {
  newGame, rent, whyNotBuild, build, sell, canSell, canMortgage, mortgage, unmortgage, bankrupt,
  applyTrade, whyNotTrade, youGrammar, HOTEL, BANK, Game,
} from '../src/sim/rules';
import { playTurn, Env, Ev } from '../src/sim/turn';
import { aiDecider, aiAccepts } from '../src/sim/ai';

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `L${i}`, human: false, color: '#fff' }));
const give = (g: Game, pid: number, ...spaces: number[]) => spaces.forEach((i) => (g.deeds[i].owner = pid));

describe('words', () => {
  it('says "You pay" and "pays you" for the kid', () => {
    expect(youGrammar('💸 You pays Lulu $8 rent.')).toBe('💸 You pay Lulu $8 rent.');
    expect(youGrammar('💸 Lulu pays You $8. Everything You owned goes back.')).toBe('💸 Lulu pays you $8. Everything you owned goes back.');
    expect(youGrammar('You and Lulu made a trade.')).toBe('You and Lulu made a trade.');
  });
});

describe('the board', () => {
  it('has 40 spaces, 28 to buy, and 2-3 places in every colour', () => {
    expect(SPACES).toHaveLength(40);
    SPACES.forEach((s, i) => expect(s.i).toBe(i));
    expect(OWNABLE).toHaveLength(28);
    for (const s of SPACES.filter((s) => s.kind === 'prop')) {
      expect(s.rent).toHaveLength(6);
      expect([2, 3]).toContain(groupMembers(s.group!).length);
    }
  });
});

describe('rent', () => {
  it('doubles on a full set with no houses, then follows the house table, up to a hotel', () => {
    const g = newGame(seats(2));
    give(g, 0, 1);
    expect(rent(g, 1, 7)).toBe(2);
    give(g, 0, 3);
    expect(rent(g, 1, 7)).toBe(4);
    g.deeds[1].houses = 3;
    expect(rent(g, 1, 7)).toBe(90);
    g.deeds[1].houses = HOTEL;
    expect(rent(g, 1, 7)).toBe(250);
    g.deeds[1].mortgaged = true;
    expect(rent(g, 1, 7)).toBe(0);
  });
  it('trains: 25, 50, 100, 200; power places: 4× or 10× the dice', () => {
    const g = newGame(seats(2));
    give(g, 0, 5);
    expect(rent(g, 5, 8)).toBe(25);
    give(g, 0, 15, 25, 35);
    expect(rent(g, 5, 8)).toBe(200);
    give(g, 1, 12);
    expect(rent(g, 12, 8)).toBe(32);
    give(g, 1, 28);
    expect(rent(g, 12, 8)).toBe(80);
  });
});

describe('houses and hotels', () => {
  it('needs the whole set and builds evenly; 4 houses become a hotel', () => {
    const g = newGame(seats(2));
    give(g, 0, 1);
    expect(whyNotBuild(g, 0, 1)).toMatch(/all the/);
    give(g, 0, 3);
    expect(whyNotBuild(g, 0, 1)).toBeNull();
    build(g, 1);
    expect(whyNotBuild(g, 0, 1)).toMatch(/evenly/);
    for (let k = 0; k < 7; k++) build(g, k % 2 ? 1 : 3);
    expect(g.deeds[1].houses).toBe(4);
    expect(g.deeds[3].houses).toBe(4);
    expect(g.housesLeft).toBe(BANK_HOUSES - 8);
    build(g, 1);
    expect(g.deeds[1].houses).toBe(HOTEL);
    expect(g.housesLeft).toBe(BANK_HOUSES - 4);
    expect(g.hotelsLeft).toBe(11);
    expect(whyNotBuild(g, 0, 1)).toMatch(/already has a hotel/);
    expect(g.players[0].cash).toBe(1500 - 9 * 50);
  });
  it('sells back for half, evenly, and a hotel turns back into 4 houses', () => {
    const g = newGame(seats(2));
    give(g, 0, 1, 3);
    for (let k = 0; k < 9; k++) build(g, k % 2 ? 1 : 3); // 3 has the hotel
    expect(g.deeds[3].houses).toBe(HOTEL);
    expect(canSell(g, 0, 1)).toBe(false);
    const cash = g.players[0].cash;
    expect(sell(g, 3)).toBe(25);
    expect(g.deeds[3].houses).toBe(4);
    expect(g.players[0].cash).toBe(cash + 25);
    expect(g.hotelsLeft).toBe(12);
  });
  it("can't mortgage while there are houses in the colour", () => {
    const g = newGame(seats(2));
    give(g, 0, 1, 3);
    build(g, 1);
    expect(canMortgage(g, 0, 3)).toBe(false);
    sell(g, 1);
    expect(canMortgage(g, 0, 3)).toBe(true);
    mortgage(g, 3);
    expect(g.players[0].cash).toBe(1500 - 50 + 25 + 30);
    unmortgage(g, 3);
    expect(g.players[0].cash).toBe(1500 - 50 + 25 + 30 - 33);
  });
});

describe('trades and going broke', () => {
  it('trades places and cash, with a 10% fee for mortgaged places', () => {
    const g = newGame(seats(2));
    give(g, 0, 1);
    give(g, 1, 3);
    g.deeds[3].mortgaged = true;
    const t = { from: 0, to: 1, give: [1], get: [3], giveCash: 100, getCash: 0 };
    expect(whyNotTrade(g, t)).toBeNull();
    applyTrade(g, t);
    expect(g.deeds[1].owner).toBe(1);
    expect(g.deeds[3].owner).toBe(0);
    expect(g.players[0].cash).toBe(1500 - 100 - 3);
    expect(g.players[1].cash).toBe(1600);
  });
  it('a computer llama will not hand over the last piece of a set for nothing', () => {
    const g = newGame(seats(2));
    give(g, 0, 1);
    give(g, 1, 3);
    expect(aiAccepts(g, { from: 0, to: 1, give: [], get: [3], giveCash: 60, getCash: 0 })).toBe(false);
    expect(aiAccepts(g, { from: 0, to: 1, give: [], get: [3], giveCash: 400, getCash: 0 })).toBe(true);
  });
  it('a broke player gives everything to the llama they owe', () => {
    const g = newGame(seats(3));
    give(g, 0, 1, 3, 5);
    build(g, 1);
    g.deeds[5].mortgaged = true;
    g.players[0].freeCards.push('hay');
    bankrupt(g, 0, 2);
    expect(g.players[0].out).toBe(true);
    expect(g.deeds[1]).toEqual({ owner: 2, houses: 0, mortgaged: false });
    expect(g.deeds[5]).toEqual({ owner: 2, houses: 0, mortgaged: true });
    expect(g.players[2].cash).toBe(1500 + 1450 + 25);
    expect(g.players[2].freeCards).toEqual(['hay']);
    expect(g.housesLeft).toBe(BANK_HOUSES);
    bankrupt(g, 1, BANK);
    expect(g.winner).toBe(2);
  });
});

describe('whole games between computer llamas', () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`seed ${seed}: plays without breaking the rules`, async () => {
      const r = rng(seed);
      const g = newGame(seats(2 + (seed % 3)), r);
      const ai = aiDecider();
      const seen = new Set<Ev['t']>();
      const env: Env = { decider: () => ai, show: async (_g, ev) => void seen.add(ev.t), rng: r };
      let turns = 0;
      while (g.winner < 0 && turns++ < 4000) {
        await playTurn(g, env);
        for (const p of g.players) {
          expect(p.cash).toBeGreaterThanOrEqual(0);
          expect(p.pos).toBeGreaterThanOrEqual(0);
          expect(p.pos).toBeLessThan(40);
          if (p.out) expect(OWNABLE.filter((i) => g.deeds[i].owner === p.id)).toEqual([]);
        }
        let houses = 0, hotels = 0;
        for (const i of OWNABLE) {
          const d = g.deeds[i];
          if (d.houses === HOTEL) hotels++;
          else houses += d.houses;
          if (d.owner === BANK) expect(d.houses).toBe(0);
          if (d.mortgaged) expect(d.houses).toBe(0);
        }
        expect(houses + g.housesLeft).toBe(BANK_HOUSES);
        expect(hotels + g.hotelsLeft).toBe(12);
        expect(g.decks.lucky.length + g.players.reduce((n, p) => n + p.freeCards.filter((d) => d === 'lucky').length, 0)).toBe(16);
        expect(g.decks.hay.length + g.players.reduce((n, p) => n + p.freeCards.filter((d) => d === 'hay').length, 0)).toBe(16);
      }
      expect(seen.has('roll')).toBe(true);
      expect(seen.has('card')).toBe(true);
      // Most games should finish; all of them must survive JSON (that's how saving works).
      expect(JSON.parse(JSON.stringify(g))).toEqual(g);
    });
  }
  it('most games end with a winner (hotels get built and someone runs out)', async () => {
    let finished = 0, sawHotel = false;
    for (let seed = 100; seed < 112; seed++) {
      const r = rng(seed);
      const g = newGame(seats(3), r);
      const ai = aiDecider();
      const env: Env = { decider: () => ai, show: async () => {}, rng: r };
      for (let t = 0; t < 1500 && g.winner < 0; t++) {
        await playTurn(g, env);
        if (OWNABLE.some((i) => g.deeds[i].houses === HOTEL)) sawHotel = true;
      }
      if (g.winner >= 0) finished++;
    }
    expect(sawHotel).toBe(true);
    expect(finished).toBeGreaterThanOrEqual(7);
  });
});
