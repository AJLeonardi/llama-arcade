// Finds the hair and skin colours in the photo, and roughly where the hair and beard are. There's no face
// recognition: it groups the colours around the top of the head, picks the one that's most like hair, and
// spreads out from there. The shader then works out hair or not hair for every pixel (`hairness` in both).
import { FaceFrame, invert, PHOTO_H, PHOTO_W, toPhoto } from '../sim/face';

export type Rgb = [number, number, number]; // 0..1
/** mask: red = where hair can be, green = the beard. clean: the skin to put there when the beard is shaved off. */
export interface Look { skin: Rgb; hair: Rgb; mask: ImageData; clean: ImageData; bearded: boolean }

const W = 180, H = 240;
const dist = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const lum = (c: Rgb) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
const middle = (list: Rgb[]) => [...list].sort((a, b) => lum(a) - lum(b))[list.length >> 1];
const mean = (list: Rgb[]): Rgb => [0, 1, 2].map((k) => list.reduce((s, c) => s + c[k], 0) / list.length) as Rgb;
const ramp = (from: number, to: number, x: number) => Math.max(0, Math.min(1, (x - from) / (to - from)));
/** Grid of spots in face units. */
function grid(x0: number, x1: number, y0: number, y1: number, step: number) {
  const out: [number, number][] = [];
  for (let y = y0; y <= y1 + 1e-6; y += step) for (let x = x0; x <= x1 + 1e-6; x += step) out.push([x, y]);
  return out;
}

/** Sorts colours into a few groups of similar ones. */
export function groups(colours: Rgb[], k = 4): Rgb[][] {
  if (!colours.length) return [];
  const sorted = [...colours].sort((a, b) => lum(a) - lum(b));
  let centres = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) / k) * sorted.length)]);
  let sets: Rgb[][] = [];
  for (let round = 0; round < 8; round++) {
    sets = centres.map(() => []);
    for (const c of colours) {
      let best = 0;
      centres.forEach((m, i) => { if (dist(c, m) < dist(c, centres[best])) best = i; });
      sets[best].push(c);
    }
    centres = centres.map((m, i) => (sets[i].length ? mean(sets[i]) : m));
  }
  return sets.filter((s) => s.length);
}

/** Which of the colours above the forehead is the hair? Null if none of them looks like it. */
export function pickHair(top: Rgb[], skin: Rgb, wall: Rgb[]): Rgb | null {
  let best: Rgb | null = null, most = 0;
  for (const set of groups(top)) {
    const c = mean(set), part = set.length / top.length, away = dist(c, skin);
    if (part < 0.1 || away < Math.min(0.15, 0.4 * lum(skin) + 0.02)) continue;
    const onWall = wall.filter((w) => dist(w, c) < 0.1).length / Math.max(1, wall.length);
    const score = part * Math.min(0.5, away) * (1 - 0.8 * onWall) * (lum(c) < lum(skin) ? 1.5 : 1);
    if (score > most) { most = score; best = c; }
  }
  return best;
}

/** How far a colour is from skin (0) to hair (1 or more). -1 if it's some other colour altogether. */
export function hairness(c: Rgb, skin: Rgb, hair: Rgb) {
  const axis = hair.map((h, i) => h - skin[i]), v = c.map((x, i) => x - skin[i]);
  const len2 = axis.reduce((s, a) => s + a * a, 0);
  const t = axis.reduce((s, a, i) => s + a * v[i], 0) / len2;
  const off = Math.hypot(...v.map((x, i) => x - axis[i] * t));
  return off > Math.min(0.24, 0.05 + 0.8 * Math.sqrt(len2)) ? -1 : t;
}

