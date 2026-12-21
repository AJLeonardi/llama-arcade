import { describe, expect, it } from 'vitest';
import { AUTO_PULL, Dive, heightBonus, landingFor, type DiveEvent, type Input, type TimeMode } from '../src/sim/dive';
import { FLYBYS, FLYBY_SECONDS, FOREVER, KARMAN, LIGHT, LIGHT_YEAR, PLANE_HEIGHT, altitudeText, crossed, flybyAt, speedText } from '../src/sim/heights';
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
    const scale = d.timeScale(100);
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

/** Rides the balloon like main.ts does: the clock speed comes from the time button. Returns real seconds. */
function ride(d: Dive, mode: TimeMode, until: (d: Dive) => boolean, ev: DiveEvent[] = [], maxReal = 600) {
  let real = 0;
  while (!until(d) && real < maxReal) {
    ev.push(...d.step(STEP * d.timeScale(mode), none, STEP));
    real += STEP;
  }
  return real;
}
const milestones = (ev: DiveEvent[]) => ev.flatMap((e) => (e.type === 'milestone' ? [e.milestone.m] : []));

describe('balloon', () => {
  it('reaches space, then keeps going past 5 million km, never faster than light', () => {
    const d = new Dive('balloon');
    const ev: DiveEvent[] = [];
    let fastest = 0;
    const real = ride(d, 1000, (q) => {
      fastest = Math.max(fastest, q.climbSpeed);
      return q.balloonY > 1e11;
    }, ev);
    expect(real).toBeLessThan(30);
    expect(milestones(ev)).toContain(KARMAN);
    expect(milestones(ev)).toContain(7.8e10); // Mars
    expect(fastest).toBeLessThanOrEqual(LIGHT);
  });

  it('STOP makes it hover; GO starts it again', () => {
    const d = new Dive('balloon');
    ride(d, 100, (q) => q.balloonY > 50_000);
    expect(d.toggleStop()).toBe(true);
    const h = d.balloonY;
    ride(d, 1000, () => false, [], 5);
    expect(d.balloonY).toBe(h);
    expect(d.canJump).toBe(true);
    d.toggleStop();
    ride(d, 10, () => false, [], 1);
    expect(d.balloonY).toBeGreaterThan(h);
  });

  it('at the speed of light: past the planets and stars to Andromeda in about a minute, slowing for each fly-by', () => {
    const d = new Dive('balloon');
    const ev: DiveEvent[] = [];
    const inBand = new Map<string, number>();
    const real = ride(d, 'light', (q) => {
      const f = flybyAt(q.balloonY);
      if (f) inBand.set(f.flyby.id, (inBand.get(f.flyby.id) ?? 0) + STEP);
      return q.balloonY > 2.5e6 * LIGHT_YEAR * 1.5;
    }, ev);
    expect(real).toBeLessThan(120);
    expect(ev.some((e) => e.type === 'lightspeed')).toBe(true);
    for (const f of FLYBYS) expect(inBand.get(f.id), f.id).toBeGreaterThan(FLYBY_SECONDS * 0.9);
    const ms = milestones(ev);
    expect(ms).toContain(4.24 * LIGHT_YEAR); // Proxima Centauri
    expect(ms).toContain(2.5e6 * LIGHT_YEAR); // Andromeda
    expect(d.climbSpeed).toBe(LIGHT);
    // Two and a half million years went by on the way (it's light speed, not faster).
    expect(d.time / (365.25 * 86_400)).toBeGreaterThan(2.5e6);
  });

  it('keeps going forever if you let it, without the numbers breaking', () => {
    const d = new Dive('balloon');
    ride(d, 'light', (q) => q.balloonY >= FOREVER, [], 3000);
    expect(d.balloonY).toBe(FOREVER);
    expect(Number.isFinite(d.timeScale('light'))).toBe(true);
    expect(altitudeText(d.balloonY)).toContain('light-years');
  });

  it('a jump from Andromeda lands safely, with a big height bonus', () => {
    const d = new Dive('balloon');
    ride(d, 'light', (q) => q.balloonY > 2.5e6 * LIGHT_YEAR);
    d.jump();
    let fastest = 0;
    const real = ride(d, 'light', (q) => {
      fastest = Math.max(fastest, q.speed);
      return q.pos.y < 3000;
    });
    expect(real).toBeLessThan(120);
    expect(fastest).toBeLessThanOrEqual(LIGHT);
    play(d, { pullAt: 345 });
    expect(d.phase).toBe('landed');
    expect(d.score.height).toBeGreaterThan(15_000);
    expect(d.score.coins).toBeGreaterThan(10);
  });

  it('slows from space speed to normal free fall before the coins', () => {
    const d = new Dive('balloon');
    ride(d, 100, (q) => q.balloonY > 41_000);
    d.jump();
    let fastest = 0;
    ride(d, 100, (q) => {
      fastest = Math.max(fastest, q.speed);
      return q.pos.y < 1400;
    });
    expect(fastest).toBeGreaterThan(1000);
    while (d.pos.y > 1000) d.step(STEP, none);
    expect(d.speed).toBeLessThan(60);
    expect(d.maxTimeScale).toBe(1);
    expect(d.timeScale('light')).toBe(1);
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
    expect(heightBonus(5e9)).toBeGreaterThan(heightBonus(KARMAN));
  });
  it('unlocks stunts with stars', () => {
    expect(unlockedStunts(0).map((s) => s.id)).toEqual(['front']);
    expect(nextStunt(0)?.id).toBe('back');
    expect(newlyUnlocked(500, 2500).map((s) => s.id)).toEqual(['back', 'barrel']);
    expect(nextStunt(1e9)).toBeUndefined();
    expect(AUTO_PULL).toBeGreaterThan(0);
  });
  it('shows heights in feet, then km, then millions of km, then light-years', () => {
    expect(altitudeText(PLANE_HEIGHT)).toBe('5,000 ft');
    expect(altitudeText(KARMAN)).toBe('100 km');
    expect(altitudeText(5e9)).toBe('5 million km');
    expect(altitudeText(7.5e12)).toBe('7.5 billion km');
    expect(altitudeText(4.24 * LIGHT_YEAR)).toBe('4.2 light-years');
    expect(altitudeText(2.5e6 * LIGHT_YEAR)).toBe('2.5 million light-years');
    expect(speedText(LIGHT)).toContain('SPEED OF LIGHT');
    expect(crossed(0, 2000).length).toBe(1);
  });
});
