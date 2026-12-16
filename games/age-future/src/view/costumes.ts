// Draws a famous person's hair, hat or beard on top of the photo. Everything is in face units (see sim/face.ts):
// eyes at (-0.5, 0) and (0.5, 0), mouth at y = 1.1, chin near 1.75, top of the head near -1.6.
import { FaceFrame, PHOTO_H, PHOTO_W } from '../sim/face';
import { rng, StarId } from '../sim/fun';

type C = CanvasRenderingContext2D;

function blob(c: C, fill: string, x: number, y: number, rx: number, ry = rx, turn = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  c.fill();
}
function shape(c: C, fill: string, path: string) {
  c.fillStyle = fill;
  c.fill(new Path2D(path));
}
function line(c: C, colour: string, width: number, path: string) {
  c.strokeStyle = colour;
  c.lineWidth = width;
  c.lineCap = c.lineJoin = 'round';
  c.stroke(new Path2D(path));
}
/** Draws the right side, then its mirror image. */
function both(c: C, draw: () => void) {
  for (const s of [1, -1]) {
    c.save();
    c.scale(s, 1);
    draw();
    c.restore();
  }
}
/** Wispy strands, for wild hair and beards: `at` turns two random numbers into a start and an end. */
function strands(c: C, colours: string[], n: number, seed: number, at: (t: number, r: number) => [number, number, number, number], width = 0.03) {
  const rand = rng(seed);
  for (let i = 0; i < n; i++) {
    const [x0, y0, x1, y1] = at(rand(), rand());
    const bend = (rand() - 0.5) * 0.25;
    line(c, colours[i % colours.length], width, `M${x0} ${y0}Q${(x0 + x1) / 2 + bend} ${(y0 + y1) / 2 + bend} ${x1} ${y1}`);
  }
}

const HELMET_HOLE = 'M0 -1.6C-1.05 -1.6 -1.42 -.8 -1.42 .2C-1.42 1.2 -1 1.95 0 1.95C1 1.95 1.42 1.2 1.42 .2C1.42 -.8 1.05 -1.6 0 -1.6Z';

