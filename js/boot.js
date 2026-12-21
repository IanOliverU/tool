// The machine powers up once the loader has gone, like the mains coming back.
//   arm({ street, panel })          puts the machine in the dark (call while the loader still covers the page)
//   boot({ street, panel, sound })  plays the power-up (arms first if needed). Once per page load.
import * as T from '../vendor/three.js';
import { audioBus } from './sounds.js';

const TOTAL = 3000, CLUNK = 350;
const CREAM = '#f6efe0', RED = '#d2502f';

let armed = null, played = false;

/* ---------- finding the machine ---------- */

/** Gives every mesh of the machine its own copy of its material, so it can be dimmed without touching the street. */
function takeMachine(scene) {
  const volume = new T.Box3(new T.Vector3(-0.8, -0.03, -0.42), new T.Vector3(0.8, 2.32, 0.52));
  const box = new T.Box3(), mid = new T.Vector3();
  const parts = [], lights = [];
  scene.updateMatrixWorld();
  scene.traverse((o) => {
    if (o.isPointLight) {
      o.getWorldPosition(mid);
      if (Math.abs(mid.x) <= 0.7 && mid.y <= 2.3 && mid.z > -0.3 && mid.z <= 1) lights.push({ light: o, full: o.intensity });
      return;
    }
    if (!o.isMesh || Array.isArray(o.material) || !o.material.color) return;
    box.setFromObject(o);
    if (box.isEmpty() || !volume.containsBox(box)) return;
    box.getCenter(mid);
    const original = o.material;
    const copy = original.clone();
    copy.onBeforeCompile = original.onBeforeCompile;
    copy.customProgramCacheKey = original.customProgramCacheKey;
    // unlit materials are the things that glow or are printed: they follow the lamps. The rest is cabinet.
    const group = !original.isMeshBasicMaterial ? 'body' : mid.y > 1.87 ? (mid.y < 1.93 ? 'strip' : 'sign') : mid.y > 1.05 ? 'high' : mid.y > 0.6 ? 'mid' : 'low';
    o.material = copy;
    parts.push({ mesh: o, original, copy, group, color: original.color.clone(), glow: original.emissiveIntensity, opacity: original.opacity });
  });
  return { parts, lights };
}

function setPower({ parts, lights }, level) {
  for (const p of parts) {
    const k = level[p.group];
    p.copy.color.copy(p.color).multiplyScalar(k);
    if (p.glow != null) p.copy.emissiveIntensity = p.glow * k;
    if (p.original.blending === T.AdditiveBlending) p.copy.opacity = p.opacity * Math.min(1, k);
  }
  for (const l of lights) l.light.intensity = l.full * level.spill;
}

function giveBack({ parts, lights }) {
  for (const p of parts) { if (p.mesh.material === p.copy) p.mesh.material = p.original; p.copy.dispose(); }
  for (const l of lights) l.light.intensity = l.full;
}

/* ---------- the screen ---------- */

function makeCover(panel) {
  const div = (css, parent) => { const d = document.createElement('div'); d.style.cssText = css; parent?.append(d); return d; };
  const cover = div('position:absolute;inset:0;z-index:20;background:#0a0806;overflow:hidden;display:grid;place-items:center;');
  cover.dataset.boot = '';
  cover.setAttribute('aria-hidden', 'true');
  const dot = div(`position:absolute;right:28px;bottom:24px;width:14px;height:14px;border-radius:50%;background:${RED};box-shadow:0 0 12px ${RED};opacity:0;`, cover);
  const raster = div('position:absolute;inset:0;background:#2a2117 repeating-linear-gradient(to bottom,transparent 0 3px,rgba(0,0,0,.35) 3px 5px);opacity:0;transform:scaleY(0);', cover);
  const line = div(`position:absolute;left:0;right:0;top:50%;height:5px;margin-top:-2.5px;background:${CREAM};box-shadow:0 0 18px 3px rgba(246,239,224,.6);opacity:0;transform:scaleX(0);`, cover);
  const mark = div(`position:relative;display:flex;flex-direction:column;align-items:center;gap:22px;color:${CREAM};opacity:0;font-family:"Noto Sans JP",sans-serif;`, cover);
  div(`width:108px;height:108px;display:grid;place-items:center;border-radius:18px;background:${RED};color:#fff;font-weight:700;font-size:66px;line-height:1;`, mark).textContent = '道';
  const track = div('width:280px;height:6px;background:#332a1f;overflow:hidden;', mark);
  const fill = div(`width:100%;height:100%;background:${CREAM};transform-origin:0 50%;transform:scaleX(0);`, track);
  const word = div('text-align:center;font-weight:700;font-size:28px;line-height:1.5;', mark);
  word.innerHTML = '<span lang="ja">起動中</span><small style="display:block;font:400 17px/1.4 \'Geist Mono\',monospace;color:#9d917c;letter-spacing:.08em">starting up</small>';
  panel.append(cover);
  return { cover, dot, raster, line, mark, fill };
}

