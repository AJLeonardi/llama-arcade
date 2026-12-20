// One skydive, from the plane (or the balloon) to the ground. Plain data and rules, no three.js or DOM, so the
// tests can play it in Node. Units: metres and seconds. y is up; the landing target is at x = 0, z = 0.
//
// Phases: `plane` (climbing to 5,000 ft) or `balloon` (rising, as high as 5 million km), then `freefall`
// (steer to grab coins, do stunts), `canopy` (parachute open, steer to the target) and `landed`.
import { BALLOON_TOP, crossed, PLANE_HEIGHT, type Milestone } from './heights';
import type { Stunt } from './stunts';

export type Phase = 'plane' | 'balloon' | 'freefall' | 'canopy' | 'landed';
export type Start = 'plane' | 'balloon';

export interface Vec {
  x: number;
  y: number;
  z: number;
}
export interface Coin extends Vec {
  taken: boolean;
}

export interface Input {
  /** Wanted move direction in the world (already turned to match the camera), each -1..1. */
  x: number;
  z: number;
}

export type DiveEvent =
  | { type: 'jump' }
  | { type: 'coin'; coin: Coin }
  | { type: 'stunt'; stunt: Stunt; points: number; combo: number }
  | { type: 'chute'; auto: boolean }
  | { type: 'milestone'; milestone: Milestone }
  | { type: 'top' }
  | { type: 'land'; result: Landing };

export interface Landing {
  distance: number;
  label: string;
  bonus: number;
}

// ---- tuning
export const GRAVITY = 9.8;
export const TERMINAL = 55; // m/s, belly-down free fall
/** Above this you fall "space fast": speed grows with height (a game rule, so huge jumps don't take days). */
export const FAST_FALL = 1650;
export const FAST_TAU = 30; // above FAST_FALL, speed = height / FAST_TAU
export const STEER = 14; // free-fall sideways speed
export const CANOPY_SPEED = 12; // sideways speed under the parachute
export const CANOPY_FALL = 10; // m/s down under the parachute (sped up, so it's under a minute)
export const PULL_MAX = 800; // you can open the parachute below this (≈ 2,600 ft)
export const AUTO_PULL = 180; // it opens by itself here (≈ 600 ft): nobody ever splats
export const COIN_R = 5; // how close counts as grabbing a coin
export const COIN_POINTS = 50;
export const PULL_BONUS = 200;
export const PLANE_R = 450; // the plane circles the airport
export const PLANE_SPEED = 50;
export const PLANE_CLIMB = 90; // m/s (sped up: a real plane takes 15 minutes)
export const BALLOON_RISE = 5; // m/s at the ground…
export const BALLOON_GROW = 500; // …plus height / BALLOON_GROW (super helium!)

export const LANDINGS = [
  { within: 6, label: 'BULLSEYE! 🎯', bonus: 1000 },
  { within: 15, label: 'Great landing! 🌟', bonus: 600 },
  { within: 35, label: 'On the target! 👍', bonus: 300 },
  { within: 120, label: 'At the airport 🛬', bonus: 100 },
];

export function landingFor(distance: number): Landing {
  const l = LANDINGS.find((q) => distance <= q.within);
  return l ? { distance, label: l.label, bonus: l.bonus } : { distance, label: 'Long walk back! 🚶', bonus: 0 };
}

/** Bonus points for jumping from high up (the balloon). Zero for the plane height. */
export function heightBonus(m: number) {
  if (m < 2000) return 0;
  return Math.round((300 * Math.log2(m / 1500)) / 10) * 10;
}

/** Seeded random numbers, so the coins are the same in the tests every time. */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

const approach = (v: number, to: number, rate: number) => (v < to ? Math.min(to, v + rate) : Math.max(to, v - rate));

