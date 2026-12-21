// Background music for the street: an original late-night konbini lo-fi loop, made entirely with WebAudio.
// Soft electric-piano chords, a round bass, a light shaker and rim click, a few pentatonic notes with a long echo,
// and a little vinyl dust. About 2.5 minutes of arrangement (six sections) before it comes round again.
// A timer looks ~0.6 s ahead every 100 ms and schedules notes, so it keeps time and costs almost no CPU.
import { audioBus } from './sounds.js';

const BPM = 76;
const STEP = 60 / BPM / 4;            // one sixteenth note, in seconds
const SWING = 0.16;                   // late 16ths feel lazy (fraction of a step)
const AHEAD = 0.6, EVERY = 100;       // look-ahead and timer period
const FADE_IN = 3, FADE_OUT = 0.7;    // seconds
const DUCK = 0.6;                     // 40% quieter while Pon talks / a file is processing

/* ---------- the music itself ---------- */
// Each chord: a bass note and the notes played on top (the bass supplies the root).
const CH = {
  Fmaj9:  { bass: 41, up: [57, 60, 64, 67] },
  Am9:    { bass: 45, up: [60, 64, 67, 71] },
  Dm9:    { bass: 38, up: [60, 64, 65, 69] },
  Gm9:    { bass: 43, up: [58, 62, 65, 69] },
  C13:    { bass: 36, up: [58, 64, 69, 74] },
  Bbmaj9: { bass: 46, up: [62, 65, 69, 72] },
  A7b13:  { bass: 45, up: [55, 61, 65, 76] },
};
const P = (names) => names.split(' ').map((n) => CH[n]);

// Six sections of eight bars: intro, groove, melody, a quiet bridge in D minor, melody again, a thin outro.
// drums: 0 none, 1 shaker only, 2 shaker + kick + rim, 3 same with ghost notes. cutoff = how bright the keys are.
const SECTIONS = [
  { name: 'intro',  prog: P('Fmaj9 Am9 Dm9 Gm9 Fmaj9 Am9 Bbmaj9 C13'),  drums: 0, groove: false, comp2: false, melody: 0,    cutoff: 1700 },
  { name: 'groove', prog: P('Fmaj9 Am9 Dm9 Gm9 Fmaj9 Am9 Bbmaj9 C13'),  drums: 2, groove: true,  comp2: true,  melody: 0,    cutoff: 2600 },
  { name: 'tune',   prog: P('Bbmaj9 Am9 Gm9 C13 Fmaj9 Dm9 Gm9 C13'),    drums: 3, groove: true,  comp2: true,  melody: 0.6,  cutoff: 3400 },
  { name: 'bridge', prog: P('Dm9 Bbmaj9 Gm9 A7b13 Dm9 Bbmaj9 Gm9 C13'), drums: 1, groove: false, comp2: false, melody: 0.3,  cutoff: 2200 },
  { name: 'return', prog: P('Fmaj9 Am9 Bbmaj9 C13 Fmaj9 Dm9 Gm9 C13'),  drums: 3, groove: true,  comp2: true,  melody: 0.7,  cutoff: 3600 },
  { name: 'outro',  prog: P('Fmaj9 Am9 Dm9 Gm9 Bbmaj9 Am9 Gm9 Fmaj9'),  drums: 1, groove: false, comp2: false, melody: 0.2,  cutoff: 1500 },
];
const BARS = SECTIONS.length * 8, STEPS = BARS * 16;     // 48 bars, about 151 seconds

