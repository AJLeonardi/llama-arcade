// The things the balloon flies past (planets, a star, the Andromeda galaxy) and the galaxies far out.
// Sizes are real, in kilometres. Textures are drawn in code.
import * as THREE from 'three';
import { canvasTexture } from '../../../../shared/textures';
import { rng } from '../sim/dive';
import type { FlybyId } from '../sim/heights';
import { LIGHT_YEAR } from '../sim/heights';

export const LY_KM = LIGHT_YEAR / 1000;

/** Horizontal bands of colour (Jupiter, Saturn), with wobbly edges. */
function bands(colors: string[], extra?: (g: CanvasRenderingContext2D, s: number) => void) {
  return canvasTexture(256, (g, s) => {
    const r = rng(colors.length * 7);
    const n = colors.length * 3;
    for (let i = 0; i < n; i++) {
      g.fillStyle = colors[i % colors.length];
      const y = (i / n) * s, hgt = s / n + 2;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= s; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 2 * r());
      g.lineTo(s, y + hgt);
      g.lineTo(0, y + hgt);
      g.fill();
    }
    extra?.(g, s);
  }, false);
}
/** A plain colour with blotches (Mars, Neptune, Pluto). */
function blotchy(base: string, spots: string[], extra?: (g: CanvasRenderingContext2D, s: number) => void) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = base;
    g.fillRect(0, 0, s, s);
    const r = rng(base.length + spots.length * 13);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = spots[i % spots.length];
      g.globalAlpha = 0.35 + r() * 0.4;
      g.beginPath();
      g.ellipse(r() * s, s * 0.1 + r() * s * 0.8, 4 + r() * 22, 3 + r() * 12, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
    extra?.(g, s);
  }, false);
}

function ball(radius: number, map: THREE.Texture) {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), new THREE.MeshLambertMaterial({ map }));
}
function ring(inner: number, outer: number, color: string, opacity: number) {
  const m = new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, 96),
    new THREE.MeshLambertMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

export interface FlybyModel {
  obj: THREE.Object3D;
  /** How big it is (km), for how far away to put it. */
  radius: number;
  /** Drawn with the galaxies (no lighting, no depth) rather than with the Earth and Moon. */
  deep: boolean;
  spin?: THREE.Object3D;
}

/** A spiral galaxy made of glowing dots, radius 1 (scale it up). */
export function galaxy(n: number, seed: number, core: string, arm: string, pink = '#ff8fc7') {
  const r = rng(seed);
  const pos: number[] = [], col: number[] = [];
  const cCore = new THREE.Color(core), cArm = new THREE.Color(arm), cPink = new THREE.Color(pink), c = new THREE.Color();
  const g = () => (r() + r() + r() - 1.5) / 1.5; // roughly bell-shaped, -1..1
  for (let i = 0; i < n; i++) {
    if (i < n * 0.25) {
      // The bulge in the middle.
      const d = Math.pow(r(), 1.5) * 0.18;
      const v = new THREE.Vector3(g(), g() * 0.6, g()).normalize().multiplyScalar(d);
      pos.push(v.x, v.y, v.z);
      c.copy(cCore);
    } else {
      // Two arms winding out in a spiral.
      const t = 0.08 + Math.pow(r(), 0.7) * 0.92;
      const a = (i % 2) * Math.PI + Math.log(t) / 0.28 + g() * 0.35;
      const spread = 0.04 + t * 0.06;
      pos.push(Math.cos(a) * t + g() * spread, g() * 0.02 * (1.2 - t), Math.sin(a) * t + g() * spread);
      c.copy(cCore).lerp(cArm, Math.min(1, t * 1.6));
      if (r() < 0.06) c.copy(cPink);
    }
    col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const p = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false,
    }),
  );
  p.frustumCulled = false;
  return p;
}

