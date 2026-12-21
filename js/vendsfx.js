// The sounds of a real vending machine, all synthesised with WebAudio (no files).
// workStart(kind) / workStop()  while a file is being processed: compressor hum, motor spin-up, a carousel of
//                               randomised clanks, ratchets, solenoid thunks and relay clacks, plus a faint per-kind flavour
// release()                     the latch lets go and the product starts to fall
// tray(power)                   something hits the tray; power 0..1 (called for each bounce)
// settle()                      the product has stopped moving
import { audioBus } from './sounds.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp01 = (v) => Math.max(0, Math.min(1, v || 0));

/* ---------- shared building blocks ---------- */
let noiseCtx = null, noiseBuf = null;
/** Two seconds of white noise, rendered once per context and reused by every hit. */
function noise(ctx) {
  if (noiseCtx !== ctx) {
    const n = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    noiseCtx = ctx;
  }
  return noiseBuf;
}

const free = (...nodes) => nodes[0].addEventListener('ended', () => nodes.forEach((n) => { try { n.disconnect(); } catch { /* gone */ } }));

/** A short burst of filtered noise: the body of every click, clank and rattle. */
function hit(ctx, dest, at, freq, q, dur, vol, type = 'bandpass') {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise(ctx);
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.002);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(at, Math.random() * 1.5, dur + 0.03);
  src.stop(at + dur + 0.03);
  free(src, f, g);
}

/** A decaying tone, like something struck. `to` slides the pitch. */
function tone(ctx, dest, at, f0, dur, vol, { to, type = 'sine' } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, at);
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(dest);
  o.start(at);
  o.stop(at + dur + 0.02);
  free(o, g);
}

/** Noise through a band that slides from f0 to f1: a print head, a tape winding. */
function sweep(ctx, dest, at, f0, f1, dur, vol) {
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise(ctx);
  f.type = 'bandpass';
  f.Q.value = 5;
  f.frequency.setValueAtTime(f0, at);
  f.frequency.exponentialRampToValueAtTime(f1, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + dur * 0.25);
  g.gain.linearRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(dest);
  src.start(at, Math.random() * 1.5, dur + 0.03);
  src.stop(at + dur + 0.03);
  free(src, f, g);
}

/* ---------- the individual mechanical events ---------- */
/** A metal clank: noise burst plus a couple of inharmonic partials. */
function clank(ctx, dest, at) {
  const f = rnd(1100, 3200);
  hit(ctx, dest, at, f, 6, rnd(0.04, 0.09), rnd(0.05, 0.09));
  const p = rnd(500, 1800);
  tone(ctx, dest, at, p, rnd(0.08, 0.16), 0.022);
  tone(ctx, dest, at, p * 2.31, rnd(0.05, 0.1), 0.012);
  if (Math.random() < 0.5) tone(ctx, dest, at, p * 3.87, 0.05, 0.006);
}
/** A pawl riding over the teeth of a gear: a quick run of clicks that rises a little. */
function ratchet(ctx, dest, at) {
  const n = 4 + Math.floor(Math.random() * 5), iv = rnd(0.028, 0.04), f = rnd(1800, 2600);
  for (let i = 0; i < n; i++) {
    hit(ctx, dest, at + i * iv, f + i * 110, 10, 0.016, rnd(0.03, 0.05));
    tone(ctx, dest, at + i * iv, 900 + i * 60, 0.02, 0.008);
  }
}
/** A solenoid thunk. */
function thunk(ctx, dest, at) {
  tone(ctx, dest, at, rnd(100, 130), 0.14, 0.09, { to: 52 });
  hit(ctx, dest, at, 320, 1, 0.06, 0.04);
}
/** A relay clacking over: two small clicks. */
function relay(ctx, dest, at) {
  hit(ctx, dest, at, 3500, 4, 0.012, 0.07);
  hit(ctx, dest, at + 0.02, 2500, 4, 0.014, 0.05);
  tone(ctx, dest, at, 1400, 0.03, 0.015);
}

/* ---------- processing: a loop made of continuous drones and look-ahead scheduled events ---------- */
let run = null;

