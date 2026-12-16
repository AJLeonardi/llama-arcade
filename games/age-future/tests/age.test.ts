import { describe, expect, it } from 'vitest';
import { changeBetween, snapAge, stepAge } from '../src/sim/age';
import { faceFrame, invert, START_DOTS, toPhoto } from '../src/sim/face';
import { makeDna, starOrder, STARS } from '../src/sim/fun';
import { hairness, pickHair, Rgb } from '../src/view/hair';

describe('slider', () => {
  it('clicks to the nearest decade or your own age', () => {
    expect(snapAge(43, 7)).toBe(40);
    expect(snapAge(8, 7)).toBe(7);
    expect(snapAge(0, 41)).toBe(10);
    expect(snapAge(100, 7)).toBe(90);
  });
  it('steps through every stop with the arrow keys', () => {
    expect(stepAge(7, 7, 1)).toBe(10);
    expect(stepAge(10, 7, -1)).toBe(7);
    expect(stepAge(40, 43, 1)).toBe(43);
    expect(stepAge(90, 7, 1)).toBe(90);
  });
});

describe('aging', () => {
  it('leaves the photo alone at your own age', () => {
    for (const age of [0, 7, 41, 90]) for (const v of Object.values(changeBetween(age, age))) expect(v).toBe(0);
  });
  it('gets older every decade', () => {
    for (let t = 20; t <= 90; t += 10) {
      const a = changeBetween(7, t - 10), b = changeBetween(7, t);
      expect(b.lines + b.deep + b.grey + b.sag - b.baby).toBeGreaterThan(a.lines + a.deep + a.grey + a.sag - a.baby);
    }
  });
  it('goes younger without adding wrinkles', () => {
    const c = changeBetween(60, 10);
    expect(c.baby).toBeGreaterThan(0.3);
    expect(c.soften).toBeGreaterThan(0.5);
    expect([c.lines, c.deep, c.grey, c.spots]).toEqual([0, 0, 0, 0]);
  });
});

describe('face dots', () => {
  it('maps face units to the dots and back, even tilted', () => {
    const dots = { left: { x: 200, y: 300 }, right: { x: 340, y: 360 }, mouth: { x: 205, y: 480 } };
    const m = faceFrame(dots), p = toPhoto(m, 0.5, 0), q = toPhoto(invert(m), 340, 360);
    expect(p.x).toBeCloseTo(340); expect(p.y).toBeCloseTo(360);
    expect(q.x).toBeCloseTo(0.5); expect(q.y).toBeCloseTo(0);
  });
  it('survives dots in silly places', () => {
    const p = { x: 100, y: 100 };
    for (const v of Object.values(invert(faceFrame({ left: p, right: p, mouth: p })))) expect(Number.isFinite(v)).toBe(true);
    const swapped = { left: START_DOTS.right, right: START_DOTS.left, mouth: START_DOTS.mouth };
    expect(faceFrame(swapped)).toEqual(faceFrame(START_DOTS));
  });
});

describe('extras', () => {
  it('shows every star before any comes back', () => {
    expect(new Set(starOrder(5).map((s) => s.id)).size).toBe(STARS.length);
  });
  it('gives the same photo the same DNA, adding up to 100%', () => {
    for (let s = 0; s < 200; s++) {
      const d = makeDna(s);
      expect(d).toEqual(makeDna(s));
      expect(d.mix.reduce((a, m) => a + m.pct, 0)).toBe(100);
      expect(Math.min(...d.mix.map((m) => m.pct))).toBeGreaterThan(0);
    }
  });
});

describe('finding hair', () => {
  const skin: Rgb = [0.75, 0.58, 0.55], dark: Rgb = [0.12, 0.09, 0.08], half: Rgb = [0.42, 0.33, 0.31];
  const many = (c: Rgb, n: number): Rgb[] => Array.from({ length: n }, () => c);
  it('picks the dark hair, not the blend at its edge, even with something dark on the wall', () => {
    const top = [...many(dark, 40), ...many(half, 30), ...many(skin, 50)];
    const hair = pickHair(top, skin, [dark, [0.8, 0.8, 0.78], [0.8, 0.8, 0.78]])!;
    expect(hair[0]).toBeLessThan(0.2);
  });
  it('finds no hair on a bald head', () => {
    expect(pickHair(many(skin, 100), skin, [])).toBeNull();
  });
  it('tells skin, hair and other colours apart', () => {
    expect(hairness(skin, skin, dark)).toBeCloseTo(0);
    expect(hairness(dark, skin, dark)).toBeCloseTo(1);
    expect(hairness([0.1, 0.7, 0.2], skin, dark)).toBe(-1);
  });
  it('only shaves grown-ups going back to being kids', () => {
    expect(changeBetween(43, 10).shave).toBe(1);
    expect(changeBetween(43, 20).shave).toBe(0);
    expect(changeBetween(7, 90).shave).toBe(0);
  });
});
