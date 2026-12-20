// The world near the ground (metres): farmland, the airport with its landing target, clouds, coins, and the
// little shadow under you. All of it sits in `group`, which main.ts moves so the player stays near (0, 0, 0)
// (a "floating origin": at 5 million km up, numbers that big would make the player shake).
import * as THREE from 'three';
import { BoxBatch } from '../../../../shared/boxes';
import { canvasTexture } from '../../../../shared/textures';
import { PLANE_R, rng, type Coin } from '../sim/dive';

function fieldsTexture() {
  return canvasTexture(512, (g) => {
    const r = rng(5);
    const cols = ['#7cb342', '#9ccc65', '#689f38', '#c5b358', '#a1887f', '#8bc34a', '#558b2f', '#d4c27a'];
    const n = 8, s = 512 / n;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        g.fillStyle = cols[Math.floor(r() * cols.length)];
        g.fillRect(i * s, j * s, s, s);
        // Rows in the field.
        g.fillStyle = 'rgba(0,0,0,0.06)';
        for (let k = 4; k < s; k += 8) r() < 0.5 ? g.fillRect(i * s + k, j * s, 3, s) : g.fillRect(i * s, j * s + k, s, 3);
      }
    g.strokeStyle = '#5d4037';
    g.lineWidth = 3;
    for (let i = 0; i <= n; i++) {
      g.beginPath();
      g.moveTo(i * s, 0);
      g.lineTo(i * s, 512);
      g.moveTo(0, i * s);
      g.lineTo(512, i * s);
      g.stroke();
    }
  });
}

function targetTexture() {
  return canvasTexture(512, (g) => {
    const rings = ['#ffffff', '#e03131', '#ffffff', '#e03131', '#ffffff', '#ffd43b'];
    rings.forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(256, 256, 256 * (1 - i / rings.length), 0, Math.PI * 2);
      g.fill();
    });
    g.fillStyle = '#e03131';
    g.font = 'bold 60px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('★', 256, 258);
  });
}

export class WorldView {
  readonly group = new THREE.Group();
  /** Hidden when you're high up (the space view takes over). */
  readonly ground = new THREE.Group();
  readonly clouds: THREE.Mesh;
  private coinMesh: THREE.InstancedMesh | null = null;
  private coinList: Coin[] = [];
  private dummy = new THREE.Object3D();
  readonly shadow: THREE.Mesh;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.group.add(this.ground);

    const fields = fieldsTexture();
    fields.wrapS = fields.wrapT = THREE.RepeatWrapping;
    fields.repeat.set(80, 80);
    fields.anisotropy = 8;
    // Many small tiles, not one giant pair of triangles: those lose depth precision near the camera and the
    // farmland shows through the airport's grass. It also sits a little lower than the grass.
    const land = new THREE.Mesh(new THREE.PlaneGeometry(80_000, 80_000, 80, 80), new THREE.MeshLambertMaterial({ map: fields }));
    land.rotation.x = -Math.PI / 2;
    land.position.y = -0.8;
    this.ground.add(land);

