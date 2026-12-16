// Ages, and "how much does a face change between two ages". No DOM in here, so it can be tested.

export const DECADES = [10, 20, 30, 40, 50, 60, 70, 80, 90];
/** The slider goes from 0 to this. */
export const SLIDER_MAX = 100;

/** When the slider is let go, it clicks to the nearest decade, or to your own age. */
export function snapAge(value: number, own: number) {
  return [...DECADES, Math.min(own, SLIDER_MAX)].reduce((a, b) => (Math.abs(b - value) < Math.abs(a - value) ? b : a));
}

/** The next stop to the left or right (arrow keys). */
export function stepAge(value: number, own: number, dir: 1 | -1) {
  const stops = [...new Set([...DECADES, Math.min(own, SLIDER_MAX)])].sort((a, b) => a - b);
  return (dir > 0 ? stops.find((s) => s > value + 0.01) : stops.reverse().find((s) => s < value - 0.01)) ?? value;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export function smooth(from: number, to: number, x: number) {
  const t = clamp01((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** What the photo needs to look like another age. Everything is 0 when the age is the one in the photo. */
export interface Change {
  baby: number; // -1..1: rounder face and bigger eyes, or a longer grown-up face
  sag: number; // -1..1: droopy cheeks and eyelids, bigger nose
  lines: number; // 0..1: first wrinkles
  deep: number; // 0..1: deep wrinkles
  spots: number; // 0..1: age spots
  grey: number; // 0..1: grey hair
  soften: number; // 0..1: smooth away wrinkles that are in the photo
  darken: number; // 0..1: put colour back in greying hair
  shave: number; // 0..1: take a grown-up's beard away (kids don't have one)
}

const traits = (age: number) => ({
  baby: 1 - smooth(1, 20, age),
  sag: smooth(38, 92, age),
  lines: smooth(24, 62, age),
  deep: smooth(45, 90, age),
  spots: smooth(50, 90, age),
  grey: smooth(33, 72, age),
});

export function changeBetween(photoAge: number, target: number): Change {
  const a = traits(photoAge), b = traits(target);
  const more = (k: keyof typeof a) => Math.max(0, b[k] - a[k]);
  return {
    baby: b.baby - a.baby,
    sag: b.sag - a.sag,
    lines: more('lines'),
    deep: more('deep'),
    spots: more('spots'),
    grey: more('grey'),
    soften: Math.max(0, a.lines - b.lines),
    darken: Math.max(0, a.grey - b.grey),
    shave: photoAge > target ? 1 - smooth(13, 19, target) : 0,
  };
}
