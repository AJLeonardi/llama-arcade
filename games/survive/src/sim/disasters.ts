// The disasters, what it takes to survive each one, and the holes they make. No three.js or DOM here.
import { B, BLOCKS } from './blocks';
import type { Shelter, Wall } from './shelter';
import { hash, type World } from './world';

export type DisasterId =
  | 'lightning' | 'hurricane' | 'earthquake' | 'tsunami' | 'comet' | 'asteroid' | 'giant' | 'world' | 'galaxy' | 'universe';

export interface Disaster {
  id: DisasterId;
  name: string;
  icon: string;
  /** What to do, in a few words. */
  tip: string;
  /** Walls must be at least this strong... */
  power: number;
  /** ...unless they're this many blocks under the ground. */
  depth: number;
  /** An open tunnel this long is safe too. 0 = every hole must be closed. */
  tunnel: number;
  /** Seconds to get ready, and how long it lasts. */
  warn: number;
  lasts: number;
  /** World-enders blow this much off the whole world, and change its look to SKINS[skin]. */
  blast?: number;
  skin?: number;
}

export const DISASTERS: Disaster[] = [
  { id: 'lightning', name: 'Lightning Storm', icon: '⛈️', tip: 'Get under a wood roof', power: 2, depth: 2, tunnel: 2, warn: 10, lasts: 22 },
  { id: 'hurricane', name: 'Hurricane', icon: '🌀', tip: 'Stone walls, or dig 3 deep', power: 3, depth: 3, tunnel: 8, warn: 12, lasts: 26 },
  { id: 'earthquake', name: 'Earthquake', icon: '🫨', tip: 'Go outside, or build a wood, brick or steel ceiling', power: 0, depth: 0, tunnel: 0, warn: 10, lasts: 16 },
  { id: 'tsunami', name: 'Mega Tsunami', icon: '🌊', tip: 'Close every hole, or build 45 high', power: 4, depth: 4, tunnel: 0, warn: 15, lasts: 14 },
  { id: 'comet', name: 'Comet Impact', icon: '☄️', tip: 'Brick walls, or dig 7 deep', power: 4, depth: 7, tunnel: 12, warn: 15, lasts: 9 },
  { id: 'asteroid', name: 'Asteroid Impact', icon: '🪨', tip: 'Steel walls, or dig 10 deep', power: 5, depth: 10, tunnel: 14, warn: 15, lasts: 8 },
  { id: 'giant', name: 'Million-Mile Asteroid', icon: '🌋', tip: 'Star Blocks, or dig 15 deep. Close the hole!', power: 9, depth: 15, tunnel: 0, warn: 20, lasts: 9, blast: 10, skin: 1 },
  { id: 'world', name: 'Another World Crash', icon: '🪐', tip: 'Star Blocks, or dig 22 deep. Close the hole!', power: 9, depth: 22, tunnel: 0, warn: 20, lasts: 9, blast: 16, skin: 2 },
  { id: 'galaxy', name: 'Galaxy Crash', icon: '🌌', tip: 'Star Blocks, or dig 36 deep. Close the hole!', power: 9, depth: 36, tunnel: 0, warn: 25, lasts: 10, blast: 28, skin: 3 },
  { id: 'universe', name: 'Universe Crash', icon: '💫', tip: 'Star Blocks, or dig 60 deep. Close the hole!', power: 9, depth: 60, tunnel: 0, warn: 30, lasts: 11, blast: 44, skin: 4 },
];

export const WAVE_HEIGHT = 40;
export const SAFE_HEIGHT = 45;

/** 0 = nothing gets in, 1 = right out in it. */
export function exposure(d: Disaster, s: Shelter) {
  if (s.sealed) return 0;
  if (d.id === 'tsunami' && s.height >= SAFE_HEIGHT) return 0;
  if (d.tunnel === 0 || s.path === 0) return 1;
  return Math.max(0, 1 - s.path / d.tunnel);
}

/** Walls this disaster can smash. */
export function weakWalls(d: Disaster, s: Shelter): Wall[] {
  if (d.id === 'earthquake') return s.path === 0 ? [] : s.loose;
  if (d.id === 'tsunami' && s.height >= SAFE_HEIGHT) return [];
  // If a long tunnel would be safe, a wall that breaks far down the tunnel doesn't matter.
  const near = d.tunnel === 0 ? Infinity : Math.max(d.tunnel, 8);
  return s.walls.filter((w) => w.strength < d.power && w.depth < d.depth && w.far < near);
}

/** Is this shelter ready? `why` says what to fix. */
export function ready(d: Disaster, s: Shelter): { safe: boolean; why: string } {
  if (d.id === 'earthquake') {
    if (s.path === 0) return { safe: true, why: 'Outside is safe. Watch out for cracks!' };
    return s.loose.length ? { safe: false, why: 'Your ceiling will fall! Build a wood, brick or steel one' } : { safe: true, why: 'Strong ceiling!' };
  }
  if (exposure(d, s) > 0) return { safe: false, why: s.path === 0 ? "You're outside!" : 'There is a hole. Close it!' };
  if (weakWalls(d, s).length) return { safe: false, why: `Too weak. ${d.tip.replace(' Close the hole!', '')}` };
  return { safe: true, why: 'Ready!' };
}

/** Blast a round hole. Blocks at least `power` strong stay. The edge is lined with `lining`. */
export function crater(w: World, cx: number, cy: number, cz: number, r: number, power: number, lining: number[]) {
  const R = Math.ceil(r + 1);
  for (let dy = R; dy >= -R; dy--)
    for (let dz = -R; dz <= R; dz++)
      for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx, dy, dz) + hash(cx + dx, cy + dy, cz + dz, 5) * 0.8;
        const x = cx + dx, y = cy + dy, z = cz + dz, id = w.get(x, y, z), b = BLOCKS[id];
        if (id === B.AIR || (b.built && b.strength >= power)) continue;
        if (d <= r) w.set(x, y, z, B.AIR);
        else if (d <= r + 1 && !b.built && b.seals && y <= w.ground(x, z)) w.set(x, y, z, lining[Math.floor(hash(x, y, z, 9) * lining.length)]);
      }
}

/** Open a wiggly crack in the ground. Built things hold together. */
export function crack(w: World, x: number, z: number, angle: number, length: number, deep: number) {
  for (let i = 0; i < length; i++) {
    angle += (hash(i, 1, Math.floor(x), 3) - 0.5) * 0.9;
    x += Math.cos(angle);
    z += Math.sin(angle);
    const d = deep * Math.sin(((i + 1) / (length + 1)) * Math.PI);
    for (const [ox, oz] of [[0, 0], [1, 0], [0, 1]]) {
      const bx = Math.floor(x) + ox, bz = Math.floor(z) + oz, g = w.ground(bx, bz);
      for (let y = g + 1; y > g - d; y--) if (!BLOCKS[w.get(bx, y, bz)].built) w.set(bx, y, bz, B.AIR);
    }
  }
}