export function buildFlybys(): Map<FlybyId, FlybyModel> {
  const m = new Map<FlybyId, FlybyModel>();

  const mars = ball(3390, blotchy('#c1440e', ['#8a2c08', '#e07a3c', '#5e1e06'], (g, s) => {
    g.fillStyle = '#fff';
    g.fillRect(0, 0, s, 10);
  }));
  m.set('mars', { obj: mars, radius: 3390, deep: false, spin: mars });

  const jup = ball(69_911, bands(['#d8b48a', '#a8774f', '#efdcc0', '#b9865a', '#e5c9a0'], (g, s) => {
    g.fillStyle = '#c0462a';
    g.beginPath();
    g.ellipse(s * 0.65, s * 0.62, 18, 10, 0, 0, Math.PI * 2);
    g.fill();
  }));
  m.set('jupiter', { obj: jup, radius: 69_911, deep: false, spin: jup });

  const saturn = new THREE.Group();
  const satBall = ball(58_232, bands(['#e8d3a2', '#d1b37a', '#f3e6c4', '#c9a86a']));
  saturn.add(satBall);
  const rings = new THREE.Group();
  rings.add(ring(58_232 * 1.24, 58_232 * 1.52, '#cdb48a', 0.55), ring(58_232 * 1.53, 58_232 * 1.95, '#e9d8b0', 0.85), ring(58_232 * 2.03, 58_232 * 2.27, '#bfa77c', 0.6));
  saturn.add(rings);
  saturn.rotation.set(0.45, 0, 0.2);
  m.set('saturn', { obj: saturn, radius: 58_232 * 2.3, deep: false, spin: satBall });

  const uranus = new THREE.Group();
  const uBall = ball(25_362, bands(['#9fe3e8', '#8fd6de', '#b5eef0']));
  uranus.add(uBall, ring(25_362 * 1.6, 25_362 * 1.66, '#d0f4f7', 0.5));
  uranus.rotation.z = 1.7; // it rolls round the Sun on its side
  m.set('uranus', { obj: uranus, radius: 25_362 * 1.7, deep: false, spin: uBall });

  const nep = ball(24_622, blotchy('#3f63d8', ['#2a3fa0', '#6a8cf0', '#ffffff'], (g, s) => {
    g.fillStyle = '#1c2a78';
    g.beginPath();
    g.ellipse(s * 0.4, s * 0.6, 20, 11, 0, 0, Math.PI * 2);
    g.fill();
  }));
  m.set('neptune', { obj: nep, radius: 24_622, deep: false, spin: nep });

  const pluto = ball(1188, blotchy('#d8c3a5', ['#9c7a5b', '#efe3d0'], (g, s) => {
    // The big heart.
    g.fillStyle = '#fbf6ee';
    g.beginPath();
    const x = s * 0.5, y = s * 0.55, k = 26;
    g.moveTo(x, y + k);
    g.bezierCurveTo(x - k * 1.6, y, x - k * 0.6, y - k * 1.1, x, y - k * 0.4);
    g.bezierCurveTo(x + k * 0.6, y - k * 1.1, x + k * 1.6, y, x, y + k);
    g.fill();
  }));
  m.set('pluto', { obj: pluto, radius: 1188, deep: false, spin: pluto });

  // Proxima Centauri: a small red star, glowing.
  const prox = new THREE.Group();
  prox.add(new THREE.Mesh(new THREE.SphereGeometry(107_000, 32, 16), new THREE.MeshBasicMaterial({ color: '#ff7a45' })));
  for (const [k, o] of [[1.4, 0.35], [2.2, 0.15]] as const) {
    prox.add(new THREE.Mesh(
      new THREE.SphereGeometry(107_000 * k, 32, 16),
      new THREE.MeshBasicMaterial({ color: '#ff9a5c', transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }),
    ));
  }
  m.set('proxima', { obj: prox, radius: 107_000 * 1.6, deep: false });

  // Andromeda: a big tilted spiral of dots, 110,000 light-years across.
  const andro = galaxy(5000, 31, '#fff1c9', '#9ec5ff');
  andro.scale.setScalar(110_000 * LY_KM);
  m.set('andromeda', { obj: andro, radius: 110_000 * LY_KM, deep: true });

  for (const f of m.values()) f.obj.visible = false;
  return m;
}
