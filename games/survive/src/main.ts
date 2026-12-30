// Survive: dig and build a shelter in an endless blocky world, then send a disaster at it.
import * as THREE from 'three';
import { Confetti } from '../../../shared/confetti';
import { Controls } from '../../../shared/controls';
import { goToArcade } from '../../../shared/home';
import { reloadForUpdate, startPwa } from '../../../shared/pwa';
import { gameStorage } from '../../../shared/storage';
import { DisasterRun, type Host } from './run';
import { sfx, unlock } from './sfx';
import { B, BLOCKS, PALETTE } from './sim/blocks';
import { DISASTERS, ready, WAVE_HEIGHT } from './sim/disasters';
import { EYE, Player } from './sim/player';
import { checkShelter } from './sim/shelter';
import { lookAt, World, type WorldSave } from './sim/world';
import { Ui, type Wins } from './ui';
import { Chunks } from './view/chunks';
import { Fx } from './view/fx';
import { Sky, SKIES } from './view/sky';
import { handTexture } from './view/textures';

const store = gameStorage('survive');
interface Me { x: number; y: number; z: number; yaw: number; pitch: number; fly: boolean; gems: number; wins: Wins; block: number; champion: boolean }

// ---- the 3D view ----
const canvas = document.getElementById('game') as HTMLCanvasElement;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, 1, 0.05, 1500);
const tvCam = new THREE.PerspectiveCamera(75, 1.6, 0.1, 1500);
renderer.autoClear = false;
camera.rotation.order = tvCam.rotation.order = 'YXZ';
scene.add(camera);
function fit() {
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', fit);
fit();

// ---- the world and you ----
const savedWorld = store.load<WorldSave>('world'), savedMe = store.load<Me>('me');
let world = savedWorld ? World.load(savedWorld) : new World(Math.floor(Math.random() * 1e9));
const player = new Player();
let gems = savedMe?.gems ?? 0, wins: Wins = savedMe?.wins ?? {}, champion = savedMe?.champion ?? false;
let block = Math.min(savedMe?.block ?? 1, PALETTE.length - 1);
let health = 10, bigDig = false, run: DisasterRun | null = null;
if (savedWorld && savedMe) {
  Object.assign(player, { x: savedMe.x, y: savedMe.y, z: savedMe.z, yaw: savedMe.yaw, pitch: savedMe.pitch, flying: savedMe.fly });
} else player.toSurface(world);

const chunks = new Chunks(world), sky = new Sky(scene), fx = new Fx(scene), confetti = new Confetti(scene);
scene.add(chunks.group);
sky.mood(SKIES[world.skin], true);

const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), new THREE.LineBasicMaterial({ color: '#ffffff' }));
scene.add(box);

// Your woolly llama leg, holding a block.
const hand = new THREE.Group(), held = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.17), new THREE.MeshBasicMaterial());
{
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.13, 0.5), new THREE.MeshBasicMaterial({ color: '#f3e6d0' }));
  const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.135, 0.09), new THREE.MeshBasicMaterial({ color: '#6b4a35' }));
  hoof.position.z = -0.28;
  held.position.set(0, 0.13, -0.3);
  hand.add(leg, hoof, held);
  hand.rotation.set(0.25, 0.25, 0);
  hand.scale.setScalar(0.75);
  camera.add(hand);
}
let swing = 0;

// ---- saving ----
let savedVersion = world.version;
function save() {
  if (world.version !== savedVersion || !ui.hasWorld) {
    store.save('world', world.save(player.x, player.z));
    savedVersion = world.version;
    ui.hasWorld = true;
  }
  const me: Me = { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch, fly: player.flying, gems, wins, block, champion };
  store.save('me', me);
}
document.addEventListener('visibilitychange', () => document.hidden && ui.screen !== 'title' && save());
window.addEventListener('pagehide', () => ui.screen !== 'title' && save());

