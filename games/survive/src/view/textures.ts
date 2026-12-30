// Paints the 16x16 picture for every kind of block, in code, and stacks them in one texture.
import * as THREE from 'three';
import { BLOCKS, TILES, type Tile } from '../sim/blocks';
import { hash } from '../sim/world';

type RGB = [number, number, number];
type Paint = (x: number, y: number, r: number) => RGB | null; // y = 0 is the bottom; r = random 0..1
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const shade = (c: RGB, k: number): RGB => [Math.min(255, c[0] * k), Math.min(255, c[1] * k), Math.min(255, c[2] * k)];
const noisy = (h: string, amount = 0.2): Paint => (_x, _y, r) => shade(hex(h), 1 - amount / 2 + Math.floor(r * 4) * (amount / 3));
const topped = (top: string, under: string): Paint => (x, y, r) =>
  y > 11 + Math.floor(hash(x, 1, 1, 4) * 3) ? noisy(top)(x, y, r) : noisy(under)(x, y, r);
const cracked = (base: string, dark: string): Paint => (x, y, r) =>
  hash(x >> 2, y >> 1, 3, 2) < 0.22 && r < 0.75 ? hex(dark) : noisy(base, 0.14)(x, y, r);
const gem = (bg: string, c: string): Paint => (x, y, r) => {
  const near = [[4, 4], [11, 6], [6, 11], [12, 13]].some(([a, b]) => Math.abs(x - a) + Math.abs(y - b) < 3);
  return near ? shade(hex(c), 0.85 + r * 0.4) : noisy(bg, 0.14)(x, y, r);
};
const wool = (h: string): Paint => (x, y, r) => shade(hex(h), ((x + y) % 4 < 2 ? 1 : 0.94) - r * 0.06);

