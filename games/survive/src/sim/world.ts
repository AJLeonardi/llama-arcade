// The endless world: made from a seed, 16x16x16 chunks in every direction (up and down too), plus every change
// ("edit") made by the player or a disaster. No three.js or DOM here.
import { B, BLOCKS } from './blocks';

export const N = 16;
const TREE_CELL = 8; // at most one tree per 8x8 patch
const PLANTS_ABOVE = 9; // nothing natural grows higher than this above the ground
const UNKNOWN = -2147483648;

const OFF = 65536, SPAN = 131072;
export const key3 = (cx: number, cy: number, cz: number) => ((cx + OFF) * SPAN + (cy + OFF)) * SPAN + (cz + OFF);
export const unkey3 = (k: number): [number, number, number] => {
  const z = k % SPAN, r = (k - z) / SPAN, y = r % SPAN;
  return [(r - y) / SPAN - OFF, y - OFF, z - OFF];
};
const key2 = (cx: number, cz: number) => (cx + OFF) * SPAN + (cz + OFF);
const at = (x: number, y: number, z: number) => (y & 15) * 256 + (z & 15) * 16 + (x & 15);

/** A repeatable random number 0..1 for a place. */
export function hash(x: number, y: number, z: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

function smooth(x: number, z: number, seed: number) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx);
  fz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, 0, iz, seed), b = hash(ix + 1, 0, iz, seed), c = hash(ix, 0, iz + 1, seed), d = hash(ix + 1, 0, iz + 1, seed);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

/** What the ground looks like after each world-ending crash. */
export const SKINS = [
  { name: 'Grassy Earth', top: B.GRASS, under: B.DIRT },
  { name: 'Burnt Earth', top: B.CHAR, under: B.CHAR },
  { name: 'Mixed-up Alien Earth', top: B.ALIEN, under: B.ALIENDIRT },
  { name: 'Stardust Earth', top: B.DUST, under: B.DUST },
  { name: 'New Universe Earth', top: B.RAINBOW, under: B.RAINBOW },
];

interface Column { ground: Int32Array; min: number; max: number }

export interface WorldSave { seed: number; drop: number; skin: number; edits: Record<string, string> }

export class World {
  /** How many blocks of ground the big crashes have blown away, everywhere. */
  drop = 0;
  /** Which SKINS look the ground has now. */
  skin = 0;
  readonly edits = new Map<number, Map<number, number>>();
  /** Torches, which light up the blocks around them. */
  readonly torches = new Map<string, [number, number, number]>();
  /** Chunks whose picture is out of date. The view empties this. */
  readonly dirty = new Set<number>();
  /** Which chunk heights have edits, per column of chunks. */
  readonly editCols = new Map<number, Set<number>>();
  /** Goes up with each change, so saving can skip when nothing changed. */
  version = 0;
  private chunks = new Map<number, Uint8Array>();
  private cols = new Map<number, Column>();
  private sealTops = new Map<number, Int32Array>();
  private darkTops = new Map<number, Int32Array>();
  private lastKey = -1;
  private lastChunk: Uint8Array | null = null;

  constructor(readonly seed: number) {}

  // ---- the natural world ----

  private column(cx: number, cz: number): Column {
    const k = key2(cx, cz);
    let c = this.cols.get(k);
    if (!c) {
      const ground = new Int32Array(256);
      let min = Infinity, max = -Infinity;
      for (let z = 0; z < N; z++)
        for (let x = 0; x < N; x++) {
          const wx = cx * N + x, wz = cz * N + z;
          const hills = smooth(wx / 90, wz / 90, this.seed) ** 2 * 22;
          const h = Math.floor(hills + smooth(wx / 28, wz / 28, this.seed + 1) * 5 + smooth(wx / 11, wz / 11, this.seed + 2) * 1.5) - this.drop;
          ground[z * 16 + x] = h;
          if (h < min) min = h;
          if (h > max) max = h;
        }
      c = { ground, min, max };
      this.cols.set(k, c);
    }
    return c;
  }

  /** Height of the natural ground (its top block), ignoring anything dug or built. */
  ground(x: number, z: number) {
    return this.column(x >> 4, z >> 4).ground[(z & 15) * 16 + (x & 15)];
  }

