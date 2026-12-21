// Skydiving Simulator Evo's sounds, made from the shared `tone()`.
import { tone, unlock } from '../../../../shared/sfx';

export { unlock };

export const sfx = {
  click: () => tone(700, 0.05, { type: 'triangle', vol: 0.1 }),
  jump: () => tone(500, 0.5, { to: 150, type: 'sine', vol: 0.14 }),
  coin: (n: number) => tone(988 * Math.pow(2, (n % 5) / 12), 0.12, { type: 'triangle', vol: 0.1 }),
  stunt: () => tone(300, 0.35, { to: 900, type: 'sine', vol: 0.08 }),
  stuntDone: (combo: number) =>
    [659, 784, 988].slice(0, Math.min(3, combo + 1)).forEach((f, i) => tone(f, 0.12, { type: 'triangle', vol: 0.1, at: i * 0.07 })),
  chute: () => {
    tone(120, 0.35, { to: 60, type: 'sawtooth', vol: 0.12 });
    tone(800, 0.2, { to: 400, type: 'triangle', vol: 0.06, at: 0.05 });
  },
  land: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, { type: 'triangle', vol: 0.13, at: i * 0.1 })),
  bullseye: () =>
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i === 5 ? 0.6 : 0.16, { type: 'triangle', vol: 0.14, at: i * 0.12 })),
  milestone: () => [784, 1047].forEach((f, i) => tone(f, 0.2, { type: 'sine', vol: 0.1, at: i * 0.12 })),
  unlock: () => [523, 784, 1047, 1568].forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.13, at: i * 0.11 })),
  whoosh: () => {
    tone(200, 0.9, { to: 2400, type: 'sawtooth', vol: 0.05 });
    tone(400, 0.9, { to: 4000, type: 'sine', vol: 0.06, at: 0.05 });
  },
  nope: () => tone(200, 0.2, { type: 'triangle', vol: 0.12 }),
};