// Melody notes come from one pentatonic set (F G A C D), which fits every chord above.
const SCALE = [65, 67, 69, 72, 74, 77, 79];
function rng(seed) { // small repeatable random numbers, so the tune is composed once and the same every time
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// MELODY[bar] = [{ step, note, len }]. Every two bars a short phrase is stated, then answered a step away.
const MELODY = Array.from({ length: BARS }, () => []);
SECTIONS.forEach((sec, si) => {
  if (!sec.melody) return;
  const r = rng(1000 + si * 77);
  for (let phrase = 0; phrase < 4; phrase++) {
    const slots = [0, 3, 6, 8, 10, 12].filter(() => r() < 0.35 + sec.melody * 0.5).slice(0, 4);
    if (!slots.length) slots.push(0);
    let idx = 2 + Math.floor(r() * 3);
    const line = slots.map((step) => { idx = Math.max(0, Math.min(SCALE.length - 1, idx + Math.round((r() - 0.5) * 4))); return { step, idx }; });
    const bar = si * 8 + phrase * 2;
    const answer = r() < 0.5 ? 1 : -1;
    line.forEach((n, i) => MELODY[bar].push({ step: n.step, note: SCALE[n.idx], len: 2 + (i === line.length - 1 ? 4 : 0) }));
    // the answer: same rhythm, moved a scale step, leaving the last note out; every other phrase rests on bar 4
    if (phrase % 2 === 1 && r() < 0.5) continue;
    line.slice(0, -1).forEach((n) => MELODY[bar + 1].push({ step: n.step, note: SCALE[Math.max(0, Math.min(SCALE.length - 1, n.idx + answer))], len: 3 }));
  }
});

/* ---------- audio graph (built once, on first start) ---------- */
let ctx = null, g = null, running = false, timer = 0, hideTimer = 0;
let nextTime = 0, stepNo = 0, level = 0.3;
let held = false, speechUntil = 0, duckTimer = 0;
let crackle = null;
const stats = { steps: 0, notes: 0, starts: 0 };

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

function build(c, master) {
  const b = {};
  // everything musical goes in `bus`, through a soft low-pass and a gentle compressor, then duck and fade, then the shared master
  b.bus = c.createGain();
  b.keysLp = c.createBiquadFilter();           // brightness of the piano, moves from section to section
  b.keysLp.type = 'lowpass'; b.keysLp.frequency.value = 1700; b.keysLp.Q.value = 0.4;
  b.keys = c.createGain();                     // electric-piano level, with a slow tremolo on it
  b.keys.gain.value = 0.85;
  b.lp = c.createBiquadFilter();
  b.lp.type = 'lowpass'; b.lp.frequency.value = 4200; b.lp.Q.value = 0.3;
  b.comp = c.createDynamicsCompressor();
  b.comp.threshold.value = -16; b.comp.knee.value = 20; b.comp.ratio.value = 3; b.comp.attack.value = 0.02; b.comp.release.value = 0.3;
  b.duck = c.createGain();
  b.fade = c.createGain(); b.fade.gain.value = 0;
  b.meter = c.createAnalyser(); b.meter.fftSize = 2048;
  b.keysLp.connect(b.keys); b.keys.connect(b.bus);
  b.bus.connect(b.lp); b.lp.connect(b.comp); b.comp.connect(b.duck); b.duck.connect(b.fade);
  b.fade.connect(master); b.fade.connect(b.meter);

  // tremolo: a slow wobble on the piano level
  const lfo = c.createOscillator(), depth = c.createGain();
  lfo.frequency.value = 3.4; depth.gain.value = 0.1;
  lfo.connect(depth).connect(b.keys.gain); lfo.start();

  // room: a short generated reverb for the piano
  const len = Math.floor(c.sampleRate * 1.8), ir = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
  b.verb = c.createConvolver(); b.verb.buffer = ir;
  b.verbIn = c.createGain(); b.verbIn.gain.value = 0.3;
  b.verbIn.connect(b.verb); b.verb.connect(b.bus);

  // echo for the melody: a dotted-eighth delay that gets darker every repeat
  b.echoIn = c.createGain(); b.echoIn.gain.value = 0.6;
  b.echo = c.createDelay(2); b.echo.delayTime.value = STEP * 3;
  const fb = c.createGain(); fb.gain.value = 0.46;
  const dark = c.createBiquadFilter(); dark.type = 'lowpass'; dark.frequency.value = 1800;
  b.echoIn.connect(b.echo); b.echo.connect(dark); dark.connect(fb); fb.connect(b.echo); dark.connect(b.bus);

  // noise to reuse for shaker and rim: one second, made once
  const nl = c.sampleRate, nb = c.createBuffer(1, nl, c.sampleRate), nd = nb.getChannelData(0);
  for (let i = 0; i < nl; i++) nd[i] = Math.random() * 2 - 1;
  b.noise = nb;

  // vinyl dust: three seconds of rare little clicks, looped
  const cl = c.sampleRate * 3, cb = c.createBuffer(1, cl, c.sampleRate), cd = cb.getChannelData(0);
  for (let i = 0; i < cl; i++) { cd[i] = (Math.random() - 0.5) * 0.02; if (Math.random() < 0.00035) { const a = (Math.random() - 0.5) * 1.4; for (let k = 0; k < 6 && i + k < cl; k++) cd[i + k] += a * (1 - k / 6); } }
  b.dust = cb;
  return b;
}

/** Make a voice's nodes tidy themselves up when the oscillator or noise source ends. */
function tidy(src, ...nodes) { src.onended = () => { src.disconnect(); nodes.forEach((n) => n.disconnect()); }; }

/** One Rhodes-like note: a sine, a slightly detuned triangle, and a short bell on top. */
function keyNote(freq, t, dur, vol) {
  const main = ctx.createGain();
  main.gain.setValueAtTime(0.0001, t);
  main.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  main.gain.exponentialRampToValueAtTime(vol * 0.4, t + 0.5);
  main.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  main.connect(g.keysLp);
  main.connect(g.verbIn);
  const a = ctx.createOscillator(), c = ctx.createOscillator();
  a.type = 'sine'; a.frequency.value = freq;
  c.type = 'triangle'; c.frequency.value = freq; c.detune.value = 7;
  const cg = ctx.createGain(); cg.gain.value = 0.3;
  a.connect(main); c.connect(cg).connect(main);
  const bell = ctx.createOscillator(), bg = ctx.createGain();
  bell.type = 'sine'; bell.frequency.value = freq * 4;
  bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(vol * 0.25, t + 0.004); bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
  bell.connect(bg).connect(g.keysLp);
  [a, c].forEach((o) => { o.start(t); o.stop(t + dur + 0.05); });
  bell.start(t); bell.stop(t + 0.32);
  a.onended = () => { a.disconnect(); c.disconnect(); cg.disconnect(); main.disconnect(); };
  bell.onended = () => { bell.disconnect(); bg.disconnect(); };
  stats.notes++;
}

function chord(ch, t, dur, vol) {
  ch.up.forEach((m, i) => keyNote(hz(m), t + i * 0.011 + Math.random() * 0.006, dur, vol * (1 - i * 0.07)));
}

function bassNote(m, t, dur, vol) {
  const o = ctx.createOscillator(), h = ctx.createOscillator(), og = ctx.createGain(), hg = ctx.createGain();
  o.type = 'sine'; o.frequency.value = hz(m);
  h.type = 'triangle'; h.frequency.value = hz(m + 12); hg.gain.value = 0.22;   // a touch of octave so small speakers hear it
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  og.gain.exponentialRampToValueAtTime(vol * 0.5, t + dur * 0.6);
  og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(og); h.connect(hg).connect(og); og.connect(g.bus);
  o.start(t); h.start(t); o.stop(t + dur + 0.03); h.stop(t + dur + 0.03);
  o.onended = () => { o.disconnect(); h.disconnect(); hg.disconnect(); og.disconnect(); };
  stats.notes++;
}

function kick(t, vol) {
  const o = ctx.createOscillator(), og = ctx.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(115, t); o.frequency.exponentialRampToValueAtTime(46, t + 0.13);
  og.gain.setValueAtTime(vol, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
  o.connect(og).connect(g.bus); o.start(t); o.stop(t + 0.3);
  o.onended = () => { o.disconnect(); og.disconnect(); };
}

/** A burst of the shared noise through a band-pass: shaker/brush (long, high) or rim click (short, mid). */
function noiseHit(t, { freq, q, vol, attack, dur }) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), ng = ctx.createGain();
  s.buffer = g.noise;
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.linearRampToValueAtTime(vol, t + attack);
  ng.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f).connect(ng).connect(g.bus);
  s.start(t, Math.random() * 0.8); s.stop(t + dur + 0.02);
  tidy(s, f, ng);
}