const DRAW: Record<StarId, (c: C) => void> = {
  lincoln(c) {
    // beard along the jaw, no moustache
    shape(c, '#2a1c14', 'M-1.1 .55C-1.08 1.3 -.75 2.15 0 2.2C.75 2.15 1.08 1.3 1.1 .55C.98 .95 .8 1.3 .5 1.42Q0 1.52 -.5 1.42C-.8 1.3 -.98 .95 -1.1 .55Z');
    strands(c, ['#3d2a1d', '#1d130d', '#4a3526'], 130, 3, (t, r) => {
      const a = Math.PI * (0.06 + t * 0.88), x = Math.cos(a), y = Math.sin(a);
      return [x * 0.92, 0.62 + y * (0.95 + r * 0.15), x * (1.02 + r * 0.08), 0.72 + y * (1.35 + r * 0.25)];
    }, 0.022);
    // tall hat
    shape(c, '#17171c', 'M-1.02 -1C-1 -1.9 -1.06 -2.4 -1.1 -2.95Q0 -3.12 1.1 -2.95C1.06 -2.4 1 -1.9 1.02 -1Z');
    shape(c, '#33333d', 'M-.85 -1.2C-.83 -2 -.88 -2.4 -.9 -2.8L-.66 -2.84C-.64 -2.4 -.6 -2 -.62 -1.2Z');
    shape(c, '#4a4652', 'M-1.02 -1.36Q0 -1.2 1.02 -1.36L1.02 -1Q0 -.82 -1.02 -1Z');
    shape(c, '#101014', 'M-1.65 -1.08Q0 -.75 1.65 -1.08Q1.62 -.88 1.2 -.82Q0 -.6 -1.2 -.82Q-1.62 -.88 -1.65 -1.08Z');
  },
  einstein(c) {
    const white = ['#f4f4f6', '#d9dbe2', '#ffffff', '#c4c7d1'];
    strands(c, white, 420, 8, (t, r) => {
      const a = Math.PI * (0.93 + t * 1.14), x = Math.cos(a), y = Math.sin(a), out = 1.5 + r * 0.6;
      return [x, -0.15 + y, x * out, -0.2 + y * out * 0.98];
    }, 0.05);
    strands(c, white, 160, 9, (t, r) => {
      const s = t < 0.5 ? -1 : 1, u = (t % 0.5) * 2;
      return [s * (0.03 + u * 0.3), 0.78 + u * 0.03, s * (0.1 + u * 0.5), 0.98 + r * 0.09 + u * 0.06];
    }, 0.035);
  },
  cleopatra(c) {
    both(c, () => {
      shape(c, '#0f0e14', 'M0 -1.75C1 -1.75 1.5 -1.2 1.5 -.3L1.55 1.75Q1.25 1.85 .98 1.72C1.05 1 1.08 .2 .95 -.62L0 -.62Z');
      for (let i = 0; i < 5; i++) line(c, '#2d2a3b', 0.018, `M${1.1 + i * 0.09} -.5Q${1.2 + i * 0.07} .6 ${1.05 + i * 0.1} 1.7`);
      for (let i = 0; i < 4; i++) shape(c, '#e8b423', `M${1 + i * 0.13} 1.5h.1v.22h-.1Z`);
      for (let i = 0; i < 8; i++) line(c, '#2d2a3b', 0.014, `M${0.06 + i * 0.12} -1.1L${0.06 + i * 0.12} -.64`);
      line(c, '#16131c', 0.05, 'M.78 0L1.08 -.06');
    });
    shape(c, '#e8b423', 'M-1.42 -.98Q0 -1.32 1.42 -.98L1.44 -.76Q0 -1.1 -1.44 -.76Z');
    for (let i = -5; i <= 5; i++) blob(c, i % 2 ? '#1f9fb5' : '#c8352f', i * 0.24, -1.04 + i * i * 0.007, 0.05);
    line(c, '#c8901a', 0.16, 'M0 -1.1C-.25 -1.4 .28 -1.5 0 -1.85');
    line(c, '#f5cd4d', 0.09, 'M0 -1.1C-.25 -1.4 .28 -1.5 0 -1.85');
    blob(c, '#f5cd4d', 0, -1.88, 0.12, 0.09);
    blob(c, '#111', -0.045, -1.9, 0.02);
    blob(c, '#111', 0.045, -1.9, 0.02);
  },
  earhart(c) {
    both(c, () => {
      shape(c, '#7a4a25', 'M0 -1.82C1 -1.82 1.42 -1.1 1.35 -.1C1.32 .5 1.2 .95 .98 1.2Q.88 .9 .95 .4C1.02 -.2 .9 -.55 .72 -.72L0 -.8Z');
      line(c, '#a06a3b', 0.03, 'M.5 -1.72C.9 -1.4 1.05 -.9 1.1 -.3');
      line(c, '#5a3416', 0.05, 'M0 -.8L.72 -.72C.9 -.55 1.02 -.2 .95 .4');
      blob(c, '#5a3416', 1.2, 0.35, 0.16, 0.26);
      line(c, '#5a3416', 0.1, 'M1.05 1Q.9 1.65 .3 1.88');
      line(c, '#3a2a20', 0.17, 'M.5 -1.16L1.3 -1.02');
      blob(c, '#c9ccd4', 0.44, -1.12, 0.4, 0.27);
      blob(c, '#4fa8c9', 0.44, -1.12, 0.32, 0.2);
      shape(c, 'rgba(255,255,255,.6)', 'M.25 -1.2L.42 -1.28L.32 -1.02L.22 -1.05Z');
    });
    shape(c, '#f3ead6', 'M-1.2 1.95Q0 2.45 1.2 1.95L1.3 2.4Q0 2.95 -1.3 2.4Z');
    shape(c, '#e3d6ba', 'M.25 2.3L.85 2.2L1.25 3.3L.7 3.45Z');
  },
  kahlo(c) {
    const rose = (x: number, y: number, r: number, col: string, dark: string) => {
      for (let i = 0; i < 6; i++) blob(c, i % 2 ? col : dark, x + Math.cos(i * 1.05) * r * 0.55, y + Math.sin(i * 1.05) * r * 0.55, r * 0.6);
      blob(c, col, x, y, r * 0.55);
      line(c, dark, r * 0.13, `M${x - r * 0.25} ${y}a${r * 0.25} ${r * 0.25} 0 1 1 ${r * 0.3} ${r * 0.2}`);
    };
    both(c, () => {
      shape(c, '#17120f', 'M0 -1.6C.85 -1.6 1.3 -1.1 1.2 -.2C1.12 -.65 .75 -.98 0 -1.08Z');
      line(c, '#c9962c', 0.04, 'M1.12 .75v.3');
      blob(c, '#2aa198', 1.12, 1.14, 0.11, 0.15);
      blob(c, '#e8b423', 1.12, 1.36, 0.06);
      for (const [x, y, turn] of [[1.12, -1.05, 0.7], [0.75, -1.5, 0.2], [0.3, -1.78, -0.2]]) blob(c, '#2f7d3b', x, y, 0.34, 0.13, turn);
    });
    rose(-1.0, -1.12, 0.3, '#f28ab2', '#d4578a');
    rose(1.0, -1.12, 0.3, '#f6b63c', '#d98a17');
    rose(-0.55, -1.5, 0.35, '#f6b63c', '#d98a17');
    rose(0.55, -1.5, 0.35, '#f28ab2', '#d4578a');
    rose(0, -1.65, 0.42, '#e03b3b', '#a81f2a');
  },
  mozart(c) {
    both(c, () => {
      shape(c, '#e4e2ea', 'M0 -2C.95 -2 1.4 -1.45 1.3 -.6Q1.2 -.2 1.08 -.1C1.05 -.65 .75 -1 0 -1.08Z');
      for (let i = 0; i < 4; i++) line(c, '#c3c0cf', 0.025, `M${0.1 + i * 0.25} -1.9Q${0.3 + i * 0.22} -1.5 ${0.15 + i * 0.25} -1.12`);
      for (const [y, r] of [[-0.15, 0.25], [0.28, 0.25], [0.7, 0.24]]) {
        blob(c, '#cfcdd9', 1.24, y, 0.36, r);
        blob(c, '#f3f2f7', 1.22, y - 0.03, 0.32, r * 0.78);
        line(c, '#b9b6c6', 0.025, `M1.02 ${y}a.2 .12 0 1 1 .2 .1`);
      }
      shape(c, '#a3262f', 'M.62 2.05L1.6 2.3L2.2 3.6L.7 3.6Z');
      line(c, '#e8b423', 0.07, 'M.64 2.1L.74 3.6');
    });
    shape(c, '#fbfaf6', 'M-.75 2.05Q0 2.35 .75 2.05L.6 3.1Q.3 2.9 0 3.15Q-.3 2.9 -.6 3.1Z');
  },
  shakespeare(c) {
    const brown = ['#5b3a22', '#472b18', '#6e4a2d'];
    both(c, () => shape(c, '#4d301c', 'M.95 -1.15C1.45 -.8 1.6 .3 1.42 1.35Q1.2 1.5 1.02 1.3C1.15 .6 1.15 -.2 .95 -1.15Z'));
    strands(c, brown, 100, 4, (t, r) => {
      const s = t < 0.5 ? -1 : 1, x = 1.02 + r * 0.42;
      return [s * (x - 0.08), -0.9 + r * 0.5, s * x, 1.3];
    });
    strands(c, brown, 90, 5, (t, r) => {
      const s = t < 0.5 ? -1 : 1, u = (t % 0.5) * 2;
      return [s * (0.04 + u * 0.25), 0.82 + r * 0.04, s * (0.2 + u * 0.42), 0.96 + u * 0.08];
    }, 0.022);
    shape(c, '#4d301c', 'M-.24 1.42Q0 1.34 .24 1.42Q.26 1.85 0 2.12Q-.26 1.85 -.24 1.42Z');
    strands(c, brown, 60, 6, (t, r) => [(t - 0.5) * 0.45, 1.42, (t - 0.5) * 0.2, 1.8 + r * 0.35], 0.02);
    for (let i = -9; i <= 9; i++) {
      const x = i * 0.17, y = 2.42 - x * x * 0.14;
      blob(c, i % 2 ? '#ffffff' : '#e3e5ee', x, y, 0.15, 0.3, -x * 0.35);
      blob(c, '#c9ccd9', x, y + 0.08, 0.035, 0.16, -x * 0.35);
    }
  },
  armstrong(c) {
    // a space helmet with a hole for the face
    c.fillStyle = '#eef0f5';
    c.fill(new Path2D(`M0 -2.35C1.55 -2.35 2.05 -1.2 2.05 .2C2.05 1.6 1.4 2.45 0 2.45C-1.4 2.45 -2.05 1.6 -2.05 .2C-2.05 -1.2 -1.55 -2.35 0 -2.35Z${HELMET_HOLE}`), 'evenodd');
    shape(c, 'rgba(120,190,255,.1)', HELMET_HOLE);
    line(c, '#aab0bf', 0.1, HELMET_HOLE);
    line(c, '#e0b23c', 0.04, HELMET_HOLE);
    line(c, 'rgba(255,255,255,.75)', 0.09, 'M-1.12 -.5Q-.98 -1.1 -.6 -1.3');
    both(c, () => {
      blob(c, '#c3c8d4', 1.82, 0.25, 0.26, 0.42);
      blob(c, '#8e95a6', 1.86, 0.25, 0.14, 0.26);
    });
    shape(c, '#d5d9e3', 'M-1.7 2.2Q0 2.75 1.7 2.2L1.9 2.6Q0 3.15 -1.9 2.6Z');
    shape(c, '#d6343c', 'M-.35 -2.18h.7v.1h-.7ZM-.35 -2.02h.7v.1h-.7Z');
  },
};

export function drawCostume(ctx: C, frame: FaceFrame, id: StarId) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, PHOTO_W, PHOTO_H);
  ctx.setTransform(frame.a, frame.b, frame.c, frame.d, frame.e, frame.f);
  DRAW[id](ctx);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
