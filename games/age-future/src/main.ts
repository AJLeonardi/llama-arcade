// Age Future: take a photo, say how old you are, then slide to see yourself at 10, 20 ... 90.
// PRIVACY: the photo and the age live only in the variables below. Nothing is saved
// (no gameStorage here, on purpose) and nothing is sent anywhere. Closing the page forgets it all.
import { BUILD, reloadForUpdate, startPwa } from '../../../shared/pwa';
import { goToArcade } from '../../../shared/home';
import { $, animate, caption, dotsBox, isOn, on, panel, show } from './app';
import { changeBetween, DECADES, SLIDER_MAX, snapAge, stepAge } from './sim/age';
import { Dots, faceFrame, PHOTO_H, PHOTO_W, START_DOTS, toPhoto } from './sim/face';
import { Dna, makeDna, Star, starOrder } from './sim/fun';
import { Aging } from './view/aging';
import { drawCostume } from './view/costumes';
import { drawHelix } from './view/helix';
import { sfx } from './ui/sfx';

const video = $<HTMLVideoElement>('video');
const photo = $<HTMLCanvasElement>('photo'), photoCtx = photo.getContext('2d', { willReadFrequently: true })!;
const overCtx = $<HTMLCanvasElement>('over').getContext('2d')!;
const aging = new Aging($<HTMLCanvasElement>('aged'));
const startDots = (): Dots => ({ left: { ...START_DOTS.left }, right: { ...START_DOTS.right }, mouth: { ...START_DOTS.mouth } });

// ---- what we remember, only while the page is open ----
let myAge: number | null = null;
let ready = false; // there's a photo with its dots done
let dots = startDots();
let age = 0; // where the slider is
let stars: Star[] = [];
let starAt = 0;
let dna: Dna | null = null;

/** Remembers your age, until the page is closed. */
function rememberAge() {
  return myAge ?? 0;
}

// ---- title ----
function title() {
  show('', `
    <h1>⏳ Age Future</h1>
    <p>Take your picture, then slide to see yourself younger and older!</p>
    <button class="go" id="start">📸 Start</button>
    <p class="small">🔒 Your picture stays on this device. It's never saved or sent anywhere.</p>
    <button id="home">🏠 Arcade</button>`);
  caption.className = 'title';
  caption.innerHTML = ['👶', '🧒', '🧑', '🧓'].map((e) => `<span>${e}</span>`).join('');
  on('start', camera);
  on('home', goToArcade);
}

// ---- camera ----
let stream: MediaStream | null = null;
function stopCamera() {
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  video.srcObject = null;
}

async function camera() {
  const mine = show('video over', `
    <h2>Put your face in the outline</h2>
    <p>Look straight at the camera, with lots of light and your hair off your face.</p>
    <button class="go" id="snap" disabled>📸 Take my picture</button>
    <p id="camMsg" aria-live="polite">Say yes when it asks to use the camera.</p>
    <div class="row"><button id="pick">🖼️ Use a photo instead</button><button id="back">⬅ Back</button></div>
    <input type="file" id="file" accept="image/*" hidden />`, stopCamera);
  ready = false;
  drawOutline();
  on('back', title);
  on('pick', () => $('file').click());
  $('file').addEventListener('change', () => {
    const f = $<HTMLInputElement>('file').files?.[0];
    if (f) void usePicture(f, mine);
  });
  on('snap', () => countdown(mine));

  const say = (msg: string) => { if (isOn(mine)) $('camMsg').textContent = msg; };
  if (!navigator.mediaDevices?.getUserMedia) return say("The camera can't be used here, but you can use a photo.");
  try {
    const s = await navigator.mediaDevices.getUserMedia({
      audio: false, // never the microphone
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
    });
    if (!isOn(mine)) return s.getTracks().forEach((t) => t.stop());
    stream = s;
    video.srcObject = s;
    await video.play();
    if (!isOn(mine)) return;
    $<HTMLButtonElement>('snap').disabled = false;
    say('');
  } catch (e) {
    const no = e instanceof DOMException && e.name === 'NotAllowedError';
    say(no ? 'The camera is turned off for this page. Ask a grown-up to allow it, or use a photo.' : "I couldn't find a camera, but you can use a photo.");
  }
}
// Coming back to the app: iOS stops the camera while it's away, so start it again.
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !stream) return;
  if (stream.getVideoTracks().some((t) => t.readyState === 'ended')) void camera();
  else void video.play().catch(() => {});
});

