// The stunts you can do in free fall, and when they unlock. You unlock stunts with ⭐ stars: every jump's score
// is added to your stars, so the better you skydive, the sooner you get the next one.

export interface Stunt {
  id: string;
  name: string;
  emoji: string;
  /** Stars needed to unlock it. */
  stars: number;
  /** Points for doing it once. */
  points: number;
  /** How long it takes (seconds). */
  time: number;
  /** Turns of the body around each axis (x = flip, y = spin like a helicopter, z = roll like a barrel). */
  turns: { x: number; y: number; z: number };
  /** Arms/legs flap while doing it (the starfish). */
  flap?: boolean;
  /** Keyboard key. */
  key: string;
}

export const STUNTS: Stunt[] = [
  { id: 'front', name: 'Front Flip', emoji: '🔄', stars: 0, points: 100, time: 1.0, turns: { x: 1, y: 0, z: 0 }, key: '1' },
  { id: 'back', name: 'Backflip', emoji: '🔃', stars: 800, points: 150, time: 1.0, turns: { x: -1, y: 0, z: 0 }, key: '2' },
  { id: 'barrel', name: 'Barrel Roll', emoji: '🛢️', stars: 2000, points: 200, time: 1.0, turns: { x: 0, y: 0, z: 1 }, key: '3' },
  { id: 'heli', name: 'Helicopter', emoji: '🚁', stars: 4000, points: 250, time: 1.2, turns: { x: 0, y: 3, z: 0 }, key: '4' },
  { id: 'double', name: 'Double Flip', emoji: '⏫', stars: 7000, points: 350, time: 1.4, turns: { x: 2, y: 0, z: 0 }, key: '5' },
  { id: 'starfish', name: 'Starfish Twirl', emoji: '⭐', stars: 11000, points: 400, time: 1.6, turns: { x: 0, y: 2, z: 1 }, flap: true, key: '6' },
  { id: 'mega', name: 'MEGA Combo', emoji: '🌀', stars: 16000, points: 700, time: 2.0, turns: { x: 3, y: 2, z: 2 }, key: '7' },
];

export function unlockedStunts(stars: number) {
  return STUNTS.filter((s) => stars >= s.stars);
}

/** The next stunt still locked, or undefined when you have them all. */
export function nextStunt(stars: number) {
  return STUNTS.find((s) => stars < s.stars);
}

/** Stunts that `before` → `after` stars newly unlocks. */
export function newlyUnlocked(before: number, after: number) {
  return STUNTS.filter((s) => s.stars > before && s.stars <= after);
}
