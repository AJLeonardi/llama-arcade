// The view from high up, in kilometres: the Earth (it spins, so with time sped up you can watch a day go by),
// its glowing air, the Moon, the Sun and stars. main.ts draws this first, then the near scene (you, the balloon)
// on top. The airport is at the top of the Earth, at (0, EARTH_R, 0).
import * as THREE from 'three';
import { rng } from '../sim/dive';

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

export class SpaceView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(60, 1, 1, 1e7);
  private readonly earth: THREE.Mesh;
  private readonly globe: THREE.Group;
  private readonly moon: THREE.Mesh;
  private readonly stars: THREE.Points;
  private readonly starMat: THREE.PointsMaterial;

  constructor() {
    const s = this.scene;
    s.add(new THREE.AmbientLight(0xffffff, 0.25));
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

    const moon = this.moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 48, 24), new THREE.MeshLambertMaterial({ color: '#c9c9c9' }));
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

    // Stars on a big sphere that follows the camera.
    const r = rng(9);
    const pts: number[] = [];
    for (let i = 0; i < 1500; i++) {
      const v = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize();
      pts.push(v.x, v.y, v.z);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    this.starMat = new THREE.PointsMaterial({ color: '#ffffff', size: 2, sizeAttenuation: false, transparent: true, depthWrite: false });
    this.stars = new THREE.Points(sg, this.starMat);
    this.stars.frustumCulled = false;
    s.add(this.stars);
  }

  /**
   * Places the space camera at `heightM` metres above the airport, turned like the near camera, with
   * `offset` (metres) from the player to the camera.
   */
  update(heightM: number, near: THREE.PerspectiveCamera, offset: THREE.Vector3, gameTime: number, starAlpha: number) {
    const cam = this.camera;
    const h = heightM / 1000;
    cam.position.set(offset.x / 1000, EARTH_R + h + offset.y / 1000, offset.z / 1000);
    cam.quaternion.copy(near.quaternion);
    cam.fov = near.fov;
    cam.aspect = near.aspect;
    cam.near = Math.max(0.5, h * 0.3);
    cam.far = (EARTH_R + h) * 2 + 8e6;
    cam.updateProjectionMatrix();
    this.earth.rotation.y = 2.2 + (gameTime / 86_400) * Math.PI * 2; // 2.2: start over the coast
    // Really far away the Earth and Moon would be specks: keep them at least a little ball you can find.
    const minSize = (r: number, d: number, deg: number) => Math.max(1, (Math.tan((deg * Math.PI) / 180) * d) / r);
    this.globe.scale.setScalar(minSize(EARTH_R, cam.position.length(), 1.5));
    this.moon.scale.setScalar(minSize(MOON_R, cam.position.distanceTo(this.moon.position), 0.8));
    this.stars.position.copy(cam.position);
    this.stars.scale.setScalar(cam.far * 0.9);
    this.starMat.opacity = starAlpha;
  }
}
