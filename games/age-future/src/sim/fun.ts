// The just-for-fun extras: famous lookalikes and pretend DNA. Nothing here measures anything real.

/** A small repeatable random number maker. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type StarId = 'lincoln' | 'einstein' | 'cleopatra' | 'earhart' | 'kahlo' | 'mozart' | 'shakespeare' | 'armstrong';
export interface Star { id: StarId; name: string; fact: string }

export const STARS: Star[] = [
  { id: 'lincoln', name: 'Abraham Lincoln', fact: 'A U.S. president who kept letters inside his tall hat.' },
  { id: 'einstein', name: 'Albert Einstein', fact: 'A super-smart scientist who did not like wearing socks.' },
  { id: 'cleopatra', name: 'Cleopatra', fact: 'A queen of Egypt who could speak lots of languages.' },
  { id: 'earhart', name: 'Amelia Earhart', fact: 'The first woman to fly a plane alone across the Atlantic Ocean.' },
  { id: 'kahlo', name: 'Frida Kahlo', fact: 'An artist who painted herself again and again. Like selfies!' },
  { id: 'mozart', name: 'Mozart', fact: 'He was writing music when he was only 5.' },
  { id: 'shakespeare', name: 'William Shakespeare', fact: 'He wrote plays that people still act out 400 years later.' },
  { id: 'armstrong', name: 'Neil Armstrong', fact: 'The first person to walk on the Moon.' },
];

/** All the stars in a mixed-up order, so you see every one before any comes back. */
export function starOrder(seed: number): Star[] {
  const rand = rng(seed), list = [...STARS];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export interface Dna { letters: string; colours: [string, string, string, string]; mix: { name: string; pct: number }[] }

const PARTS = ['🦙 Llama', '🦸 Superhero', '🍕 Pizza', '🚀 Astronaut', '🦖 Dinosaur', '🎮 Gamer', '🧁 Cupcake', '🥷 Ninja', '🐬 Dolphin', '🤖 Robot', '⚡ Lightning', '🤪 Silly'];
const PAIR: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C' };
export const partner = (letter: string) => PAIR[letter];

/** Pretend DNA. The same photo (seed) always gives the same DNA. */
export function makeDna(seed: number): Dna {
  const rand = rng(seed);
  const letters = Array.from({ length: 24 }, () => 'ATCG'[Math.floor(rand() * 4)]).join('');
  const hue = Math.floor(rand() * 360);
  const colours = [0, 90, 180, 270].map((h) => `hsl(${(hue + h) % 360} 85% 62%)`) as Dna['colours'];
  const pool = [...PARTS];
  const names = Array.from({ length: 4 }, () => pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  const weights = names.map(() => 0.4 + rand());
  const total = weights.reduce((a, b) => a + b, 0);
  const pcts = weights.map((w) => Math.max(1, Math.round((w / total) * 100)));
  pcts[0] += 100 - pcts.reduce((a, b) => a + b, 0);
  return { letters, colours, mix: names.map((name, i) => ({ name, pct: pcts[i] })).sort((a, b) => b.pct - a.pct) };
}