// ---- screens ----
function setScreen(s: Parameters<Ui['show']>[0]) {
  ui.show(s);
  controls.reset();
  controls.enabled = s === 'none';
  digging = building = jumpHeld = downHeld = false;
  if (s !== 'none' && document.pointerLockElement) document.exitPointerLock();
}

function select(i: number) {
  block = i;
  ui.selected(i);
  const m = held.material as THREE.MeshBasicMaterial;
  m.map?.dispose();
  m.map = handTexture(PALETTE[i]);
  m.needsUpdate = true;
  sfx.click();
}

const shelterNow = () => checkShelter(world, player.x, player.y, player.z);

const ui = new Ui({
  play: () => setScreen('none'),
  newWorld: () => {
    run?.stop();
    run = null;
    world = new World(Math.floor(Math.random() * 1e9));
    host.world = world;
    chunks.setWorld(world);
    sky.mood(SKIES[0], true);
    player.x = player.z = 0.5;
    player.yaw = player.pitch = 0;
    player.flying = false;
    player.toSurface(world);
    health = 10;
    ui.flying(false);
    ui.hasWorld = false;
    save();
    setScreen('none');
    ui.toast('A brand new world!');
  },
  arcade: () => {
    if (ui.screen !== 'title') save();
    goToArcade();
  },
  update: () => reloadForUpdate(),
  openPick: () => {
    if (run) return ui.toast('One disaster at a time!');
    ui.cards(shelterNow(), wins);
    setScreen('pick');
  },
  openMenu: () => {
    const n = DISASTERS.filter((d) => wins[d.id]).length;
    ui.stats(`${champion ? '🏆 Ultimate Survivor! ' : ''}⭐ Survived ${n} of ${DISASTERS.length} disasters · 💎 ${gems} gems`);
    setScreen('menu');
    save();
  },
  close: () => setScreen('none'),
  pick: (d) => {
    setScreen('none');
    health = 10;
    run = new DisasterRun(d, host);
    ui.toast(`${d.icon} ${d.name} is coming!`, true);
  },
  goBack: () => {
    health = 10;
    player.toOpenGround(world);
    setScreen('none');
    ui.toast('Back you go! Build it stronger.');
  },
  title: () => {
    run?.stop();
    run = null;
    if (health <= 0) player.toOpenGround(world);
    health = 10;
    save();
    setScreen('title');
  },
  toSurface: () => {
    if (run?.phase === 'hit') return ui.toast('Not in the middle of a disaster!');
    player.toSurface(world);
    setScreen('none');
  },
  select: (i) => select(i),
  fly: () => {
    player.flying = !player.flying;
    ui.flying(player.flying);
    sfx.click();
  },
  big: () => {
    bigDig = !bigDig;
    ui.bigDig(bigDig);
    sfx.click();
  },
  now: () => run?.skipWarning(),
});
ui.hasWorld = !!savedWorld;

function gameOver() {
  if (!run) return;
  const d = run.d;
  run.stop();
  run = null;
  sfx.over();
  save();
  setScreen('over');
  ui.over(`${d.icon} The ${d.name} got you!`, `Next time: ${d.tip}`);
}

const host: Host = {
  world, player, fx, sky,
  outside: new THREE.Vector3(),
  hurt: (n) => {
    if (n <= 0.02 || health <= 0) return;
    health -= n;
    ui.ouch();
    sfx.hurt();
    if (health <= 0) {
      health = 0;
      gameOver();
    }
  },
  flash: (c, s, t) => ui.flash(c, s, t),
  worldChanged: () => chunks.refreshAll(),
};

function survived() {
  const d = run!.d;
  run = null;
  wins[d.id] = (wins[d.id] ?? 0) + 1;
  health = 10;
  sfx.win();
  confetti.burst(new THREE.Vector3(player.x - Math.sin(player.yaw) * 3, player.y + 0.5, player.z - Math.cos(player.yaw) * 3));
  if (!champion && DISASTERS.every((q) => wins[q.id])) {
    champion = true;
    ui.toast('🏆 ULTIMATE SURVIVOR! You beat every disaster!', true);
  } else ui.toast(`⭐ YOU SURVIVED the ${d.name}!`, true);
  save();
}

