// The station announces a finished long job: a chime, a line from the attendant, and a train passing behind.
// You usually face the machine and cannot see the railway, so the pass is felt from the front too: a rumble that
// crosses from one ear to the other, the light of the carriage windows sweeping the lane, and lanterns stirring.
// Everything here is made once, when the street is built, so nothing has to be compiled while you watch.
import * as T from '../vendor/three.js';
import { sound } from './ui.js';
import { audioBus } from './sounds.js';
import { duckMusic } from './music.js';

const LINE = ['お待たせいたしました。ファイルができました。', 'Thanks for waiting! Your file is ready. You can pick it up from the tray.'];

// our own little melody, not any station's: [start in seconds, pitch in Hz, how long it rings]
const MELODY = [[0, 659.3, 0.7], [0.2, 987.8, 0.7], [0.4, 830.6, 0.7], [0.68, 1108.7, 0.6], [0.88, 740, 1.3]];
const CHIME_END = 1.9;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ---------- sound ---------- */

function chime() {
  const bus = audioBus();
  if (!bus) return false;
  const { ctx, master } = bus;
  for (const [start, freq, dur] of MELODY) {
    const at = ctx.currentTime + start;
    // a struck bell: the note, its octave and a short bright partial
    for (const [ratio, vol, len] of [[1, 0.075, 1], [2, 0.02, 0.6], [3.01, 0.01, 0.3]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq * ratio;
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(vol, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur * len);
      o.connect(g).connect(master);
      o.start(at);
      o.stop(at + dur * len + 0.02);
    }
  }
  return true;
}

/** Two seconds of train, looped: a low roar and the double knock of wheels over rail joints. */
function rumbleBuffer(ctx) {
  const rate = ctx.sampleRate, len = rate * 2;
  const buf = ctx.createBuffer(1, len, rate);
  const d = buf.getChannelData(0);
  let low = 0, mid = 0;
  for (let i = 0; i < len; i++) {
    const t = i / rate, n = Math.random() * 2 - 1;
    low += (n - low) * 0.025;
    mid += (n - mid) * 0.2;
    let knock = 0;
    for (const at of [0.05, 0.17, 0.62, 0.74, 1.05, 1.17, 1.62, 1.74]) {
      const s = t - at;
      if (s >= 0 && s < 0.09) knock += Math.exp(-s * 55) * (mid * 1.1 + Math.sin(s * 2 * Math.PI * 130) * 0.25);
    }
    // the ends are eased so the loop does not click
    d[i] = (low * 2.4 + mid * 0.12 + knock * 0.7) * Math.min(1, t * 100, (2 - t) * 100);
  }
  return buf;
}

function createRumble() {
  let nodes = null, buffer = null;
  function stop() {
    if (!nodes) return;
    const { ctx, source, gain } = nodes;
    nodes = null;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    source.stop(ctx.currentTime + 0.5);
  }
  /** level 0..1 is how close the train is, pan -1..1 which ear it is in. */
  function set(level, pan) {
    if (!sound.on) return stop();
    const bus = audioBus();
    if (!bus) return;
    const { ctx, master } = bus;
    if (!nodes) {
      const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      const side = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      source.buffer = buffer ||= rumbleBuffer(ctx);
      source.loop = true;
      filter.type = 'lowpass';
      gain.gain.value = 0;
      source.connect(filter).connect(gain);
      if (side) gain.connect(side).connect(master);
      else gain.connect(master);
      source.start();
      nodes = { ctx, source, filter, gain, side };
    }
    const now = ctx.currentTime, { gain, filter, side } = nodes;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(level * 0.55, now, 0.08);
    gain.gain.setTargetAtTime(0, now + 0.4, 0.15); // fades by itself if the frames stop (a hidden tab)
    filter.frequency.setTargetAtTime(220 + 1500 * level * level, now, 0.1); // far off it is only a murmur
    side?.pan.setTargetAtTime(pan, now, 0.1);
  }
  return { set, stop };
}

/* ---------- the light of the windows ---------- */

// Light thrown over what is already drawn (colour * (1 + light)), so paving and paintwork keep their detail.
// The bands are much wider than real windows: a point sees about two a second, never a flicker.
function windowLight() {
  const uniforms = { uTrain: { value: -200 }, uK: { value: 0 } };
  const material = (gain, blending) => new T.ShaderMaterial({
    uniforms: { ...uniforms, uGain: { value: gain } },
    transparent: true, depthWrite: false, fog: false, ...blending,
    vertexShader: /* glsl */`
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTrain, uK, uGain;
      varying vec3 vWorld;
      varying vec2 vUv;
      void main() {
        // where along the train this spot is looking; the slant comes from the light arriving at an angle
        float u = vWorld.x - uTrain + vWorld.z * 0.55 - vWorld.y * 0.45;
        float along = smoothstep(-10.0, -7.0, u) * (1.0 - smoothstep(7.0, 10.0, u));
        float f = fract(u / 5.6);
        float pane = smoothstep(0.08, 0.34, f) * (1.0 - smoothstep(0.62, 0.88, f));
        float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(0.0, 0.18, 1.0 - vUv.x) * smoothstep(0.0, 0.3, 1.0 - vUv.y);
        gl_FragColor = vec4(vec3(1.0, 0.72, 0.42) * along * (0.18 + 0.82 * pane) * edge * uK * uGain, 1.0);
      }`,
  });
  const lit = { blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneFactor };
  const root = new T.Group();
  root.name = 'train-light';
  root.visible = false;
  const sheet = (w, h, gain, blending, x, y, z, tilt) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), material(gain, blending));
    m.position.set(x, y, z);
    m.rotation.x = tilt;
    m.userData.dynamic = true;
    root.add(m);
  };
  // the pavement, then a sheet just before the machine's face (both turned to catch light from the railway)
  for (const [gain, blending] of [[1.25, lit], [0.035, { blending: T.AdditiveBlending }]]) {
    sheet(18, 3, gain, blending, 0, 0.024, 1.85, -Math.PI / 2);
    sheet(9, 2.7, gain * 0.8, blending, 0, 1.36, 0.76, 0);
  }
  return { root, uniforms };
}