export class Dive {
  phase: Phase;
  readonly start: Start;
  pos: Vec = { x: 0, y: 0, z: 0 };
  vel: Vec = { x: 0, y: 0, z: 0 };
  /** Which way the body faces (radians, 0 = +z, turning toward +x). */
  heading = 0;
  /** Seconds of game time since the start. */
  time = 0;
  coins: Coin[] = [];
  /** The plane (keeps flying after you jump). */
  plane = { angle: -0.62, y: 0 };
  /** The balloon's height (it keeps rising after you jump). */
  balloonY = 0;
  /** Height you jumped from. */
  jumpHeight = 0;
  /** Parachute: 0 = packed, opens to 1. */
  chute = 0;
  autoPulled = false;
  /** The stunt being done, and how far through it (0..1). */
  stunt: Stunt | null = null;
  stuntT = 0;
  combo = 1;
  private lastStunt: { id: string; at: number } | null = null;
  readonly score = { coins: 0, coinPoints: 0, stunts: 0, stuntPoints: 0, best: '', pull: 0, landing: null as Landing | null, height: 0 };
  private rand: () => number;

  constructor(start: Start, seed = 1) {
    this.start = start;
    this.phase = start;
    this.rand = rng(seed);
    if (start === 'plane') this.placeOnPlane();
    else this.pos = { x: 0, y: 2, z: 0 };
  }

  get canJump() {
    return (this.phase === 'plane' && this.plane.y >= PLANE_HEIGHT - 1) || (this.phase === 'balloon' && this.balloonY > 30);
  }
  get canPull() {
    return this.phase === 'freefall' && this.pos.y < PULL_MAX;
  }
  get canStunt() {
    return this.phase === 'freefall' && !this.stunt && this.pos.y > AUTO_PULL + 40;
  }
  /** The fastest the game clock may run right now. */
  get maxTimeScale() {
    if (this.phase === 'plane') return 10;
    if (this.phase === 'balloon') return 1000;
    if (this.phase === 'freefall' && this.pos.y > 3000) return 100;
    return 1;
  }
  get speed() {
    return Math.hypot(this.vel.x, this.vel.y, this.vel.z);
  }
  get total() {
    const s = this.score;
    return s.coinPoints + s.stuntPoints + s.pull + (s.landing?.bonus ?? 0) + s.height;
  }

  /** Where the plane is and which way it flies. */
  planeState() {
    const a = this.plane.angle;
    return {
      pos: { x: PLANE_R * Math.cos(a), y: this.plane.y, z: PLANE_R * Math.sin(a) },
      dir: { x: -Math.sin(a), y: 0, z: Math.cos(a) },
    };
  }

  private placeOnPlane() {
    const p = this.planeState();
    this.pos = { ...p.pos };
    this.vel = { x: p.dir.x * PLANE_SPEED, y: 0, z: p.dir.z * PLANE_SPEED };
    this.heading = Math.atan2(p.dir.x, p.dir.z);
  }

  jump(): DiveEvent[] {
    if (!this.canJump) return [];
    if (this.phase === 'plane') {
      const p = this.planeState();
      // Out of the door on the plane's right side.
      this.pos = { x: p.pos.x + p.dir.z * 3, y: p.pos.y - 1, z: p.pos.z - p.dir.x * 3 };
      this.vel = { x: p.dir.x * PLANE_SPEED * 0.7, y: 0, z: p.dir.z * PLANE_SPEED * 0.7 };
    } else {
      this.pos = { x: 0, y: this.balloonY, z: 0 };
      this.vel = { x: 0, y: 0, z: 0 };
    }
    this.jumpHeight = this.pos.y;
    this.score.height = heightBonus(this.jumpHeight);
    this.phase = 'freefall';
    this.makeCoins();
    return [{ type: 'jump' }];
  }

  pull(auto = false): DiveEvent[] {
    if (this.phase !== 'freefall' || (!auto && !this.canPull)) return [];
    this.phase = 'canopy';
    this.stunt = null;
    this.autoPulled = auto;
    if (!auto) this.score.pull = PULL_BONUS;
    this.makeCanopyCoins();
    return [{ type: 'chute', auto }];
  }

