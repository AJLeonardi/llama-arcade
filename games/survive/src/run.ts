// One disaster from its warning to its end: when things fall, what they smash, and whether they get you.
import * as THREE from 'three';
import { B, BLOCKS } from './sim/blocks';
import { crack, crater, exposure, ready, SAFE_HEIGHT, weakWalls, type Disaster } from './sim/disasters';
import type { Player } from './sim/player';
import { checkShelter, type Shelter, type Wall } from './sim/shelter';
import type { World } from './sim/world';
import { sfx, weather } from './sfx';
import type { Fx } from './view/fx';
import { MOODS, SKIES, type Sky } from './view/sky';

export interface Host {
  world: World;
  player: Player;
  fx: Fx;
  sky: Sky;
  /** The camera that can see the sky. */
  outside: THREE.Vector3;
  hurt(hearts: number): void;
  flash(color: string, strength: number, seconds: number): void;
  worldChanged(): void;
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class DisasterRun {
  phase: 'warn' | 'hit' | 'done' = 'warn';
  /** Seconds left before it hits. */
  left: number;
  shake = 0;
  underwater = false;
  shelter!: Shelter;
  /** Which way it comes from. */
  readonly dir: THREE.Vector3;
  private e = 0; // seconds since it hit
  private angle = Math.random() * Math.PI * 2;
  private tickIn = 0;
  private events: { at: number; go: () => void }[] = [];
  private bolts = 0;
  private wavePush = 0;

  constructor(readonly d: Disaster, private h: Host) {
    this.left = d.warn;
    this.dir = new THREE.Vector3(Math.cos(this.angle) * 0.8, 0.6, Math.sin(this.angle) * 0.8).normalize();
    this.look();
    const mood = { lightning: 'storm', hurricane: 'hurricane', earthquake: '', tsunami: 'wave', comet: 'comet', asteroid: 'fire', giant: 'fire', world: 'space', galaxy: 'space', universe: 'space' }[d.id];
    if (mood) h.sky.mood(MOODS[mood]);
    if (d.blast) h.sky.setBody(d.id as 'giant', this.dir);
    sfx.siren();
  }

  private look() {
    const p = this.h.player;
    return (this.shelter = checkShelter(this.h.world, p.x, p.y, p.z));
  }

  skipWarning() {
    if (this.phase === 'warn') this.left = Math.min(this.left, 0.01);
  }

  /** Stop everything (game over, or leaving). */
  stop() {
    const { fx, sky, world } = this.h;
    this.phase = 'done';
    this.shake = 0;
    this.underwater = false;
    fx.clear();
    sky.setBody(null);
    sky.mood(SKIES[world.skin]);
    weather(0, 400, false);
  }

  step(dt: number, t: number) {
    if (this.phase === 'done') return;
    const { d, h } = this;
    if (this.phase === 'warn') {
      const before = Math.ceil(this.left);
      this.left -= dt;
      const p = 1 - Math.max(0, this.left) / d.warn;
      if (Math.ceil(this.left) !== before && this.left < 5 && this.left > 0) sfx.tick();
      this.weatherAt(p * 0.6);
      if (d.blast) {
        h.sky.grow(p * 0.6, t);
        this.shake = p * 0.04;
      }
      if (this.left <= 0) {
        this.phase = 'hit';
        this.plan();
      }
      return;
    }
    this.e += dt;
    this.shake = Math.max(0, this.shake - dt * 1.2);
    while (this.events.length && this.events[0].at <= this.e) this.events.shift()!.go();
    if (this.finished()) return;
    if ((this.tickIn -= dt) <= 0) {
      this.tickIn = 0.4;
      this.look();
      this.tick();
      if (this.finished()) return;
    }
    this.flow(dt, t);
    if (this.e >= d.lasts && !this.finished()) this.stop();
  }

  // The player can run out of hearts in the middle of a step, which stops the disaster.
  private finished() {
    return (this.phase as string) === 'done';
  }

  /** Rain, wind and rumbling, 0..1. */
  private weatherAt(k: number) {
    const { fx, player, world } = this.h, id = this.d.id;
    const under = player.y < world.sealTop(Math.floor(player.x), Math.floor(player.z));
    if (id === 'lightning') {
      fx.rainy = k * 0.7;
      weather(k * 0.22, 2600, under);
    } else if (id === 'hurricane') {
      fx.rainy = k;
      fx.swirly = k * 0.9;
      const a = this.angle + this.e * 0.12;
      fx.windX = Math.cos(a) * k;
      fx.windZ = Math.sin(a) * k;
      weather(k * 0.55, 700 + Math.sin(this.e * 1.3) * 250, under);
      if (Math.random() < k * 0.7) fx.blow(this.h.outside);
    } else if (id !== 'comet' && id !== 'asteroid') weather(k * 0.4, 120, under);
  }

  /** Things that happen at set times. */
  private plan() {
    const { h, d } = this, at = (s: number, go: () => void) => this.events.push({ at: s, go });
    if (d.id === 'lightning') for (let s = 0.3; s < d.lasts - 1.5; s += rnd(0.7, 1.5)) at(s, () => this.strike());
    if (d.id === 'earthquake')
      for (let i = 0; i < 7; i++)
        at(0.6 + i * 1.4, () => {
          const a = rnd(0, 6.28), r = rnd(6, 24);
          crack(h.world, h.player.x + Math.cos(a) * r, h.player.z + Math.sin(a) * r, rnd(0, 6.28), 16, rnd(6, 14));
          sfx.crumble();
        });
    if (d.id === 'asteroid') this.rock('rock', 0, 3, rnd(12, 16), 8);
    if (d.id === 'comet') [0, 1.6, 3.2].forEach((s) => this.rock('comet', s, 2.6, rnd(9, 20), 4));
    if (d.blast) at(3.2, () => this.worldEnd());
    this.events.sort((a, b) => a.at - b.at);
    if (d.id === 'earthquake') this.shake = 0.5;
  }

  /** Every 0.4 seconds, with a fresh look at the shelter. */
  private tick() {
    const { h, d, shelter: s } = this;
    if (d.id === 'hurricane') {
      this.tear(s, 1);
      for (let i = 0; i < 10; i++) this.sweep(rnd(-24, 24), rnd(-24, 24), false);
      h.hurt(exposure(d, s) * 0.28);
    } else if (d.id === 'earthquake' && this.e < d.lasts - 1) {
      this.shake = 0.5;
      const falling = weakWalls(d, s).sort(() => Math.random() - 0.5).slice(0, 2);
      this.smash(falling);
      if (falling.length) h.hurt(1);
    } else if (d.id === 'tsunami' && this.underwater) {
      this.tear(s, 4);
      for (let i = 0; i < 40; i++) this.sweep(rnd(-40, 40), rnd(-40, 40), true);
      h.hurt(exposure(d, s) * 1.4);
    }
  }

  /** Every frame. */
  private flow(dt: number, t: number) {
    const { h, d, e } = this;
    const fade = Math.min(1, e + 0.6, Math.max(0, d.lasts - e) / 2);
    if (d.id === 'lightning' || d.id === 'hurricane' || d.id === 'earthquake') this.weatherAt(fade);
    if (d.id === 'hurricane') {
      const push = exposure(d, this.shelter) * dt * 14;
      h.player.vx += h.fx.windX * push;
      h.player.vz += h.fx.windZ * push;
    }
    if (d.id === 'tsunami') {
      const front = -170 + e * 38, dry = Math.max(0, (e - 11) / 3), p = h.player;
      if (this.wavePush === 0) this.wavePush = h.world.ground(Math.floor(p.x), Math.floor(p.z)) || 0.001;
      const ground = this.wavePush;
      h.fx.setWave(front, p.x, ground, p.z, -this.dir.x / 0.8, -this.dir.z / 0.8, 1 - dry);
      const was = this.underwater;
      this.underwater = front > 0 && dry < 0.7 && this.shelter.height < SAFE_HEIGHT;
      if (this.underwater !== was) {
        h.sky.mood(this.underwater ? MOODS.water : SKIES[h.world.skin]);
        if (this.underwater) sfx.boom();
      }
      this.shake = Math.max(this.shake, 0.12 * (1 - dry));
      if (this.underwater && exposure(d, this.shelter) > 0) {
        p.vx -= this.dir.x * dt * 90;
        p.vz -= this.dir.z * dt * 90;
      }
      weather(0.5 * (1 - dry), 500, this.shelter.sealed);
    }
    if (d.blast && e < 3.2) {
      h.sky.grow(0.6 + (e / 3.2) * 0.4, t);
      this.shake = 0.05 + e * 0.12;
      weather(0.5, 90 + e * 60, false);
    }
  }

  private smash(walls: Wall[]) {
    const { world, fx } = this.h;
    for (const w of walls) {
      fx.pop(w.x, w.y, w.z, world.get(w.x, w.y, w.z), 8, 4);
      world.set(w.x, w.y, w.z, B.AIR);
    }
    if (walls.length) sfx.crumble();
  }

  /** Rip a few weak blocks off the shelter. */
  private tear(s: Shelter, n: number) {
    this.smash(weakWalls(this.d, s).sort(() => Math.random() - 0.5).slice(0, n));
  }

  /** Clear leaves and plants (and tree trunks, for the wave) at a spot near the player. */
  private sweep(dx: number, dz: number, trunks: boolean) {
    const { world, player } = this.h, x = Math.floor(player.x + dx), z = Math.floor(player.z + dz), g = world.ground(x, z);
    for (let y = g + 9; y > g; y--) {
      const id = world.get(x, y, z), b = BLOCKS[id];
      if (id === B.AIR || b.built || id === B.TORCH) continue;
      if (b.strength === 0 || (trunks && b.strength <= 2)) {
        world.set(x, y, z, B.AIR);
        if (!trunks) return;
      }
    }
  }

  private strike() {
    const { world, player, fx, hurt } = this.h, s = this.look();
    const close = ++this.bolts % 3 === 0, r = close ? 2.5 : 26;
    const x = Math.floor(player.x + rnd(-r, r)), z = Math.floor(player.z + rnd(-r, r)), y = world.sealTop(x, z), id = world.get(x, y, z);
    fx.bolt(x + 0.5, y + 1, z + 0.5);
    sfx.thunder();
    this.h.flash('#ffffff', s.path === 0 ? 0.45 : 0.12, 0.25);
    const top = BLOCKS[id];
    if (top.strength < this.d.power) {
      fx.pop(x, y, z, id, 10, 6);
      world.set(x, y, z, top.built || y > world.ground(x, z) ? B.AIR : B.CHAR);
    }
    if (close) hurt(exposure(this.d, s) * 2.6);
  }

  private rock(kind: 'rock' | 'comet', start: number, seconds: number, away: number, r: number) {
    const { h } = this;
    this.events.push({
      at: start,
      go: () => {
        const a = kind === 'rock' ? this.angle : rnd(0, 6.28);
        const x = Math.floor(h.player.x + Math.cos(a) * away), z = Math.floor(h.player.z + Math.sin(a) * away), y = h.world.darkTop(x, z);
        h.fx.fall(kind, x, y, z, r * 0.6, this.dir, seconds, () => !this.finished() && this.impact(kind, x, y, z, r));
      },
    });
  }

  private impact(kind: 'rock' | 'comet', x: number, y: number, z: number, r: number) {
    const { h, d } = this, w = h.world, s = this.look(), hot = kind === 'rock';
    const risk = exposure(d, s), weak = weakWalls(d, s);
    crater(w, x, y, z, r, d.power, hot ? [B.CHAR, B.CHAR, B.LAVA] : [B.ICE, B.ICE, B.SNOW]);
    if (!hot)
      for (let dz = -11; dz <= 11; dz++)
        for (let dx = -11; dx <= 11; dx++) {
          const q = Math.hypot(dx, dz) + Math.random() * 3, ty = w.darkTop(x + dx, z + dz);
          if (q > r && q < 11 && !BLOCKS[w.get(x + dx, ty, z + dz)].built) w.set(x + dx, ty, z + dz, B.SNOW);
        }
    h.fx.explode(x, y, z, r * 1.5, hot ? ['#ffe066', '#ff8a2e', '#e8432e', '#6b5a52', '#9a6b43'] : ['#ffffff', '#a5e4ff', '#5fb8f5', '#9a6b43']);
    h.flash(hot ? '#ffd9a0' : '#e6f7ff', s.path === 0 ? 0.9 : 0.25, 0.9);
    this.shake = hot ? 1.1 : 0.7;
    sfx.boom();
    if (weak.length) this.smash(weak.sort((a, b) => Math.hypot(a.x - x, a.y - y, a.z - z) - Math.hypot(b.x - x, b.y - y, b.z - z)).slice(0, hot ? 30 : 10));
    h.hurt(risk > 0 ? risk * (hot ? 12 : 5) : weak.length ? (hot ? 6 : 2.5) : 0);
  }

  private worldEnd() {
    const { h, d } = this, s = this.look(), ok = ready(d, s).safe;
    const spots: [number, number, number][] = ok ? [...s.cells, ...s.walls.map((w): [number, number, number] => [w.x, w.y, w.z])] : [];
    h.flash('#ffffff', 1, 3);
    sfx.megaBoom();
    this.shake = 1.4;
    h.world.blastAway(d.blast!, d.skin!, spots);
    h.sky.setBody(null);
    h.sky.mood(SKIES[d.skin!]);
    h.worldChanged();
    const p = h.player;
    const c = new THREE.Vector3(p.x, h.world.ground(Math.floor(p.x), Math.floor(p.z)), p.z);
    h.fx.explode(c.x + 20, c.y, c.z + 20, 14, { giant: ['#ffe066', '#ff8a2e', '#6b5a52'], world: ['#d86fd0', '#1fa9a0', '#ff9f5a'], galaxy: ['#8ff0ff', '#ffb3f0', '#ffffff'], universe: ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'] }[d.id as 'giant']);
    if (!ok) h.hurt(99);
  }
}
