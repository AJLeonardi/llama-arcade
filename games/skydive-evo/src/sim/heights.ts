// Heights: the milestones you pass on the balloon (real places and real distances from Earth), the things you
// fly right past (planets, a star, a galaxy), and how heights, speeds and times are shown.

export const KARMAN = 100_000; // metres: the Kármán line, where space starts
export const PLANE_HEIGHT = 1524; // 5,000 ft
export const LIGHT = 299_792_458; // the speed of light, m/s: nothing goes faster, not even this balloon
export const LIGHT_YEAR = 9.4607e15; // metres light goes in a year
/** Past this, numbers stop meaning anything (and would overflow), so the balloon just stays here. */
export const FOREVER = 1e300;

export interface Milestone {
  m: number;
  text: string;
}

const LY = LIGHT_YEAR;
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
  { m: 1e9, text: 'ONE MILLION km! 🤯' },
  { m: 1.5e9, text: 'Where the James Webb telescope lives 🔭' },
  { m: 7.8e10, text: 'MARS! The red planet 🔴' },
  { m: 4e11, text: 'The asteroid belt ☄️' },
  { m: 6.28e11, text: 'JUPITER! The biggest planet 🪐' },
  { m: 1.28e12, text: 'SATURN and its rings! 🪐' },
  { m: 2.72e12, text: 'URANUS, the sideways planet 🔵' },
  { m: 4.35e12, text: 'NEPTUNE, the windy blue planet 🔵' },
  { m: 7.5e12, text: 'PLUTO, a little dwarf planet 🤍' },
  { m: 2.5e13, text: 'Leaving the Solar System! Voyager 1 is out here 🛰️👋' },
  { m: LY, text: 'ONE LIGHT-YEAR! Light takes a whole year to get here ✨' },
  { m: 4.24 * LY, text: 'PROXIMA CENTAURI, the nearest star! ⭐' },
  { m: 1000 * LY, text: 'Above the Milky Way! Look down at our galaxy 🌌' },
  { m: 160_000 * LY, text: 'The Large Magellanic Cloud, a little galaxy 🌫️' },
  { m: 2.5e6 * LY, text: 'ANDROMEDA! Our neighbour galaxy 🌀' },
  { m: 5.4e7 * LY, text: 'The Virgo Cluster: thousands of galaxies! ✨' },
  { m: 4.65e10 * LY, text: 'The edge of everything anyone can see! 🤯' },
  { m: 1e28, text: 'Still going… nobody knows what is out here ❓' },
  { m: 1e40, text: 'Totally out of this universe! 🫧' },
  { m: FOREVER, text: 'You went as far as numbers go! ♾️' },
];

/** Milestones crossed going from `a` to `b` (either direction). */
export function crossed(a: number, b: number) {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const list = MILESTONES.filter((ms) => ms.m > lo && ms.m <= hi);
  return b >= a ? list : list.reverse();
}

// ---- things you fly right past (not where they really are in the sky, but at their real distance)

export type FlybyId = 'mars' | 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'pluto' | 'proxima' | 'andromeda';
export interface Flyby {
  id: FlybyId;
  /** Distance from Earth (metres). */
  m: number;
}
export const FLYBYS: Flyby[] = [
  { id: 'mars', m: 7.8e10 },
  { id: 'jupiter', m: 6.28e11 },
  { id: 'saturn', m: 1.28e12 },
  { id: 'uranus', m: 2.72e12 },
  { id: 'neptune', m: 4.35e12 },
  { id: 'pluto', m: 7.5e12 },
  { id: 'proxima', m: 4.24 * LY },
  { id: 'andromeda', m: 2.5e6 * LY },
];
/** You "see" a fly-by from m / BAND to m × BAND. */
export const FLYBY_BAND = 1.25;
/** At least this many real seconds to fly past each one: the clock slows down for it. */
export const FLYBY_SECONDS = 3;

/** The thing you're flying past at height `m`, and how far through it (0 = coming, 1 = gone). */
export function flybyAt(m: number): { flyby: Flyby; p: number } | null {
  for (const f of FLYBYS) {
    if (m > f.m / FLYBY_BAND && m < f.m * FLYBY_BAND) {
      return { flyby: f, p: Math.log(m / (f.m / FLYBY_BAND)) / Math.log(FLYBY_BAND * FLYBY_BAND) };
    }
  }
  return null;
}

// ---- showing numbers

const fmt = (n: number, digits = 0) => n.toLocaleString('en-US', { maximumFractionDigits: digits });
const BIG = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion'];
/** 2,500,000 → "2.5 million". Past quintillions it's "1e+30". */
function words(n: number) {
  if (n < 1e6) return fmt(n, n < 10 ? 1 : 0);
  const g = Math.floor(Math.log10(n) / 3);
  if (g >= BIG.length) return n.toExponential(1);
  const v = n / 10 ** (g * 3);
  return `${fmt(v, v < 10 ? 2 : 1)} ${BIG[g]}`;
}

/** "4,820 ft" low down, then km, then millions and billions of km, then light-years. */
export function altitudeText(m: number) {
  const ft = m * 3.28084;
  if (ft < 30_000) return `${fmt(Math.max(0, ft))} ft`;
  const km = m / 1000;
  if (km < 1000) return `${fmt(km, km < 100 ? 1 : 0)} km`;
  if (m < 0.1 * LIGHT_YEAR) return `${words(km)} km`;
  const ly = m / LIGHT_YEAR;
  return `${words(ly)} light-year${ly === 1 ? '' : 's'}`;
}

/** Speed in mph low down, km/h higher up, and the speed of light at the top. */
export function speedText(mps: number) {
  if (mps >= LIGHT * 0.999) return '⚡ SPEED OF LIGHT';
  if (mps < 150) return `${fmt(mps * 2.237)} mph`;
  return `${words(mps * 3.6)} km/h`;
}

/** How much time has gone by: "3 days", "4.2 years", "2.5 million years". */
export function timeText(s: number) {
  const day = 86_400, year = 365.25 * day;
  if (s < day) return `${fmt(s / 3600, 1)} hours`;
  if (s < year) return `${fmt(s / day, 0)} days`;
  return `${words(s / year)} years`;
}