function melodyNote(m, t, len) {
  const dur = len * STEP + 0.7;
  const o = ctx.createOscillator(), o2 = ctx.createOscillator(), og = ctx.createGain(), og2 = ctx.createGain();
  o.type = 'sine'; o.frequency.value = hz(m);
  o2.type = 'triangle'; o2.frequency.value = hz(m); o2.detune.value = -5; og2.gain.value = 0.25;
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.07, t + 0.025);
  og.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(og); o2.connect(og2).connect(og);
  og.connect(g.bus); og.connect(g.echoIn); og.connect(g.verbIn);
  o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  o.onended = () => { o.disconnect(); o2.disconnect(); og2.disconnect(); og.disconnect(); };
  stats.notes++;
}

/* ---------- the clock ---------- */
function playStep(n, t) {
  const inLoop = n % STEPS, bar = Math.floor(inLoop / 16), s = inLoop % 16;
  const si = Math.floor(bar / 8), sec = SECTIONS[si], ch = sec.prog[bar % 8];
  const late = s % 2 ? SWING * STEP : 0;           // swung 16ths
  const at = t + late;
  stats.steps++;

  if (s === 0 && bar % 8 === 0) g.keysLp.frequency.setTargetAtTime(sec.cutoff, t, 1.2);   // each section is a little brighter or darker

  // piano: a long chord on the bar, a lighter answer on the groove sections
  if (s === 0) chord(ch, at, STEP * 14, 0.05);
  if (sec.comp2 && s === 10) chord(ch, at, STEP * 5, 0.03);
  if (sec.comp2 && s === 14 && bar % 4 === 3 && Math.random() < 0.7) chord(ch, at, STEP * 3, 0.022);

  // bass
  if (s === 0) bassNote(ch.bass, at, STEP * (sec.groove ? 9 : 14), 0.16);
  if (sec.groove && s === 10) bassNote(ch.bass + 7, at, STEP * 3, 0.1);
  if (sec.groove && s === 14 && Math.random() < 0.45) bassNote(ch.bass + 12, at, STEP * 2, 0.06);

  // drums: shaker on the eighths, kick on 1 and the "and" of 3, rim click on 2 and 4
  if (sec.drums >= 1 && s % 2 === 0) noiseHit(at, { freq: 7200, q: 0.8, vol: s % 4 === 0 ? 0.022 : 0.014, attack: 0.012, dur: 0.07 });
  if (sec.drums === 3 && s % 2 === 1 && Math.random() < 0.3) noiseHit(at, { freq: 8000, q: 0.8, vol: 0.007, attack: 0.008, dur: 0.04 });
  if (sec.drums >= 2) {
    if (s === 0 || s === 10) kick(at, s === 0 ? 0.2 : 0.13);
    if (sec.drums === 3 && s === 7 && Math.random() < 0.25) kick(at, 0.07);
    if (s === 4 || s === 12) noiseHit(at, { freq: 1900, q: 3, vol: 0.05, attack: 0.002, dur: 0.05 });
    if (sec.drums === 3 && s === 15 && Math.random() < 0.25) noiseHit(at, { freq: 1900, q: 3, vol: 0.02, attack: 0.002, dur: 0.04 });
  }

  // the tune
  for (const m of MELODY[bar]) if (m.step === s) melodyNote(m.note, at, m.len);
}

