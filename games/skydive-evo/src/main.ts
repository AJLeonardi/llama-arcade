// Skydiving Simulator Evo: ride the plane up to 5,000 ft and jump, or ride a helium balloon past the Kármán line
// (as high as 5 million km, with time sped up) and jump from there. Steer to grab coins, do stunts, pull the
// parachute and land on the target. Every jump's points are stars, and stars unlock new stunts.
import * as THREE from 'three';
import { BUILD, startPwa, reloadForUpdate } from '../../../shared/pwa';
import { gameStorage } from '../../../shared/storage';
import { goToArcade } from '../../../shared/home';
import { Controls } from '../../../shared/controls';
import { Confetti } from '../../../shared/confetti';
import { Dive, PULL_MAX, type DiveEvent, type Input, type Start, type TimeMode } from './sim/dive';
import { altitudeText, KARMAN, speedText, timeText } from './sim/heights';
import { newlyUnlocked, unlockedStunts, type Stunt } from './sim/stunts';
import { buildBalloon, buildChute, buildDiver, buildPlane, pose } from './view/models';
import { SpaceView } from './view/space';
import { WorldView } from './view/world';
import { sfx, unlock } from './ui/sfx';
import { UI, type ResultLine } from './ui/ui';

interface Save {
  stars: number;
  bestHeight: number;
  jumps: number;
}
const store = gameStorage('skydive-evo');
const loaded = store.load<Partial<Save>>('save') ?? {};
const save: Save = {
  stars: Math.max(0, Number(loaded.stars) || 0),
  bestHeight: Math.max(0, Number(loaded.bestHeight) || 0),
  jumps: Math.max(0, Number(loaded.jumps) || 0),
};
const persist = () => store.save('save', save);

// ---------------------------------------------------------------- renderer, scenes

const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.autoClear = false;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 40_000);
scene.add(new THREE.HemisphereLight(0xeaf6ff, 0x6a8a50, 2.2));
const sunLight = new THREE.DirectionalLight(0xffffff, 1.8);
sunLight.position.set(300, 600, 200);
scene.add(sunLight);
const fog = new THREE.Fog(0x7ec8f5, 4000, 90_000);
scene.fog = fog;
const space = new SpaceView();
const world = new WorldView(scene);
const confetti = new Confetti(scene);
/** Above this the round Earth is drawn instead of the flat farmland. */
const SPACE_AT = 25_000;

const diver = buildDiver();
scene.add(diver.root);
const chute = buildChute();
chute.visible = false;
diver.root.add(chute);
const balloon = buildBalloon();
world.group.add(balloon.group);
const plane = buildPlane();
world.group.add(plane.group);

// Wind streaks rushing past in free fall.
const STREAKS = 36;
const streaks = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.03, 2.5, 0.03),
  new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false }),
  STREAKS,
);
streaks.frustumCulled = false;
scene.add(streaks);
const streakPos = Array.from({ length: STREAKS }, () => new THREE.Vector3((Math.random() - 0.5) * 24, (Math.random() - 0.5) * 30, (Math.random() - 0.5) * 24));
// Cartoon fire when you come screaming down from space: a glowing ball under you and flames trailing up.
const flames = new THREE.Group();
const fireMat = (c: string, o: number) =>
  new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
const fireBall = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 10), fireMat('#ff9a1a', 0.7));
fireBall.scale.set(1.2, 0.5, 1.2);
fireBall.position.y = 0.4;
flames.add(fireBall);
const tongues: THREE.Mesh[] = [];
['#ff5a1a', '#ffb31a', '#ff7a1a', '#ffd84d', '#ff4d1a'].forEach((c, i) => {
  const a = (i / 5) * Math.PI * 2;
  const m = new THREE.Mesh(new THREE.ConeGeometry(0.5, 4, 8), fireMat(c, 0.55));
  m.position.set(Math.cos(a) * 1.1, 2.4, Math.sin(a) * 1.1);
  flames.add(m);
  tongues.push(m);
});
flames.visible = false;
scene.add(flames);

function fit() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', fit);
fit();

// ---------------------------------------------------------------- state