// ---- controls ----
const $ = (id: string) => document.getElementById(id)!;
const controls = new Controls(canvas, $('jump'));
let digging = false, building = false, jumpHeld = false, downHeld = false, actIn = 0;
const keys = new Set<string>();

/** Hold to keep going; slide your thumb while holding to look around. */
function holdButton(id: string, set: (on: boolean) => void) {
  const el = $(id);
  let pid = -1, lx = 0, ly = 0;
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (ui.screen !== 'none') return;
    pid = e.pointerId;
    lx = e.clientX;
    ly = e.clientY;
    try { el.setPointerCapture(pid); } catch { /* fine without */ }
    set(true);
    actIn = 0;
  });
  el.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid) return;
    controls.lookX += (e.clientX - lx) * 0.009;
    controls.lookY += (e.clientY - ly) * 0.0054;
    lx = e.clientX;
    ly = e.clientY;
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== pid) return;
    pid = -1;
    set(false);
  };
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
}
holdButton('dig', (on) => (digging = on));
holdButton('build', (on) => (building = on));
holdButton('jump', (on) => (jumpHeld = on));
holdButton('down', (on) => (downHeld = on));

window.addEventListener('pointerdown', unlock, true);
window.addEventListener('keydown', unlock, true);
window.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || ui.screen !== 'none') return;
  if (document.pointerLockElement !== canvas) {
    try {
      const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(() => {});
    } catch { /* dragging still works */ }
    return;
  }
});
// With the mouse grabbed, a second button only sends mousedown, not pointerdown.
window.addEventListener('mousedown', (e) => {
  if (document.pointerLockElement !== canvas || ui.screen !== 'none') return;
  if (e.button === 0) digging = true;
  if (e.button === 2) building = true;
  actIn = 0;
});
window.addEventListener('mouseup', (e) => {
  if (document.pointerLockElement !== canvas) return;
  if (e.button === 0) digging = false;
  if (e.button === 2) building = false;
});
window.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas) return;
  controls.lookX += e.movementX * 0.0025;
  controls.lookY += e.movementY * 0.0018;
});
document.addEventListener('pointerlockchange', () => {
  if (!document.pointerLockElement && ui.screen === 'none') $('menu').click();
});
window.addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey) return;
  keys.add(e.code);
  if (e.code === 'Escape' && (ui.screen === 'menu' || ui.screen === 'pick')) return setScreen('none');
  if (e.code === 'KeyT' && ui.screen === 'pick') return setScreen('none');
  if (ui.screen !== 'none') return;
  if (e.code === 'Escape' || e.code === 'KeyP') $('menu').click();
  if (e.code === 'KeyT') $('bad').click();
  if (e.code === 'KeyF') $('fly').click();
  if (e.code === 'KeyB') $('big').click();
  if (e.code === 'KeyN') run?.skipWarning();
  if (e.code === 'KeyZ' || e.code === 'KeyX') actIn = 0;
  if (/^Digit[1-9]$/.test(e.code)) select(Number(e.code[5]) - 1);
  if (e.code === 'BracketLeft' || e.code === 'BracketRight') select((block + (e.code === 'BracketRight' ? 1 : PALETTE.length - 1)) % PALETTE.length);
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => keys.clear());