function tick() {
  timer = 0;
  if (!running || !ctx) return;
  const now = ctx.currentTime;
  if (nextTime < now - 0.2) nextTime = now + 0.05;                // the page was frozen for a while: carry on from now
  while (nextTime < now + AHEAD) { playStep(stepNo++, nextTime); nextTime += STEP; }
  timer = setTimeout(tick, EVERY);
}

function startDust() {
  if (crackle) return;
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), d = ctx.createGain();
  s.buffer = g.dust; s.loop = true;
  f.type = 'highpass'; f.frequency.value = 1500; d.gain.value = 0.05;
  s.connect(f).connect(d).connect(g.bus); s.start();
  crackle = { s, f, d };
}
function stopDust() {
  if (!crackle) return;
  const { s, f, d } = crackle; crackle = null;
  try { s.stop(); } catch { /* already stopped */ }
  s.disconnect(); f.disconnect(); d.disconnect();
}

/* ---------- controls ---------- */
function applyFade(to, seconds) {
  const t = ctx.currentTime;
  g.fade.gain.cancelScheduledValues(t);
  g.fade.gain.setValueAtTime(g.fade.gain.value, t);
  g.fade.gain.linearRampToValueAtTime(to, t + seconds);
}

function applyDuck() {
  if (!g) return;
  const want = held || performance.now() < speechUntil;
  g.duck.gain.setTargetAtTime(want ? DUCK : 1, ctx.currentTime, want ? 0.12 : 0.5);
}