type Mode = 'title' | 'play' | 'pause' | 'results';
let mode: Mode = 'title';
let dive = new Dive('plane');
/** The time button picked (x1…x1000, or light speed), and the clock speed it gives right now. */
let timeMode: TimeMode = 1;
let timeScale = 1;
let landedFor = 0;
let updateReady = false;
let coinCount = 0;
let lastHint = 0; // time of the last jump, for showing the first hint
const ui = new UI();
const controls = new Controls(canvas, ui.action);
const cam = { yaw: 0, pitch: 0.9, dist: 9, zoom: 1, pitchOff: 0 };

function startDive(how: Start) {
  dive = new Dive(how, (Date.now() & 0xffff) + 1);
  timeMode = 1;
  timeScale = 1;
  landedFor = 0;
  coinCount = 0;
  cam.pitchOff = 0;
  cam.zoom = 1;
  cam.yaw = how === 'plane' ? dive.heading : 0;
  world.setCoins(dive.coins);
  mode = 'play';
  controls.enabled = true;
  controls.reset();
  ui.showPlay();
  ui.toast(how === 'plane' ? '✈️ Off we go! Up to 5,000 ft!' : '🎈 Hold on! Up, up and away!');
}

function goTitle() {
  if (updateReady) return reloadForUpdate();
  mode = 'title';
  controls.enabled = false;
  dive = new Dive('plane');
  for (let i = 0; i < 40; i++) dive.step(1, { x: 0, z: 0 }); // the plane already up and circling
  ui.starsForList = save.stars;
  ui.showTitle(save.stars, save.bestHeight ? altitudeText(save.bestHeight) : 'none yet');
}

ui.onStart = (how) => {
  unlock();
  sfx.click();
  startDive(how);
};
ui.onStunt = (s) => tryStunt(s);
ui.onTime = (s) => {
  timeMode = s;
  if (dive.stopped) dive.toggleStop(); // picking a speed means "go"
  s === 'light' ? sfx.whoosh() : sfx.click();
};
ui.onStop = () => {
  const stopped = dive.toggleStop();
  sfx.click();
  if (!stopped) ui.toast('▶ Up, up and away!'); // when stopped, the hint says what to do
};
ui.onResume = () => {
  mode = 'play';
  controls.enabled = true;
  ui.showPause(false);
};
ui.onQuit = () => goTitle();
ui.onArcade = () => goToArcade();
ui.onUpdate = () => reloadForUpdate();
ui.pauseBtn.addEventListener('click', () => pause());
canvas.addEventListener('pointerdown', () => unlock());

function pause() {
  if (mode !== 'play') return;
  mode = 'pause';
  controls.enabled = false;
  controls.reset();
  ui.showPause(true);
}

function tryStunt(s: Stunt) {
  if (mode !== 'play' || !unlockedStunts(save.stars).includes(s)) return;
  if (dive.doStunt(s)) sfx.stunt();
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape' || e.code === 'KeyP') return mode === 'pause' ? ui.onResume() : pause();
  if (mode !== 'play') return;
  const s = unlockedStunts(save.stars).find((q) => q.key === e.key);
  if (s) tryStunt(s);
  if (e.code === 'KeyT') {
    const opts: TimeMode[] = [1, 10, 100, 1000].filter((v) => v <= dive.maxTimeScale);
    if (dive.canLight) opts.push('light');
    timeMode = opts[(opts.indexOf(timeMode) + 1) % opts.length] ?? 1;
  }
  if (e.code === 'KeyX' && dive.phase === 'balloon') ui.onStop();
});
document.addEventListener('visibilitychange', () => document.hidden && pause());

// ---------------------------------------------------------------- events