function drawOutline() {
  const c = overCtx, m = faceFrame(START_DOTS), mid = toPhoto(m, 0, 0.05);
  const oval = () => c.ellipse(mid.x, mid.y, m.a * 1.15, m.d * 1.72, 0, 0, Math.PI * 2);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, PHOTO_W, PHOTO_H);
  c.beginPath();
  c.rect(0, 0, PHOTO_W, PHOTO_H);
  oval();
  c.fillStyle = 'rgba(5,15,30,.45)';
  c.fill('evenodd');
  c.setLineDash([24, 16]);
  c.lineWidth = 7;
  c.strokeStyle = '#ffd43b';
  c.beginPath();
  oval();
  c.stroke();
  c.setLineDash([]);
}

function countdown(mine: number) {
  $<HTMLButtonElement>('snap').disabled = true;
  caption.className = 'big';
  let n = 3;
  const next = () => {
    if (!isOn(mine)) return;
    if (n > 0) {
      sfx.count();
      caption.textContent = String(n--);
      setTimeout(next, 800);
    } else if (video.videoWidth) {
      sfx.snap();
      takePhoto(video, video.videoWidth, video.videoHeight, true);
    }
  };
  next();
}

async function usePicture(file: File, mine: number) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    if (isOn(mine)) takePhoto(img, img.naturalWidth, img.naturalHeight, false);
  } catch {
    if (isOn(mine)) $('camMsg').textContent = "I couldn't open that one. Try another photo.";
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Copies the picture into our canvas, filling it. Selfies are flipped, like a mirror. */
function takePhoto(src: CanvasImageSource, w: number, h: number, mirror: boolean) {
  const k = Math.max(PHOTO_W / w, PHOTO_H / h);
  photoCtx.fillStyle = '#fff'; // behind see-through pictures
  photoCtx.fillRect(0, 0, PHOTO_W, PHOTO_H);
  photoCtx.setTransform(mirror ? -k : k, 0, 0, k, PHOTO_W / 2, PHOTO_H / 2);
  photoCtx.imageSmoothingQuality = 'high';
  photoCtx.drawImage(src, -w / 2, -h / 2, w, h);
  photoCtx.setTransform(1, 0, 0, 1, 0, 0);
  dots = startDots();
  placeDots();
}

// ---- dots ----
function placeDots() {
  show('photo', `
    <h2>Drag the dots onto your face</h2>
    <p>🟡 Yellow dots on your <b>eyes</b><br />🌸 Pink one on your <b>mouth</b></p>
    <button class="go" id="ok">👍 Done</button>
    <button id="again">📸 Take it again</button>`);
  for (const [key, label] of [['left', 'Left eye'], ['right', 'Right eye'], ['mouth', 'Mouth']] as const) addDot(key, label);
  on('again', camera);
  on('ok', () => {
    aging.setPhoto(photo, dots);
    const seed = photoSeed();
    stars = starOrder(seed);
    starAt = 0;
    dna = makeDna(seed);
    ready = true;
    // We still remember your age if this is a second photo.
    if (myAge !== null) reveal();
    else askAge();
  });
}

function addDot(key: keyof Dots, label: string) {
  const el = document.createElement('div');
  el.className = `dot ${key}`;
  el.tabIndex = 0;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', `${label} dot: drag it, or use the arrow keys`);
  const put = (x: number, y: number) => {
    dots[key] = { x: Math.max(0, Math.min(PHOTO_W, x)), y: Math.max(0, Math.min(PHOTO_H, y)) };
    el.style.left = `${(dots[key].x / PHOTO_W) * 100}%`;
    el.style.top = `${(dots[key].y / PHOTO_H) * 100}%`;
  };
  put(dots[key].x, dots[key].y);
  const spot = (e: PointerEvent) => {
    const r = dotsBox.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * PHOTO_W, y: ((e.clientY - r.top) / r.height) * PHOTO_H };
  };
  let grab: { x: number; y: number } | null = null; // from the finger to the dot, so it doesn't jump
  el.addEventListener('pointerdown', (e) => {
    const p = spot(e);
    grab = { x: dots[key].x - p.x, y: dots[key].y - p.y };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!grab) return;
    const p = spot(e);
    put(p.x + grab.x, p.y + grab.y);
  });
  for (const end of ['pointerup', 'pointercancel']) el.addEventListener(end, () => (grab = null));
  el.addEventListener('keydown', (e) => {
    const move = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, -6], ArrowDown: [0, 6] }[e.key];
    if (!move) return;
    e.preventDefault();
    put(dots[key].x + move[0], dots[key].y + move[1]);
  });
  dotsBox.append(el);
}

