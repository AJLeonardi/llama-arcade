// Blocky models: the skydiver (with poses and stunt spins), the parachute, the balloon and the plane.
// Units are metres. Everything faces +z.
import * as THREE from 'three';

const mats = new Map<string, THREE.MeshLambertMaterial>();
function mat(c: string) {
  let m = mats.get(c);
  if (!m) mats.set(c, (m = new THREE.MeshLambertMaterial({ color: c })));
  return m;
}
function box(parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, c: string) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function pivot(parent: THREE.Object3D, x: number, y: number, z: number) {
  const p = new THREE.Object3D();
  p.position.set(x, y, z);
  parent.add(p);
  return p;
}
/** A thin box from a to b (ropes and parachute lines). */
function line(parent: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, c: string, t = 0.04) {
  const d = b.clone().sub(a);
  const m = box(parent, t, d.length(), t, 0, 0, 0, c);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}

// ------------------------------------------------------------------ the skydiver

export type Pose = 'stand' | 'sit' | 'freefall' | 'hang' | 'cheer';

export interface Diver {
  root: THREE.Group;
  /** Turns the whole body for the pose (pivot at the belly). */
  tilt: THREE.Group;
  /** Stunt spins, inside the tilt. */
  spin: THREE.Group;
  arms: THREE.Object3D[];
  legs: THREE.Object3D[];
}

const SUIT = '#ff7b1c', SUIT2 = '#1d6fb8', SKIN = '#f1c27d', HELMET = '#ffffff', PACK = '#2b2d42';

export function buildDiver(): Diver {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.position.y = 1.0;
  root.add(tilt);
  const spin = new THREE.Group();
  tilt.add(spin);
  const body = new THREE.Group();
  body.position.y = -1.0;
  spin.add(body);

  const legs: THREE.Object3D[] = [];
  const arms: THREE.Object3D[] = [];
  for (const s of [1, -1]) {
    const p = pivot(body, s * 0.17, 0.8, 0);
    box(p, 0.3, 0.45, 0.32, 0, -0.2, 0, SUIT2);
    box(p, 0.28, 0.35, 0.3, 0, -0.6, 0, SUIT);
    box(p, 0.3, 0.12, 0.42, 0, -0.74, 0.05, '#222222');
    legs.push(p);
  }
  box(body, 0.66, 0.62, 0.36, 0, 1.11, 0, SUIT);
  box(body, 0.68, 0.12, 0.38, 0, 0.95, 0, SUIT2); // belt
  box(body, 0.5, 0.55, 0.22, 0, 1.13, -0.28, PACK); // parachute pack
  for (const s of [1, -1]) {
    const p = pivot(body, s * 0.44, 1.38, 0);
    box(p, 0.22, 0.3, 0.26, 0, -0.12, 0, SUIT);
    box(p, 0.2, 0.36, 0.24, 0, -0.44, 0, SUIT2);
    box(p, 0.18, 0.12, 0.2, 0, -0.66, 0, SKIN);
    arms.push(p);
  }
  const head = pivot(body, 0, 1.68, 0);
  box(head, 0.5, 0.5, 0.48, 0, 0, 0, SKIN);
  box(head, 0.56, 0.24, 0.54, 0, 0.18, -0.01, HELMET);
  box(head, 0.56, 0.36, 0.14, 0, 0.04, -0.22, HELMET);
  box(head, 0.46, 0.13, 0.05, 0, 0.03, 0.255, '#4dd0ff'); // goggles
  box(head, 0.5, 0.04, 0.04, 0, 0.03, 0.25, '#222222');
  box(head, 0.18, 0.05, 0.03, 0, -0.14, 0.245, '#b5463a'); // smile
  return { root, tilt, spin, arms, legs };
}

/** Puts the diver in a pose; `t` is time (seconds) for wiggles, `flap` waves the arms and legs. */
export function pose(d: Diver, p: Pose, t: number, flap = false) {
  const w = Math.sin(t * 9) * 0.06;
  let tilt = 0, armZ = 0.1, armX = 0, legZ = 0.05, legX = 0;
  switch (p) {
    case 'stand':
      armZ = 0.08;
      break;
    case 'sit':
      legX = -1.4;
      armX = -0.4;
      break;
    case 'freefall': // belly to the earth, arms and legs out like a starfish
      tilt = Math.PI / 2;
      armZ = 1.3 + w;
      armX = -0.5;
      legZ = 0.35 - w;
      legX = 0.5;
      break;
    case 'hang':
      armZ = 2.6;
      legX = Math.sin(t * 2) * 0.15;
      break;
    case 'cheer':
      armZ = 2.7 + Math.sin(t * 10) * 0.25;
      break;
  }
  if (flap) {
    armZ += Math.sin(t * 22) * 0.6;
    legZ += Math.sin(t * 22) * 0.4;
  }
  d.tilt.rotation.x = tilt;
  d.arms.forEach((a, i) => {
    const s = i === 0 ? 1 : -1;
    a.rotation.set(armX, 0, s * armZ);
  });
  d.legs.forEach((l, i) => {
    const s = i === 0 ? 1 : -1;
    l.rotation.set(legX * (p === 'hang' ? (i ? 1 : -1) : 1), 0, s * legZ);
  });
}

