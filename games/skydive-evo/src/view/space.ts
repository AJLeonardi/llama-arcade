// The view from high up, in kilometres: the Earth (it spins, so with time sped up you can watch a day go by),
// its glowing air, the Moon, the Sun, the planets you fly past, and far out the Milky Way, Andromeda and more
// galaxies. main.ts draws this first, then the near scene (you, the balloon) on top. The airport is at the top of
// the Earth, at (0, EARTH_R, 0), and the balloon goes up +y, which here is also straight up out of the Milky Way.
//
// Two layers, so near and very far things don't fight over depth: `deep` (stars, galaxies: drawn in order, no
// depth test) and then `scene` (the Earth, Moon, Sun and planets).
import * as THREE from 'three';
import { rng } from '../sim/dive';
import { flybyAt, LIGHT_YEAR, type FlybyId } from '../sim/heights';
import { buildFlybys, galaxy, LY_KM, type FlybyModel } from './planets';

export const EARTH_R = 6371; // km
const MOON_D = 384_400, MOON_R = 1737;

function earthTexture() {
  const W = 1024, H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#1c5fb0';
  g.fillRect(0, 0, W, H);
  const r = rng(3);
  // Land: blobby continents made of overlapping circles.
  const lands = ['#4c9a3a', '#5aa846', '#8a7a46', '#3f8a35'];
  for (let k = 0; k < 9; k++) {
    let x = r() * W, y = H * 0.2 + r() * H * 0.6;
    const col = lands[k % lands.length];
    for (let i = 0; i < 60; i++) {
      x += (r() - 0.5) * 40;
      y += (r() - 0.5) * 30;
      g.fillStyle = col;
      g.beginPath();
      g.arc(((x % W) + W) % W, Math.max(20, Math.min(H - 20, y)), 10 + r() * 26, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Ice at the poles.
  g.fillStyle = '#f1f3f5';
  g.fillRect(0, 0, W, 26);
  g.fillRect(0, H - 30, W, 30);
  // Clouds.
  g.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 160; i++) {
    g.beginPath();
    g.ellipse(r() * W, r() * H, 10 + r() * 40, 4 + r() * 10, 0, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A sphere of dots around the camera (radius 1000 km; drawn first with no depth test, so it's "the sky"). */
function skyDots(n: number, seed: number, colors: string[], size: number) {
  const r = rng(seed);
  const pts: number[] = [], col: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(1000);
    pts.push(v.x, v.y, v.z);
    c.set(colors[i % colors.length]);
    col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mat = new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, transparent: true, depthTest: false, depthWrite: false });
  const p = new THREE.Points(g, mat);
  p.frustumCulled = false;
  return { points: p, mat };
}

/** 0 at log10(a), 1 at log10(b) (heights in metres), smooth in between. */
function ramp(h: number, a: number, b: number) {
  const t = (Math.log10(Math.max(1, h)) - a) / (b - a);
  return Math.max(0, Math.min(1, t));
}

/** Where you're drawn, at most: past this the numbers get too big to square (Infinity), and it all looks the same. */
const MAX_DRAW_M = 1e33;

export class SpaceView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 1, 1e7);
  private readonly deep = new THREE.Scene();
  private readonly deepCam = new THREE.PerspectiveCamera(60, 1, 1, 1e36);
  private readonly earth: THREE.Mesh;
  private readonly globe: THREE.Group;
  private readonly moon: THREE.Mesh;
  private readonly stars;
  private readonly specks;
  private readonly milkyWay: THREE.Points;
  private readonly cluster: THREE.Group;
  private readonly flybys: Map<FlybyId, FlybyModel>;
  private readonly v = new THREE.Vector3();

  constructor() {
    const s = this.scene;
    s.add(new THREE.AmbientLight(0xffffff, 0.35));
    const sun = new THREE.DirectionalLight(0xffffff, 3);
    sun.position.set(1, 0.6, 0.4);
    s.add(sun);

    // A tilted holder turns the texture's equator to face up, so the airport is somewhere green-and-blue,
    // not on the ice cap. The Earth spins inside it.
    this.globe = new THREE.Group();
    s.add(this.globe);
    const holder = new THREE.Group();
    holder.rotation.z = -Math.PI / 2;
    this.globe.add(holder);
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(EARTH_R, 96, 48), new THREE.MeshLambertMaterial({ map: earthTexture() }));
    holder.add(this.earth);
    const air = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_R * 1.025, 64, 32),
      new THREE.MeshBasicMaterial({ color: '#6fb6ff', transparent: true, opacity: 0.28, side: THREE.BackSide, depthWrite: false }),
    );
    this.globe.add(air);

    const moon = (this.moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 48, 24), new THREE.MeshLambertMaterial({ color: '#c9c9c9' })));
    moon.position.set(MOON_D * 0.5, MOON_D * 0.8, -MOON_D * 0.33);
    s.add(moon);
    for (let i = 0; i < 12; i++) {
      const r = rng(20 + i);
      const crater = new THREE.Mesh(new THREE.SphereGeometry(MOON_R * (0.12 + r() * 0.12), 12, 8), new THREE.MeshLambertMaterial({ color: '#9a9a9a' }));
      const dir = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      crater.position.copy(dir.multiplyScalar(MOON_R * 0.93));
      moon.add(crater);
    }

    // The Sun: a glowing ball far away, in the same direction as the light.
    const sunBall = new THREE.Mesh(new THREE.SphereGeometry(40_000, 24, 12), new THREE.MeshBasicMaterial({ color: '#fff3b0' }));
    sunBall.position.set(1, 0.6, 0.4).normalize().multiplyScalar(6e6);
    s.add(sunBall);

    // ---- the deep layer, drawn in this order
    // Stars in our part of the galaxy, and (out between the galaxies) faint far-away galaxies instead.
    this.stars = skyDots(1500, 9, ['#ffffff', '#ffffff', '#ffe8c2', '#cfe3ff'], 2);
    this.specks = skyDots(900, 10, ['#9ec5ff', '#ffd8a8', '#ffb3d9', '#ffffff'], 1.6);
    this.deep.add(this.stars.points, this.specks.points);
    // The Milky Way: we're 26,000 light-years from its middle, in its flat disc (the y = 0 plane here).
    this.milkyWay = galaxy(9000, 5, '#fff3c4', '#a9c8ff');
    this.milkyWay.scale.setScalar(52_000 * LY_KM);
    this.milkyWay.position.set(-26_000 * LY_KM, 0, 0);
    this.deep.add(this.milkyWay);
    // The Virgo Cluster, far up: lots of little galaxies.
    this.cluster = new THREE.Group();
    const r = rng(77);
    for (let i = 0; i < 60; i++) {
      const gx = galaxy(160, 100 + i, '#fff1c9', ['#9ec5ff', '#ffd8a8', '#ffffff'][i % 3]);
      gx.scale.setScalar((30_000 + r() * 90_000) * LY_KM);
      gx.position.set((r() - 0.5) * 2e7 * LY_KM, (r() - 0.5) * 1e7 * LY_KM, (r() - 0.5) * 2e7 * LY_KM);
      gx.rotation.set(r() * 3, r() * 3, r() * 3);
      this.cluster.add(gx);
    }
    this.cluster.position.set(1.5e7 * LY_KM, 5.4e7 * LY_KM, -2e7 * LY_KM);
    this.deep.add(this.cluster);

    // Things to fly past.
    this.flybys = buildFlybys();
    for (const f of this.flybys.values()) (f.deep ? this.deep : this.scene).add(f.obj);
  }

  /**
   * Places the space cameras at `heightM` metres above the airport, turned like the near camera, with
   * `offset` (metres) from the player to the camera.
   */
  update(heightM: number, near: THREE.PerspectiveCamera, offset: THREE.Vector3, gameTime: number, starAlpha: number) {
    const cam = this.camera;
    const h = Math.min(heightM, MAX_DRAW_M) / 1000;
    cam.position.set(offset.x / 1000, EARTH_R + h + offset.y / 1000, offset.z / 1000);
    cam.quaternion.copy(near.quaternion);
    cam.fov = near.fov;
    cam.aspect = near.aspect;
    cam.near = Math.max(0.5, h * 0.3);
    cam.far = (EARTH_R + h) * 2 + 8e6;
    this.earth.rotation.y = 2.2 + ((gameTime / 86_400) % 1) * Math.PI * 2; // 2.2: start over the coast
    // Far away the Earth and Moon would be specks: keep them a little ball you can find (until past the Moon).
    const minSize = (r: number, d: number, deg: number) => {
      const want = d < 5e6 ? deg : deg * Math.sqrt(5e6 / d);
      return Math.max(1, (Math.tan((want * Math.PI) / 180) * d) / r);
    };
    this.globe.scale.setScalar(minSize(EARTH_R, cam.position.length(), 1.5));
    this.moon.scale.setScalar(minSize(MOON_R, cam.position.distanceTo(this.moon.position), 0.8));

    // The one thing you're flying past: placed in front of the camera, sliding down the screen as you go up.
    for (const f of this.flybys.values()) f.obj.visible = false;
    const fb = flybyAt(heightM);
    if (fb) {
      const f = this.flybys.get(fb.flyby.id)!;
      const S = f.radius * 3.2;
      const fwd = this.v.set(0, 0, -1).applyQuaternion(cam.quaternion);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
      f.obj.visible = true;
      f.obj.position.copy(cam.position).addScaledVector(fwd, S).addScaledVector(right, S * 0.45).addScaledVector(up, (1 - 2 * fb.p) * S * 1.7);
      if (f.spin) f.spin.rotation.y = gameTime * 1e-4;
      if (f.deep) f.obj.quaternion.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(1.1, 0, 0.4)));
      else {
        cam.near = Math.min(cam.near, S * 0.2);
        cam.far = Math.max(cam.far, S * 10);
      }
    }
    cam.updateProjectionMatrix();

    // The deep layer: same place and direction; huge range is fine there, nothing in it is depth-tested.
    const d = this.deepCam;
    d.position.copy(cam.position);
    d.quaternion.copy(cam.quaternion);
    d.fov = cam.fov;
    d.aspect = cam.aspect;
    d.updateProjectionMatrix();
    this.stars.points.position.copy(cam.position);
    this.specks.points.position.copy(cam.position);
    const ly = heightM / LIGHT_YEAR;
    // Our galaxy's stars thin out once you're above it (thousands of light-years); far galaxies show instead.
    this.stars.mat.opacity = starAlpha * (1 - 0.85 * ramp(ly, 3, 4.5));
    this.specks.mat.opacity = ramp(ly, 4.5, 6.5) * 0.9;
    (this.milkyWay.material as THREE.PointsMaterial).opacity = ramp(ly, 1.5, 3.2);
    this.milkyWay.visible = ly > 30;
    this.cluster.visible = ly > 1e6;
  }

  render(renderer: THREE.WebGLRenderer) {
    renderer.render(this.deep, this.deepCam);
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
  }
}