  private natural(cx: number, cy: number, cz: number): Uint8Array {
    const data = new Uint8Array(4096);
    const col = this.column(cx, cz), y0 = cy * N;
    if (y0 > col.max + PLANTS_ABOVE) return data;
    const { top, under } = SKINS[this.skin];
    for (let z = 0; z < N; z++)
      for (let x = 0; x < N; x++) {
        const g = col.ground[z * 16 + x], wx = cx * N + x, wz = cz * N + z;
        for (let y = 0; y < N && y0 + y <= g + 1; y++) {
          const wy = y0 + y, d = g - wy;
          let id: number;
          if (d === -1) {
            const r = hash(wx, 7, wz, this.seed);
            id = this.skin !== 0 ? B.AIR : r < 0.012 ? B.FLOWER : r < 0.07 ? B.TALL : B.AIR;
          } else if (d === 0) id = this.skin === 1 && hash(wx >> 1, 3, wz >> 1, this.seed) < 0.06 ? B.LAVA : top;
          else if (d <= 3) id = under;
          else {
            const deep = d + this.drop, r = hash(wx, wy, wz, this.seed);
            const jag = deep + r * 4;
            if (d > 6 && r < 0.006) id = B.GOLD;
            else if (d > 18 && r > 0.995) id = B.DIAMOND;
            else if (d > 34 && r > 0.99) id = B.RUBY;
            else id = jag < 42 ? B.STONE : jag < 100 ? B.DEEP : jag < 200 ? B.CRYSTONE : B.MAGMA;
          }
          data[at(x, y, z)] = id;
        }
      }
    if (y0 + N > col.min) this.trees(data, cx, cy, cz);
    return data;
  }

  private trees(data: Uint8Array, cx: number, cy: number, cz: number) {
    const x0 = cx * N, y0 = cy * N, z0 = cz * N;
    const put = (x: number, y: number, z: number, id: number) => {
      if (x < x0 || x >= x0 + N || y < y0 || y >= y0 + N || z < z0 || z >= z0 + N) return;
      const i = at(x, y, z), old = data[i];
      if (old === B.AIR || old === B.TALL || old === B.FLOWER || (id === B.LOG && old === B.LEAF)) data[i] = id;
    };
    const lo = (v: number) => Math.floor((v - 3) / TREE_CELL), hi = (v: number) => Math.floor((v + N + 3) / TREE_CELL);
    for (let tz = lo(z0); tz <= hi(z0); tz++)
      for (let tx = lo(x0); tx <= hi(x0); tx++) {
        const r = hash(tx, 11, tz, this.seed);
        if (r > 0.42) continue;
        const x = tx * TREE_CELL + Math.floor(hash(tx, 12, tz, this.seed) * TREE_CELL);
        const z = tz * TREE_CELL + Math.floor(hash(tx, 13, tz, this.seed) * TREE_CELL);
        if (Math.abs(x) < 6 && Math.abs(z) < 6) continue; // keep the starting spot open
        const g = this.ground(x, z), h = 4 + Math.floor(r * 7);
        if (this.skin === 3) {
          for (let y = 1; y <= h; y++) put(x, g + y, z, B.SHARD); // crystal spikes
          put(x + 1, g + 1, z, B.SHARD);
          put(x, g + 1, z + 1, B.SHARD);
          continue;
        }
        for (let y = 1; y <= h; y++) put(x, g + y, z, B.LOG);
        if (this.skin === 1) continue; // only burnt trunks left
        const leaf = this.skin === 0 ? B.LEAF : this.skin === 2 ? B.MUSH : B.RAINBOW;
        const flat = this.skin === 2;
        for (let dy = flat ? 0 : -2; dy <= 1; dy++)
          for (let dz = -2; dz <= 2; dz++)
            for (let dx = -2; dx <= 2; dx++) {
              const reach = dy === 1 ? 1.5 : 2.5;
              if (dx * dx + dz * dz <= reach * reach) put(x + dx, g + h + dy, z + dz, leaf);
            }
      }
  }

  // ---- reading and changing blocks ----

  chunk(cx: number, cy: number, cz: number): Uint8Array {
    const k = key3(cx, cy, cz);
    if (k === this.lastKey) return this.lastChunk!;
    let c = this.chunks.get(k);
    if (!c) {
      c = this.natural(cx, cy, cz);
      const e = this.edits.get(k);
      if (e) for (const [i, id] of e) c[i] = id;
      this.chunks.set(k, c);
    }
    this.lastKey = k;
    this.lastChunk = c;
    return c;
  }

  get(x: number, y: number, z: number) {
    return this.chunk(x >> 4, y >> 4, z >> 4)[at(x, y, z)];
  }

