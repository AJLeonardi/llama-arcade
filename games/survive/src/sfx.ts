// Sounds, all made in code: digs, booms, rain, wind. Its own AudioContext (for noise), woken on the first tap.
let ac: AudioContext | null = null;
let buf: AudioBuffer | null = null;
let master: GainNode | null = null;
let loop: { gain: GainNode; filter: BiquadFilterNode } | null = null;

export function unlock() {
  if (!ac) {
    try {
      ac = new AudioContext();
    } catch {
      return;
    }
    master = ac.createGain();
    master.gain.value = 0.5;
    master.connect(ac.destination);
    buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // One steady noise for wind, rain and rumbling; weather() turns it up and down.
    const s = ac.createBufferSource(), filter = ac.createBiquadFilter(), gain = ac.createGain();
    s.buffer = buf;
    s.loop = true;
    filter.type = 'lowpass';
    gain.gain.value = 0;
    s.connect(filter).connect(gain).connect(master);
    s.start();
    loop = { gain, filter };
  }
  if (ac.state === 'suspended') void ac.resume();
}

function note(from: number, to: number, len: number, type: OscillatorType, vol: number, delay = 0) {
  if (!ac || !master) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + len);
}

function noise(len: number, from: number, to: number, vol: number, delay = 0) {
  if (!ac || !master || !buf) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = buf;
  s.loop = true;
  f.type = 'lowpass';
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random());
  s.stop(t + len);
}

/** Steady background noise: loudness 0..1 and pitch (low = rumble, high = rain). Muffled underground. */
export function weather(vol: number, pitch: number, muffled: boolean) {
  if (!ac || !loop) return;
  loop.gain.gain.setTargetAtTime(vol * (muffled ? 0.45 : 1), ac.currentTime, 0.3);
  loop.filter.frequency.setTargetAtTime(muffled ? Math.min(pitch, 260) : pitch, ac.currentTime, 0.3);
}

export const sfx = {
  dig: () => noise(0.09, 1800, 500, 0.35),
  place: () => note(260, 170, 0.09, 'square', 0.1),
  gem: () => [880, 1175, 1568].forEach((f, i) => note(f, f, 0.16, 'triangle', 0.25, i * 0.07)),
  click: () => note(520, 700, 0.07, 'square', 0.08),
  tick: () => note(900, 900, 0.07, 'square', 0.1),
  siren: () => { note(420, 840, 0.6, 'sawtooth', 0.09); note(840, 420, 0.6, 'sawtooth', 0.09, 0.6); },
  hurt: () => note(320, 90, 0.2, 'square', 0.16),
  crumble: () => noise(0.35, 700, 120, 0.4),
  thunder: () => { noise(0.12, 7000, 2000, 0.5); noise(1.6, 500, 50, 0.9, 0.08); },
  boom: () => { noise(2.6, 900, 40, 1.4); note(110, 24, 1.6, 'sine', 0.8); },
  megaBoom: () => { noise(5, 1600, 30, 2); note(90, 20, 4, 'sine', 1); note(65, 20, 4.5, 'triangle', 0.6); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => note(f, f, 0.3, 'triangle', 0.3, i * 0.12)),
  over: () => [440, 370, 311, 220].forEach((f, i) => note(f, f * 0.96, 0.35, 'square', 0.1, i * 0.22)),
};