/** One number made from the photo, so the same photo gives the same pretend DNA. */
function photoSeed() {
  const px = photoCtx.getImageData(0, 0, PHOTO_W, PHOTO_H).data;
  let h = 2166136261;
  for (let i = 0; i < px.length; i += 404) h = Math.imul(h ^ px[i], 16777619);
  return h >>> 0;
}

// ---- how old are you ----
function askAge() {
  show('photo', `
    <h2>🎂 How old are you?</h2>
    <div class="row pick"><button id="less" aria-label="Younger">−</button><output id="mine" aria-live="polite"></output><button id="more" aria-label="Older">+</button></div>
    <input type="range" id="range" min="1" max="${SLIDER_MAX - 1}" aria-label="Your age" />
    <button class="go" id="go">✨ Show me!</button>
    <p class="small">Your age is forgotten when you close the game.</p>`);
  const range = $<HTMLInputElement>('range');
  const set = (n: number) => {
    range.value = String(n);
    $('mine').textContent = range.value;
  };
  set(myAge ?? 7);
  range.addEventListener('input', () => set(+range.value));
  on('less', () => set(+range.value - 1));
  on('more', () => set(+range.value + 1));
  on('go', () => {
    myAge = +range.value;
    reveal();
  });
}

// ---- the three things you can do with your photo ----
const TABS = [['age', '⏳ Ages'], ['star', '⭐ Star'], ['dna', '🧬 DNA']] as const;
const tabs = (now: string) =>
  `<div class="row">${TABS.map(([id, t]) => `<button id="tab-${id}" class="${id === now ? 'on' : ''}" aria-pressed="${id === now}">${t}</button>`).join('')}</div>`;
const MORE = '<div class="row"><button id="new">📸 New photo</button><button id="change">🎂 My age</button><button id="quit">🏠 Arcade</button></div>';
function wireTabs() {
  on('tab-age', ageScreen);
  on('tab-star', starScreen);
  on('tab-dna', dnaScreen);
  on('new', camera);
  on('change', askAge);
  on('quit', goToArcade);
}

// ---- the age slider ----
function setAge(value: number) {
  const before = Math.round(age / 5);
  age = Math.max(0, Math.min(SLIDER_MAX, value));
  if (Math.round(age / 5) !== before) sfx.tick(age);
  const own = rememberAge(), n = Math.round(age);
  aging.draw(changeBetween(own, age));
  const knob = $('knob');
  knob.style.left = `${(age / SLIDER_MAX) * 100}%`;
  knob.textContent = String(n);
  knob.setAttribute('aria-valuenow', String(n));
  for (const b of panel.querySelectorAll<HTMLElement>('.marks button')) b.classList.toggle('on', +b.dataset.age! === n);
  $('says').textContent = n === own ? `This is you now: ${own}!` : n < own ? `You when you were ${n}` : `You when you're ${n}!`;
  $('when').textContent = n === own ? 'Slide the circle!' : `${n < own ? 'Back in' : 'In the year'} ${new Date().getFullYear() + n - own}`;
  caption.textContent = String(n);
}

let slide = 0; // goes up whenever a new slide starts, which stops the old one
/** Slides by itself to an age. */
function glideTo(target: number, seconds: number, done: () => void) {
  const from = age, mine = ++slide;
  animate((t) => {
    if (mine !== slide) return false;
    const k = Math.min(1, t / seconds);
    setAge(k === 1 ? target : from + (target - from) * k * k * (3 - 2 * k));
    if (k < 1) return true;
    done();
    return false;
  });
}