    // The airport: grass, the runway (along the plane's take-off run), buildings, trees.
    const b = new BoxBatch();
    const C = (c: string) => new THREE.Color(c);
    b.add(0, -0.4, 0, 1300, 1, 1300, C('#76b947'));
    const runway = new THREE.Group();
    const a = -0.5; // the runway lies along the plane's circle, where it takes off
    runway.position.set(PLANE_R * Math.cos(a), 0, PLANE_R * Math.sin(a));
    runway.rotation.y = -a;
    const rb = new BoxBatch();
    rb.add(0, 0.15, 0, 34, 0.2, 700, C('#495057'));
    for (let z = -320; z <= 320; z += 40) rb.add(0, 0.27, z, 1.5, 0.05, 18, C('#ffffff'));
    runway.add(new THREE.Mesh(rb.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true })));
    this.ground.add(runway);
    // Hangars and the tower, near the runway.
    b.add(300, 9, -120, 50, 18, 36, C('#adb5bd'));
    b.add(300, 18.5, -120, 52, 1, 38, C('#1d6fb8'));
    b.add(300, 7, -60, 40, 14, 30, C('#ced4da'));
    b.add(240, 15, 40, 8, 30, 8, C('#f1f3f5'));
    b.add(240, 32, 40, 12, 5, 12, C('#4dd0ff'));
    b.add(240, 35, 40, 13, 1, 13, C('#e03131'));
    b.add(200, 3, -160, 30, 6, 16, C('#f08c00')); // café
    // Trees and houses around the edge.
    const r = rng(11);
    for (let i = 0; i < 260; i++) {
      const ang = r() * Math.PI * 2, dist = 160 + r() * 1400;
      const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist;
      if (Math.abs(Math.hypot(x, z) - PLANE_R) < 40 && Math.abs(ang + 0.5) < 0.9) continue; // keep the runway clear
      if (r() < 0.8) {
        const h = 6 + r() * 6;
        b.add(x, h / 2, z, 1.4, h, 1.4, C('#6d4c41'));
        b.add(x, h + 2, z, 7, 6, 7, C(r() < 0.5 ? '#2e7d32' : '#388e3c'));
      } else if (dist > 400) {
        b.add(x, 4, z, 14, 8, 11, C(['#ffe8cc', '#e7f5ff', '#fff3bf'][i % 3]));
        b.add(x, 9, z, 15, 2, 12, C('#c92a2a'));
      }
    }
    this.ground.add(new THREE.Mesh(b.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true })));

    const target = new THREE.Mesh(new THREE.CircleGeometry(40, 48), new THREE.MeshBasicMaterial({ map: targetTexture() }));
    target.rotation.x = -Math.PI / 2;
    target.position.y = 0.3;
    this.ground.add(target);

    // Puffy block clouds, around 700–1,100 m up.
    const cb = new BoxBatch();
    const white = C('#ffffff');
    for (let i = 0; i < 70; i++) {
      const ang = r() * Math.PI * 2, dist = 300 + r() * 5000;
      const x = Math.cos(ang) * dist, z = Math.sin(ang) * dist, y = 700 + r() * 400;
      const n = 3 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) {
        const w = 40 + r() * 70;
        cb.add(x + (r() - 0.5) * 120, y + (r() - 0.5) * 25, z + (r() - 0.5) * 120, w, 18 + r() * 25, w * (0.6 + r() * 0.6), white);
      }
    }
    this.clouds = new THREE.Mesh(cb.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.85 }));
    this.group.add(this.clouds);

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.35, depthWrite: false }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.group.add(this.shadow);
  }

  /** Makes the coin meshes for a new list of coins. */
  setCoins(coins: Coin[]) {
    if (this.coinMesh && this.coinList === coins && this.coinMesh.count === coins.length) return;
    if (this.coinMesh) {
      this.group.remove(this.coinMesh);
      this.coinMesh.dispose();
    }
    this.coinList = coins;
    this.coinMesh = null;
    if (!coins.length) return;
    const geo = new THREE.CylinderGeometry(2.2, 2.2, 0.35, 20);
    const m = new THREE.MeshLambertMaterial({ color: '#ffd43b', emissive: '#b8860b' });
    this.coinMesh = new THREE.InstancedMesh(geo, m, coins.length);
    this.coinMesh.frustumCulled = false;
    this.group.add(this.coinMesh);
  }

  update(t: number, player: THREE.Vector3) {
    if (this.coinMesh) {
      this.coinList.forEach((c, i) => {
        this.dummy.position.set(c.x, c.y, c.z);
        this.dummy.rotation.set(0.6, t * 3 + i, 0, 'YXZ');
        this.dummy.scale.setScalar(c.taken ? 0 : 1);
        this.dummy.updateMatrix();
        this.coinMesh!.setMatrixAt(i, this.dummy.matrix);
      });
      this.coinMesh.instanceMatrix.needsUpdate = true;
    }
    const h = player.y;
    this.shadow.visible = h < 400;
    this.shadow.position.set(player.x, 0.4, player.z);
    this.shadow.scale.setScalar(0.8 + h * 0.01);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.4 * (1 - h / 400);
  }
}