// ---- digging and building ----
const dir = new THREE.Vector3();
const target = () => {
  dir.set(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
  return lookAt(world, player.x, player.y + EYE, player.z, dir.x, dir.y, dir.z, 6);
};

function dig() {
  const t = target();
  swing = 1;
  if (!t) return;
  // A big dig takes a 3x3 slab, flat against the face you're looking at.
  const nx = t.px - t.x, ny = t.py - t.y, r = bigDig ? 1 : 0;
  let found = 0;
  for (let a = -r; a <= r; a++)
    for (let b = -r; b <= r; b++) {
      const x = t.x + (nx ? 0 : a), y = t.y + (ny ? 0 : nx ? a : b), z = t.z + (nx || ny ? b : 0), id = world.get(x, y, z);
      if (id === B.AIR) continue;
      world.set(x, y, z, B.AIR);
      fx.pop(x, y, z, id, r ? 3 : 7);
      if (BLOCKS[id].gem) found++;
      if (BLOCKS[world.get(x, y + 1, z)].shape === 'cross') world.set(x, y + 1, z, B.AIR); // flowers don't float
    }
  sfx.dig();
  if (found) {
    gems += found;
    sfx.gem();
    ui.toast(`💎 You found ${found > 1 ? `${found} gems` : 'a gem'}!`);
  }
}

function build() {
  const t = target(), id = PALETTE[block];
  if (!t) return;
  const onPlant = BLOCKS[t.id].shape === 'cross';
  const x = onPlant ? t.x : t.px, y = onPlant ? t.y : t.py, z = onPlant ? t.z : t.pz;
  if (BLOCKS[id].solid && player.overlaps(x, y, z)) {
    // Looking down at your feet: hop up and put the block underneath, to build a tower.
    const feet = Math.floor(player.y + 0.01);
    if (y !== feet || player.pitch > -0.8 || player.hits(world, player.x, y + 1)) return;
    player.y = y + 1;
    player.vy = 0;
  }
  world.set(x, y, z, id);
  swing = 1;
  sfx.place();
}

// ---- the loop ----
const tvBox = { x: 0, y: 0, w: 0, h: 0 };
let last = performance.now(), clock = 0, slow = 0, saveIn = 15, started = false;

function playStep(dt: number) {
  const m = controls.moveInput(), jump = controls.takeJump();
  const up = jumpHeld || keys.has('Space'), down = downHeld || keys.has('ShiftLeft') || keys.has('ShiftRight');
  player.yaw -= controls.lookX + controls.keyTurn() * dt * 2.2;
  player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch - controls.lookY * 1.5));
  controls.lookX = controls.lookY = controls.zoom = 0;
  const sub = Math.max(1, Math.ceil(dt * 60 - 0.01));
  for (let i = 0; i < sub; i++) player.step(dt / sub, world, { x: m.x, y: m.y, jump: (jump && i === 0) || up, up, down });

  actIn -= dt;
  if (actIn <= 0) {
    if (digging || keys.has('KeyZ')) dig(), (actIn = bigDig ? 0.24 : 0.17);
    else if (building || keys.has('KeyX')) build(), (actIn = 0.2);
  }

  const r = run;
  if (r) {
    r.step(dt, clock);
    if (run === r && r.phase === 'done') survived();
  } else health = Math.min(10, health + dt);
  if ((saveIn -= dt) < 0 && !run) {
    saveIn = 15;
    save();
  }
}

function hud(dt: number) {
  ui.health(health);
  if ((slow -= dt) < 0) {
    slow = 0.6;
    const s = run?.phase === 'hit' ? run.shelter : shelterNow();
    ui.where(s.height, gems);
    ui.safe(s);
    if (run?.phase === 'warn') {
      const r = ready(run.d, s);
      hint = `<em class="${r.safe ? 'yes' : 'no'}">${r.safe ? '🟢' : '🔴'} ${r.why}</em>`;
    }
  }
  if (!run) ui.banner('');
  else if (run.phase === 'warn') ui.banner(`<b>${run.d.icon} ${run.d.name} in ${Math.ceil(run.left)}</b>${hint}<button>⏩ Now!</button>`);
  else ui.banner(`<b>${run.d.icon} ${run.d.name}!</b>`);
  if (!run) hint = '';
}
let hint = '';

/** The sky first, then everything else on top of it. */
function render(cam: THREE.PerspectiveCamera) {
  sky.around(cam.position);
  renderer.clear();
  renderer.render(sky.scene, cam);
  renderer.clearDepth();
  renderer.render(scene, cam);
}