const PAINT: Record<Tile, Paint> = {
  grassTop: noisy('#6cc24a', 0.18),
  grassSide: topped('#6cc24a', '#9a6b43'),
  dirt: noisy('#9a6b43'),
  stone: cracked('#9aa0a8', '#7f858d'),
  deep: cracked('#5e6673', '#474e5a'),
  crystone: (x, y, r) => (hash(x >> 1, y >> 1, 1, 8) < 0.1 ? hex('#d9a8ff') : cracked('#7a55b0', '#603f92')(x, y, r)),
  magma: (x, y, r) => (hash(x >> 1, y >> 2, 1, 12) < 0.2 ? hex('#ff8a3c') : cracked('#5b2f33', '#432025')(x, y, r)),
  logTop: (x, y) => hex(Math.floor(Math.hypot(x - 7.5, y - 7.5)) % 3 === 0 ? '#a57a48' : '#caa06a'),
  logSide: (x, _y, r) => shade(hex('#7b5532'), (x % 4 === 0 ? 0.75 : 1) - r * 0.12),
  leaf: (_x, _y, r) => hex(r < 0.25 ? '#3a8a34' : r < 0.7 ? '#4aa53f' : '#5fbd4f'),
  plank: (x, y, r) => shade(hex('#d39a55'), (y % 4 === 0 || (x + (y >> 2) * 5) % 16 === 0 ? 0.68 : 1) - r * 0.08),
  brick: (x, y, r) => (y % 4 === 0 || (x + (y >> 2) * 4) % 8 === 0 ? hex('#d9cbbd') : shade(hex('#c25540'), 1 - r * 0.15)),
  glass: (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? hex('#e3f7ff') : (x + y === 12 || x + y === 13 || x + y === 20) && x > 2 && y > 2 ? hex('#ffffff') : null),
  steel: (x, y, r) => {
    const edge = x === 0 || y === 0 || x === 15 || y === 15, bolt = (x === 3 || x === 12) && (y === 3 || y === 12);
    return edge ? hex('#7f93a8') : bolt ? hex('#5d7085') : shade(hex('#bccbd9'), 1 - r * 0.05);
  },
  star: (x, y, r) => {
    const a = Math.abs(x - 7.5), b = Math.abs(y - 7.5);
    if (x === 0 || y === 0 || x === 15 || y === 15) return hex('#ffd43b');
    return a * b < 3.2 && a + b < 7.5 ? hex('#fff3a3') : shade(hex('#4a3aa8'), 1 - r * 0.15);
  },
  door: (x, y, r) => {
    if (x === 0 || x === 15 || y === 0 || y === 15) return hex('#6b3d1c');
    const d = Math.hypot(x - 7.5, y - 7.5);
    return d < 5 ? shade(hex(d < 2.2 ? '#e9fbff' : d < 3.8 ? '#7ce7ff' : '#38b6e8'), 1 - r * 0.1) : shade(hex('#b06a34'), 1 - r * 0.12);
  },
  torch: (_x, y) => hex(y > 11 ? '#ffe27a' : y > 9 ? '#ff9f3c' : '#8a5a33'),
  red: wool('#ef4e4e'), yellow: wool('#ffd23f'), blue: wool('#3f8cff'), pink: wool('#ff86c0'),
  gold: gem('#9aa0a8', '#ffcf33'), diamond: gem('#7a828e', '#6ff2f5'), ruby: gem('#5e6673', '#ff4668'),
  flower: (x, y) => {
    const d = Math.hypot(x - 7.5, y - 10.5);
    return d < 1.6 ? hex('#ffd43b') : d < 4 ? hex('#ff6fae') : (x === 7 || x === 8) && y < 9 ? hex('#3f9a3a') : null;
  },
  tall: (x, y) => (y < 4 + hash(x, 2, 2, 6) * 9 && x % 2 === 0 ? hex(x % 4 ? '#5bb441' : '#7ed35c') : null),
  char: cracked('#4d4442', '#2f2927'),
  lava: (x, y, r) => hex(hash(x >> 1, y >> 1, 1, 3) < 0.3 ? '#ffe066' : r < 0.6 ? '#ff7a1f' : '#ff9a2e'),
  alienTop: noisy('#b06be8', 0.24),
  alienSide: topped('#b06be8', '#e0814c'),
  alienDirt: noisy('#e0814c'),
  mush: (x, y) => hex([[4, 5], [11, 11], [12, 3], [3, 12]].some(([a, b]) => Math.hypot(x - a, y - b) < 2.2) ? '#f4fff9' : '#25b8a5'),
  dust: (_x, _y, r) => (r > 0.95 ? hex('#ffffff') : r > 0.9 ? hex('#ffb3f0') : noisy('#33306b', 0.25)(0, 0, r)),
  shard: (x, y, r) => shade(hex('#8ff0ff'), 0.7 + ((x * 2 + y) % 9) / 22 + r * 0.05),
  rainbow: (x, y, r) => {
    const c = new THREE.Color().setHSL(((x + y) % 32) / 16, 0.8, 0.62 + r * 0.06);
    return [c.r * 255, c.g * 255, c.b * 255];
  },
  ice: (x, y, r) => (Math.abs(x - y) % 9 === 0 ? hex('#ffffff') : shade(hex('#a5e4ff'), 1 - r * 0.08)),
  snow: noisy('#eef6ff', 0.06),
};

export const S = 16;
export const pixels = new Uint8Array(S * S * 4 * TILES.length);
TILES.forEach((t, layer) => {
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const c = PAINT[t](x, y, hash(x, y, layer, 77)), i = (layer * S * S + y * S + x) * 4;
      if (c) pixels.set([c[0], c[1], c[2], 255], i);
    }
});

export function blockTexture() {
  const t = new THREE.DataArrayTexture(pixels, S, S, TILES.length);
  t.format = THREE.RGBAFormat;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

function tileCanvas(layer: number) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!, img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    const from = (layer * S * S + (S - 1 - y) * S) * 4;
    img.data.set(pixels.subarray(from, from + S * 4), y * S * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** The side of a block as a picture for buttons. */
export const blockIcon = (id: number) => tileCanvas(BLOCKS[id].tiles[1]).toDataURL();

/** A normal texture of a block's side, for the block in your hand. */
export function handTexture(id: number) {
  const t = new THREE.CanvasTexture(tileCanvas(BLOCKS[id].tiles[1]));
  t.magFilter = THREE.NearestFilter;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** An average colour for flying bits. */
export function blockColor(id: number) {
  const o = BLOCKS[id].tiles[0] * S * S * 4;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = o; i < o + S * S * 4; i += 4) if (pixels[i + 3]) { r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; n++; }
  return new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace);
}

let dot: THREE.Texture | null = null;
export function softDot() {
  if (dot) return dot;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!, k = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  k.addColorStop(0, 'rgba(255,255,255,1)');
  k.addColorStop(0.3, 'rgba(255,255,255,.5)');
  k.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = k;
  g.fillRect(0, 0, 64, 64);
  return (dot = new THREE.CanvasTexture(c));
}
