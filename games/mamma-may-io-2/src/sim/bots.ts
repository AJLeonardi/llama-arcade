// How the computer llamas think: go out, walk around a box, come home. Bold ones chase yarn they see.
import { C, N, R, cellAt, type Llama, type World } from './world';

export class Bot {
  private path: { x: number; y: number }[] = [];
  private homing = false;
  private wait = 0;
  private hunting = 0;

  /** `bold` 0..1: how far it wanders and how much it likes chasing. */
  constructor(readonly id: number, private bold: number, private rand: () => number = Math.random) {}

  step(w: World, dt: number) {
    const l = w.get(this.id);
    if (!l.alive) {
      this.path = [];
      this.homing = false;
      this.hunting = 0;
      l.back -= dt;
      if (l.back <= 0 && !w.spawn(this.id)) l.back = 2;
      return;
    }
    this.wait -= dt;
    this.hunting -= dt;
    if (this.wait > 0) return;
    this.wait = 0.12 + this.rand() * 0.08;

    const out = l.cells.length > 0;
    if (!out && this.homing) {
      this.homing = false;
      this.path = [];
    }
    if (out && !this.homing && (l.cells.length > 30 + this.bold * 45 || this.scared(w, l))) this.goHome(w, l);
    if (!this.homing && this.hunting <= 0) {
      this.hunting = 1;
      const prey = this.rand() < this.bold * 0.5 && this.findYarn(w, l);
      if (prey) this.path = [prey];
    }
    if (!this.path.length) {
      if (out) this.goHome(w, l);
      else this.plan(w, l);
    }
    const p = this.path[0];
    if (!p) return;
    if (Math.hypot(p.x - l.x, p.y - l.y) < 1.2) {
      this.path.shift();
      this.wait = 0;
      if (this.homing) this.homing = false; // land was taken while we walked: look again
      return;
    }
    l.want = Math.atan2(p.y - l.y, p.x - l.x);
  }

  private scared(w: World, l: Llama) {
    return w.llamas.some((o) => o !== l && o.alive && Math.hypot(o.x - l.x, o.y - l.y) < 6);
  }

  private plan(w: World, l: Llama) {
    // Out past the edge of our wool, sideways, then home.
    const a = this.rand() * Math.PI * 2, side = this.rand() < 0.5 ? 1 : -1;
    let d = 0;
    while (d < N && w.owner[cellAt(...clamp(l.x + Math.cos(a) * d, l.y + Math.sin(a) * d))] === this.id) {
      d++;
      if (Math.hypot(l.x + Math.cos(a) * d - C, l.y + Math.sin(a) * d - C) > R - 2) break;
    }
    const far = d + 4 + this.rand() * (4 + this.bold * 8), wide = 5 + this.rand() * (4 + this.bold * 8);
    const [x1, y1] = clamp(l.x + Math.cos(a) * far, l.y + Math.sin(a) * far);
    const [x2, y2] = clamp(x1 - Math.sin(a) * wide * side, y1 + Math.cos(a) * wide * side);
    this.path = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
  }

  private goHome(w: World, l: Llama) {
    let best = -1, bestD = Infinity;
    for (let i = 0; i < N * N; i++) {
      if (w.owner[i] !== this.id) continue;
      const d = ((i % N) + 0.5 - l.x) ** 2 + (Math.floor(i / N) + 0.5 - l.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) return;
    this.homing = true;
    const [x, y] = clamp((best % N) + 0.5, Math.floor(best / N) + 0.5);
    this.path = [{ x, y }];
  }

  private findYarn(w: World, l: Llama) {
    const see = 9;
    let best: { x: number; y: number } | null = null, bestD = see;
    for (const o of w.llamas) {
      if (o === l || !o.alive) continue;
      for (const i of o.cells) {
        const x = (i % N) + 0.5, y = Math.floor(i / N) + 0.5, d = Math.hypot(x - l.x, y - l.y);
        if (d < bestD) {
          bestD = d;
          best = { x, y };
        }
      }
    }
    return best;
  }
}

/** Keep a point inside the fence. */
function clamp(x: number, y: number): [number, number] {
  const d = Math.hypot(x - C, y - C), max = R - 1.5;
  return d <= max ? [x, y] : [C + ((x - C) / d) * max, C + ((y - C) / d) * max];
}
