// Llamapoly's sounds, all made from shared/sfx tone().
import { tone } from '../../../../shared/sfx';

export const sfx = {
  dice() { for (let k = 0; k < 5; k++) tone(300 + Math.random() * 300, 0.04, { type: 'square', vol: 0.04, at: k * 0.06 }); },
  step() { tone(520, 0.05, { type: 'triangle', vol: 0.05 }); },
  coin() { tone(988, 0.08, { type: 'square', vol: 0.05 }); tone(1319, 0.2, { type: 'square', vol: 0.05, at: 0.08 }); },
  pay() { tone(400, 0.12, { to: 250, type: 'triangle', vol: 0.07 }); },
  buy() { [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.12, { type: 'triangle', vol: 0.07, at: k * 0.08 })); },
  build() { tone(200, 0.06, { type: 'square', vol: 0.06 }); tone(200, 0.06, { type: 'square', vol: 0.06, at: 0.1 }); },
  card() { tone(700, 0.15, { to: 1100, type: 'sine', vol: 0.07 }); },
  pen() { tone(300, 0.3, { to: 120, type: 'sawtooth', vol: 0.05 }); },
  broke() { [392, 330, 262, 196].forEach((f, k) => tone(f, 0.25, { type: 'triangle', vol: 0.08, at: k * 0.2 })); },
  win() { [523, 659, 784, 659, 784, 1047].forEach((f, k) => tone(f, 0.18, { type: 'square', vol: 0.05, at: k * 0.13 })); },
};