  set(x: number, y: number, z: number, id: number) {
    const cx = x >> 4, cy = y >> 4, cz = z >> 4;
    const c = this.chunk(cx, cy, cz), i = at(x, y, z), old = c[i];
    if (old === id) return;
    const topBefore = this.darkTop(x, z);
    c[i] = id;
    this.edit(cx, cy, cz, i, id);
    const ck = key2(cx, cz), ci = (z & 15) * 16 + (x & 15);
    const st = this.sealTops.get(ck), dt = this.darkTops.get(ck);
    if (st && y >= st[ci]) st[ci] = UNKNOWN;
    if (dt && y >= dt[ci]) dt[ci] = UNKNOWN;
    const topAfter = this.darkTop(x, z);
    this.version++;

    // Redraw this chunk and any neighbour that can see the block, plus everything the daylight changed.
    let lo = y - 1, hi = y + 1;
    if (topBefore !== topAfter) {
      lo = Math.max(Math.min(lo, topBefore, topAfter), y - 160);
      hi = Math.min(Math.max(hi, topBefore, topAfter), y + 160);
    }
    this.touch(x - 1, lo, z - 1, x + 1, hi, z + 1);
    if (old === B.TORCH || id === B.TORCH) {
      const k = `${x},${y},${z}`;
      if (id === B.TORCH) this.torches.set(k, [x, y, z]);
      else this.torches.delete(k);
      this.touch(x - 9, y - 9, z - 9, x + 9, y + 9, z + 9);
    }
  }

  private touch(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) {
    for (let cx = x0 >> 4; cx <= x1 >> 4; cx++)
      for (let cy = y0 >> 4; cy <= y1 >> 4; cy++)
        for (let cz = z0 >> 4; cz <= z1 >> 4; cz++) this.dirty.add(key3(cx, cy, cz));
  }

  private edit(cx: number, cy: number, cz: number, i: number, id: number) {
    const k = key3(cx, cy, cz), ck = key2(cx, cz);
    let e = this.edits.get(k);
    if (!e) this.edits.set(k, (e = new Map()));
    e.set(i, id);
    let cys = this.editCols.get(ck);
    if (!cys) this.editCols.set(ck, (cys = new Set()));
    cys.add(cy);
  }

  private top(x: number, z: number, tops: Map<number, Int32Array>, what: 'seals' | 'opaque') {
    const cx = x >> 4, cz = z >> 4, k = key2(cx, cz), i = (z & 15) * 16 + (x & 15);
    let t = tops.get(k);
    if (!t) tops.set(k, (t = new Int32Array(256).fill(UNKNOWN)));
    if (t[i] !== UNKNOWN) return t[i];
    const natural = this.ground(x, z) + PLANTS_ABOVE;
    let y = natural;
    const cys = this.editCols.get(k);
    if (cys) for (const cy of cys) y = Math.max(y, cy * N + 15);
    while (true) {
      if (y > natural && !this.edits.has(key3(cx, y >> 4, cz))) y = Math.max(natural, (y >> 4) * N - 1); // skip empty sky
      if (BLOCKS[this.get(x, y, z)][what]) break;
      y--;
    }
    return (t[i] = y);
  }

  /** The highest block here that keeps weather out. */
  sealTop(x: number, z: number) {
    return this.top(x, z, this.sealTops, 'seals');
  }
  /** The highest block here that stops daylight. */
  darkTop(x: number, z: number) {
    return this.top(x, z, this.darkTops, 'opaque');
  }

  /** Could anything in this chunk be seen? False for chunks buried in solid ground, and for empty sky. */
  worthDrawing(cx: number, cy: number, cz: number) {
    const e = this.edits;
    if (e.has(key3(cx, cy, cz))) return true;
    const col = this.column(cx, cz);
    if (cy * N > col.max + PLANTS_ABOVE) return false;
    const top = cy * N + N;
    const open = top > col.min || top > this.column(cx - 1, cz).min || top > this.column(cx + 1, cz).min ||
      top > this.column(cx, cz - 1).min || top > this.column(cx, cz + 1).min;
    return open || e.has(key3(cx - 1, cy, cz)) || e.has(key3(cx + 1, cy, cz)) || e.has(key3(cx, cy - 1, cz)) ||
      e.has(key3(cx, cy + 1, cz)) || e.has(key3(cx, cy, cz - 1)) || e.has(key3(cx, cy, cz + 1));
  }

  /** Chunk heights to look at when drawing this column, for someone at chunk height `pcy`. */
  drawHeights(cx: number, cz: number, pcy: number) {
    const col = this.column(cx, cz), out = new Set<number>();
    for (let cy = (col.min - 1) >> 4; cy <= (col.max + PLANTS_ABOVE) >> 4; cy++) out.add(cy);
    for (let cy = pcy - 3; cy <= pcy + 3; cy++) out.add(cy);
    const cys = this.editCols.get(key2(cx, cz)), surf = col.max >> 4;
    if (cys) for (const cy of cys) if (Math.abs(cy - pcy) < 7 || Math.abs(cy - surf) < 7) out.add(cy);
    return [...out].filter((cy) => this.worthDrawing(cx, cy, cz));
  }

