// Draws the wrinkles once, in face units, as a picture the shader reads: red = first wrinkles,
// green = deep wrinkles, blue = age spots.
import { rng } from '../sim/fun';

/** The part of the face the picture covers, in face units. */
export const MAP = { x: -1.6, y: -1.4, w: 3.2, h: 4 };
const W = 640, H = 800;

type Pt = [number, number];

/** A soft line through a curve (start, bend, end) that fades out at both ends. */
function crease(ctx: CanvasRenderingContext2D, [x0, y0]: Pt, [cx, cy]: Pt, [x1, y1]: Pt, width: number, strength: number) {
  const n = 26;
  const at = (t: number): Pt => [
    (1 - t) ** 2 * x0 + 2 * t * (1 - t) * cx + t * t * x1,
    (1 - t) ** 2 * y0 + 2 * t * (1 - t) * cy + t * t * y1,
  ];
  // Wide and faint first, then thinner on top, for a soft edge.
  for (const [grow, alpha] of [[3.2, 0.14], [2, 0.22], [1, 0.5]]) {
    for (let i = 0; i < n; i++) {
      const a = at(i / n), b = at((i + 1) / n);
      const taper = Math.sin((Math.PI * (i + 0.5)) / n);
      ctx.lineWidth = Math.max(0.002, width * grow * (0.35 + 0.65 * taper));
      ctx.strokeStyle = `rgba(255,255,255,${alpha * strength * taper})`;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.lineTo(...b);
      ctx.stroke();
    }
  }
}

function layer(draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  ctx.setTransform(W / MAP.w, 0, 0, H / MAP.h, (-MAP.x * W) / MAP.w, (-MAP.y * H) / MAP.h);
  draw(ctx);
  return ctx.getImageData(0, 0, W, H);
}

export function wrinkleMap(): ImageData {
  const rand = rng(11);
  const wob = (k: number) => (rand() - 0.5) * k;
  const first = layer((ctx) => {
    for (const y of [-0.66, -0.84]) crease(ctx, [-0.62, y + 0.03], [wob(0.2), y - 0.09], [0.62, y + wob(0.04)], 0.016, 0.75);
    for (const s of [-1, 1]) {
      // laugh lines, crow's feet, under the eyes
      crease(ctx, [s * 0.3, 0.62], [s * 0.5, 0.78], [s * 0.56, 1.16], 0.026, 0.95);
      for (const a of [-0.13, 0.02, 0.17]) crease(ctx, [s * 0.83, 0.02 + a * 0.5], [s * 0.94, a * 0.9], [s * 1.06, a * 1.5], 0.013, 0.8);
      crease(ctx, [s * 0.27, 0.15], [s * 0.5, 0.31], [s * 0.76, 0.16], 0.018, 0.75);
    }
  });
  const deep = layer((ctx) => {
    for (const y of [-0.57, -0.75, -0.94]) {
      crease(ctx, [-0.72, y + 0.05], [-0.3, y - 0.08 + wob(0.05)], [0.08, y], 0.018, 0.8);
      crease(ctx, [-0.04, y + 0.02], [0.35, y - 0.09 + wob(0.05)], [0.73, y + 0.05], 0.018, 0.8);
    }
    for (const s of [-1, 1]) {
      crease(ctx, [s * 0.08, -0.46], [s * 0.05 + wob(0.02), -0.32], [s * 0.09, -0.16], 0.017, 0.8); // frown
      crease(ctx, [s * 0.28, 0.6], [s * 0.55, 0.78], [s * 0.62, 1.25], 0.036, 0.9);
      crease(ctx, [s * 0.4, 1.2], [s * 0.48, 1.35], [s * 0.45, 1.55], 0.024, 0.85); // mouth corners
      crease(ctx, [s * 0.24, 0.2], [s * 0.5, 0.45], [s * 0.82, 0.2], 0.026, 0.8); // eye bags
      crease(ctx, [s * 0.3, 0.26], [s * 0.52, 0.36], [s * 0.74, 0.24], 0.014, 0.6);
      for (let i = 0; i < 5; i++) {
        const a = -0.2 + i * 0.11;
        crease(ctx, [s * 0.82, a * 0.4 + 0.04], [s * 0.97, a * 0.9 + wob(0.04)], [s * (1.1 + wob(0.08)), a * 1.7], 0.013, 0.75);
      }
      for (let i = 0; i < 4; i++) crease(ctx, [s * (0.7 + i * 0.09), 0.5 + i * 0.03], [s * (0.76 + i * 0.08), 0.85], [s * (0.68 + i * 0.07), 1.2 - i * 0.05], 0.013, 0.5); // cheeks
      for (let i = 0; i < 3; i++) crease(ctx, [s * (0.06 + i * 0.1), 0.86], [s * (0.07 + i * 0.1), 0.92], [s * (0.06 + i * 0.1), 0.99], 0.011, 0.5); // top lip
    }
    crease(ctx, [-0.22, 1.4], [0, 1.33], [0.22, 1.4], 0.024, 0.6); // chin
    for (const y of [2.05, 2.25]) crease(ctx, [-0.6, y - 0.05], [0, y + 0.1], [0.6, y - 0.05], 0.024, 0.6); // neck
  });
  const spots = layer((ctx) => {
    const places: Pt[] = [[-0.78, -0.5], [-0.62, -0.95], [0.5, -0.98], [0.84, -0.45], [-0.86, 0.4], [-0.7, 0.62], [0.74, 0.5], [0.9, 0.72], [0.62, 0.36], [-0.95, 0.8], [0.2, -0.72], [0.82, 1.1]];
    for (const [x, y] of places) {
      const r = 0.025 + rand() * 0.04;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,.9)');
      g.addColorStop(0.6, 'rgba(255,255,255,.7)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * 0.8, rand() * 3, 0, 7);
      ctx.fill();
    }
  });
  for (let i = 0; i < first.data.length; i += 4) {
    first.data[i + 1] = deep.data[i];
    first.data[i + 2] = spots.data[i];
  }
  return first;
}
