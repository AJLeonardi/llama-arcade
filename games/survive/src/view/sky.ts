// The sky: its colours, sun, stars and clouds, and the enormous things that come crashing out of it.
import * as THREE from 'three';
import { hash } from '../sim/world';
import { softDot } from './textures';

export interface Mood { top: string; low: string; day: string; stars: number }

/** The normal sky for each of the world's looks (same order as SKINS). */
export const SKIES: Mood[] = [
  { top: '#3f97ec', low: '#bfe5ff', day: '#ffffff', stars: 0 },
  { top: '#6b3a2c', low: '#e08a4a', day: '#f3cdb0', stars: 0 },
  { top: '#6a4fd0', low: '#ffb3d9', day: '#fbe9ff', stars: 0.3 },
  { top: '#0b0a2c', low: '#4a3a9c', day: '#b9bcff', stars: 1 },
  { top: '#b1289f', low: '#ffd36e', day: '#ffeafc', stars: 0.8 },
];
export const MOODS: Record<string, Mood> = {
  storm: { top: '#232b3d', low: '#5b6880', day: '#8b96ae', stars: 0 },
  hurricane: { top: '#3a444c', low: '#7c8a8c', day: '#9ba8a8', stars: 0 },
  wave: { top: '#2f5f87', low: '#a8cbd8', day: '#cfe0e8', stars: 0 },
  water: { top: '#0f5c94', low: '#1f86bf', day: '#5fb0dd', stars: 0 },
  comet: { top: '#1a2d66', low: '#7fb6e8', day: '#bcd8ff', stars: 0.5 },
  fire: { top: '#401511', low: '#ff7a33', day: '#ffb98a', stars: 0.2 },
  space: { top: '#050414', low: '#2e1f66', day: '#a7a0e8', stars: 1 },
};

const FAR = 800;

export class Sky {
  /** Drawn first, on its own, so the world always covers it. */
  readonly scene = new THREE.Scene();
  private group = new THREE.Group();
  readonly day = new THREE.Color(1, 1, 1);
  readonly low = new THREE.Color();
  private topC = new THREE.Color();
  private goal: Mood = SKIES[0];
  private starsGoal = 0;
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private stars: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private clouds: THREE.InstancedMesh;
  private cloudAt: [number, number, number, number, number][] = [];
  private body: THREE.Object3D | null = null;
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(FAR, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, depthTest: false,
        uniforms: { top: { value: this.topC }, low: { value: this.low } },
        vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: 'uniform vec3 top; uniform vec3 low; varying float h; void main(){ gl_FragColor = vec4(mix(low, top, smoothstep(0.02, 0.6, h)), 1.0); }',
      }),
    );
    this.dome.renderOrder = -20;
    const p: number[] = [];
    for (let i = 0; i < 900; i++) {
      const y = hash(i, 1, 0, 1) * 1.1 - 0.1, a = hash(i, 2, 0, 1) * 6.283, r = Math.sqrt(Math.max(0, 1 - y * y));
      p.push(Math.cos(a) * r * 700, y * 700, Math.sin(a) * r * 700);
    }
    this.stars = new THREE.Points(
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3)),
      new THREE.PointsMaterial({ size: 2.5, sizeAttenuation: false, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    this.stars.renderOrder = -19;
    const sun = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshBasicMaterial({ color: '#fff3b0', depthTest: false, depthWrite: false }));
    sun.position.set(-330, 420, -420);
    sun.lookAt(0, 0, 0);
    sun.renderOrder = -18;
    this.group.add(this.dome, this.stars, sun);
    this.clouds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85 }), 36);
    this.clouds.frustumCulled = false;
    for (let i = 0; i < 36; i++) this.cloudAt.push([hash(i, 3, 0, 1) * 400, hash(i, 4, 0, 1) * 14, hash(i, 5, 0, 1) * 400, 14 + hash(i, 6, 0, 1) * 26, 10 + hash(i, 7, 0, 1) * 18]);
    this.scene.add(this.group);
    scene.add(this.clouds);
    this.mood(SKIES[0], true);
  }

  mood(m: Mood, now = false) {
    this.goal = m;
    this.starsGoal = m.stars;
    if (now) this.blend(1);
  }

  // The world's shader works in plain screen colours, so read these without three's colour conversion.
  private raw = (h: string, c = new THREE.Color()) => c.setRGB(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255, THREE.LinearSRGBColorSpace);
  private blend(k: number) {
    this.topC.lerp(this.raw(this.goal.top), k);
    this.low.lerp(this.raw(this.goal.low), k);
    this.day.lerp(this.raw(this.goal.day), k);
    const s = this.stars.material;
    s.opacity += (this.starsGoal - s.opacity) * k;
    this.stars.visible = s.opacity > 0.02;
  }

  /** `eye` is whichever camera can see the sky; `ground` is the height of the land there. */
  update(dt: number, t: number, ground: number) {
    this.blend(Math.min(1, dt * 1.6));
    this.cloudBase = ground + 62;
    this.time = t;
    (this.clouds.material as THREE.MeshBasicMaterial).color.copy(this.day).convertSRGBToLinear();
  }
  private cloudBase = 60;
  private time = 0;

  /** Put the sky round a camera, just before drawing with it. */
  around(eye: THREE.Vector3) {
    this.group.position.copy(eye);
    this.cloudAt.forEach(([x, y, z, w, d], i) => {
      const wrap = (v: number, c: number) => c - 200 + ((((v - c) % 400) + 400) % 400);
      this.dummy.position.set(wrap(x + this.time * 1.5, eye.x), this.cloudBase + y, wrap(z, eye.z));
      this.dummy.scale.set(w, 4, d);
      this.dummy.updateMatrix();
      this.clouds.setMatrixAt(i, this.dummy.matrix);
    });
    this.clouds.instanceMatrix.needsUpdate = true;
  }

  // ---- giant things in the sky ----

  /** Hang something in the sky in this direction. `grow(0..1)`: a dot, up to filling the whole sky. */
  setBody(kind: 'giant' | 'world' | 'galaxy' | 'universe' | null, dir?: THREE.Vector3) {
    if (this.body) {
      this.group.remove(this.body);
      this.body.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        (m.material as THREE.Material | undefined)?.dispose();
      });
      this.body = null;
    }
    if (!kind || !dir) return;
    this.body = kind === 'giant' || kind === 'world' ? hugeBall(kind) : kind === 'galaxy' ? galaxy(7000, 0) : universe();
    this.body.position.copy(dir).multiplyScalar(500);
    this.group.add(this.body);
    this.grow(0, 0);
  }

  grow(p: number, t: number) {
    if (!this.body) return;
    this.body.scale.setScalar(12 + 470 * p ** 2.2);
    if (this.body.userData.flat) this.body.children.forEach((c, i) => c.rotateY(0.002 + i * 0.0003));
    else this.body.rotation.set(0.3, t * 0.12, 0.2);
  }
}

