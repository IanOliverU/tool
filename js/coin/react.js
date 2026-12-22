// How the machine answers the coin: the slot ring wakes as it nears, then a clink, a rattle down inside,
// a small nudge, 投入 on the readout and lamps running down to the processing window. About 0.85 s, no flashing.
// createReaction(...) -> { near(k), accept(ext) }
//   near(k)     k = 0..1, how far the coin is along its flight
//   accept(ext) call as the coin enters the slot; resolves when the machine has swallowed it
import { audioBus } from '../sounds.js';

const END = 850;                              // ms from the coin entering to everything at rest
const LAMPS = [[0.345, 0.79], [0.324, 0.769], [0.303, 0.748], [0.282, 0.727]]; // slot -> window
const LAMP_AT = (i) => 90 + i * 110;          // the rattle ticks use the same times
const DROP = 540;                             // the coin lands and the window takes over

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const ease = (a, b, v) => { const k = clamp01((v - a) / (b - a)); return k * k * (3 - 2 * k); };

export function createReaction({ T, scene, F = 0.35, WINDOW = { x: -0.24, y: 0.6, w: 0.48, h: 0.44 }, slot = { x: 0.425, y: 0.82 }, slotGlow, screen, onUpdate, nudge }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const glow = (color, k) => new T.MeshBasicMaterial({
    color: new T.Color(color).multiplyScalar(k), transparent: true, opacity: 0,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  const add = (geometry, material, x, y, z) => {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    scene.add(m);
    return m;
  };

  // a halo that closes in on the slot
  const haloMat = glow(0xff9a58, 1.6);
  const halo = add(new T.TorusGeometry(0.047, 0.0045, 8, 48), haloMat, slot.x, slot.y, F + 0.027);
  halo.visible = false;

  // four small lenses, dim when idle
  const OFF = new T.Color(0x4a3018), ON = new T.Color(0xffb45a).multiplyScalar(2);
  const bezel = new T.MeshStandardMaterial({ color: 0xc9c4ba, metalness: 0.85, roughness: 0.3 });
  const lamps = LAMPS.map(([x, y]) => {
    add(new T.CircleGeometry(0.0095, 20), bezel, x, y, F + 0.0035);
    const mat = new T.MeshBasicMaterial({ color: OFF.clone(), toneMapped: false });
    add(new T.CircleGeometry(0.0065, 20), mat, x, y, F + 0.0045);
    return mat;
  });

  // the window's rim, lit once as the coin arrives
  const rimShape = (grow, path) => {
    const x = WINDOW.x - grow, y = WINDOW.y - grow, w = WINDOW.w + grow * 2, h = WINDOW.h - 0.014 + grow * 2, r = 0.012 + grow;
    path.moveTo(x + r, y);
    path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r);
    path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
    path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
    return path;
  };
  const shape = rimShape(0.012, new T.Shape());
  shape.holes.push(rimShape(0.002, new T.Path()));
  const rimMat = glow(0xffc878, 1.4);
  const rim = add(new T.ShapeGeometry(shape, 6), rimMat, 0, 0, F + 0.017); // proud of the steel frame
  rim.visible = false;

  let coming = 0;        // latest near(k)
  let run = null;        // { t0, done, landed }

  function rest() {
    halo.visible = rim.visible = false;
    haloMat.opacity = rimMat.opacity = 0;
    for (const m of lamps) m.color.copy(OFF);
  }

  function update() {
    if (!run && !coming) return;
    const t = run ? performance.now() - run.t0 : -1;

    let ring;
    if (!run) ring = ease(0.3, 1, coming);
    else if (reduce) ring = 1;
    else ring = 1 - ease(60, 420, t);
    halo.visible = ring > 0.01;
    haloMat.opacity = ring * 0.85;
    halo.scale.setScalar(reduce ? 1 : run ? 1 + 0.12 * ease(0, 200, t) : 1.7 - 0.7 * ease(0.3, 1, coming));
    // this runs after street.js has set the ring's own "insert here" pulse, so it wins while the coin is about
    if (slotGlow) slotGlow.emissiveIntensity = ring * 2.4;

    if (!run) return;

    lamps.forEach((m, i) => {
      // each lamp comes up, then settles to a soft glow so the path stays readable
      const lit = reduce ? 1 : ease(LAMP_AT(i) - 40, LAMP_AT(i) + 30, t) * (1 - 0.65 * ease(LAMP_AT(i) + 60, LAMP_AT(i) + 260, t)) * (1 - ease(END - 160, END, t));
      m.color.copy(OFF).lerp(ON, lit);
    });
    const win = reduce ? 0.7 : ease(DROP - 60, DROP + 90, t) * (1 - ease(DROP + 120, END, t));
    rim.visible = win > 0.01;
    rimMat.opacity = win * 0.8;

    if (!run.landed && t >= DROP) {
      run.landed = true;
      if (!reduce) nudge?.(0.25);
    }
    if (t >= END) {
      const { done } = run;
      run = null; coming = 0;
      rest();
      done();
    }
  }

  if (onUpdate) onUpdate(update);
  else (function loop() { requestAnimationFrame(loop); update(); })();

  return {
    near(k) { if (!run) coming = clamp01(k); },
    accept(ext) {
      run?.done();
      screen?.(`投入  ${String(ext || '').toUpperCase()}`.trim());
      if (!reduce) nudge?.(0.55);
      sound();
      return new Promise((done) => { run = { t0: performance.now(), done, landed: false }; });
    },
  };
}

/* ---------- sound: only when the site's sound is on (audioBus is null otherwise) ---------- */
let noise = null;

function sound() {
  const bus = audioBus();
  if (!bus) return;
  const { ctx, master } = bus;
  const t0 = ctx.currentTime + 0.005;

  if (noise?.sampleRate !== ctx.sampleRate) {
    noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.2), ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  const env = (at, dur, vol) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(master);
    return g;
  };
  const tone = (at, freq, dur, vol, to) => {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(freq, at);
    if (to) o.frequency.exponentialRampToValueAtTime(to, at + dur);
    o.connect(env(at, dur, vol));
    o.start(at); o.stop(at + dur + 0.02);
  };
  const tick = (at, freq, vol) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise;
    f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 6;
    s.connect(f).connect(env(at, 0.035, vol));
    s.start(at); s.stop(at + 0.06);
  };

  // clink: the coin strikes the lip of the slot
  tone(t0, 3136, 0.16, 0.05);
  tone(t0, 4710, 0.09, 0.022);
  tick(t0, 5200, 0.09);
  // rattle: one knock per lamp, lower and duller as it goes down
  LAMPS.forEach((_, i) => {
    const at = t0 + LAMP_AT(i) / 1000;
    tick(at, 3400 - i * 520, 0.11 - i * 0.012);
    tone(at, 2650 - i * 310, 0.05, 0.024);
  });
  // it lands in the box, and a relay takes it from there
  const land = t0 + DROP / 1000;
  tone(land, 190, 0.14, 0.13, 80);
  tick(land, 900, 0.1);
  tick(land + 0.09, 2100, 0.07);
}
