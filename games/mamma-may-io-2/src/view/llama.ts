// Draws a llama from the side, facing right. Drawn once into small pictures, then stamped every frame.
import type { Look } from '../llamas';

const SIZE = 192;
const FRAMES = 4;
const cache = new Map<string, HTMLCanvasElement[]>();

export function llamaFrames(look: Look): HTMLCanvasElement[] {
  let f = cache.get(look.name);
  if (!f) {
    f = Array.from({ length: FRAMES }, (_, i) => {
      const c = document.createElement('canvas');
      c.width = c.height = SIZE;
      const g = c.getContext('2d')!;
      g.scale(SIZE / 100, SIZE / 100);
      paint(g, look, (i / FRAMES) * Math.PI * 2);
      return c;
    });
    cache.set(look.name, f);
  }
  return f;
}

function paint(g: CanvasRenderingContext2D, look: Look, phase: number) {
  const dot = (x: number, y: number, r: number, ry = r) => {
    g.beginPath();
    g.ellipse(x, y, r, ry, 0, 0, Math.PI * 2);
    g.fill();
  };
  // legs
  g.lineCap = 'round';
  g.lineWidth = 7;
  g.strokeStyle = '#5b3a2e';
  [28, 38, 54, 63].forEach((x, i) => {
    const s = Math.sin(phase + (i % 2 ? Math.PI : 0)) * 6;
    g.beginPath();
    g.moveTo(x, 74);
    g.lineTo(x + s, 92);
    g.stroke();
  });
  // wool, twice: a dark outline then the colour
  for (const [grow, col] of [[2.5, look.dark], [0, look.wool]] as const) {
    g.fillStyle = col;
    dot(18, 56, 7 + grow); // tail
    for (const [x, y, r] of [[30, 62, 14], [44, 57, 15], [58, 62, 14], [38, 70, 11], [53, 71, 11], [63, 50, 10], [65, 40, 9.5], [67, 27, 13]]) dot(x, y, r + grow);
    dot(60, 11, 3.6 + grow, 9 + grow); // ears
    dot(72, 11, 3.6 + grow, 9 + grow);
  }
  // face
  g.fillStyle = '#f6dcc0';
  dot(77, 31, 10, 7.5);
  g.fillStyle = '#5b3a2e';
  dot(83, 29, 1.6);
  g.fillStyle = '#2b1a14';
  dot(71, 24, 2.9);
  g.fillStyle = '#fff';
  dot(72, 23, 1);
  g.strokeStyle = '#5b3a2e';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(79, 32, 4, 0.3, 1.9);
  g.stroke();
  extra(g, look, dot);
}

function extra(g: CanvasRenderingContext2D, look: Look, dot: (x: number, y: number, r: number, ry?: number) => void) {
  const poly = (col: string, ...p: number[]) => {
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
    g.fill();
  };
  switch (look.extra) {
    case 'bow':
      poly('#7a3cff', 60, 16, 48, 8, 48, 24);
      poly('#7a3cff', 60, 16, 72, 8, 72, 24);
      g.fillStyle = '#ffe45c';
      dot(60, 16, 4);
      break;
    case 'cowboy':
      g.fillStyle = '#7a4a24';
      dot(66, 16, 19, 4.5);
      dot(66, 10, 10, 8);
      g.fillStyle = '#d6457f';
      g.fillRect(56, 11, 20, 3.5);
      break;
    case 'party':
      poly('#3fb8af', 55, 17, 77, 17, 66, -1 + 2);
      g.fillStyle = '#ff5f7e';
      dot(66, 3, 3.5);
      dot(62, 13, 2);
      dot(70, 12, 2);
      break;
    case 'shades':
      g.fillStyle = '#1c1c28';
      g.fillRect(54, 20, 24, 3);
      dot(72, 24, 6, 5);
      g.fillStyle = 'rgba(255,255,255,.7)';
      dot(70, 22, 1.6);
      break;
    case 'flower':
      g.fillStyle = '#fff';
      for (let i = 0; i < 6; i++) dot(59 + Math.cos(i * 1.047) * 5.5, 17 + Math.sin(i * 1.047) * 5.5, 3.6);
      g.fillStyle = '#ffc62e';
      dot(59, 17, 3.6);
      break;
    case 'scarf':
      g.strokeStyle = '#e0413a';
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(56, 43);
      g.quadraticCurveTo(66, 49, 76, 42);
      g.stroke();
      g.beginPath();
      g.moveTo(59, 46);
      g.lineTo(55, 62);
      g.stroke();
      break;
    case 'phones':
      g.strokeStyle = '#2b2b3a';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(65, 24, 15, Math.PI * 1.02, Math.PI * 1.85);
      g.stroke();
      g.fillStyle = '#3fd0c9';
      dot(60, 27, 5.5, 7);
      break;
    case 'horn':
      poly('#ffd23f', 69, 16, 79, 19, 84, 1);
      g.strokeStyle = '#e09a00';
      g.lineWidth = 1.5;
      for (const [a, b, c, d] of [[71, 13, 80, 15], [75, 8, 81, 10]]) {
        g.beginPath();
        g.moveTo(a, b);
        g.lineTo(c, d);
        g.stroke();
      }
      break;
  }
}