  /**
   * A world-ending crash: blow `amount` blocks off the whole world and give what's left a new look.
   * `keep` is a list of places (the player's shelter) that stay exactly as they are.
   */
  blastAway(amount: number, skin: number, keep: [number, number, number][]) {
    const kept = keep.map(([x, y, z]) => [x, y, z, this.get(x, y, z)]);
    this.drop += amount;
    this.skin = skin;
    this.version++;
    this.forgetAll();
    this.editCols.clear();
    for (const [k, e] of this.edits) {
      const [cx, cy, cz] = unkey3(k);
      for (const [i, id] of e) {
        const y = cy * N + (i >> 8), g = this.ground(cx * N + (i & 15), cz * N + ((i >> 4) & 15));
        if (y >= g && id !== B.STAR && id !== B.DOOR) e.delete(i);
      }
      if (e.size === 0) this.edits.delete(k);
      else this.rememberCol(cx, cy, cz);
    }
    for (const [x, y, z, id] of kept) this.edit(x >> 4, y >> 4, z >> 4, at(x, y, z), id);
    this.findTorches();
  }

  private rememberCol(cx: number, cy: number, cz: number) {
    const ck = key2(cx, cz);
    let s = this.editCols.get(ck);
    if (!s) this.editCols.set(ck, (s = new Set()));
    s.add(cy);
  }

  private findTorches() {
    this.torches.clear();
    for (const [k, e] of this.edits) {
      const [cx, cy, cz] = unkey3(k);
      for (const [i, id] of e)
        if (id === B.TORCH) {
          const p: [number, number, number] = [cx * N + (i & 15), cy * N + (i >> 8), cz * N + ((i >> 4) & 15)];
          this.torches.set(p.join(), p);
        }
    }
  }

  private forgetAll() {
    this.chunks.clear();
    this.cols.clear();
    this.sealTops.clear();
    this.darkTops.clear();
    this.lastKey = -1;
  }

  /** Free the memory of places far away (they're remade from the seed and the edits when needed). */
  tidy(cx: number, cz: number, reach: number) {
    if (this.chunks.size < 2500) return;
    this.lastKey = -1;
    for (const k of this.chunks.keys()) {
      const [x, , z] = unkey3(k);
      if (Math.abs(x - cx) > reach || Math.abs(z - cz) > reach) this.chunks.delete(k);
    }
    const far = (k: number) => {
      const z = (k % SPAN) - OFF, x = Math.floor(k / SPAN) - OFF;
      return Math.abs(x - cx) > reach || Math.abs(z - cz) > reach;
    };
    for (const m of [this.cols, this.sealTops, this.darkTops] as Map<number, unknown>[]) for (const k of m.keys()) if (far(k)) m.delete(k);
  }

  // ---- saving: three letters per changed block ----

  /** Changes nearest (x, z) are kept if there are more than `max`. */
  save(x = 0, z = 0, max = 200_000): WorldSave {
    const edits: Record<string, string> = {};
    const d = (k: number) => {
      const [cx, , cz] = unkey3(k);
      return Math.hypot(cx - x / N, cz - z / N);
    };
    let left = max;
    for (const [k, e] of [...this.edits].sort((a, b) => d(a[0]) - d(b[0]))) {
      if ((left -= e.size) < 0) break;
      let s = '';
      for (const [i, id] of e) {
        const v = i * 64 + id;
        s += ABC[v >> 12] + ABC[(v >> 6) & 63] + ABC[v & 63];
      }
      edits[k] = s;
    }
    return { seed: this.seed, drop: this.drop, skin: this.skin, edits };
  }

  static load(s: WorldSave) {
    const w = new World(s.seed);
    w.drop = s.drop;
    w.skin = s.skin;
    for (const [ks, str] of Object.entries(s.edits)) {
      const k = Number(ks), e = new Map<number, number>();
      for (let p = 0; p + 2 < str.length; p += 3) {
        const v = ABC.indexOf(str[p]) * 4096 + ABC.indexOf(str[p + 1]) * 64 + ABC.indexOf(str[p + 2]);
        if (v >= 0 && BLOCKS[v & 63]) e.set(v >> 6, v & 63);
      }
      w.edits.set(k, e);
      w.rememberCol(...unkey3(k));
    }
    w.findTorches();
    return w;
  }
}
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** The first block along a line of sight, and the empty space just in front of it. */
export function lookAt(w: World, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, reach: number) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const next = (o: number, i: number, d: number) => (d > 0 ? (i + 1 - o) / d : d < 0 ? (i - o) / d : Infinity);
  let tx = next(ox, x, dx), ty = next(oy, y, dy), tz = next(oz, z, dz);
  const ex = Math.abs(1 / dx), ey = Math.abs(1 / dy), ez = Math.abs(1 / dz);
  let px = x, py = y, pz = z, t = 0;
  while (t <= reach) {
    const id = w.get(x, y, z);
    if (id !== B.AIR && t > 0) return { x, y, z, id, px, py, pz };
    px = x; py = y; pz = z;
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += ex; }
    else if (ty < tz) { y += sy; t = ty; ty += ey; }
    else { z += sz; t = tz; tz += ez; }
  }
  return null;
}
