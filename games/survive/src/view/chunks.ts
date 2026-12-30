// Draws the world: one mesh per 16x16x16 chunk, made only for chunks you could see. A little time is spent
// on it each frame, nearest chunks first, so digging and craters never freeze the game.
import * as THREE from 'three';
import { BLOCKS } from '../sim/blocks';
import { key3, N, unkey3, type World } from '../sim/world';
import { blockTexture } from './textures';

export const RADIUS = 5; // chunks drawn in each direction
export const FOG_FAR = RADIUS * N - 2;

// n = way the face points; c = its four corners; t = where they are on the picture
const FACES = [
  { n: [-1, 0, 0], c: [[0, 1, 0], [0, 0, 0], [0, 1, 1], [0, 0, 1]], t: [[0, 1], [0, 0], [1, 1], [1, 0]], a: [1, 2], shade: 0.8, tile: 1 },
  { n: [1, 0, 0], c: [[1, 1, 1], [1, 0, 1], [1, 1, 0], [1, 0, 0]], t: [[0, 1], [0, 0], [1, 1], [1, 0]], a: [1, 2], shade: 0.8, tile: 1 },
  { n: [0, -1, 0], c: [[1, 0, 1], [0, 0, 1], [1, 0, 0], [0, 0, 0]], t: [[1, 0], [0, 0], [1, 1], [0, 1]], a: [0, 2], shade: 0.6, tile: 2 },
  { n: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [0, 1, 0], [1, 1, 0]], t: [[1, 1], [0, 1], [1, 0], [0, 0]], a: [0, 2], shade: 1, tile: 0 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [1, 1, 0], [0, 1, 0]], t: [[0, 0], [1, 0], [0, 1], [1, 1]], a: [0, 1], shade: 0.9, tile: 1 },
  { n: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], t: [[0, 0], [1, 0], [0, 1], [1, 1]], a: [0, 1], shade: 0.9, tile: 1 },
];
const AO = [0.5, 0.68, 0.85, 1];

const P = N + 2; // the chunk plus one block all round
const pad = new Uint8Array(P * P * P);
const tops = new Int32Array(P * P), grounds = new Int32Array(P * P);
const pi = (x: number, y: number, z: number) => (y + 1) * P * P + (z + 1) * P + x + 1;

export class Chunks {
  readonly group = new THREE.Group();
  readonly material: THREE.ShaderMaterial;
  readonly u = {
    map: { value: blockTexture() },
    day: { value: new THREE.Color(1, 1, 1) }, // daylight colour and strength
    fog: { value: new THREE.Color(0.7, 0.87, 1) },
    fogNear: { value: FOG_FAR * 0.55 },
    fogFar: { value: FOG_FAR },
    lamp: { value: 1 }, // the light you carry
  };
  private meshes = new Map<number, THREE.Mesh>();
  private made = new Set<number>(); // chunks that are up to date (some have nothing to show)
  private queue: number[] = [];
  private last = '';

