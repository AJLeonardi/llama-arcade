// The rules, as plain numbers (no screen), so they can be tested.
// The meadow is a circle on a grid. `owner` says whose wool each cell is, `trail` whose yarn crosses it
// (0 = nobody, otherwise the llama's id, which starts at 1).
export const N = 128;
export const R = 60; // meadow radius, in cells
export const C = N / 2; // the middle
export const SPEED = 8.5; // cells per second
const TURN = 7; // radians per second
const HOME_R = 3; // size of the wool patch you start on

export interface Llama {
  id: number;
  alive: boolean;
  x: number;
  y: number;
  dir: number; // the way it's walking
  want: number; // the way it wants to walk
  cells: number[]; // grid cells its yarn covers
  yarn: { x: number; y: number }[]; // the same yarn as a smooth line, for drawing
  land: number; // cells of wool inside the meadow
  poofs: number; // others it has poofed
  back: number; // seconds until a poofed computer llama returns
}
export type WorldEvent =
  | { type: 'claim'; id: number; cells: number }
  | { type: 'poof'; id: number; by: number; x: number; y: number }
  | { type: 'spawn'; id: number };

export const cellAt = (x: number, y: number) => Math.floor(y) * N + Math.floor(x);

/** Which cells are inside the meadow, and how many. */
export const INSIDE = new Uint8Array(N * N);
export let MEADOW = 0;
for (let i = 0; i < N * N; i++) {
  if (Math.hypot((i % N) + 0.5 - C, Math.floor(i / N) + 0.5 - C) <= R) {
    INSIDE[i] = 1;
    MEADOW++;
  }
}

export class World {
  owner = new Uint8Array(N * N);
  trail = new Uint8Array(N * N);
  llamas: Llama[] = [];
  events: WorldEvent[] = [];
  private reached = new Uint8Array(N * N);
  private stack = new Int32Array(N * N);

  constructor(count: number, private rand: () => number = Math.random) {
    for (let id = 1; id <= count; id++) {
      this.llamas.push({ id, alive: false, x: C, y: C, dir: 0, want: 0, cells: [], yarn: [], land: 0, poofs: 0, back: 0 });
    }
  }

  get(id: number) {
    return this.llamas[id - 1];
  }
  percent(id: number) {
    return (this.get(id).land / MEADOW) * 100;
  }

  /** Put a llama down on a fresh patch, on empty grass away from the others. False if there's no room. */
  spawn(id: number): boolean {
    let best: { x: number; y: number } | null = null;
    let bestD = 0;
    for (let t = 0; t < 60; t++) {
      const a = this.rand() * Math.PI * 2, r = Math.sqrt(this.rand()) * (R - 8);
      const x = C + Math.cos(a) * r, y = C + Math.sin(a) * r;
      if (!this.clear(x, y, HOME_R + 2)) continue;
      let d = 1000;
      for (const o of this.llamas) if (o.alive) d = Math.min(d, Math.hypot(o.x - x, o.y - y));
      if (d > bestD) {
        bestD = d;
        best = { x, y };
      }
    }
    if (!best || bestD < 8) return false;
    this.place(id, best.x, best.y);
    return true;
  }

  /** Put a llama down exactly here, with its starting patch. */
  place(id: number, x: number, y: number) {
    const l = this.get(id);
    Object.assign(l, { alive: true, x, y, cells: [], yarn: [], back: 0, poofs: 0 });
    l.dir = l.want = Math.atan2(C - y, C - x) + (this.rand() - 0.5);
    this.disc(x, y, HOME_R, (i) => (this.owner[i] = id));
    this.count();
    this.events.push({ type: 'spawn', id });
  }

  private disc(x: number, y: number, r: number, f: (i: number) => void) {
    for (let cy = Math.floor(y - r); cy <= y + r; cy++)
      for (let cx = Math.floor(x - r); cx <= x + r; cx++)
        if (Math.hypot(cx + 0.5 - x, cy + 0.5 - y) <= r) f(cy * N + cx);
  }
  private clear(x: number, y: number, r: number) {
    let ok = true;
    this.disc(x, y, r, (i) => {
      if (this.owner[i] || this.trail[i]) ok = false;
    });
    return ok;
  }
  private count() {
    for (const l of this.llamas) l.land = 0;
    for (let i = 0; i < N * N; i++) if (this.owner[i] && INSIDE[i]) this.llamas[this.owner[i] - 1].land++;
  }