/* ---------- the timeline ---------- */

const clamp = (v) => Math.max(0, Math.min(1, v));
const span = (t, a, b) => clamp((t - a) / (b - a));
/** Steps through [time, value] pairs with hard cuts, like a tube that has not caught yet. */
const cuts = (t, list, before = 0) => list.reduce((v, [at, next]) => (t >= at ? next : v), before);

function levels(t) {
  // each light catches with one soft dip, never a fast blink (kind to eyes that dislike flashing)
  const sign = cuts(t, [[560, 0.55], [800, 0.35], [1080, 1]]);
  const strip = cuts(t, [[700, 0.5], [1180, 1]]);
  const low = cuts(t, [[950, 0.6], [1100, 1]]);
  const mid = cuts(t, [[1150, 0.6], [1300, 1]]);
  const high = cuts(t, [[1350, 0.6], [1500, 1]]);
  // cabinet: nearly black, a small jump at the clunk, then it warms as the lamps catch
  const body = t < CLUNK ? 0.1 : 0.2 + 0.15 * sign * span(t, 560, 1100) + 0.65 * span(t, 1100, 2700);
  const spill = 0.45 * sign * span(t, 560, 1100) + 0.55 * span(t, 1800, 2900);
  return { sign, strip, low, mid, high, body, spill: clamp(spill) };
}

function paintScreen(s, t) {
  s.dot.style.opacity = t >= CLUNK && t < 1500 ? 1 : 0;
  // a line draws across, then opens into a picture
  s.line.style.opacity = t >= 1400 && t < 1800 ? 1 - span(t, 1650, 1800) : 0;
  s.line.style.transform = `scaleX(${1 - (1 - span(t, 1400, 1580)) ** 3})`;
  const open = span(t, 1600, 1780);
  s.raster.style.transform = `scaleY(${open})`;
  s.raster.style.opacity = t < 1600 ? 0 : cuts(t, [[1600, 0.8], [1850, 0.4]]);
  s.mark.style.opacity = span(t, 1880, 2040);
  s.fill.style.transform = `scaleX(${1 - (1 - span(t, 1950, 2550)) ** 2})`;
  // then the menu shows through
  s.cover.style.opacity = 1 - span(t, 2650, TOTAL);
}

/* ---------- sound: a relay thunk, the mains hum, two tube ticks ---------- */

