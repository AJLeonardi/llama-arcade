import { tone, unlock } from '../../../../shared/sfx';

export { unlock };
export const sfx = {
  tap: () => tone(520, 0.07, { to: 700, type: 'triangle' }),
  count: () => tone(880, 0.09, { type: 'triangle' }),
  snap: () => { tone(1800, 0.04, { vol: 0.1 }); tone(900, 0.06, { at: 0.06, vol: 0.1 }); },
  tick: (age: number) => tone(900 - age * 5, 0.04, { type: 'triangle', vol: 0.06 }),
  land: () => { tone(523, 0.12, { type: 'triangle' }); tone(784, 0.2, { type: 'triangle', at: 0.09 }); },
  scan: (t: number) => tone(260 + t * 520, 0.06, { type: 'sine', vol: 0.08 }),
  tada: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, { type: 'triangle', at: i * 0.09 })),
};
