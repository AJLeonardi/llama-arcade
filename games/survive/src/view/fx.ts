// Flying bits, rain, lightning bolts, the tsunami, falling rocks: everything that moves in a disaster.
import * as THREE from 'three';
import { B } from '../sim/blocks';
import { WAVE_HEIGHT } from '../sim/disasters';
import { ball } from './sky';
import { blockColor, softDot } from './textures';

const BITS = 500, DROPS = 1400;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; fall: number; spin: number }

export class Fx {
  private bits: Bit[] = [];
  private next = 0;
  private mesh: THREE.InstancedMesh;
  private rain: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  private drops = new Float32Array(DROPS * 3);
  private running: ((dt: number) => boolean)[] = [];
  private dummy = new THREE.Object3D();
  private colors = new Map<number, THREE.Color>();
  readonly wave: THREE.Group;
  private swirl: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** 0..1 how hard it's raining, and which way the wind blows it. */
  rainy = 0;
  windX = 0;
  windZ = 0;
  swirly = 0;

  constructor(private scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), BITS);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < BITS; i++) {
      this.bits.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 0, fall: 0, spin: 0 });
      this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0));
      this.mesh.setColorAt(i, new THREE.Color());
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * 6), 3).setUsage(THREE.DynamicDrawUsage));
    this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.6 }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    for (let i = 0; i < DROPS * 3; i++) this.drops[i] = Math.random();
    this.wave = makeWave();
    this.wave.visible = false;
    this.swirl = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900),
      new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, a: { value: 0 } },
        vertexShader: 'varying vec2 p; void main(){ p = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform float t; uniform float a; varying vec2 p;
          void main(){ float r = length(p), th = atan(p.y,p.x);
            float s = 0.5+0.5*sin(th*3.0 + log(r+0.02)*7.0 + t*2.2); s = mix(s, 0.5+0.5*sin(th*7.0 + log(r+0.02)*13.0 + t*3.0), 0.3);
            vec3 c = mix(vec3(0.20,0.23,0.27), vec3(0.72,0.77,0.80), s);
            gl_FragColor = vec4(c, a*smoothstep(1.0,0.6,r)*smoothstep(0.03,0.10,r)); }`,
      }),
    );
    this.swirl.rotation.x = Math.PI / 2;
    this.swirl.visible = false;
    scene.add(this.mesh, this.rain, this.wave, this.swirl);
  }

  color(id: number) {
    let c = this.colors.get(id);
    if (!c) this.colors.set(id, (c = blockColor(id)));
    return c;
  }

  bit(x: number, y: number, z: number, v: [number, number, number], color: THREE.Color, size: number, life: number, fall = 18) {
    const i = (this.next = (this.next + 1) % BITS), b = this.bits[i];
    Object.assign(b, { x, y, z, vx: v[0], vy: v[1], vz: v[2], life, max: life, size, fall, spin: Math.random() * 9 });
    this.mesh.setColorAt(i, color);
    this.mesh.instanceColor!.needsUpdate = true;
  }

  /** A block popping into little cubes. */
  pop(x: number, y: number, z: number, id: number, n = 7, speed = 3) {
    const r = () => Math.random() - 0.5;
    for (let i = 0; i < n; i++) this.bit(x + 0.5 + r() * 0.7, y + 0.5 + r() * 0.7, z + 0.5 + r() * 0.7, [r() * speed, 1 + Math.random() * speed, r() * speed], this.color(id), 0.12 + Math.random() * 0.12, 0.7);
  }

  /** A blocky cartoon explosion. */
  explode(x: number, y: number, z: number, size: number, colors: string[]) {
    const cs = colors.map((c) => new THREE.Color(c));
    for (let i = 0; i < 160; i++) {
      const a = Math.random() * 6.283, up = Math.random(), s = size * (0.6 + Math.random() * 2);
      this.bit(x, y + 1, z, [Math.cos(a) * s * (1 - up * 0.6), up * s * 1.7 + 3, Math.sin(a) * s * (1 - up * 0.6)], cs[i % cs.length], size * (0.05 + Math.random() * 0.16), 1.2 + Math.random() * 1.8, 14);
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), new THREE.MeshBasicMaterial({ color: colors[0], transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 2, z);
    this.scene.add(ring);
    let t = 0;
    this.run((dt) => {
      t += dt;
      ring.scale.setScalar(1 + t * size * 5);
      ring.material.opacity = Math.max(0, 1 - t / 1.2);
      if (t < 1.2) return true;
      this.scene.remove(ring);
      ring.geometry.dispose();
      ring.material.dispose();
      return false;
    });
  }

  run(fn: (dt: number) => boolean) {
    this.running.push(fn);
  }

  bolt(x: number, y: number, z: number) {
    const mat = new THREE.MeshBasicMaterial({ color: '#fff9c4' }), geo = new THREE.BoxGeometry(1, 1, 1), g = new THREE.Group();
    let a = new THREE.Vector3(x, y, z);
    for (let i = 0; i < 12; i++) {
      const b = a.clone().add(new THREE.Vector3((Math.random() - 0.5) * 7, 6, (Math.random() - 0.5) * 7)), m = new THREE.Mesh(geo, mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.lookAt(b);
      m.scale.set(0.35, 0.35, a.distanceTo(b) + 0.2);
      g.add(m);
      a = b;
    }
    this.scene.add(g);
    let t = 0;
    this.run((dt) => {
      t += dt;
      g.visible = t < 0.1 || (t > 0.15 && t < 0.28);
      if (t < 0.3) return true;
      this.scene.remove(g);
      geo.dispose();
      mat.dispose();
      return false;
    });
  }

  /** A rock or a ball of ice falls out of the sky with a long tail, then calls `land`. */
  fall(kind: 'rock' | 'comet', x: number, y: number, z: number, size: number, dir: THREE.Vector3, seconds: number, land: () => void) {
    const m = ball(kind), glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: kind === 'rock' ? '#ff8a2e' : '#7fd4ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.scale.setScalar(size);
    glow.scale.setScalar(size * 6);
    this.scene.add(m, glow);
    const tail = (kind === 'rock' ? ['#ffe066', '#ff8a2e', '#e8432e', '#5b4a44'] : ['#ffffff', '#a5e4ff', '#5fb8f5', '#d9f4ff']).map((c) => new THREE.Color(c));
    let t = 0;
    this.run((dt) => {
      t += dt;
      const left = Math.max(0, 1 - t / seconds);
      m.position.set(x, y, z).addScaledVector(dir, left * 260);
      m.rotation.set(t * 2, t * 3, 0);
      glow.position.copy(m.position);
      for (let i = 0; i < 4; i++) {
        const r = () => (Math.random() - 0.5) * size;
        this.bit(m.position.x + r(), m.position.y + r(), m.position.z + r(), [dir.x * 12 + r(), dir.y * 12 + r(), dir.z * 12 + r()], tail[i], size * (0.25 + Math.random() * 0.3), 1.1, 0);
      }
      if (left > 0) return true;
      this.scene.remove(m, glow);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
      glow.material.dispose();
      land();
      return false;
    });
  }

  /** The giant wave: `at` = how far its front is past the player, heading along (dx, dz). null hides it. */
  setWave(at: number | null, x = 0, ground = 0, z = 0, dx = 1, dz = 0, height = 1) {
    this.wave.visible = at !== null;
    if (at === null) return;
    this.wave.position.set(x + dx * at, ground - 2, z + dz * at);
    this.wave.rotation.y = Math.atan2(-dz, dx);
    this.wave.scale.set(1, height, 1);
  }

  clear() {
    this.rainy = this.swirly = this.windX = this.windZ = 0;
    this.setWave(null);
  }

  /** `eye` = the camera that's outside in the weather. */
  update(dt: number, t: number, eye: THREE.Vector3, ground: number) {
    this.running = this.running.filter((f) => f(dt));
    const d = this.dummy;
    this.bits.forEach((b, i) => {
      if (b.life <= 0) return;
      b.life -= dt;
      b.vy -= b.fall * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      d.position.set(b.x, b.y, b.z);
      d.rotation.set(b.spin * b.life, b.spin * b.life * 0.7, 0);
      d.scale.setScalar(b.life <= 0 ? 0 : b.size * Math.min(1, (b.life / b.max) * 2));
      d.updateMatrix();
      this.mesh.setMatrixAt(i, d.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;

    this.rain.visible = this.rainy > 0.02;
    if (this.rain.visible) {
      const p = this.rain.geometry.attributes.position as THREE.BufferAttribute, W = 30, H = 24;
      const wx = this.windX, wz = this.windZ, wrap = (v: number, c: number, s: number) => c - s / 2 + ((((v - c) % s) + s) % s);
      for (let i = 0; i < DROPS; i++) {
        const x = wrap(this.drops[i * 3] * W + t * wx * 26, eye.x, W), y = wrap(this.drops[i * 3 + 1] * H - t * (26 + (i % 7)), eye.y, H), z = wrap(this.drops[i * 3 + 2] * W + t * wz * 26, eye.z, W);
        p.setXYZ(i * 2, x, y, z);
        p.setXYZ(i * 2 + 1, x - wx * 0.8, y + 0.8, z - wz * 0.8);
      }
      p.needsUpdate = true;
      this.rain.geometry.setDrawRange(0, Math.floor(DROPS * this.rainy) * 2);
    }
    this.swirl.visible = this.swirly > 0.01;
    this.swirl.position.set(eye.x + 60, ground + 58, eye.z - 60);
    this.swirl.material.uniforms.t.value = t;
    this.swirl.material.uniforms.a.value = this.swirly;
  }

  /** Leaves and twigs whipping past in the wind. */
  blow(eye: THREE.Vector3) {
    const r = () => (Math.random() - 0.5) * 30;
    const id = [B.LEAF, B.PLANK, B.GRASS, B.DIRT][Math.floor(Math.random() * 4)];
    this.bit(eye.x - this.windX * 18 + r(), eye.y + Math.random() * 9 - 2, eye.z - this.windZ * 18 + r(), [this.windX * 24, Math.random() * 3, this.windZ * 24], this.color(id), 0.15 + Math.random() * 0.25, 2, 1);
  }
}

/** The wave travels along +x: a curling front, foam on top, and the sea behind it. */
function makeWave() {
  const g = new THREE.Group(), prof: [number, number][] = [[-260, 0.62], [-70, 0.66], [-30, 0.86], [-12, 0.99], [0, 1], [7, 0.93], [9, 0.84], [4, 0.72], [-1, 0.5], [0, 0.25], [6, 0]];
  const pos: number[] = [], col: number[] = [], idx: number[] = [], W = 24;
  const deep = new THREE.Color('#0e5f9e'), light = new THREE.Color('#49b8e8'), foam = new THREE.Color('#ffffff'), c = new THREE.Color();
  prof.forEach(([x, y], i) => {
    for (let k = 0; k <= W; k++) {
      const wob = Math.sin(k * 1.7) * 2 + Math.sin(k * 0.6) * 3;
      pos.push(x + wob, y * WAVE_HEIGHT * (1 + 0.04 * Math.sin(k * 2.3)), (k / W - 0.5) * 520);
      c.copy(deep).lerp(light, y * 0.9 + 0.12 * Math.sin(k * 3 + i));
      if (i >= 4 && i <= 6) c.lerp(foam, i === 4 ? 0.35 : 0.9);
      if (i === prof.length - 1) c.copy(foam);
      col.push(c.r, c.g, c.b);
      if (i && k) {
        const a = (i - 1) * (W + 1) + k - 1, b = i * (W + 1) + k - 1;
        idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.93 }));
  m.frustumCulled = false;
  g.add(m);
  return g;
}