const noise3 = (x: number, y: number, z: number, s: number) => {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  const f = [x - X, y - Y, z - Z].map((v) => v * v * (3 - 2 * v));
  let sum = 0;
  for (let i = 0; i < 8; i++) {
    const a = i & 1, b = (i >> 1) & 1, c = i >> 2;
    sum += hash(X + a, Y + b, Z + c, s) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (c ? f[2] : 1 - f[2]);
  }
  return sum;
};

/** The million-mile asteroid or a whole other planet. Coloured in tiny squares by a shader, so it stays sharp up close. */
function hugeBall(kind: 'giant' | 'world') {
  const g = new THREE.SphereGeometry(1, 96, 64);
  if (kind === 'giant') {
    const p = g.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      v.multiplyScalar(0.86 + noise3(v.x * 3 + 9, v.y * 3 + 9, v.z * 3 + 9, 3) * 0.28);
      p.setXYZ(i, v.x, v.y, v.z);
    }
  }
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, // "transparent" so it's drawn after the stars, hiding them
    vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 p;
      float h(vec3 q){ q = fract(q * 0.3183 + 0.1); q *= 17.0; return fract(q.x * q.y * q.z * (q.x + q.y + q.z)); }
      float n(vec3 q){ vec3 i = floor(q), f = fract(q); f = f*f*(3.0-2.0*f);
        return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x), mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x), f.y),
                   mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x), mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x), f.y), f.z); }
      void main(){
        vec3 q = floor(normalize(p) * 90.0 + 0.5) / 90.0 + 5.0;
        float a = n(q * 3.0) * 0.6 + n(q * 8.0) * 0.27 + n(q * 21.0) * 0.13, b = n(q * 6.0 + 9.0), grain = h(floor(q * 90.0));
        vec3 c;
        ${kind === 'world'
          ? `c = a > 0.60 ? vec3(0.85,0.44,0.82) : a > 0.52 ? vec3(1.0,0.62,0.35) : a > 0.49 ? vec3(1.0,0.89,0.60) : a > 0.40 ? vec3(0.12,0.72,0.67) : vec3(0.05,0.50,0.60);
             if (abs(p.y) > 0.88 - 0.1 * b) c = vec3(1.0);
             if (n(q * vec3(4.0, 11.0, 4.0) + 30.0) > 0.72) c = vec3(1.0, 0.96, 0.99);`
          : `c = b < 0.30 ? vec3(0.27,0.22,0.20) : b < 0.35 ? vec3(0.66,0.57,0.49) : a > 0.52 ? vec3(0.56,0.47,0.41) : vec3(0.45,0.38,0.33);
             float k = abs(a - 0.5); if (k < 0.018) c = k < 0.007 ? vec3(1.0,0.88,0.4) : vec3(1.0,0.48,0.12);`}
        float lit = 0.5 + 0.6 * max(0.0, dot(p, normalize(vec3(-0.4, 0.75, 0.55))));
        gl_FragColor = vec4(c * lit * (0.92 + 0.12 * grain), 1.0);
      }`,
  }));
  m.renderOrder = -10;
  return m;
}

/** A lumpy falling rock or ball of ice, with its light painted on. */
export function ball(kind: 'rock' | 'comet') {
  const g = new THREE.IcosahedronGeometry(1, 5), p = g.attributes.position;
  const col = new Float32Array(p.count * 3), v = new THREE.Vector3(), c = new THREE.Color(), sun = new THREE.Vector3(-0.4, 0.75, 0.55).normalize();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n = noise3(v.x * 3 + 9, v.y * 3 + 9, v.z * 3 + 9, 3), f = noise3(v.x * 9 + 30, v.y * 9 + 30, v.z * 9 + 30, 4);
    const lit = 0.4 + 0.75 * Math.max(0, v.dot(sun));
    if (kind === 'comet') c.set(f > 0.55 ? '#ffffff' : n > 0.5 ? '#a5e4ff' : '#63b8f0');
    else {
      c.set(f < 0.36 ? '#4b403b' : n > 0.55 ? '#a08a78' : '#7d6a5d');
      if (f < 0.36) v.multiplyScalar(0.97);
      v.multiplyScalar(0.86 + n * 0.28);
    }
    c.multiplyScalar(lit);
    p.setXYZ(i, v.x, v.y, v.z);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true }));
}

function galaxy(n: number, hue: number) {
  const pos: number[] = [], col: number[] = [], c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const r = Math.random() ** 1.6, arm = Math.floor(Math.random() * 4) * (Math.PI / 2);
    const a = arm + r * 5 + (Math.random() - 0.5) * (0.9 - r * 0.4), thick = (Math.random() - 0.5) * 0.12 * (1.2 - r);
    pos.push(Math.cos(a) * r, thick, Math.sin(a) * r);
    c.setHSL((hue + (r < 0.2 ? 0.12 : 0.62 + Math.random() * 0.25)) % 1, 0.8, r < 0.2 ? 0.75 : 0.55 + Math.random() * 0.2);
    col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const dots = new THREE.Points(g, new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, map: softDot(), vertexColors: true, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
  dots.renderOrder = -10;
  dots.frustumCulled = false;
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: '#ffe2a8', transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
  core.scale.setScalar(0.55);
  core.renderOrder = -11;
  const spin = new THREE.Group(), tilt = new THREE.Group();
  spin.add(dots, core);
  tilt.add(spin);
  tilt.rotation.set(0.9, 0, 0.35);
  tilt.userData.flat = true;
  return tilt;
}

/** Another universe: a glowing bubble packed with galaxies. */
function universe() {
  const all = new THREE.Group();
  for (let i = 0; i < 14; i++) {
    const g = galaxy(450, i / 14), a = i * 2.4, r = i === 0 ? 0 : 0.35 + (i / 14) * 0.6;
    g.position.set(Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 0.5);
    g.scale.setScalar(i === 0 ? 0.45 : 0.18 + Math.random() * 0.16);
    g.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    all.add(g);
  }
  const bubble = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 48, 32),
    new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec3 n; varying vec3 e; void main(){ n = normalize(normalMatrix*normal); vec4 m = modelViewMatrix*vec4(position,1.0); e = normalize(-m.xyz); gl_Position = projectionMatrix*m; }',
      fragmentShader: `varying vec3 n; varying vec3 e;
        void main(){ float r = 1.0 - abs(dot(n,e)); vec3 c = 0.5 + 0.5*cos(6.283*(r*1.3 + vec3(0.0,0.33,0.67)) + n.y*3.0);
          gl_FragColor = vec4(mix(vec3(0.10,0.02,0.25), c, pow(r, 1.6)), 0.55 + 0.4*r); }`,
    }),
  );
  bubble.renderOrder = -12;
  all.add(bubble);
  return all;
}