  constructor(public world: World) {
    this.material = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: `
        attribute vec4 light; attribute vec3 tile;
        varying vec4 vLight; varying vec3 vTile; varying float vDist;
        void main() {
          vLight = light; vTile = tile;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDist = length(mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        precision highp sampler2DArray;
        uniform sampler2DArray map; uniform vec3 day; uniform vec3 fog; uniform float fogNear; uniform float fogFar; uniform float lamp;
        varying vec4 vLight; varying vec3 vTile; varying float vDist;
        void main() {
          vec4 t = texture(map, vec3(vTile.xy, floor(vTile.z + 0.5)));
          if (t.a < 0.5) discard;
          float near = max(0.0, 1.0 - vDist / 13.0);
          vec3 l = vec3(0.13, 0.13, 0.18) + day * vLight.x + vec3(1.0, 0.8, 0.5) * vLight.y + vec3(1.0, 0.94, 0.82) * lamp * near * near * 0.9;
          l = min(l, vec3(1.12));
          vec3 c = t.rgb * mix(l, vec3(1.0), vLight.w) * vLight.z;
          vec3 f = mix(vec3(0.04, 0.04, 0.07), fog, smoothstep(0.0, 0.5, vLight.x));
          gl_FragColor = vec4(mix(c, f, smoothstep(fogNear, fogFar, vDist)), 1.0);
        }`,
    });
  }

  setWorld(w: World) {
    this.world = w;
    this.refreshAll();
    for (const k of [...this.meshes.keys()]) this.drop(k);
  }

  /** Everything changed: redraw it all (old pictures stay up until the new ones are ready). */
  refreshAll() {
    this.made.clear();
    this.last = '';
  }

  get waiting() {
    return this.queue.length;
  }

  private drop(k: number) {
    const m = this.meshes.get(k);
    if (!m) return;
    m.geometry.dispose();
    this.group.remove(m);
    this.meshes.delete(k);
  }

  /** Spend up to `ms` milliseconds catching up. */
  update(px: number, py: number, pz: number, ms: number) {
    const cx = Math.floor(px) >> 4, cy = Math.floor(py) >> 4, cz = Math.floor(pz) >> 4;
    const w = this.world, here = `${cx},${cy},${cz}`;
    if (w.dirty.size) {
      for (const k of w.dirty) this.made.delete(k);
      w.dirty.clear();
      this.last = '';
    }
    if (here !== this.last) {
      this.last = here;
      const want = new Set<number>(), list: [number, number][] = [];
      for (let dz = -RADIUS; dz <= RADIUS; dz++)
        for (let dx = -RADIUS; dx <= RADIUS; dx++) {
          if (dx * dx + dz * dz > (RADIUS + 0.5) ** 2) continue;
          for (const y of w.drawHeights(cx + dx, cz + dz, cy)) {
            const k = key3(cx + dx, y, cz + dz);
            want.add(k);
            if (!this.made.has(k)) list.push([k, dx * dx + dz * dz + (y - cy) ** 2]);
          }
        }
      for (const k of [...this.meshes.keys()]) if (!want.has(k)) this.drop(k);
      for (const k of this.made) if (!want.has(k)) this.made.delete(k);
      this.queue = list.sort((a, b) => b[1] - a[1]).map((e) => e[0]); // nearest last, so pop() takes it
      w.tidy(cx, cz, RADIUS + 3);
    }
    const end = performance.now() + ms;
    while (this.queue.length && performance.now() < end) {
      const k = this.queue.pop()!;
      this.build(k);
      this.made.add(k);
    }
  }

  private build(k: number) {
    const [cx, cy, cz] = unkey3(k), w = this.world;
    const x0 = cx * N, y0 = cy * N, z0 = cz * N;
    let any = 0;
    for (let y = -1; y <= N; y++)
      for (let z = -1; z <= N; z++)
        for (let x = -1; x <= N; x++) any |= pad[pi(x, y, z)] = w.get(x0 + x, y0 + y, z0 + z);
    this.drop(k);
    if (!any) return;
    for (let z = -1; z <= N; z++) for (let x = -1; x <= N; x++) {
      tops[(z + 1) * P + x + 1] = w.darkTop(x0 + x, z0 + z);
      grounds[(z + 1) * P + x + 1] = w.ground(x0 + x, z0 + z);
    }
    const torches: [number, number, number][] = [];
    for (const t of w.torches.values())
      if (t[0] > x0 - 10 && t[0] < x0 + 26 && t[1] > y0 - 10 && t[1] < y0 + 26 && t[2] > z0 - 10 && t[2] < z0 + 26) torches.push([t[0] - x0 + 0.5, t[1] - y0 + 0.6, t[2] - z0 + 0.5]);

    const pos: number[] = [], tile: number[] = [], light: number[] = [], index: number[] = [];
    const opaque = (x: number, y: number, z: number) => BLOCKS[pad[pi(x, y, z)]].opaque;
    // Full daylight under open sky, soft shade under trees and roofs, dark below ground.
    const sky = (x: number, y: number, z: number) => (y0 + y > tops[(z + 1) * P + x + 1] ? 1 : y0 + y > grounds[(z + 1) * P + x + 1] ? 0.5 : 0);
    const torch = (x: number, y: number, z: number) => {
      let l = 0;
      for (const t of torches) l = Math.max(l, 1 - Math.hypot(t[0] - x, t[1] - y, t[2] - z) / 9);
      return l;
    };

    for (let y = 0; y < N; y++)
      for (let z = 0; z < N; z++)
        for (let x = 0; x < N; x++) {
          const id = pad[pi(x, y, z)];
          if (!id) continue;
          const b = BLOCKS[id];
          if (b.shape === 'cross') {
            const s = sky(x, y, z), l = torch(x + 0.5, y + 0.5, z + 0.5);
            for (const [ax, az, bx, bz] of [[0.15, 0.15, 0.85, 0.85], [0.85, 0.15, 0.15, 0.85]]) {
              const v = pos.length / 3;
              pos.push(x + ax, y, z + az, x + bx, y, z + bz, x + ax, y + 0.9, z + az, x + bx, y + 0.9, z + bz);
              tile.push(0, 0, b.tiles[1], 1, 0, b.tiles[1], 0, 1, b.tiles[1], 1, 1, b.tiles[1]);
              for (let i = 0; i < 4; i++) light.push(s, l, 1, 0);
              index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3, v, v + 2, v + 1, v + 2, v + 3, v + 1);
            }
            continue;
          }
          const small = b.shape === 'torch';
          for (const f of FACES) {
            const nx = x + f.n[0], ny = y + f.n[1], nz = z + f.n[2];
            if (!small && (opaque(nx, ny, nz) || (!b.opaque && pad[pi(nx, ny, nz)] === id))) continue;
            const v = pos.length / 3, layer = b.tiles[f.tile], ao = [0, 0, 0, 0];
            for (let i = 0; i < 4; i++) {
              const c = f.c[i];
              if (small) pos.push(x + 0.42 + c[0] * 0.16, y + c[1] * 0.65, z + 0.42 + c[2] * 0.16);
              else pos.push(x + c[0], y + c[1], z + c[2]);
              tile.push(f.t[i][0], small && f.tile !== 1 ? 1 : f.t[i][1], layer);
              if (small) {
                light.push(1, 1, 1, 1);
                ao[i] = 1;
                continue;
              }
              // Soft corners: look at the four spaces in front of this corner.
              const o1 = [0, 0, 0], o2 = [0, 0, 0];
              o1[f.a[0]] = c[f.a[0]] * 2 - 1;
              o2[f.a[1]] = c[f.a[1]] * 2 - 1;
              const s1 = opaque(nx + o1[0], ny + o1[1], nz + o1[2]), s2 = opaque(nx + o2[0], ny + o2[1], nz + o2[2]);
              const s3 = opaque(nx + o1[0] + o2[0], ny + o1[1] + o2[1], nz + o1[2] + o2[2]);
              ao[i] = AO[s1 && s2 ? 0 : 3 - +s1 - +s2 - +s3];
              let l = sky(nx, ny, nz), n = 1;
              if (!s1) (l += sky(nx + o1[0], ny + o1[1], nz + o1[2])), n++;
              if (!s2) (l += sky(nx + o2[0], ny + o2[1], nz + o2[2])), n++;
              if (!s3 && !(s1 && s2)) (l += sky(nx + o1[0] + o2[0], ny + o1[1] + o2[1], nz + o1[2] + o2[2])), n++;
              light.push(l / n, torch(x + c[0], y + c[1], z + c[2]), ao[i] * f.shade, b.glow);
            }
            if (ao[0] + ao[3] > ao[1] + ao[2]) index.push(v, v + 1, v + 3, v, v + 3, v + 2);
            else index.push(v, v + 1, v + 2, v + 2, v + 1, v + 3);
          }
        }
    if (!index.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('tile', new THREE.BufferAttribute(new Uint8Array(tile), 3));
    g.setAttribute('light', new THREE.BufferAttribute(new Uint8Array(light.map((v) => Math.max(0, v) * 255)), 4, true));
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(8, 8, 8), 14);
    const m = new THREE.Mesh(g, this.material);
    m.position.set(x0, y0, z0);
    this.group.add(m);
    this.meshes.set(k, m);
  }
}