function ageScreen() {
  const at = (a: number) => `left:${(a / SLIDER_MAX) * 100}%`;
  show(aging.works ? 'aged' : 'photo', `
    ${tabs('age')}
    <div><h2 id="says"></h2><p id="when"></p></div>
    <div class="slider">
      <div class="track" id="track">
        <div class="you" style="${at(rememberAge())}">YOU</div>
        <div class="knob" id="knob" role="slider" tabindex="0" aria-label="Age" aria-valuemin="0" aria-valuemax="${SLIDER_MAX}"></div>
      </div>
      <div class="marks">${DECADES.map((d) => `<button data-age="${d}" style="${at(d)}" aria-label="Age ${d}">${d}</button>`).join('')}</div>
    </div>
    ${aging.works ? '' : "<p>This device can't change the photo, sorry!</p>"}
    ${MORE}`);
  wireTabs();
  setAge(age);
  const track = $('track');
  let held = false;
  const follow = (e: PointerEvent) => {
    const r = track.getBoundingClientRect();
    setAge(((e.clientX - r.left) / r.width) * SLIDER_MAX);
  };
  track.addEventListener('pointerdown', (e) => {
    slide++;
    held = true;
    track.setPointerCapture(e.pointerId);
    follow(e);
    e.preventDefault(); // keep the arrow keys on the circle
    $('knob').focus({ preventScroll: true });
  });
  track.addEventListener('pointermove', (e) => { if (held) follow(e); });
  for (const end of ['pointerup', 'pointercancel']) track.addEventListener(end, () => {
    if (!held) return;
    held = false;
    glideTo(snapAge(age, rememberAge()), 0.2, sfx.land);
  });
  $('knob').addEventListener('keydown', (e) => {
    const dir = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 } as Record<string, 1 | -1>)[e.key];
    if (!dir) return;
    e.preventDefault();
    glideTo(stepAge(age, rememberAge(), dir), 0.3, sfx.land);
  });
  for (const b of panel.querySelectorAll<HTMLElement>('.marks button')) b.addEventListener('click', () => glideTo(+b.dataset.age!, 0.6, sfx.land));
  $('knob').focus({ preventScroll: true });
}

/** The first look: grow up from a baby to the age you are now. */
function reveal() {
  age = 0;
  ageScreen();
  glideTo(rememberAge(), 2, sfx.tada);
}

// ---- which star do you look like ----
function starScreen() {
  const star = stars[starAt % stars.length];
  show('photo over', `
    ${tabs('star')}
    <p>You look like…</p>
    <h1>${star.name}!</h1>
    <p>${star.fact}</p>
    <button class="go" id="next">🎲 Who else?</button>
    <p class="small">Just for fun. It's a surprise pick!</p>
    ${MORE}`);
  wireTabs();
  drawCostume(overCtx, faceFrame(dots), star.id);
  sfx.tada();
  on('next', () => { starAt++; starScreen(); });
}

// ---- pretend DNA ----
const SCAN_SECONDS = 2.5;
function dnaScreen() {
  let holding = false, done = 0, last = 0, beep = 0;
  const keyDown = (e: KeyboardEvent) => {
    if (e.code !== 'Space' || (e.target as HTMLElement).closest('button:not(#pad)')) return;
    e.preventDefault();
    holding = true;
  };
  const letGo = () => { holding = false; };
  show('photo', `
    ${tabs('dna')}
    <h2>Hold your finger here</h2>
    <button class="pad" id="pad" aria-label="Finger scanner: press and hold"><span>👆</span></button>
    <p>Keep holding until the circle is all green!</p>
    ${MORE}`, () => {
    window.removeEventListener('keydown', keyDown);
    window.removeEventListener('keyup', letGo);
    window.removeEventListener('blur', letGo);
  });
  wireTabs();
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', letGo);
  window.addEventListener('blur', letGo);
  const pad = $('pad');
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); holding = true; });
  for (const end of ['pointerup', 'pointercancel']) pad.addEventListener(end, letGo);
  pad.addEventListener('contextmenu', (e) => e.preventDefault());
  animate((t) => {
    const dt = Math.min(0.1, t - last);
    last = t;
    done = Math.max(0, done + (holding ? dt / SCAN_SECONDS : -dt));
    pad.style.setProperty('--p', String(Math.min(1, done) * 100));
    if (holding && t > beep) { sfx.scan(done); beep = t + 0.15; }
    if (done < 1) return true;
    showDna();
    return false;
  });
}

function showDna() {
  const d = dna!;
  show('photo over', `
    ${tabs('dna')}
    <h2>🧬 Your DNA!</h2>
    <div class="mix">${d.mix.map((m, i) => `<span>${m.name}</span><i style="width:${m.pct}%;background:${d.colours[i]}"></i><span>${m.pct}%</span>`).join('')}</div>
    <p class="small">This DNA is pretend. Real DNA is a tiny twisty ladder inside you, made of 4 letters: A, T, C and G. A always holds on to T, and C always holds on to G.</p>
    ${MORE}`);
  wireTabs();
  sfx.tada();
  animate((t) => drawHelix(overCtx, d, t, Math.min(1, t / 1.2)));
}

// ---- go ----
$('build').textContent = `build ${BUILD}`;
$('update').addEventListener('click', reloadForUpdate);
startPwa({
  onUpdate: () => {
    // Reloading forgets the photo, so only do it by itself on the title screen.
    if (!ready && document.getElementById('start')) reloadForUpdate();
    else $('update').hidden = false;
  },
});
title();