export function createAnnounce(ctx) {
  const light = windowLight();
  ctx.scene.add(light.root);
  const rumble = createRumble();
  const right = new T.Vector3();
  let lanterns = null, run = null, stir = 0, speech = 0;

  // the paper lanterns hang in groups that stalls.js marks with whether their shop stays open
  const findLanterns = () => {
    const found = [];
    ctx.scene.traverse((o) => { if (o.isGroup && typeof o.userData.open === 'boolean') found.push(o); });
    return found;
  };

  function hush() {
    clearTimeout(speech);
  }

  const api = {
    /** Set by vend.js: how the attendant says a line. */
    voice: null,
    /** Chime, announcement and train. `note` is added to the English line. */
    arrive(note = '') {
      hush();
      const heard = chime();
      if (heard) duckMusic(CHIME_END + 6);
      speech = setTimeout(() => api.voice?.(LINE[0], note ? `${LINE[1]} ${note}` : LINE[1]), heard ? CHIME_END * 1000 : 300);
      // with reduced motion the street stands still, so the announcement is all there is
      if (ctx.reduce || !ctx.city?.train) return;
      ctx.city.train.call();
      lanterns ||= findLanterns();
      run = { age: 0 };
    },
    /** Drops a line not yet spoken, when the screen has moved on. */
    hush,
    update(t, dt) {
      if (!run) return;
      const train = ctx.city.train, x = train.x;
      run.age += dt;
      // x is the middle of the two cars, which reach about 7 m either way; you stand at x = 0
      const gap = Math.max(0, Math.abs(x) - 7);
      const gone = !train.coming && Math.abs(x) > 36;
      // a train standing at the platform is all but silent
      const moving = 0.12 + 0.88 * Math.min(1, train.speed / 7);
      const level = gone ? 0 : moving / (1 + (gap / 15) ** 2);
      stir = Math.max(level, stir - dt * 0.3); // the air keeps moving a while after the last car

      light.uniforms.uTrain.value = x;
      // gentler while the sun is strong
      light.uniforms.uK.value = clamp(1.7 - ctx.sun.intensity * 0.3, 0.55, 1.4) * Math.min(1, run.age) * moving;
      light.root.visible = !gone && gap < 16;

      lanterns.forEach((g, i) => { // on top of the everyday sway that stalls.js has just set
        g.rotation.z += Math.sin(t * 6.1 + i * 1.7) * 0.1 * stir * stir;
        g.rotation.x += Math.sin(t * 4.7 + i * 2.3) * 0.13 * stir * stir;
      });

      // which ear: where the middle of the train is, as seen by whichever way you are turned
      right.set(1, 0, 0).applyQuaternion(ctx.camera.quaternion);
      const cx = x, cz = 14.5;
      const pan = clamp(((cx * right.x + cz * right.z) / Math.hypot(cx, cz)) * 0.9, -0.9, 0.9);
      if (level > 0.02) rumble.set(level, pan);
      else rumble.stop();

      if ((gone && stir < 0.02) || run.age > 40) {
        run = null;
        stir = 0;
        light.root.visible = false;
        rumble.stop();
      }
    },
  };
  return api;
}