/** Begin (or resume) the music. Safe to call any time; it only does something after the browser allows audio and while sound is on. */
export function startMusic() {
  if (running || document.hidden) return;
  const bus = audioBus();                       // null while sound is off or audio is unavailable
  if (!bus) return;
  try {
    if (!ctx) { ctx = bus.ctx; g = build(ctx, bus.master); }
    if (ctx.state === 'suspended') ctx.resume();
    clearTimeout(hideTimer);
    running = true;
    stats.starts++;
    nextTime = ctx.currentTime + 0.1;
    startDust();
    applyFade(level, FADE_IN);
    applyDuck();
    tick();
  } catch {
    running = false;
  }
}

/** Fade the music out and stop scheduling. */
export function stopMusic() {
  if (!running) return;
  running = false;
  clearTimeout(timer); timer = 0;
  applyFade(0, FADE_OUT);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { if (!running) stopDust(); }, FADE_OUT * 1000 + 700);
}

/** Overall music loudness, 0 to 1 (about 0.3 is the default). */
export function setMusicLevel(v) {
  level = Math.max(0, Math.min(1, v));
  if (running) applyFade(level, 0.3);
}

/** Lower the music for a while: duckMusic(3) for three seconds, duckMusic(Infinity) until duckMusic(0). */
export function duckMusic(seconds = 3) {
  clearTimeout(duckTimer);
  if (seconds === Infinity) held = true;
  else if (seconds <= 0) { held = false; speechUntil = 0; }
  else { speechUntil = performance.now() + seconds * 1000; duckTimer = setTimeout(applyDuck, seconds * 1000 + 30); }
  applyDuck();
}

/** For checking: how loud the music alone is right now (RMS, 0..1), and a few counters. */
export function musicLevel() {
  if (!g) return 0;
  const d = new Float32Array(g.meter.fftSize);
  g.meter.getFloatTimeDomainData(d);
  let sum = 0;
  for (let i = 0; i < d.length; i++) sum += d[i] * d[i];
  return Math.sqrt(sum / d.length);
}
export const musicStats = () => ({ ...stats, running, hasTimer: !!timer, section: running ? SECTIONS[Math.floor((stepNo % STEPS) / 128)].name : null, step: stepNo, duck: g?.duck.gain.value ?? 1, fade: g?.fade.gain.value ?? 0 });

// Not playing in a background tab: stop when hidden, pick up again when the tab comes back.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (running) { stopMusic(); wasPlaying = true; } }
  else if (wasPlaying) { wasPlaying = false; startMusic(); }
});
let wasPlaying = false;
