// Draws the meadow: grass, fluffy wool land, yarn trails, llamas, poofs.
import type { Look } from '../llamas';
import { C, INSIDE, N, R, type World } from '../sim/world';
import { llamaFrames } from './llama';

interface Bit { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; col: string }
interface Word { x: number; y: number; text: string; life: number }

const hash = (i: number) => {
  const s = Math.sin(i * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

export class View {
  cam = { x: C, y: C, cells: 26 };
  private bits: Bit[] = [];
  private words: Word[] = [];
  private flip: boolean[] = [];

  constructor(private g: CanvasRenderingContext2D) {}

  puff(x: number, y: number, col: string, count = 26, power = 9) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, s = Math.random() * power, max = 0.6 + Math.random() * 0.7;
      this.bits.push({ x, y: y - 1, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 0.4 + Math.random() * 0.7, life: max, max, col });
    }
  }
  say(x: number, y: number, text: string) {
    this.words.push({ x, y, text, life: 1.4 });
  }
  clear() {
    this.bits = [];
    this.words = [];
  }

  draw(w: World, looks: Look[], you: number, leader: number, W: number, H: number, time: number, dt: number) {
    const { g, cam } = this;
    const s = Math.sqrt(W * H) / cam.cells / 1.1; // pixels per cell
    const sx = (x: number) => (x - cam.x) * s + W / 2, sy = (y: number) => (y - cam.y) * s + H / 2;
    const x0 = Math.max(0, Math.floor(cam.x - W / 2 / s) - 1), x1 = Math.min(N - 1, Math.ceil(cam.x + W / 2 / s) + 1);
    const y0 = Math.max(0, Math.floor(cam.y - H / 2 / s) - 1), y1 = Math.min(N - 1, Math.ceil(cam.y + H / 2 / s) + 1);
    const blob = (x: number, y: number, r: number) => {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
    };

    // outside, then the round meadow
    g.fillStyle = '#3f8f3a';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#7fcf58';
    g.beginPath();
    blob(sx(C), sy(C), (R + 0.6) * s);
    g.fill();

    // grass blades and daisies
    g.strokeStyle = '#5fb143';
    g.lineWidth = Math.max(1, s * 0.12);
    g.lineCap = 'round';
    g.beginPath();
    const daisies: number[] = [];
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * N + x, h = hash(i);
        if (!INSIDE[i] || w.owner[i]) continue;
        if (h < 0.14) {
          const px = sx(x + 0.5), py = sy(y + 0.7);
          g.moveTo(px - s * 0.25, py - s * 0.4);
          g.lineTo(px, py);
          g.lineTo(px + s * 0.25, py - s * 0.45);
        } else if (h > 0.985) daisies.push(x, y);
      }
    g.stroke();
    for (const [r, col, off] of [[0.16, '#ffffff', 0.2], [0.14, '#ffd23f', 0]] as const) {
      g.fillStyle = col;
      g.beginPath();
      for (let k = 0; k < daisies.length; k += 2) {
        const px = sx(daisies[k] + 0.5), py = sy(daisies[k + 1] + 0.5);
        if (off) for (let p = 0; p < 5; p++) blob(px + Math.cos(p * 1.257) * off * s, py + Math.sin(p * 1.257) * off * s, r * s);
        else blob(px, py, r * s);
      }
      g.fill();
    }

    // wool: edges are round tufts (with a dark underside), the middle is filled in rows
    for (const l of w.llamas) {
      if (!l.alive) continue;
      const look = looks[l.id - 1];
      const edge: number[] = [], curls: number[] = [], rows: number[] = [];
      for (let y = y0; y <= y1; y++) {
        let start = -1;
        for (let x = x0; x <= x1 + 1; x++) {
          const i = y * N + x;
          const mine = x <= x1 && w.owner[i] === l.id && INSIDE[i] === 1;
          if (mine) {
            if (start < 0) start = x;
            if (w.owner[i - 1] !== l.id || w.owner[i + 1] !== l.id || w.owner[i - N] !== l.id || w.owner[i + N] !== l.id) edge.push(x, y);
            else if (hash(i) < 0.16) curls.push(x, y);
          } else if (start >= 0) {
            rows.push(start, y, x - start);
            start = -1;
          }
        }
      }
      if (!rows.length) continue;
      const tufts = (dy: number) => {
        g.beginPath();
        for (let k = 0; k < edge.length; k += 2) blob(sx(edge[k] + 0.5), sy(edge[k + 1] + 0.5 + dy), s * (0.72 + hash(edge[k] * 7 + edge[k + 1] * 13) * 0.2));
        g.fill();
      };
      g.fillStyle = look.dark;
      tufts(0.45);
      g.fillStyle = look.wool;
      tufts(0);
      for (let k = 0; k < rows.length; k += 3) g.fillRect(sx(rows[k]), sy(rows[k + 1]), rows[k + 2] * s + 0.5, s + 0.8);
      g.strokeStyle = look.dark;
      g.globalAlpha = 0.35;
      g.lineWidth = Math.max(1, s * 0.13);
      g.beginPath();
      for (let k = 0; k < curls.length; k += 2) {
        const px = sx(curls[k] + 0.5), py = sy(curls[k + 1] + 0.5);
        g.moveTo(px + s * 0.35, py);
        g.arc(px, py, s * 0.35, 0, Math.PI * 1.4);
      }
      g.stroke();
      g.globalAlpha = 1;
    }

    // fence
    g.strokeStyle = '#8a5a33';
    g.lineWidth = s * 0.35;
    g.beginPath();
    g.arc(sx(C), sy(C), (R + 1) * s, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = '#c98d55';
    for (let k = 0; k < 150; k++) {
      const a = (k / 150) * Math.PI * 2, px = sx(C + Math.cos(a) * (R + 1)), py = sy(C + Math.sin(a) * (R + 1));
      if (px > -s && px < W + s && py > -s * 2 && py < H + s * 2) g.fillRect(px - s * 0.25, py - s * 1.1, s * 0.5, s * 1.6);
    }

    // yarn
    g.lineJoin = 'round';
    for (const l of w.llamas) {
      if (!l.alive || !l.yarn.length) continue;
      const look = looks[l.id - 1];
      g.beginPath();
      l.yarn.forEach((p, k) => (k ? g.lineTo(sx(p.x), sy(p.y)) : g.moveTo(sx(p.x), sy(p.y))));
      g.lineTo(sx(l.x), sy(l.y));
      g.strokeStyle = look.dark;
      g.lineWidth = s * 1.05;
      g.stroke();
      g.strokeStyle = look.wool;
      g.lineWidth = s * 0.72;
      g.stroke();
      g.setLineDash([s * 0.12, s * 0.5]);
      g.lineCap = 'butt';
      g.strokeStyle = look.dark;
      g.globalAlpha = 0.5;
      g.stroke();
      g.globalAlpha = 1;
      g.setLineDash([]);
      g.lineCap = 'round';
    }

    // llamas, the ones further down in front
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const l of w.llamas.filter((o) => o.alive).sort((a, b) => a.y - b.y)) {
      const look = looks[l.id - 1], px = sx(l.x), py = sy(l.y), size = s * 4.2;
      if (px < -size || px > W + size || py < -size || py > H + size) continue;
      const cos = Math.cos(l.dir);
      if (Math.abs(cos) > 0.15) this.flip[l.id] = cos < 0;
      g.fillStyle = 'rgba(0,0,0,.2)';
      g.beginPath();
      g.ellipse(px, py + s * 0.25, s * 1.3, s * 0.45, 0, 0, Math.PI * 2);
      g.fill();
      const frames = llamaFrames(look);
      const bob = Math.abs(Math.sin(time * 9 + l.id)) * s * 0.2;
      g.save();
      g.translate(px, py - bob);
      if (this.flip[l.id]) g.scale(-1, 1);
      g.drawImage(frames[Math.floor(time * 11 + l.id) % frames.length], -size * 0.47, -size * 0.9, size, size);
      g.restore();
      const top = py - size - s * 0.1;
      if (l.id === leader) {
        g.fillStyle = '#fff'; // emoji take on the fill's see-through-ness
        g.font = `${s * 1.3}px sans-serif`;
        g.fillText('👑', px, top - (l.id === you ? 0 : s * 1.1));
      }
      if (l.id !== you) this.label(look.name, px, top, Math.max(12, s * 0.75));
    }

    // poofs and floating words
    for (const b of this.bits) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= 1 - 3 * dt;
      b.vy *= 1 - 3 * dt;
      if (b.life <= 0) continue;
      g.globalAlpha = Math.min(1, (b.life / b.max) * 1.5);
      g.fillStyle = b.col;
      g.beginPath();
      blob(sx(b.x), sy(b.y), b.r * s);
      g.fill();
    }
    g.globalAlpha = 1;
    this.bits = this.bits.filter((b) => b.life > 0);
    for (const t of this.words) {
      t.life -= dt;
      t.y -= dt * 2;
      g.globalAlpha = Math.max(0, Math.min(1, t.life * 2));
      this.label(t.text, sx(t.x), sy(t.y), Math.max(20, s * 1.5));
    }
    g.globalAlpha = 1;
    this.words = this.words.filter((t) => t.life > 0);
  }

  label(text: string, x: number, y: number, px: number, align: CanvasTextAlign = 'center') {
    const { g } = this;
    g.font = `800 ${px}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = px * 0.25;
    g.strokeStyle = '#3b2430';
    g.strokeText(text, x, y);
    g.fillStyle = '#fff';
    g.fillText(text, x, y);
  }
}