function draw(dt: number) {
  const px = Math.floor(player.x), pz = Math.floor(player.z), ground = world.ground(px, pz);
  const title = ui.screen === 'title', shake = run?.shake ?? 0, j = () => (Math.random() - 0.5) * shake * 0.5;
  camera.position.set(player.x + j(), player.y + EYE + j(), player.z + j());
  camera.rotation.set(player.pitch, player.yaw, j() * 0.12);
  if (title) {
    camera.position.set(player.x, Math.max(ground, world.darkTop(px, pz)) + 13, player.z);
    camera.rotation.set(-0.25, clock * 0.06, 0);
  }

  // Hiding under cover? Show what's happening outside on a little TV.
  const covered = !!run && player.y + 1 < Math.max(world.sealTop(px, pz), ground);
  if (covered) {
    const top = Math.max(ground, world.darkTop(px, pz)) + (run!.d.id === 'tsunami' ? WAVE_HEIGHT + 6 : 7);
    tvCam.position.set(player.x + j(), top + j(), player.z + j());
    tvCam.rotation.set(run!.d.blast ? 0.35 : run!.d.id === 'comet' || run!.d.id === 'asteroid' ? 0.1 : run!.d.id === 'tsunami' ? -0.3 : -0.12, Math.atan2(-run!.dir.x, -run!.dir.z), 0);
  }
  const eye = covered ? tvCam.position : camera.position;
  host.outside.copy(eye);

  sky.update(dt, clock, ground);
  if (ui.screen !== 'menu' && ui.screen !== 'pick') fx.update(dt, clock, eye, ground);
  confetti.update(dt);
  chunks.u.day.value.copy(sky.day);
  chunks.u.fog.value.copy(sky.low);
  chunks.update(player.x, title ? camera.position.y : player.y, player.z, started ? 7 : 40);
  if (chunks.waiting === 0) started = true;

  const t = title ? null : target();
  box.visible = !!t;
  if (t) box.position.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
  swing = Math.max(0, swing - dt * 6);
  hand.visible = !title;
  hand.position.set(0.42 * Math.min(1, camera.aspect / 1.3), -0.36 - Math.sin(swing * Math.PI) * 0.08, -0.55 - Math.sin(swing * Math.PI) * 0.14);

  const waveOn = fx.wave.visible;
  fx.wave.visible = waveOn && !run?.underwater;
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, window.innerWidth, window.innerHeight);
  render(camera);
  fx.wave.visible = waveOn;

  if (covered && ui.screen === 'none') {
    const w = Math.min(300, window.innerWidth * 0.27), y = run!.phase === 'warn' ? 96 : 60;
    const h = Math.min(w * 0.6, window.innerHeight / 2 - y - 22); // never over the aiming cross
    tvCam.aspect = w / h;
    tvCam.updateProjectionMatrix();
    Object.assign(tvBox, { x: (window.innerWidth - w) / 2, y, w, h });
    hand.visible = box.visible = false;
    chunks.u.lamp.value = 0;
    renderer.setScissorTest(true);
    renderer.setScissor(tvBox.x, window.innerHeight - tvBox.y - h, w, h);
    renderer.setViewport(tvBox.x, window.innerHeight - tvBox.y - h, w, h);
    render(tvCam);
    renderer.setScissorTest(false);
    chunks.u.lamp.value = 1;
    ui.tv(tvBox);
  } else ui.tv(null);
}

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clock += dt;
  if (ui.screen === 'none') {
    playStep(dt);
    hud(dt);
  }
  draw(dt);
}

select(block);
ui.flying(player.flying);
ui.bigDig(false);
setScreen('title');
requestAnimationFrame(frame);

let update = false;
startPwa({
  onUpdate: () => {
    if (update) return;
    update = true;
    ui.updateReady();
    if (ui.screen === 'none') ui.toast('✨ New version! Get it on the title screen');
  },
});

// For poking at the game from the console and tests.
Object.assign(window, { __survive: { player, B, get world() { return world; }, get run() { return run; }, get health() { return health; }, get waiting() { return chunks.waiting; }, renderer } });