  doStunt(s: Stunt) {
    if (!this.canStunt) return false;
    const chained = this.lastStunt && this.lastStunt.id !== s.id && this.time - this.lastStunt.at < 1.2;
    this.combo = chained ? Math.min(5, this.combo + 1) : 1;
    this.stunt = s;
    this.stuntT = 0;
    return true;
  }

  /**
   * Moves the dive on by `dt` seconds of game time (which can be sped up). `realDt` is the real time that
   * passed, used for stunts so they look the same at any speed.
   */
  step(dt: number, input: Input, realDt = dt): DiveEvent[] {
    const ev: DiveEvent[] = [];
    this.time += dt;
    const y0 = this.phase === 'balloon' ? this.balloonY : this.pos.y;

    // The plane and balloon carry on whether you're aboard or not.
    if (this.plane.angle < -0.35) this.plane.angle += (PLANE_SPEED * 0.5 * dt) / PLANE_R; // taxi + take-off run
    else {
      this.plane.angle += (PLANE_SPEED * dt) / PLANE_R;
      this.plane.y = Math.min(PLANE_HEIGHT, this.plane.y + PLANE_CLIMB * dt);
    }
    if (this.start === 'balloon' && this.balloonY < BALLOON_TOP) {
      // dh/dt = RISE + h / GROW, solved exactly so any time step works.
      const before = this.balloonY;
      const k = BALLOON_RISE * BALLOON_GROW;
      this.balloonY = Math.min(BALLOON_TOP, (this.balloonY + k) * Math.exp(dt / BALLOON_GROW) - k);
      if (this.phase === 'balloon' && this.balloonY >= BALLOON_TOP && before < BALLOON_TOP) ev.push({ type: 'top' });
    }

    switch (this.phase) {
      case 'plane':
        this.placeOnPlane();
        break;
      case 'balloon':
        this.pos = { x: 0, y: this.balloonY + 0.3, z: 0 };
        this.vel = { x: 0, y: this.balloonY >= BALLOON_TOP ? 0 : BALLOON_RISE + this.balloonY / BALLOON_GROW, z: 0 };
        break;
      case 'freefall':
        this.fall(dt, input, ev);
        this.doStunts(realDt, ev);
        this.grabCoins(ev);
        if (this.pos.y < AUTO_PULL) ev.push(...this.pull(true));
        break;
      case 'canopy':
        this.chute = Math.min(1, this.chute + dt / 1.2);
        this.vel.y = approach(this.vel.y, -CANOPY_FALL, 25 * dt);
        this.steer(input, CANOPY_SPEED * this.chute + 2, 10 * dt);
        this.move(dt);
        this.grabCoins(ev);
        if (this.pos.y <= 0) {
          this.pos.y = 0;
          this.vel = { x: 0, y: 0, z: 0 };
          this.phase = 'landed';
          const result = landingFor(Math.hypot(this.pos.x, this.pos.z));
          this.score.landing = result;
          ev.push({ type: 'land', result });
        }
        break;
      case 'landed':
        break;
    }

    const y1 = this.phase === 'balloon' ? this.balloonY : this.pos.y;
    if (this.phase === 'balloon' || this.start === 'balloon') {
      for (const milestone of crossed(y0, y1)) ev.push({ type: 'milestone', milestone });
    }
    return ev;
  }

  private fall(dt: number, input: Input, ev: DiveEvent[]) {
    void ev;
    const y = this.pos.y;
    if (y > FAST_FALL) {
      // Space-fast: speed = height / FAST_TAU, so the height shrinks the same share every second.
      const target = -y / FAST_TAU;
      if (dt > 0.05 || this.vel.y <= target) {
        this.pos.y = Math.max(FAST_FALL - 1, y * Math.exp(-dt / FAST_TAU));
        this.vel.y = -this.pos.y / FAST_TAU;
      } else {
        this.vel.y = approach(this.vel.y, target, Math.max(GRAVITY, -target / 3) * dt);
        this.pos.y += this.vel.y * dt;
      }
    } else {
      // Faster than terminal speed (just came down from space): air slows you; otherwise gravity speeds you up.
      this.vel.y = this.vel.y < -TERMINAL ? approach(this.vel.y, -TERMINAL, 30 * dt) : approach(this.vel.y, -TERMINAL, GRAVITY * dt);
      this.pos.y += this.vel.y * dt;
    }
    this.steer(input, STEER, 7 * dt);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
  }