function osc(ctx, dest, type, freq, gain) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.value = gain;
  o.connect(g).connect(dest);
  o.start();
  return { o, g };
}

export function workStart(kind) {
  workStop();
  const bus = audioBus();
  if (!bus) return;
  const { ctx, master } = bus;
  const now = ctx.currentTime;
  const out = ctx.createGain();
  out.gain.setValueAtTime(0.0001, now);
  out.gain.linearRampToValueAtTime(0.6, now + 0.5);
  out.connect(master);
  const nodes = [out];
  const drones = [];

  // refrigeration compressor: 55 Hz and its harmonics (small speakers only play the upper ones), with a slow wobble
  const hum = ctx.createGain();
  hum.gain.value = 1;
  hum.connect(out);
  nodes.push(hum);
  [[55, 'sine', 0.05], [110.4, 'sine', 0.03], [165, 'sine', 0.014], [220.7, 'triangle', 0.008]].forEach(([f, type, g]) => drones.push(osc(ctx, hum, type, f, g)));
  const buzz = ctx.createBiquadFilter();
  buzz.type = 'lowpass';
  buzz.frequency.value = 260;
  buzz.connect(hum);
  nodes.push(buzz);
  const saw = osc(ctx, buzz, 'sawtooth', 55, 0.02);
  drones.push(saw);
  const lfo = osc(ctx, saw.o.frequency, 'sine', 0.35, 0.6); // pitch wobble
  const lfo2 = osc(ctx, hum.gain, 'sine', 0.8, 0.12);      // load wobble
  drones.push(lfo, lfo2);

  // motor spin-up
  const motor = ctx.createOscillator(), mf = ctx.createBiquadFilter(), mg = ctx.createGain();
  motor.type = 'sawtooth';
  motor.frequency.setValueAtTime(30, now);
  motor.frequency.exponentialRampToValueAtTime(130, now + 0.9);
  mf.type = 'lowpass';
  mf.frequency.value = 420;
  mg.gain.setValueAtTime(0.0001, now);
  mg.gain.linearRampToValueAtTime(0.04, now + 0.5);
  mg.gain.linearRampToValueAtTime(0.0001, now + 1.5);
  motor.connect(mf).connect(mg).connect(out);
  motor.start(now);
  motor.stop(now + 1.6);
  free(motor, mf, mg);

  // per-kind continuous flavour, kept faint
  if (kind === 'mp3' || kind === 'flac') {
    const whirr = osc(ctx, out, 'sine', kind === 'mp3' ? 190 : 140, 0.01);
    drones.push(whirr, osc(ctx, whirr.o.frequency, 'sine', 4.5, 3));
    if (kind === 'mp3') {
      const hiss = ctx.createBufferSource(), hf = ctx.createBiquadFilter(), hg = ctx.createGain();
      hiss.buffer = noise(ctx);
      hiss.loop = true;
      hf.type = 'highpass';
      hf.frequency.value = 5000;
      hg.gain.value = 0.006;
      hiss.connect(hf).connect(hg).connect(out);
      hiss.start(now, Math.random());
      drones.push({ o: hiss });
      nodes.push(hf, hg);
    }
  }

  const r = {
    ctx, out, nodes, drones, kind, timer: 0,
    nextClank: now + 0.7, nextRatchet: now + rnd(1.5, 2.5), nextThunk: now + rnd(1.2, 2.4), nextRelay: now + rnd(3, 5), nextFlavour: now + 1,
  };
  r.timer = setInterval(() => schedule(r), 100);
  run = r;
  schedule(r);
}