function handle(events: DiveEvent[]) {
  for (const e of events) {
    switch (e.type) {
      case 'jump':
        sfx.jump();
        lastHint = performance.now();
        world.setCoins(dive.coins);
        ui.toast('🪂 WHEEE!', 'big');
        cam.pitchOff = 0;
        break;
      case 'coin':
        sfx.coin(coinCount++);
        break;
      case 'stunt':
        sfx.stuntDone(e.combo);
        ui.toast(`${e.stunt.emoji} ${e.stunt.name}! +${e.points}`, 'gold');
        if (e.combo > 1) ui.toast(`🔥 COMBO x${e.combo}!`, 'big');
        break;
      case 'chute':
        sfx.chute();
        world.setCoins(dive.coins);
        ui.toast(e.auto ? '🪂 Auto parachute! (Pull it yourself for +200)' : '🪂 Parachute open! +200');
        break;
      case 'milestone':
        sfx.milestone();
        ui.toast(e.milestone.text, e.milestone.m >= KARMAN ? 'big' : '');
        break;
      case 'lightspeed':
        sfx.whoosh();
        ui.toast('⚡ You reached the SPEED OF LIGHT! Nothing goes faster!', 'big');
        break;
      case 'land':
        e.result.bonus >= 600 ? sfx.bullseye() : sfx.land();
        ui.toast(e.result.label, 'big');
        if (e.result.bonus >= 600) confetti.burst(new THREE.Vector3(0, 1, 0));
        break;
    }
  }
}

function finish() {
  const s = dive.score;
  const total = dive.total;
  const before = save.stars;
  save.stars += total;
  save.jumps++;
  save.bestHeight = Math.max(save.bestHeight, dive.jumpHeight);
  persist();
  const lines: ResultLine[] = [
    { label: `🪙 Coins × ${s.coins}`, points: s.coinPoints },
    { label: `🤸 Stunts × ${s.stunts}`, points: s.stuntPoints },
    { label: s.pull ? '🪂 Pulled the parachute' : '🪂 Auto parachute', points: s.pull },
    { label: `🎯 ${s.landing?.label ?? ''} (${Math.round(s.landing?.distance ?? 0)} m)`, points: s.landing?.bonus ?? 0 },
  ];
  if (dive.start === 'balloon') lines.push({ label: `🎈 Jumped from ${altitudeText(dive.jumpHeight)}`, points: s.height });
  const unlocked = newlyUnlocked(before, save.stars);
  if (unlocked.length) sfx.unlock();
  mode = 'results';
  controls.enabled = false;
  const how = dive.start;
  ui.showResults({
    lines,
    total,
    starsBefore: before,
    starsAfter: save.stars,
    unlocked,
    headline: s.landing && s.landing.bonus >= 1000 ? '🎯 BULLSEYE!' : 'You landed! 🛬',
    start: how,
    again: () => startDive(how),
    other: () => startDive(how === 'plane' ? 'balloon' : 'plane'),
    menu: () => goTitle(),
  });
}

// ---------------------------------------------------------------- sky colours

const SKY: [number, THREE.Color][] = [
  [0, new THREE.Color('#7ec8f5')],
  [5_000, new THREE.Color('#58a6e8')],
  [15_000, new THREE.Color('#2662b0')],
  [30_000, new THREE.Color('#0d2a63')],
  [60_000, new THREE.Color('#030a1e')],
  [KARMAN, new THREE.Color('#000004')],
];
const skyColor = new THREE.Color();
function skyAt(h: number) {
  for (let i = 1; i < SKY.length; i++) {
    if (h < SKY[i][0]) {
      const [a, ca] = SKY[i - 1], [b, cb] = SKY[i];
      return skyColor.copy(ca).lerp(cb, (h - a) / (b - a));
    }
  }
  return skyColor.copy(SKY[SKY.length - 1][1]);
}

// ---------------------------------------------------------------- the loop

const origin = new THREE.Vector3();
const camOffset = new THREE.Vector3();
const lookAt = new THREE.Vector3();
const dummy = new THREE.Object3D();
let last = performance.now();
let t = 0;

function moveInput(): Input {
  const m = controls.moveInput();
  const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw); // camera forward
  const rx = -fz, rz = fx; // camera right
  return { x: rx * m.x + fx * m.y, z: rz * m.x + fz * m.y };
}

/**
 * Camera tilt (radians down) far from Earth, by height: look down at the Earth from space, ahead while the
 * planets go by, then down again at the Milky Way. Points are [log10(height in m), tilt].
 */
