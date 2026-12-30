// Walking, jumping, flying and bumping into blocks. No three.js or DOM here.
import { BLOCKS } from './blocks';
import type { World } from './world';

export const EYE = 1.55;
const HALF = 0.3, TALL = 1.75;
const WALK = 5.4, FLY = 13, JUMP = 8.4, GRAVITY = 25;

export interface Move { x: number; y: number; jump: boolean; up: boolean; down: boolean }

export class Player {
  /** Middle of the feet. */
  x = 0.5; y = 0; z = 0.5;
  vx = 0; vy = 0; vz = 0;
  yaw = 0; pitch = 0;
  onGround = false;
  flying = false;

  hits(w: World, x = this.x, y = this.y, z = this.z) {
    for (let by = Math.floor(y); by <= Math.floor(y + TALL); by++)
      for (let bz = Math.floor(z - HALF); bz <= Math.floor(z + HALF); bz++)
        for (let bx = Math.floor(x - HALF); bx <= Math.floor(x + HALF); bx++) if (BLOCKS[w.get(bx, by, bz)].solid) return true;
    return false;
  }

  /** Would a solid block here be inside the player? */
  overlaps(bx: number, by: number, bz: number) {
    return bx + 1 > this.x - HALF && bx < this.x + HALF && bz + 1 > this.z - HALF && bz < this.z + HALF && by + 1 > this.y && by < this.y + TALL;
  }

  /** Stand on the highest thing at this spot. */
  toSurface(w: World, x = this.x, z = this.z) {
    this.x = Math.floor(x) + 0.5;
    this.z = Math.floor(z) + 0.5;
    this.y = Math.max(w.darkTop(Math.floor(x), Math.floor(z)), w.sealTop(Math.floor(x), Math.floor(z))) + 1;
    for (let i = 0; i < 200 && this.hits(w); i++) this.y++;
    this.vx = this.vy = this.vz = 0;
  }

  /** Stand on open ground close by: not down a hole, up a tree or on a roof. */
  toOpenGround(w: World) {
    const x0 = Math.floor(this.x), z0 = Math.floor(this.z);
    for (let r = 0; r < 40; r++)
      for (let i = 0; i < Math.max(1, r * 6); i++) {
        const a = (i / Math.max(1, r * 6)) * Math.PI * 2, x = x0 + Math.round(Math.cos(a) * r), z = z0 + Math.round(Math.sin(a) * r);
        if (w.sealTop(x, z) === w.ground(x, z) && w.darkTop(x, z) === w.ground(x, z)) return this.toSurface(w, x, z);
      }
    this.toSurface(w);
  }

  step(dt: number, w: World, m: Move) {
    for (let i = 0; i < 4 && this.hits(w); i++) this.y = Math.floor(this.y) + 1; // popped out of a block
    const len = Math.max(1, Math.hypot(m.x, m.y)), speed = this.flying ? FLY : WALK;
    const f = (m.y / len) * speed, r = (m.x / len) * speed;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = Math.min(1, dt * 12);
    this.vx += (-s * f + c * r - this.vx) * k;
    this.vz += (-c * f - s * r - this.vz) * k;
    if (this.flying) this.vy += ((m.up ? 11 : 0) - (m.down ? 11 : 0) - this.vy) * k;
    else {
      this.vy = Math.max(-45, this.vy - GRAVITY * dt);
      if (m.jump && this.onGround) this.vy = JUMP;
    }

    const dx = this.vx * dt, dy = this.vy * dt, dz = this.vz * dt;
    const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.4) || 1;
    const wasOnGround = this.onGround;
    let bumped = false;
    this.onGround = false;
    for (let i = 0; i < steps; i++) {
      if (!this.hits(w, this.x, this.y + dy / steps)) this.y += dy / steps;
      else {
        if (dy < 0) {
          this.y = Math.floor(this.y + dy / steps) + 1;
          this.onGround = true;
        }
        this.vy = 0;
        if (dy > 0) break;
      }
      if (!this.hits(w, this.x + dx / steps)) this.x += dx / steps;
      else bumped = true;
      if (!this.hits(w, this.x, this.y, this.z + dz / steps)) this.z += dz / steps;
      else bumped = true;
    }
    // Hop up one-block steps by yourself.
    if (bumped && wasOnGround && !this.flying && Math.hypot(m.x, m.y) > 0.3 && this.vy <= 0) {
      const ax = this.x + Math.sign(dx) * 0.35 * (Math.abs(dx) > Math.abs(dz) * 0.4 ? 1 : 0);
      const az = this.z + Math.sign(dz) * 0.35 * (Math.abs(dz) > Math.abs(dx) * 0.4 ? 1 : 0);
      if (!this.hits(w, this.x, this.y + 1.05) && !this.hits(w, ax, this.y + 1.05, az)) this.vy = JUMP;
    }
  }
}