  private steer(input: Input, speed: number, rate: number) {
    let ix = input.x, iz = input.z;
    const m = Math.hypot(ix, iz);
    if (m > 1) {
      ix /= m;
      iz /= m;
    }
    this.vel.x = approach(this.vel.x, ix * speed, rate);
    this.vel.z = approach(this.vel.z, iz * speed, rate);
    if (m > 0.2) {
      const want = Math.atan2(ix, iz);
      let d = want - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += d * Math.min(1, rate * 0.6);
    }
  }

  private move(dt: number) {
    this.pos.x += this.vel.x * dt;
    this.pos.y += this.vel.y * dt;
    this.pos.z += this.vel.z * dt;
  }

  private doStunts(dt: number, ev: DiveEvent[]) {
    const s = this.stunt;
    if (!s) return;
    this.stuntT += dt / s.time;
    if (this.stuntT >= 1) {
      const points = s.points * this.combo;
      this.score.stunts++;
      this.score.stuntPoints += points;
      this.stunt = null;
      this.stuntT = 0;
      this.lastStunt = { id: s.id, at: this.time };
      ev.push({ type: 'stunt', stunt: s, points, combo: this.combo });
    }
  }

  private grabCoins(ev: DiveEvent[]) {
    const p = this.pos;
    for (const c of this.coins) {
      if (c.taken || Math.abs(c.y - p.y) > COIN_R) continue;
      if (Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < COIN_R) {
        c.taken = true;
        this.score.coins++;
        this.score.coinPoints += COIN_POINTS;
        ev.push({ type: 'coin', coin: c });
      }
    }
  }

  /** A wiggly column of coins from the jump down to 350 m, drifting toward the target. */
  private makeCoins() {
    this.coins = [];
    const top = Math.min(this.pos.y - 70, 1450);
    if (top < 400) return;
    // Start where the plane's push has worn off (v² / 2a, with a = 7 m/s²).
    const sx = this.pos.x + this.vel.x * 2.5, sz = this.pos.z + this.vel.z * 2.5;
    const dist = Math.hypot(sx, sz) || 1;
    const go = Math.min(1, 150 / dist);
    const ex = sx - sx * go, ez = sz - sz * go;
    const px = -sz / dist, pz = sx / dist; // sideways, for the wiggle
    const n = Math.floor((top - 350) / 50) + 1;
    const phase = this.rand() * 6;
    for (let i = 0; i < n; i++) {
      const f = n > 1 ? i / (n - 1) : 0;
      const w = 7 * Math.sin(phase + i * 0.8);
      this.coins.push({ x: sx + (ex - sx) * f + px * w, y: top - i * 50, z: sz + (ez - sz) * f + pz * w, taken: false });
    }
  }

  /** Coins in a line from where the parachute opens to the target: follow them in to land! */
  private makeCanopyCoins() {
    const h = this.pos.y;
    const n = Math.max(2, Math.min(8, Math.floor(h / 30)));
    let ex = 0, ez = 0;
    const d = Math.hypot(this.pos.x, this.pos.z);
    const reach = 1.0 * h; // glide ratio under the canopy is 1.2: leave some spare
    if (d > reach) {
      ex = this.pos.x * (1 - reach / d);
      ez = this.pos.z * (1 - reach / d);
    }
    for (let k = 1; k <= n; k++) {
      const f = k / (n + 1);
      this.coins.push({ x: this.pos.x + (ex - this.pos.x) * f, y: h + (6 - h) * f, z: this.pos.z + (ez - this.pos.z) * f, taken: false });
    }
  }
}