const FAR_PITCH: [number, number][] = [[4.18, 0.12], [5, 1.32], [9, 1.32], [10, 0.45], [18, 0.45], [19.5, 1.25]];
function farPitch(h: number) {
  const l = Math.log10(Math.max(1, h));
  if (l <= FAR_PITCH[0][0]) return FAR_PITCH[0][1];
  for (let i = 1; i < FAR_PITCH.length; i++) {
    const [a, pa] = FAR_PITCH[i - 1], [b, pb] = FAR_PITCH[i];
    if (l < b) return pa + ((pb - pa) * (l - a)) / (b - a);
  }
  return FAR_PITCH[FAR_PITCH.length - 1][1];
}

function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  t += dt;

  // ---- the sim
  if (mode === 'play' || mode === 'title') {
    if (mode === 'play') {
      if (controls.takeJump()) {
        if (dive.canJump) handle(dive.jump());
        else if (dive.canPull) handle(dive.pull());
      }
      // Back to normal speed when the button you picked can't be used any more (low down, for the coins).
      const tooFast = timeMode === 'light' ? !dive.canLight : timeMode > dive.maxTimeScale;
      if (tooFast) {
        if (dive.phase === 'freefall') ui.toast('▶ Back to normal speed: grab the coins!');
        timeMode = timeMode === 'light' ? Math.min(100, dive.maxTimeScale) : dive.maxTimeScale;
      }
    }
    timeScale = mode === 'play' ? dive.timeScale(timeMode) : 1;
    const input = mode === 'play' ? moveInput() : { x: 0, z: 0 };
    if (timeScale > 1) handle(dive.step(dt * timeScale, input, dt));
    else {
      const n = Math.max(1, Math.ceil(dt * 60));
      for (let i = 0; i < n; i++) {
        const ev = dive.step(dt / n, input, dt / n);
        if (mode === 'play') handle(ev);
      }
    }
    if (mode === 'play' && dive.phase === 'landed') {
      landedFor += dt;
      if (landedFor > 3) finish();
    }
  }

  // ---- place things (everything relative to the player: floating origin)
  const ph = dive.phase;
  const pl = dive.planeState();
  const inPlane = ph === 'plane';
  origin.set(dive.pos.x, dive.pos.y, dive.pos.z);
  if (mode === 'title') origin.set(0, 0, 0);
  world.group.position.copy(origin).negate();
  world.update(t, origin);
  const high = origin.y > SPACE_AT;
  world.ground.visible = !high;
  world.clouds.visible = origin.y < 5000;

  plane.group.position.set(pl.pos.x, pl.pos.y, pl.pos.z);
  plane.group.rotation.set(pl.pos.y < 1520 && dive.plane.angle > -0.35 ? -0.12 : 0, Math.atan2(pl.dir.x, pl.dir.z), dive.plane.angle > -0.35 ? -0.18 : 0, 'YXZ');
  for (const p of plane.props) p.rotation.z += dt * 40;
  plane.group.visible = Math.abs(pl.pos.y - origin.y) < 8000;

  balloon.group.visible = dive.start === 'balloon' && mode !== 'title';
  balloon.group.position.set(0, dive.balloonY, 0);
  balloon.envelope.scale.setScalar(1 + Math.min(1.2, Math.log10(1 + dive.balloonY / 5000) * 0.6));

  diver.root.visible = !inPlane && mode !== 'title';
  diver.root.rotation.y = dive.heading;
  const st = dive.stunt;
  if (ph === 'freefall') pose(diver, 'freefall', t, st?.flap);
  else if (ph === 'canopy') pose(diver, 'hang', t);
  else if (ph === 'landed') pose(diver, 'cheer', t);
  else pose(diver, 'stand', t);
  if (st) {
    const k = dive.stuntT * dive.stuntT * (3 - 2 * dive.stuntT);
    diver.spin.rotation.set(st.turns.x * k * Math.PI * 2, st.turns.y * k * Math.PI * 2, st.turns.z * k * Math.PI * 2);
  } else diver.spin.rotation.set(0, 0, 0);
  chute.visible = ph === 'canopy';
  if (chute.visible) {
    const c = dive.chute;
    const s = c < 1 ? 1 - Math.pow(1 - c, 3) * Math.cos(c * 6) : 1;
    chute.scale.set(Math.max(0.05, s), Math.max(0.05, Math.min(1, c * 2)), Math.max(0.05, s));
  }

  // Streaks and fire.
  const falling = ph === 'freefall' && mode === 'play';
  streaks.visible = falling;
  if (falling) {
    const v = dive.vel, sp = Math.min(dive.speed, 200);
    (streaks.material as THREE.MeshBasicMaterial).opacity = Math.min(0.6, sp / 90);
    streakPos.forEach((p, i) => {
      p.y -= (v.y / Math.max(1, dive.speed)) * sp * dt;
      p.x -= v.x * dt;
      p.z -= v.z * dt;
      if (p.y > 15) p.y -= 30;
      if (p.y < -15) p.y += 30;
      if (Math.abs(p.x) > 12) p.x = -Math.sign(p.x) * 12;
      if (Math.abs(p.z) > 12) p.z = -Math.sign(p.z) * 12;
      dummy.position.copy(p);
      dummy.scale.set(1, 0.5 + sp / 40, 1);
      dummy.updateMatrix();
      streaks.setMatrixAt(i, dummy.matrix);
    });
    streaks.instanceMatrix.needsUpdate = true;
  }
  flames.visible = falling && dive.speed > 300 && origin.y < KARMAN;
  if (flames.visible) {
    flames.scale.setScalar(Math.min(1.6, 0.7 + dive.speed / 3000));
    tongues.forEach((m, i) => m.scale.set(1, 0.7 + 0.4 * Math.abs(Math.sin(t * 17 + i * 1.7)), 1));
    fireBall.scale.y = 0.45 + 0.1 * Math.sin(t * 25);
  }
  confetti.mesh.position.copy(world.group.position);
  confetti.update(dt);

  // ---- camera
  cam.yaw -= controls.lookX + controls.keyTurn() * dt * 2;
  cam.pitchOff = Math.max(-0.8, Math.min(0.6, cam.pitchOff + controls.lookY));
  cam.zoom = Math.max(0.5, Math.min(3, cam.zoom * Math.pow(1.1, controls.zoom)));
  controls.lookX = controls.lookY = controls.zoom = 0;
  const follow = (want: number, rate: number) => {
    let d = want - cam.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    cam.yaw += d * Math.min(1, rate * dt);
  };
  lookAt.set(0, 1, 0);
  let pitch = 0.9, dist = 9;
  if (mode === 'title') {
    cam.yaw = t * 0.05;
    pitch = 0.32;
    dist = 900;
    lookAt.set(0, 150, 0);
  } else if (inPlane) {
    follow(Math.atan2(pl.dir.x, pl.dir.z), 1.5);
    lookAt.set(pl.pos.x - origin.x, pl.pos.y - origin.y + 3, pl.pos.z - origin.z);
    pitch = 0.22;
    dist = 32;
  } else if (ph === 'balloon') {
    // Higher up, swing round to look down past the basket at the Earth.
    const k = Math.max(0, Math.min(1, (dive.balloonY - 15_000) / 85_000));
    cam.yaw += dt * 0.06;
    lookAt.set(0, 12 * (1 - k), 0);
    pitch = farPitch(dive.balloonY);
    dist = 70 + 50 * k;
  } else if (ph === 'freefall') {
    pitch = origin.y > 1e9 ? farPitch(origin.y) : origin.y > SPACE_AT ? 0.55 : 0.95;
    dist = 10;
  } else if (ph === 'canopy') {
    follow(dive.heading, 0.6);
    lookAt.set(0, 3, 0);
    pitch = 0.3;
    dist = 18;
  } else {
    cam.yaw += dt * 0.4;
    pitch = 0.25;
    dist = 9;
  }
  pitch = Math.max(-0.3, Math.min(1.45, pitch + cam.pitchOff));
  dist *= cam.zoom;
  camOffset.set(-Math.sin(cam.yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, -Math.cos(cam.yaw) * Math.cos(pitch) * dist);
  // Never under the ground.
  const camY = origin.y + lookAt.y + camOffset.y;
  if (camY < 1.5 && !high) camOffset.y += 1.5 - camY;
  camera.position.copy(lookAt).add(camOffset);
  camera.lookAt(lookAt);
  const above = Math.max(1, origin.y + camera.position.y);
  camera.near = Math.max(0.1, Math.min(5, above * 0.004));
  camera.far = Math.min(150_000, 20_000 + above * 40);
  camera.updateProjectionMatrix();

  // ---- sky and render
  const sky = skyAt(Math.max(0, origin.y));
  fog.color.copy(sky);
  fog.near = 2500 + origin.y * 0.5;
  fog.far = 38_000; // the farmland ends at 40 km
  renderer.setClearColor(sky);
  renderer.clear();
  if (high) {
    scene.fog = null;
    space.update(origin.y, camera, camera.position, dive.time, Math.min(1, (origin.y - SPACE_AT) / 40_000));
    space.render(renderer);
    renderer.clearDepth();
  } else scene.fog = fog;
  renderer.render(scene, camera);

  // ---- HUD
  if (mode === 'play') hud();
  requestAnimationFrame(frame);
}

