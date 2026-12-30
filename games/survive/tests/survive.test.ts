import { describe, expect, it } from 'vitest';
import { B } from '../src/sim/blocks';
import { crater, DISASTERS, ready, SAFE_HEIGHT, type DisasterId } from '../src/sim/disasters';
import { Player } from '../src/sim/player';
import { checkShelter } from '../src/sim/shelter';
import { key3, lookAt, unkey3, World } from '../src/sim/world';

const D = (id: DisasterId) => DISASTERS.find((d) => d.id === id)!;
const still = { x: 0, y: 0, jump: false, up: false, down: false };

/** A 3x3x3 room made of `wall`, with its floor at y. */
function room(w: World, y: number, wall: number) {
  for (let dy = -1; dy <= 3; dy++)
    for (let x = -2; x <= 2; x++)
      for (let z = -2; z <= 2; z++) w.set(x, y + dy, z, Math.abs(x) === 2 || Math.abs(z) === 2 || dy === -1 || dy === 3 ? wall : B.AIR);
}
const inside = (w: World, y: number) => checkShelter(w, 0.5, y, 0.5);

describe('world', () => {
  it('goes on forever, up, down and sideways', () => {
    const w = new World(1);
    expect(unkey3(key3(-5, -900, 31000))).toEqual([-5, -900, 31000]);
    expect(w.get(0, 5000, 0)).toBe(B.AIR);
    expect(w.get(0, -5000, 0)).not.toBe(B.AIR);
    expect(w.get(400000, w.ground(400000, -300000), -300000)).toBe(B.GRASS);
  });
  it('saves and loads every change', () => {
    const w = new World(7);
    w.set(3, -200, -17, B.TORCH);
    w.set(-40, 90, 12, B.PINK);
    const w2 = World.load(JSON.parse(JSON.stringify(w.save())));
    expect(w2.get(3, -200, -17)).toBe(B.TORCH);
    expect(w2.get(-40, 90, 12)).toBe(B.PINK);
    expect(w2.torches.size).toBe(1);
    expect(w2.ground(50, 50)).toBe(w.ground(50, 50));
  });
  it('knows what is on top after digging and building high', () => {
    const w = new World(2), g = w.ground(0, 0);
    for (let i = 0; i < 40; i++) w.set(0, g - i, 0, B.AIR);
    expect(w.darkTop(0, 0)).toBe(g - 40);
    w.set(0, 300, 0, B.GLASS);
    expect(w.sealTop(0, 0)).toBe(300);
    expect(w.darkTop(0, 0)).toBe(g - 40);
  });
  it('draws what you dig into, not the solid ground around it', () => {
    const w = new World(2);
    expect(w.worthDrawing(0, -20, 0)).toBe(false);
    w.set(0, -320, 0, B.AIR);
    expect(w.worthDrawing(0, -20, 0)).toBe(true);
    expect(w.worthDrawing(0, -21, 0)).toBe(true);
  });
});

describe('player', () => {
  it('lands on the ground and stays there', () => {
    const w = new World(3), p = new Player();
    p.toSurface(w, 0, 0);
    p.y += 30;
    for (let i = 0; i < 300; i++) p.step(1 / 60, w, still);
    expect(p.y).toBe(w.ground(0, 0) + 1);
    expect(p.onGround).toBe(true);
  });
  it('walks over hills without getting stuck in the ground', () => {
    const w = new World(3), p = new Player();
    p.toSurface(w, 0, 0);
    for (let i = 0; i < 1200; i++) {
      p.step(1 / 60, w, { ...still, y: 1 });
      expect(p.hits(w)).toBe(false);
    }
    expect(Math.hypot(p.x, p.z)).toBeGreaterThan(20);
  });
  it('comes back on open ground, not down the hole it was in', () => {
    const w = new World(3), p = new Player(), g = w.ground(0, 0);
    for (let y = g; y > g - 12; y--) for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) w.set(x, y, z, B.AIR);
    p.y = g - 11;
    p.toOpenGround(w);
    expect(p.y).toBe(w.ground(Math.floor(p.x), Math.floor(p.z)) + 1);
    expect(p.hits(w)).toBe(false);
  });
  it('sees the block underfoot', () => {
    const w = new World(3), g = w.ground(0, 0);
    w.set(0, g + 1, 0, B.AIR);
    expect(lookAt(w, 0.5, g + 2.5, 0.5, 0, -1, 0, 6)).toMatchObject({ x: 0, y: g, z: 0, py: g + 1 });
  });
});