  step(dt: number) {
    for (const l of this.llamas) if (l.alive) this.walk(l, dt);
  }

  private walk(l: Llama, dt: number) {
    const diff = Math.atan2(Math.sin(l.want - l.dir), Math.cos(l.want - l.dir));
    l.dir += Math.max(-TURN * dt, Math.min(TURN * dt, diff));
    const ox = l.x, oy = l.y;
    let x = ox + Math.cos(l.dir) * SPEED * dt, y = oy + Math.sin(l.dir) * SPEED * dt;
    const d = Math.hypot(x - C, y - C);
    if (d > R) { // slide along the fence
      x = C + ((x - C) / d) * R;
      y = C + ((y - C) / d) * R;
    }
    l.x = x;
    l.y = y;
    const from = cellAt(ox, oy), to = cellAt(x, y);
    // Going through a corner? Visit the cell beside it too, so nobody can slip through yarn diagonally.
    if (Math.floor(ox) !== Math.floor(x) && Math.floor(oy) !== Math.floor(y)) this.enter(l, cellAt(x, oy), ox, oy);
    if (l.alive && (to !== from || this.owner[to] !== l.id)) this.enter(l, to, ox, oy);
    if (l.alive && l.yarn.length) {
      const p = l.yarn[l.yarn.length - 1];
      if (Math.hypot(p.x - x, p.y - y) > 0.4) l.yarn.push({ x, y });
    }
  }

  private enter(l: Llama, i: number, ox: number, oy: number) {
    const t = this.trail[i];
    if (t && t !== l.id) this.poof(t, l.id); // your own yarn is safe to walk over
    if (this.owner[i] === l.id) {
      if (l.cells.length) this.claim(l);
    } else if (this.trail[i] !== l.id) {
      if (!l.cells.length) l.yarn = [{ x: ox, y: oy }];
      this.trail[i] = l.id;
      l.cells.push(i);
    }
  }

  /** Home again: the yarn, and everything it goes around, turns to wool. */
  private claim(l: Llama) {
    const before = l.land;
    for (const i of l.cells) {
      this.owner[i] = l.id;
      if (this.trail[i] === l.id) this.trail[i] = 0;
    }
    l.cells = [];
    l.yarn = [];
    // Flood in from the corner of the grid. Whatever the flood can't reach is inside the loop.
    const { reached, stack, owner } = this;
    reached.fill(0);
    let n = 0;
    stack[n++] = 0;
    reached[0] = 1;
    const visit = (i: number) => {
      if (!reached[i] && owner[i] !== l.id) {
        reached[i] = 1;
        stack[n++] = i;
      }
    };
    while (n) {
      const i = stack[--n], cx = i % N;
      if (cx > 0) visit(i - 1);
      if (cx < N - 1) visit(i + 1);
      if (i >= N) visit(i - N);
      if (i < N * (N - 1)) visit(i + N);
    }
    for (let i = 0; i < N * N; i++) if (!reached[i]) owner[i] = l.id;
    this.count();
    this.events.push({ type: 'claim', id: l.id, cells: l.land - before });
    // Anyone with no wool left is out.
    for (const o of this.llamas) if (o.alive && o !== l && o.land === 0) this.poof(o.id, l.id);
  }

  /** Poof! The llama, its yarn and all its wool are gone. */
  poof(id: number, by: number) {
    const l = this.get(id);
    if (!l.alive) return;
    l.alive = false;
    l.back = 3 + this.rand() * 3;
    for (let i = 0; i < N * N; i++) {
      if (this.owner[i] === id) this.owner[i] = 0;
      if (this.trail[i] === id) this.trail[i] = 0;
    }
    l.cells = [];
    l.yarn = [];
    l.land = 0;
    if (by !== id) this.get(by).poofs++;
    this.events.push({ type: 'poof', id, by, x: l.x, y: l.y });
  }
}
