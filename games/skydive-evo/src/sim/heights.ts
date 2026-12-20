// Heights: the milestones you pass on the balloon (real places, mostly), and how altitude is shown.

export const KARMAN = 100_000; // metres: the Kármán line, where space starts
export const PLANE_HEIGHT = 1524; // 5,000 ft
/** The balloon stops at 5 million km. */
export const BALLOON_TOP = 5_000_000_000;

export interface Milestone {
  m: number;
  text: string;
}

export const MILESTONES: Milestone[] = [
  { m: 1524, text: 'Skydiving plane height: 5,000 ft ✈️' },
  { m: 8849, text: 'Higher than Mount Everest! 🏔️' },
  { m: 11_000, text: 'Where jet planes fly ✈️' },
  { m: 19_000, text: 'Armstrong line: you need a space suit! 🧑‍🚀' },
  { m: 41_400, text: 'World-record balloon jump height! 🏆' },
  { m: KARMAN, text: 'KÁRMÁN LINE! You are in SPACE! 🚀' },
  { m: 408_000, text: 'Space Station height 🛰️' },
  { m: 35_786_000, text: 'Where TV satellites float 📡' },
  { m: 384_400_000, text: 'As far away as the Moon! 🌙' },
  { m: 1_000_000_000, text: 'ONE MILLION km! 🤯' },
  { m: 1_500_000_000, text: 'Where the James Webb telescope lives 🔭' },
  { m: BALLOON_TOP, text: '5 MILLION km! The very top! 🎉' },
];

/** Milestones crossed going from `a` to `b` (either direction). */
export function crossed(a: number, b: number) {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const list = MILESTONES.filter((ms) => ms.m > lo && ms.m <= hi);
  return b >= a ? list : list.reverse();
}

const fmt = (n: number, digits = 0) => n.toLocaleString('en-US', { maximumFractionDigits: digits });

/** "4,820 ft" low down, then km, then "1.2 million km". */
export function altitudeText(m: number) {
  const ft = m * 3.28084;
  if (ft < 30_000) return `${fmt(Math.max(0, ft))} ft`;
  const km = m / 1000;
  if (km < 1000) return `${fmt(km, km < 100 ? 1 : 0)} km`;
  if (km < 1_000_000) return `${fmt(km)} km`;
  return `${fmt(km / 1_000_000, 2)} million km`;
}

/** Speed in mph low down, km/h higher up. */
export function speedText(mps: number) {
  if (mps < 150) return `${fmt(mps * 2.237)} mph`;
  return `${fmt(mps * 3.6)} km/h`;
}