// ------------------------------------------------------------------ the parachute

const CHUTE_COLORS = ['#ff4d6d', '#ffd43b', '#4dabf7', '#69db7c', '#ffd43b', '#ff4d6d', '#9775fa'];

export function buildChute() {
  const g = new THREE.Group();
  const cells = 7, span = 10, top = 7.5;
  const shoulder = new THREE.Vector3(0, 1.55, 0);
  for (let i = 0; i < cells; i++) {
    const x = -span / 2 + (span / cells) * (i + 0.5);
    const y = top - 0.09 * x * x;
    const cell = box(g, span / cells + 0.05, 0.7, 3.2, x, y, 0, CHUTE_COLORS[i]);
    cell.rotation.z = -Math.atan(0.18 * x) * 0.9;
    for (const z of [-1.3, 1.3]) line(g, new THREE.Vector3(x, y - 0.35, z), shoulder, '#eeeeee', 0.03);
  }
  return g;
}

// ------------------------------------------------------------------ the balloon

export function buildBalloon() {
  const g = new THREE.Group();
  // The basket you stand on: a little platform with rails.
  box(g, 2.6, 0.3, 2.6, 0, -0.15, 0, '#a0673d');
  for (const [x, z] of [[1.25, 0], [-1.25, 0], [0, 1.25], [0, -1.25]]) {
    box(g, x ? 0.1 : 2.6, 0.1, x ? 2.6 : 0.1, x, 1.0, z, '#7a4a2a');
  }
  for (const x of [-1.25, 1.25]) for (const z of [-1.25, 1.25]) box(g, 0.1, 1.0, 0.1, x, 0.5, z, '#7a4a2a');
  const envelope = new THREE.Group();
  envelope.position.y = 16;
  g.add(envelope);
  const skin = new THREE.Mesh(
    new THREE.IcosahedronGeometry(9, 1),
    new THREE.MeshLambertMaterial({ color: '#ff8fc7', flatShading: true }),
  );
  skin.position.y = 9;
  skin.scale.set(1, 1.15, 1);
  envelope.add(skin);
  for (const x of [-1.25, 1.25]) for (const z of [-1.25, 1.25]) {
    line(g, new THREE.Vector3(x, 1, z), new THREE.Vector3(x * 2.2, 16.5, z * 2.2), '#dddddd', 0.05);
  }
  return { group: g, envelope };
}

// ------------------------------------------------------------------ the plane

export function buildPlane() {
  const g = new THREE.Group();
  box(g, 2.6, 2.6, 15, 0, 2.2, 0, '#f8f9fa'); // body
  box(g, 2.65, 0.5, 15.05, 0, 1.6, 0, '#1d6fb8'); // stripe
  box(g, 2.2, 2.0, 1.5, 0, 2.1, 8.2, '#e9ecef'); // nose
  box(g, 2.0, 0.7, 0.3, 0, 2.9, 8.9, '#4dd0ff'); // windscreen
  box(g, 20, 0.35, 2.6, 0, 3.4, 2, '#f8f9fa'); // wing
  box(g, 7, 0.3, 1.6, 0, 2.8, -6.8, '#f8f9fa'); // tail plane
  box(g, 0.3, 3, 1.8, 0, 4.6, -6.6, '#1d6fb8'); // tail fin
  box(g, 0.1, 1.8, 1.4, 1.32, 2.2, -2, '#333333'); // the open door (right side)
  const props: THREE.Object3D[] = [];
  for (const x of [-4.5, 4.5]) {
    box(g, 1.1, 1.1, 3, x, 3.1, 3.2, '#adb5bd');
    const p = pivot(g, x, 3.1, 4.8);
    box(p, 3.4, 0.25, 0.08, 0, 0, 0, '#333333');
    props.push(p);
  }
  for (const x of [-1.6, 1.6]) box(g, 0.3, 1.0, 0.6, x, 0.5, 1, '#333333'); // wheels
  box(g, 0.3, 0.9, 0.6, 0, 0.45, 6.5, '#333333');
  return { group: g, props };
}
