import { describe, expect, it } from 'vitest';
import { AUTO_PULL, Dive, heightBonus, landingFor, type DiveEvent, type Input } from '../src/sim/dive';
import { BALLOON_TOP, KARMAN, PLANE_HEIGHT, altitudeText, crossed } from '../src/sim/heights';
import { STUNTS, newlyUnlocked, nextStunt, unlockedStunts } from '../src/sim/stunts';

const STEP = 1 / 60;
const none: Input = { x: 0, z: 0 };

/** A robot skydiver: steers at the next coin below it, then at the target. */
function robot(d: Dive): Input {
  if (d.phase !== 'freefall' && d.phase !== 'canopy') return none;
  const next = d.coins.filter((c) => !c.taken && c.y < d.pos.y).sort((a, b) => b.y - a.y)[0];
  const to = next ?? { x: 0, z: 0 };
  const dx = to.x - d.pos.x, dz = to.z - d.pos.z;
  const m = Math.hypot(dx, dz);
  const s = m > 1 ? 1 : m;
  return m > 0.01 ? { x: (dx / m) * s, z: (dz / m) * s } : none;
}

function play(d: Dive, opts: { pullAt?: number; stunts?: boolean } = {}) {
  const events: DiveEvent[] = [];
  for (let i = 0; i < 60 * 60 * 20 && d.phase !== 'landed'; i++) {
    if (d.canJump) events.push(...d.jump());
    if (opts.stunts && d.canStunt) d.doStunt(STUNTS[0]);
    if (opts.pullAt && d.canPull && d.pos.y < opts.pullAt) events.push(...d.pull());
    const scale = Math.min(d.maxTimeScale, 100);
    events.push(...d.step(STEP * scale, robot(d), STEP));
  }
  return events;
}

describe('plane jump', () => {
  it('climbs to 5,000 ft before you can jump', () => {
    const d = new Dive('plane');
    expect(d.canJump).toBe(false);
    for (let i = 0; i < 60 * 30; i++) d.step(STEP, none);
    expect(d.plane.y).toBe(PLANE_HEIGHT);
    expect(d.canJump).toBe(true);
  });

  it('a robot that follows the coins grabs most of them and lands near the target', () => {
    const d = new Dive('plane', 7);
    const ev = play(d, { pullAt: 345 });
    const freefallCoins = d.coins.filter((c) => c.y > 345).length;
    expect(freefallCoins).toBeGreaterThan(20);
    expect(d.score.coins).toBeGreaterThan(freefallCoins * 0.8);
    expect(ev.some((e) => e.type === 'land')).toBe(true);
    expect(d.score.landing!.distance).toBeLessThan(120);
    expect(d.score.pull).toBeGreaterThan(0);
  });

  it('opens the parachute by itself if you forget', () => {
    const d = new Dive('plane');
    const ev = play(d);
    const chute = ev.find((e) => e.type === 'chute');
    expect(chute).toEqual({ type: 'chute', auto: true });
    expect(d.score.pull).toBe(0);
    expect(d.phase).toBe('landed');
  });

  it('stunts score points, and different stunts in a row make a combo', () => {
    const d = new Dive('plane');
    for (let i = 0; i < 60 * 30; i++) d.step(STEP, none);
    d.jump();
    expect(d.doStunt(STUNTS[0])).toBe(true);
    expect(d.doStunt(STUNTS[1])).toBe(false); // one at a time
    const ev: DiveEvent[] = [];
    for (let i = 0; i < 70; i++) ev.push(...d.step(STEP, none));
    d.doStunt(STUNTS[1]);
    for (let i = 0; i < 70; i++) ev.push(...d.step(STEP, none));
    const done = ev.filter((e) => e.type === 'stunt');
    expect(done.map((e) => e.type === 'stunt' && e.combo)).toEqual([1, 2]);
    expect(d.score.stuntPoints).toBe(STUNTS[0].points + STUNTS[1].points * 2);
  });

  it('stunts take the same real time when the clock is sped up', () => {
    const d = new Dive('balloon');
    for (let i = 0; i < 600; i++) d.step(STEP * 1000, none, STEP);
    d.jump();
    d.doStunt(STUNTS[0]);
    d.step(STEP * 100, none, STEP);
    expect(d.stunt).not.toBeNull();
  });
});

describe('balloon', () => {
  it('reaches space, then 5 million km, with time sped up', () => {
    const d = new Dive('balloon');
    const ev: DiveEvent[] = [];
    let realSeconds = 0;
    while (d.balloonY < BALLOON_TOP && realSeconds < 60) {
      ev.push(...d.step(STEP * 1000, none, STEP));
      realSeconds += STEP;
    }
    expect(d.balloonY).toBe(BALLOON_TOP);
    expect(realSeconds).toBeLessThan(15); // at x1000 it's a short ride
    expect(ev.some((e) => e.type === 'top')).toBe(true);
    const ms = ev.filter((e) => e.type === 'milestone').map((e) => e.type === 'milestone' && e.milestone.m);
    expect(ms).toContain(KARMAN);
    expect(ms[ms.length - 1]).toBe(BALLOON_TOP);
  });

  it('a jump from 5 million km lands safely, with a big height bonus', () => {
    const d = new Dive('balloon');
    while (d.balloonY < BALLOON_TOP) d.step(STEP * 1000, none, STEP);
    play(d, { pullAt: 345 });
    expect(d.phase).toBe('landed');
    expect(d.jumpHeight).toBe(BALLOON_TOP);
    expect(d.score.height).toBeGreaterThan(6000);
    expect(d.score.coins).toBeGreaterThan(10);
  });

  it('slows from space speed to normal free fall before the coins', () => {
    const d = new Dive('balloon');
    while (d.balloonY < 41_000) d.step(STEP * 100, none, STEP);
    d.jump();
    let fastest = 0;
    while (d.pos.y > 1400) {
      d.step(STEP * Math.min(100, d.maxTimeScale), none, STEP);
      fastest = Math.max(fastest, d.speed);
    }
    expect(fastest).toBeGreaterThan(1000);
    while (d.pos.y > 1000) d.step(STEP, none);
    expect(d.speed).toBeLessThan(60);
    expect(d.maxTimeScale).toBe(1);
  });
});

describe('scoring', () => {
  it('lands: closer is better', () => {
    expect(landingFor(3).bonus).toBeGreaterThan(landingFor(10).bonus);
    expect(landingFor(10).bonus).toBeGreaterThan(landingFor(30).bonus);
    expect(landingFor(500).bonus).toBe(0);
  });
  it('height bonus only for high jumps, and grows with height', () => {
    expect(heightBonus(PLANE_HEIGHT)).toBe(0);
    expect(heightBonus(KARMAN)).toBeGreaterThan(heightBonus(41_000));
    expect(heightBonus(BALLOON_TOP)).toBeGreaterThan(heightBonus(KARMAN));
  });
  it('unlocks stunts with stars', () => {
    expect(unlockedStunts(0).map((s) => s.id)).toEqual(['front']);
    expect(nextStunt(0)?.id).toBe('back');
    expect(newlyUnlocked(500, 2500).map((s) => s.id)).toEqual(['back', 'barrel']);
    expect(nextStunt(1e9)).toBeUndefined();
    expect(AUTO_PULL).toBeGreaterThan(0);
  });
  it('shows heights in feet, then km, then millions of km', () => {
    expect(altitudeText(PLANE_HEIGHT)).toBe('5,000 ft');
    expect(altitudeText(KARMAN)).toBe('100 km');
    expect(altitudeText(BALLOON_TOP)).toBe('5 million km');
    expect(crossed(0, 2000).length).toBe(1);
  });
});