describe('shelters', () => {
  it('standing outside is only safe in an earthquake', () => {
    const w = new World(4), s = inside(w, w.ground(0, 0) + 1);
    for (const d of DISASTERS) expect(ready(d, s).safe).toBe(d.id === 'earthquake');
  });
  it('stronger walls survive stronger disasters above ground', () => {
    const safeIn = (wall: number) => {
      const w = new World(4), y = w.ground(0, 0) + 6;
      room(w, y, wall);
      return DISASTERS.filter((d) => ready(d, inside(w, y)).safe).map((d) => d.id);
    };
    expect(safeIn(B.DIRT)).toEqual([]);
    expect(safeIn(B.PLANK)).toEqual(['lightning', 'earthquake']);
    expect(safeIn(B.BRICK)).toEqual(['lightning', 'hurricane', 'earthquake', 'tsunami', 'comet']);
    expect(safeIn(B.STEEL)).toContain('asteroid');
    expect(safeIn(B.STAR)).toHaveLength(10);
  });
  it('digging deep enough beats everything but the earthquake, which needs a real ceiling', () => {
    const w = new World(4), y = w.ground(0, 0) - 80;
    for (let i = 0; i < 3; i++) w.set(0, y + i, 0, B.AIR);
    expect(DISASTERS.filter((d) => !ready(d, inside(w, y)).safe).map((d) => d.id)).toEqual(['earthquake']);
    w.set(0, y + 2, 0, B.PLANK);
    expect(ready(D('earthquake'), inside(w, y)).safe).toBe(true);
  });
  it('an open shaft lets the water and the world-enders in', () => {
    const w = new World(4), g = w.ground(0, 0);
    for (let y = g + 1; y > g - 70; y--) w.set(0, y, 0, B.AIR);
    const s = inside(w, g - 69);
    expect(ready(D('asteroid'), s).safe).toBe(true);
    expect(ready(D('tsunami'), s).safe).toBe(false);
    expect(ready(D('universe'), s).safe).toBe(false);
  });
  it('a tall tower is above the tsunami', () => {
    const w = new World(4), g = w.ground(0, 0), y = g + SAFE_HEIGHT + 1;
    w.set(0, y - 1, 0, B.PLANK);
    expect(ready(D('tsunami'), inside(w, y)).safe).toBe(true);
  });
});

describe('disasters', () => {
  it('an asteroid leaves a crater but not in steel', () => {
    const w = new World(5), g = w.ground(0, 0);
    w.set(1, g, 0, B.STEEL);
    crater(w, 0, g, 0, 6, 5, [B.CHAR]);
    expect(w.get(0, g - 3, 0)).toBe(B.AIR);
    expect(w.get(1, g, 0)).toBe(B.STEEL);
  });
  it('every world-ender leaves a ready shelter exactly as it was, and changes the world', () => {
    for (const d of DISASTERS.filter((d) => d.blast)) {
      for (const where of ['deep', 'star']) {
        const w = new World(6), g = w.ground(0, 0), y = where === 'deep' ? g - d.depth - 5 : g + 3;
        room(w, y, where === 'deep' ? B.DIRT : B.STAR);
        w.set(1, y, 1, B.TORCH);
        const s = inside(w, y);
        expect(ready(d, s).safe).toBe(true);
        const spots = [...s.cells, ...s.walls.map((b): [number, number, number] => [b.x, b.y, b.z])];
        const before = spots.map((c) => w.get(...c));
        w.blastAway(d.blast!, d.skin!, spots);
        expect(spots.map((c) => w.get(...c))).toEqual(before);
        expect(w.ground(0, 0)).toBe(g - d.blast!);
        expect(w.torches.size).toBe(1);
        expect(ready(d, inside(w, y)).safe || where === 'deep').toBe(true);
      }
    }
  });
});
