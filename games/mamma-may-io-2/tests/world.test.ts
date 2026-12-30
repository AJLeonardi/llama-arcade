import { describe, expect, it } from 'vitest';
import { Bot } from '../src/sim/bots';
import { C, INSIDE, MEADOW, N, R, World, cellAt, type Llama } from '../src/sim/world';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const E = 0, S = Math.PI / 2, WEST = Math.PI, NORTH = -Math.PI / 2;
function go(w: World, id: number, dir: number, seconds: number) {
  // only this llama walks; the others stand still
  const l = w.get(id), walk = (w as unknown as { walk(l: Llama, dt: number): void }).walk.bind(w);
  l.want = dir;
  for (let t = 0; t < seconds && l.alive; t += 1 / 60) walk(l, 1 / 60);
}

describe('mamma-may.io 2 rules', () => {
  it('turns a loop, and the grass inside it, into wool', () => {
    const w = new World(1);
    w.place(1, C, C);
    const before = w.get(1).land;
    go(w, 1, E, 1.5);
    expect(w.get(1).cells.length).toBeGreaterThan(5);
    go(w, 1, S, 1.2);
    go(w, 1, WEST, 1.5);
    go(w, 1, NORTH, 1.2);
    expect(w.get(1).cells.length).toBe(0);
    expect(w.trail.every((t) => t === 0)).toBe(true);
    expect(w.owner[cellAt(C + 6, C + 5)]).toBe(1);
    expect(w.get(1).land).toBeGreaterThan(before + 60);
  });

  it('poofs a llama when somebody crosses its yarn, and clears its wool', () => {
    const w = new World(2);
    w.place(1, C, C);
    w.place(2, C + 8, C - 10);
    go(w, 1, E, 2);
    go(w, 2, S, 2.2);
    expect(w.get(1).alive).toBe(false);
    expect(w.get(2).alive).toBe(true);
    expect(w.get(2).poofs).toBe(1);
    expect(w.owner.includes(1)).toBe(false);
    expect(w.trail.includes(1)).toBe(false);
  });

  it('lets you cross your own yarn', () => {
    const w = new World(1);
    w.place(1, C, C);
    for (const d of [E, E, S, WEST, NORTH, NORTH]) go(w, 1, d, 0.9);
    expect(w.get(1).alive).toBe(true);
  });

  it('nobody can slip diagonally through yarn', () => {
    for (let k = 0; k < 40; k++) {
      const w = new World(2);
      w.place(1, C - 10, C - 10 + k * 0.05);
      w.place(2, C + 8, C - 8);
      w.get(1).dir = Math.PI / 4;
      go(w, 1, Math.PI / 4, 3);
      w.get(2).dir = (Math.PI * 3) / 4;
      go(w, 2, (Math.PI * 3) / 4, 2.6);
      expect(w.get(1).alive).toBe(false);
    }
  });

  it('poofs a llama whose last wool is taken', () => {
    const w = new World(2);
    w.place(1, C, C);
    w.place(2, C + 10, C + 10);
    go(w, 1, E, 2.4);
    go(w, 1, S, 2.4);
    go(w, 1, WEST, 2.4);
    go(w, 1, NORTH, 2.4);
    expect(w.get(2).alive).toBe(false);
  });

  it('walking all the way around the fence wins the whole meadow', () => {
    const w = new World(1);
    w.place(1, C + R - 4, C);
    go(w, 1, E, 1);
    const l = w.get(1);
    for (let t = 0; t < 48; t += 1 / 60) {
      l.want = Math.atan2(l.y - C, l.x - C) + Math.PI / 2 - 0.05;
      w.step(1 / 60);
    }
    for (let t = 0; t < 10 && l.cells.length; t += 1 / 60) { // then home to the starting patch
      l.want = Math.atan2(C - l.y, C + R - 4 - l.x);
      w.step(1 / 60);
    }
    expect(w.percent(1)).toBeGreaterThan(99);
  });

  it('computer llamas play a fair, lively game', () => {
    const tops: number[] = [];
    let poofs = 0;
    for (let seed = 1; seed <= 4; seed++) {
      const r = rng(seed), w = new World(8, r);
      const bots = w.llamas.map((l) => (w.spawn(l.id), new Bot(l.id, (l.id - 1) / 8, r)));
      for (let t = 0; t < 180; t += 1 / 60) {
        bots.forEach((b) => b.step(w, 1 / 60));
        w.step(1 / 60);
      }
      poofs += w.events.filter((e) => e.type === 'poof').length;
      tops.push(Math.max(...w.llamas.map((l) => w.percent(l.id))));
      for (const l of w.llamas) if (l.alive) expect(Math.hypot(l.x - C, l.y - C)).toBeLessThanOrEqual(R + 1e-6);
      const counted = w.llamas.reduce((n, l) => n + l.land, 0);
      expect(counted).toBe(w.owner.reduce((n, o, i) => n + (o && INSIDE[i] ? 1 : 0), 0));
      expect(counted).toBeLessThanOrEqual(MEADOW);
    }
    if (process.env.SHOW) console.log(tops, poofs);
    expect(Math.max(...tops)).toBeGreaterThan(5);
    expect(poofs).toBeGreaterThan(3);
    expect(N).toBe(128);
  });
});