/** Look-ahead: queue everything due in the next 0.3 s on the audio clock, with randomised gaps. */
function schedule(r) {
  const { ctx, out } = r;
  const now = ctx.currentTime, until = now + 0.3;
  const due = (key, gap) => {
    if (r[key] < now) r[key] = now + 0.02;   // the page was throttled: don't burst-play the backlog
    while (r[key] < until) {
      const at = r[key];
      r[key] += typeof gap === 'function' ? gap() : gap;
      due.fire(at);
    }
  };
  due.fire = null;
  const go = (key, gap, fire) => { due.fire = fire; due(key, gap); };
  go('nextClank', () => rnd(0.22, 0.9), (at) => clank(ctx, out, at));
  go('nextRatchet', () => rnd(1.6, 3.2), (at) => ratchet(ctx, out, at));
  go('nextThunk', () => rnd(2.4, 5), (at) => thunk(ctx, out, at));
  go('nextRelay', () => rnd(4, 7.5), (at) => relay(ctx, out, at));
  const k = r.kind;
  if (k === 'image' || k === 'bgremove') {
    go('nextFlavour', () => rnd(1.1, 2.2), (at) => { sweep(ctx, out, at, 1500, 4500, 0.24, 0.022); sweep(ctx, out, at + 0.32, 4200, 1600, 0.2, 0.014); });
  } else if (k === 'mp3') {
    go('nextFlavour', () => rnd(0.4, 1.1), (at) => hit(ctx, out, at, 4000, 3, 0.01, 0.015));
  } else if (k === 'flac') {
    go('nextFlavour', () => rnd(0.15, 0.6), (at) => { hit(ctx, out, at, 6000, 1, 0.006, rnd(0.006, 0.014), 'highpass'); if (Math.random() < 0.08) tone(ctx, out, at, 70, 0.12, 0.03, { to: 50 }); });
  } else if (k === 'video') {
    go('nextFlavour', () => (1 / 18) * rnd(0.88, 1.12), (at) => hit(ctx, out, at, 2800, 3, 0.012, 0.02));
  }
}

export function workStop() {
  const r = run;
  run = null;
  if (!r) return;
  clearInterval(r.timer);
  const { ctx, out } = r;
  const t = ctx.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setValueAtTime(Math.max(out.gain.value, 0.0001), t);
  out.gain.linearRampToValueAtTime(0.0001, t + 0.35);
  const end = t + 0.4;
  r.drones.forEach(({ o }) => { try { o.stop(end); } catch { /* not started */ } });
  setTimeout(() => r.nodes.concat(r.drones.map((d) => d.g).filter(Boolean)).forEach((n) => { try { n.disconnect(); } catch { /* gone */ } }), 600);
}

/* ---------- the drop ---------- */
export function release() {
  const bus = audioBus();
  if (!bus) return;
  const { ctx, master } = bus;
  const t = ctx.currentTime + 0.01;
  // the latch solenoid lets go
  tone(ctx, master, t, 170, 0.12, 0.16, { to: 60 });
  hit(ctx, master, t, 2400, 3, 0.02, 0.09);
  hit(ctx, master, t + 0.025, 1500, 4, 0.03, 0.05);
  // the product starts to slide and rattle past the flap
  for (let i = 0; i < 7; i++) hit(ctx, master, t + 0.08 + i * (0.045 - i * 0.003), rnd(1500, 3600), 4, 0.025, 0.02 + i * 0.004);
}

export function tray(power) {
  const bus = audioBus();
  if (!bus) return;
  const { ctx, master } = bus;
  const p = clamp01(power), t = ctx.currentTime + 0.005;
  const lift = 1 + (1 - p) * 0.45; // lighter bounces ring higher and shorter
  // hollow body knock
  tone(ctx, master, t, 200 * lift, 0.1 + 0.16 * p, 0.05 + 0.25 * p, { to: 80 * lift });
  // the tray's own hollow note
  tone(ctx, master, t, 340 * lift, 0.08 + 0.16 * p, 0.012 + 0.05 * p);
  // bright rattle tick
  hit(ctx, master, t, rnd(3000, 5000), 3, 0.03 + 0.03 * p, 0.015 + 0.07 * p);
  tone(ctx, master, t, rnd(1700, 2300), 0.04, 0.008 + 0.02 * p);
  if (p > 0.45) hit(ctx, master, t + 0.03, rnd(1200, 2400), 5, 0.05, 0.02 * p); // loose plastic buzz
}

export function settle() {
  const bus = audioBus();
  if (!bus) return;
  const { ctx, master } = bus;
  const t = ctx.currentTime + 0.01;
  tone(ctx, master, t, 3200, 0.12, 0.03);
  tone(ctx, master, t, 4850, 0.07, 0.014);
  hit(ctx, master, t, 4500, 3, 0.012, 0.02);
}