function makeSound(sound, calm) {
  if (!sound?.on || window.kitbagAudio?.state === 'suspended' || !window.kitbagAudio) return null;
  const bus = audioBus();
  if (!bus) return null;
  const { ctx, master } = bus;
  const out = ctx.createGain();
  out.connect(master);
  const t0 = ctx.currentTime;

  const env = (at, vol, dur, attack = 0.005) => {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    g.connect(out);
    return g;
  };
  const tone = (at, from, to, dur, vol, type = 'sine') => {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur);
    o.connect(env(at, vol, dur));
    o.start(at); o.stop(at + dur + 0.05);
  };
  const noise = (at, freq, dur, vol) => {
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    src.buffer = buf; filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = 1.2;
    src.connect(filter).connect(env(at, vol, dur, 0.002));
    src.start(at);
  };

  const lead = calm ? 0 : CLUNK / 1000;
  const at = t0 + lead;
  tone(at, 95, 34, 0.45, 0.55);              // the thunk
  tone(at, 240, 110, 0.09, 0.14, 'triangle');
  noise(at, 1400, 0.06, 0.35);               // the contact closing

  const humEnd = t0 + (calm ? 0.9 : TOTAL / 1000 + 0.3);
  const hum = ctx.createGain();
  hum.gain.setValueAtTime(0.0001, at);
  hum.gain.exponentialRampToValueAtTime(0.06, at + (calm ? 0.2 : 0.9));
  hum.gain.setValueAtTime(0.06, humEnd - 0.5);
  hum.gain.exponentialRampToValueAtTime(0.0001, humEnd);
  hum.connect(out);
  for (const [f, v] of [[100, 1], [200, 0.45], [300, 0.15]]) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f; g.gain.value = v;
    o.connect(g).connect(hum);
    o.start(at); o.stop(humEnd + 0.05);
  }
  if (!calm) for (const ms of [560, 1040]) noise(t0 + ms / 1000, 4200, 0.03, 0.12);

  return {
    stop() {
      const now = ctx.currentTime;
      out.gain.setValueAtTime(out.gain.value, now);
      out.gain.linearRampToValueAtTime(0.0001, now + 0.12);
      setTimeout(() => out.disconnect(), 300);
    },
  };
}

/* ---------- public ---------- */

export function arm({ street, panel }) {
  if (played) return Promise.resolve(null);
  return (armed ??= (async () => {
    const screen = makeCover(panel);
    let machine = null;
    try {
      const { scene } = street;
      if (scene) { machine = takeMachine(scene); setPower(machine, levels(0)); }
    } catch (e) { console.warn('boot: the cabinet stays lit', e); }
    const release = () => { if (machine) giveBack(machine); machine = null; screen.cover.remove(); };
    // never leave the machine dark if boot() does not come
    const guard = setTimeout(() => { played = true; release(); }, 20000);
    return { screen, release, guard, get machine() { return machine; } };
  })());
}

/** `at` (ms) is for looking at one moment: the picture freezes there. Leave it out in the app. */
export async function boot({ street, panel, sound, at }) {
  if (played) return;
  const state = await arm({ street, panel });
  if (!state || played) return;
  played = true;
  clearTimeout(state.guard);
  const { screen, release } = state;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const draw = (t) => {
    if (state.machine) setPower(state.machine, levels(t));
    paintScreen(screen, t);
  };
  if (at != null) { draw(at); return { release }; }

  const noise = makeSound(sound, calm);
  await new Promise((done) => {
    let frame = 0, over = false;
    const skippedBy = (e) => {
      if (e.type === 'keydown' && ['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
      // the press only skips: it must not also open the file picker or follow a link
      e.preventDefault(); e.stopPropagation();
      noise?.stop();
      finish();
    };
    const finish = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(frame);
      clearTimeout(backstop);
      removeEventListener('click', skippedBy, true);
      removeEventListener('keydown', skippedBy, true);
      release();
      done();
    };
    addEventListener('click', skippedBy, true);
    addEventListener('keydown', skippedBy, true);
    const length = calm ? 500 : TOTAL;
    const backstop = setTimeout(finish, length + 600); // background tabs get no frames
    const t0 = performance.now();
    if (calm) screen.cover.replaceChildren();
    const tick = () => {
      const t = performance.now() - t0;
      if (t >= length) return finish();
      if (calm) {
        const k = t / length, dim = 0.3 + 0.7 * k;
        if (state.machine) setPower(state.machine, { sign: k, strip: k, low: k, mid: k, high: k, body: dim, spill: k });
        screen.cover.style.opacity = 1 - k;
      } else draw(t);
      frame = requestAnimationFrame(tick);
    };
    tick();
  });
}
