// Home Run Derby: Leonardo Benjamin in the biggest stadium ever (PARKS.derby), two minutes on the clock,
// as many home runs as he can. Only home runs count; anything else (a miss, a foul, a ball that stays in the
// park) just costs time. The pitcher throws easy batting-practice fastballs, and a marker shows where each
// one will cross the plate.
import { PARKS, type Park } from './field';
import { fly, type Contact } from './hit';
import type { Zone } from './pitch';

export const DERBY_TIME = 120;
/** The best swing in the Derby (m/s, before the batter's power). */
export const DERBY_MAX_EV = 60;
/** Batting-practice speed (m/s, about 63 mph). */
export const DERBY_PITCH = 28;
export const FT = 3.28084;

export type BatTheme = 'wood' | 'mars' | 'saturn';
export const BATS: { id: BatTheme; name: string; emoji: string; blurb: string }[] = [
  { id: 'wood', name: 'Wooden Bat', emoji: '🪵', blurb: 'The classic' },
  { id: 'mars', name: 'Mars Bat', emoji: '🔴', blurb: 'Red and rusty, from the red planet' },
  { id: 'saturn', name: 'Saturn Bat', emoji: '🪐', blurb: 'Gold, with its own rings' },
];

/** How far a ball would have gone if nothing stopped it (m from home): the home run's distance. */
export function carry(c: Contact, park: Park = PARKS.derby) {
  const open: Park = { ...park, fenceLine: 1e5, fenceCenter: 1e5 };
  return Math.hypot(...fly(open, c, 30).land);
}

/** Where the next batting-practice pitch crosses the plate: somewhere in the zone, mostly the middle. */
export function derbySpot(rand: () => number, z: Zone): [number, number] {
  const mid = (z.lo + z.hi) / 2;
  const tri = () => rand() + rand() - 1; // -1..1, most often near 0
  return [tri() * z.half * 0.9, mid + tri() * (z.hi - z.lo) * 0.4];
}

export class Derby {
  timeLeft = DERBY_TIME;
  hrs = 0;
  swings = 0;
  /** Longest home run (ft). */
  longest = 0;

  get over() {
    return this.timeLeft <= 0;
  }

  tick(dt: number) {
    this.timeLeft = Math.max(0, this.timeLeft - dt);
  }

  /** A home run of this many metres. Returns its distance in feet. */
  homer(m: number) {
    const ft = Math.round(m * FT);
    this.hrs++;
    this.longest = Math.max(this.longest, ft);
    return ft;
  }

  /** m:ss for the clock. */
  clock() {
    const s = Math.ceil(this.timeLeft);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
}
