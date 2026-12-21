// The machine's own noises, synthesised here and kept quiet: coin, a noise for each kind while it works,
// the can dropping, and a short "finished" tune. No recordings.
import { sound } from './ui.js';

let ctx = null, master = null, meter = null;

function audio() {
  if (!sound.on) return null;
  try {
    if (!ctx) {
      ctx = window.kitbagAudio || new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.55;
      meter = ctx.createAnalyser();
      master.connect(meter);
      meter.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** A tone that fades away, like something struck. `to` slides the pitch. */
function ping(delay, freq, dur, { vol = 0.05, type = 'sine', to } = {}) {
  const at = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(master);
  o.start(at);
  o.stop(at + dur + 0.02);
}

export const press = () => { if (audio()) ping(0, 1480, 0.07, { vol: 0.05 }); };
export const pip = () => { if (audio()) { ping(0, 1319, 0.1); ping(0.11, 988, 0.14); } };
export const oops = () => { if (audio()) { ping(0, 392, 0.18, { vol: 0.08 }); ping(0.2, 311, 0.3, { vol: 0.08 }); } };
/** A coin going down the chute. */
export function coin() {
  if (!audio()) return;
  [[0, 3136], [0.09, 2794], [0.16, 2637]].forEach(([t, f]) => { ping(t, f, 0.09, { vol: 0.04 }); ping(t, f * 1.51, 0.05, { vol: 0.02 }); });
  ping(0.3, 210, 0.12, { vol: 0.12, to: 90 });
}
/** ガコン: the can lands in the tray. */
export function gakon() {
  if (!audio()) return;
  ping(0, 140, 0.28, { vol: 0.4, to: 48 });
  ping(0, 620, 0.06, { vol: 0.08, type: 'triangle' });
  ping(0.13, 120, 0.16, { vol: 0.18, to: 60 });
  ping(0.13, 1240, 0.08, { vol: 0.03 });
  ping(0.22, 880, 0.07, { vol: 0.025 });
}
/** The kitchen timer: pi, pi, piii. */
export const finished = () => { if (audio()) [[0, 0.11], [0.19, 0.11], [0.38, 0.45]].forEach(([at, dur]) => ping(at, 2093, dur, { vol: 0.05 })); };

/* ---------- at work: each kind has its own quiet machine noise, over a low hum ---------- */
let washing = null;
const TAU = Math.PI * 2;
/** `voice(t, noise)` gives the sample at time t of a 3 s loop. */
const VOICES = {
  // a printer head: a buzzing pass, a little step, a buzzing pass back
  image: (t, n) => {
    const s = t % 1;
    const pass = s < 0.62 ? Math.min(1, s / 0.05, (0.62 - s) / 0.05) : 0;
    const note = Math.floor(t) % 2 ? 262 : 311;
    return Math.sin(TAU * note * s) * Math.sin(TAU * 46 * s) * 0.09 * pass + n * 0.07 * pass + (s > 0.7 && s < 0.71 ? n * 0.6 : 0);
  },
  // a tape deck: soft motor and the reels ticking over
  mp3: (t, n) => Math.sin(TAU * 172 * t) * 0.025 + Math.sin(TAU * 344 * t) * 0.008 + n * 0.035 + (t % 0.375 < 0.012 ? n * 0.5 : 0),
  // a turntable: surface noise, the odd crackle, a slow once-a-turn thump
  flac: (t, n) => n * 0.03 + (Math.random() < 0.0007 ? (Math.random() - 0.5) * 0.5 : 0) + (t % 1.5 < 0.09 ? Math.sin(TAU * 70 * (t % 1.5)) * Math.exp(-(t % 1.5) * 40) * 0.16 : 0),
  // a projector: a quick even clatter
  video: (t, n) => {
    const s = t % (1 / 12);
    return n * Math.exp(-s * 190) * 0.42 + Math.sin(TAU * 120 * t) * 0.02 + n * 0.015;
  },
};
VOICES.bgremove = VOICES.image;

function workLoop(kind) {
  const rate = ctx.sampleRate, len = rate * 3;
  const buf = ctx.createBuffer(1, len, rate);
  const d = buf.getChannelData(0);
  const voice = VOICES[kind] || VOICES.mp3;
  let noise = 0;
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    noise += ((Math.random() * 2 - 1) - noise) * 0.35;
    d[i] = Math.sin(TAU * 100 * t) * 0.012 + voice(t, noise);
  }
  return buf;
}

export function startWash(kind) {
  stopWash();
  if (!audio()) return;
  const t = ctx.currentTime;
  const source = ctx.createBufferSource(), gain = ctx.createGain();
  source.buffer = workLoop(kind);
  source.loop = true;
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.linearRampToValueAtTime(0.8, t + 0.3);
  source.connect(gain).connect(master);
  source.start(t);
  washing = { source, gain };
}

export function stopWash() {
  const w = washing;
  washing = null;
  if (!w) return;
  const t = ctx.currentTime;
  w.gain.gain.cancelScheduledValues(t);
  w.gain.gain.setValueAtTime(w.gain.gain.value, t);
  w.gain.gain.linearRampToValueAtTime(0.0001, t + 0.25);
  w.source.stop(t + 0.3);
}

/** The shared audio context and master gain, for the background music (null while sound is off or unavailable). */
export function audioBus() {
  const c = audio();
  return c ? { ctx: c, master } : null;
}

/** How loud the machine is right now (0..1), for checking. */
export function level() {
  if (!meter) return 0;
  const d = new Float32Array(meter.fftSize);
  meter.getFloatTimeDomainData(d);
  return Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length);
}