export function readLook(photo: HTMLCanvasElement, frame: FaceFrame): Look {
  const small = document.createElement('canvas');
  small.width = W;
  small.height = H;
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, W, H);
  const px = ctx.getImageData(0, 0, W, H);
  const at = (i: number): Rgb => [px.data[i * 4] / 255, px.data[i * 4 + 1] / 255, px.data[i * 4 + 2] / 255];
  const pick = (spots: number[][]) => spots.map(([x, y]) => {
    const p = toPhoto(frame, x, y);
    const ix = Math.round((p.x / PHOTO_W) * W), iy = Math.round((p.y / PHOTO_H) * H);
    return ix < 0 || iy < 0 || ix >= W || iy >= H ? -1 : iy * W + ix;
  }).filter((i) => i >= 0);

  const mask = new ImageData(W, H), clean = new ImageData(W, H);
  const cheeks = pick([...grid(-0.65, -0.45, 0.4, 0.6, 0.1), ...grid(0.45, 0.65, 0.4, 0.6, 0.1), [0, 0.3], [0, 0.45], ...grid(-0.3, 0.3, -0.6, -0.45, 0.15)]).map(at);
  const skin: Rgb = cheeks.length ? middle(cheeks) : [0.8, 0.6, 0.5];
  const wall = pick([...grid(-2.1, -1.8, -1.6, 0, 0.2), ...grid(1.8, 2.1, -1.6, 0, 0.2)]).map(at);

  const topSpots = pick([...grid(-0.8, 0.8, -1.6, -1.05, 0.08), ...grid(-1.15, -1, -0.9, -0.2, 0.08), ...grid(1, 1.15, -0.9, -0.2, 0.08)]);
  const beardSpots = pick([...grid(-0.6, 0.6, 1.38, 1.7, 0.1), ...grid(-0.85, -0.7, 1, 1.3, 0.1), ...grid(0.7, 0.85, 1, 1.3, 0.1), ...grid(-0.3, 0.3, 0.88, 0.94, 0.06)]);
  const darkBeard = beardSpots.map(at).filter((c) => lum(c) < lum(skin) * 0.55);
  const bearded = darkBeard.length > beardSpots.length * 0.45;
  // Bald with a beard: use the beard's colour.
  const hair = pickHair(topSpots.map(at), skin, wall) ?? (bearded ? mean(darkBeard) : null);
  if (!hair) return { skin, hair: [0.3, 0.2, 0.15], mask, clean, bearded }; // no hair found: leave it alone

  // Where hair can be, 0..1: around the head, and on the lower face if there's a beard.
  const inv = invert(frame);
  // Blond hair is close to skin colour, so keep further away from the edges of the face.
  const wide = dist(hair, skin) < 0.4 ? 1.08 : 0.95;
  const place = new Float32Array(W * H), low = new Float32Array(W * H);
  const spot = (i: number) => toPhoto(inv, (((i % W) + 0.5) / W) * PHOTO_W, ((Math.floor(i / W) + 0.5) / H) * PHOTO_H);
  for (let i = 0; i < place.length; i++) {
    const p = spot(i), x = Math.abs(p.x), y = p.y;
    let ok = y < 0.3 ? 1 - ramp(0.95, 1.12, Math.hypot(x / 1.5, (y - 0.3) / 2.15)) : (1 - ramp(1.45, 1.65, x)) * (1 - ramp(2.2, 2.6, y));
    const sideburn = bearded && y > 0 && x > 0.7;
    if (y < 0.45 && !sideburn && Math.hypot(x / wide, (y - 0.1) / 1.05) < 1) ok = 0; // forehead, eyes and nose
    if (bearded) {
      if (Math.hypot(x / 0.4, (y - 0.52) / 0.24) < 1 || Math.hypot(x / 0.4, (y - 1.12) / 0.08) < 1) ok = 0; // nostrils, lips
    } else if (y >= 0.45 && (Math.hypot(x / wide, (y - 0.45) / 1.35) < 1 || (x < 0.8 && y > 1.3 && y < 2.2))) ok = 0; // face, and the shadow under the chin
    place[i] = ok;
    if (bearded) low[i] = ramp(-0.15, 0.3, y) * (1 - ramp(1.25, 1.4, x));
  }
  const hit = new Float32Array(W * H);
  const like = (i: number) => place[i] > 0 && hairness(at(i), skin, hair) > 0.4;
  const queue = [...topSpots, ...(bearded ? beardSpots : [])].filter((i) => like(i) && hairness(at(i), skin, hair) > 0.65);
  for (const i of queue) hit[i] = 1;
  while (queue.length) {
    const i = queue.pop()!, x = i % W;
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
      if (j < 0 || j >= W * H || hit[j] || !like(j)) continue;
      hit[j] = 1;
      queue.push(j);
    }
  }
  for (let i = 0; i < hit.length; i++) hit[i] *= place[i];
  const soft = blur(blur(blur(hit)));
  const beard = blur(blur(blur(hit.map((h, i) => h * low[i]))));
  for (let i = 0; i < soft.length; i++) {
    mask.data[i * 4] = soft[i] * 255;
    mask.data[i * 4 + 1] = ramp(0.04, 0.35, beard[i]) * 255;
    mask.data[i * 4 + 3] = 255;
  }
  if (bearded) shaveOff();
  return { skin, hair, mask, clean, bearded };

  /** Spreads the skin around the beard into it, then shades in a chin. */
  function shaveOff() {
    const known = new Uint8Array(W * H), inside: number[] = [];
    let now = new Float32Array(W * H * 3);
    for (let i = 0; i < known.length; i++) {
      const c = at(i), p = spot(i), x = Math.abs(p.x), t = hairness(c, skin, hair!);
      const bare = p.y > 0.2 && Math.hypot(x / 1.05, (p.y - 0.35) / 1.5) < 1 && t > -0.5 && t < 0.3 && beard[i] < 0.04
        && Math.hypot(x / 0.5, (p.y - 1.12) / 0.16) > 1 && Math.hypot(x / 0.4, (p.y - 0.62) / 0.22) > 1;
      known[i] = bare ? 1 : 0;
      if (beard[i] >= 0.01) inside.push(i);
      now.set(bare ? c : skin.map((s) => s * 0.92), i * 3);
    }
    const use = new Uint8Array(W * H);
    for (const i of inside) use[i] = 1;
    for (let round = 0; round < 400; round++) {
      const next = now.slice();
      for (const i of inside) {
        if (known[i]) continue;
        const near = [i - 1, i + 1, i - W, i + W].filter((j) => j >= 0 && j < W * H && (known[j] || use[j]));
        if (near.length) for (let k = 0; k < 3; k++) next[i * 3 + k] = near.reduce((s, j) => s + now[j * 3 + k], 0) / near.length;
      }
      now = next;
    }
    for (const i of inside) {
      const p = spot(i), x = p.x, y = p.y;
      const edge = ramp(0.75, 1.12, Math.hypot(x / 1.12, (y - 0.35) / 1.5));
      const neck = ramp(-0.06, 0.1, y - (1.84 - 0.3 * x * x)); // under the chin
      const dip = Math.exp(-((x / 0.3) ** 2) - ((y - 1.36) / 0.07) ** 2); // under the lip
      const shade = (1 - 0.25 * edge) * (1 - 0.3 * neck) * (1 - 0.1 * dip);
      for (let k = 0; k < 3; k++) clean.data[i * 4 + k] = now[i * 3 + k] * shade * 255;
      clean.data[i * 4 + 3] = 255;
    }
  }
}

function blur(src: Float32Array) {
  const out = new Float32Array(src.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let sum = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const X = x + dx, Y = y + dy;
      if (X < 0 || Y < 0 || X >= W || Y >= H) continue;
      sum += src[Y * W + X];
      n++;
    }
    out[y * W + x] = sum / n;
  }
  return out;
}