function hud() {
  const ph = dive.phase;
  const y = ph === 'balloon' ? dive.balloonY : dive.pos.y;
  let action: string | null = null;
  let hint = '';
  if (dive.canJump) action = 'JUMP!';
  else if (dive.canPull) action = '🪂 PULL';
  if (ph === 'plane') hint = dive.canJump ? 'Ready? Tap JUMP! 🪂' : dive.plane.y < 1 ? 'Taking off… ✈️' : 'Climbing to 5,000 ft… ✈️';
  else if (ph === 'balloon') {
    hint = dive.balloonY < 30 ? 'Up we go! 🎈' : dive.balloonY < 3000 ? 'Tap ⏩ to go faster, 🛑 to stop, JUMP when you like!' : '';
    if (dive.stopped) hint = '🛑 Stopped! Look around, then JUMP (or tap ▶ GO)';
  }
  else if (ph === 'freefall') {
    if (performance.now() - lastHint < 4000 && y > PULL_MAX) hint = 'Steer to grab the 🪙 coins! Tap stunts! 🤸';
    else if (dive.speed > 300 && y < KARMAN) hint = '🔥 Falling from space! 🔥';
    else if (dive.canPull && y < 550) hint = '🪂 PULL YOUR PARACHUTE!';
  } else if (ph === 'canopy') hint = 'Steer to the 🎯 target!';

  let arrow: { angle: number; dist: number } | null = null;
  if ((ph === 'freefall' || ph === 'canopy') && y < 3000) {
    const dx = -dive.pos.x, dz = -dive.pos.z, d = Math.hypot(dx, dz);
    const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
    arrow = { angle: Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz), dist: d };
  }
  ui.hudUpdate({
    alt: altitudeText(y),
    speed: speedText(dive.speed),
    coins: dive.score.coins,
    score: dive.total,
    action,
    hint,
    stunts: ph === 'freefall' ? unlockedStunts(save.stars) : null,
    stuntBusy: !dive.canStunt,
    stuntNow: dive.stunt?.id ?? null,
    times: dive.maxTimeScale,
    timeNow: dive.stopped ? 0 : timeMode,
    light: dive.canLight,
    stop: ph === 'balloon' ? (dive.stopped ? '▶ GO' : '🛑 STOP') : null,
    clock: dive.start === 'balloon' && dive.time > 86_400 ? `🕐 ${timeText(dive.time)} went by` : null,
    arrow,
  });
}

goTitle();
requestAnimationFrame(frame);
startPwa({
  onUpdate: () => {
    updateReady = true;
    if (mode === 'title') reloadForUpdate();
    else ui.showUpdate();
  },
});

// For poking from the console.
(window as unknown as { __skydive: unknown }).__skydive = {
  get dive() {
    return dive;
  },
  save,
  start: startDive,
  BUILD,
};
