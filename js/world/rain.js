// Rain over the open edge of the walkway: streaks only where the sky is open, drips off the canopy
// gutter, splashes on the paving strip, road and roofs, wet ground with ripples, and its own sound.
// The overcast light is seasons.setWeather() and the cloud deck is the sky's uOvercast (behind.js).
// Everything is preallocated and moves in the shaders; per frame only a few uniforms are set.
import { LAYOUT, random } from './kit.js';
import { audioBus } from '../sounds.js';

const FADE = 1.6;          // seconds to come on or go off
const DRY_Z = 2.68;        // the canopy, with its gutter and fascia, ends at z 2.63: nothing falls nearer than this
const DRIP_Y = 2.98;       // just under the fascia
const DRIP_Z = 2.62;       // under its outer lip; clear of the camera (z 2.7), or the row would stack into one line
const ROAD_Y = -4.955;
// flat roofs of the nearest buildings (city.js, "rooftops just beyond the railing"): [x, width, height]
const ROOFS = [[-18.5, 6, -1.4], [-5.5, 6, -2.0], [7, 6, -1.7], [20, 6, -1.1]];

/* ------------------------------------------------------------------------------- shaders */

// a thin quad from `base` to `base + tail`, turned to the camera and never thinner than a pixel
const STREAK_GLSL = `
uniform float uTime, uAlpha, uPixel;
varying float vA, vU, vV;
void streak(vec3 base, vec3 tail, float width, float alpha) {
  vec3 p = base + tail * position.y;
  vec3 to = cameraPosition - p;
  float dist = length(to);
  float w = max(width, dist * uPixel * 1.1);
  vec3 side = normalize(cross(tail, to) + vec3(1e-5, 0.0, 0.0));
  p += side * position.x * w;
  vA = uAlpha * alpha * clamp(width / w, 0.45, 1.0) * smoothstep(0.35, 1.5, dist);
  vU = position.x * 2.0;
  vV = position.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

const RAIN_VERT = `${STREAK_GLSL}
attribute vec4 aSeed;
attribute vec2 aPos;
void main() {
  float speed = 8.0 + 3.5 * aSeed.y;
  float y = -5.0 + mod(aSeed.x * 14.0 - uTime * speed, 14.0);
  vec3 base = vec3(aPos.x + y * 0.07, y, aPos.y);
  float len = 0.24 + 0.26 * aSeed.z;
  streak(base, vec3(0.07, 1.0, 0.0) * len, 0.0062, (0.55 + 0.45 * aSeed.w) * smoothstep(9.0, 7.0, y));
}`;

// a drop swells under the gutter, lets go and falls to the paving
const DRIP_VERT = `${STREAK_GLSL}
attribute vec4 aSeed;   // x, period, phase, size
void main() {
  float age = mod(uTime + aSeed.z, aSeed.y);
  float hang = aSeed.y - 0.78;
  float fall = max(age - hang, 0.0);
  float y = ${DRIP_Y.toFixed(3)} - 4.9 * fall * fall;
  float len = 0.014 + min(9.8 * fall * 0.014, 0.09);
  float grow = fall > 0.0 ? 1.0 : smoothstep(hang * 0.35, hang, age);
  vec3 base = vec3(aSeed.x, max(y, 0.01), ${DRIP_Z.toFixed(3)} + (fract(aSeed.x * 7.3) - 0.5) * 0.03);
  // the nearest ones would be thick bars across the lens
  streak(base, vec3(0.0, len, 0.0), 0.007 * aSeed.w, grow * step(0.0, y) * smoothstep(0.9, 2.4, length(cameraPosition - base)));
}`;

const STREAK_FRAG = `
uniform vec3 uColor;
varying float vA, vU, vV;
void main() {
  float a = vA * (1.0 - vU * vU) * smoothstep(0.0, 0.3, vV) * (1.0 - smoothstep(0.75, 1.0, vV));
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// an upright card at the point of impact: a few droplets thrown up and out
const SPLASH_VERT = `
uniform float uTime, uAlpha;
attribute vec3 aAt;
attribute vec4 aSeed;   // size, period, phase, angle
varying vec2 vUv;
varying float vAge, vA, vTurn;
void main() {
  float age = mod(uTime + aSeed.z, aSeed.y) / 0.26;
  vec3 to = cameraPosition - aAt;
  float dist = length(to);
  vec3 side = normalize(vec3(to.z, 0.0, -to.x));
  float size = aSeed.x * step(age, 1.0);
  vec3 p = aAt + side * position.x * size + vec3(0.0, position.y * size * 0.6, 0.0);
  vUv = vec2(position.x * 2.0, position.y);
  vAge = age;
  vTurn = aSeed.w;
  vA = uAlpha * smoothstep(0.35, 1.2, dist);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
const SPLASH_FRAG = `
uniform vec3 uColor;
varying vec2 vUv;
varying float vAge, vA, vTurn;
void main() {
  if (vAge > 1.0) discard;
  float a = 0.0;
  for (int i = 0; i < 4; i++) {
    float f = float(i);
    float dir = sin(vTurn + f * 1.9);
    vec2 drop = vec2(dir * (0.15 + 0.75 * vAge), 0.06 + (0.5 + 0.3 * fract(vTurn * 3.0 + f * 0.37)) * 4.0 * vAge * (1.0 - vAge * 0.85));
    a = max(a, 1.0 - smoothstep(0.05, 0.16, length((vUv - drop) * vec2(1.0, 1.4))));
  }
  a = max(a, (1.0 - smoothstep(0.02, 0.1, vUv.y)) * (1.0 - smoothstep(0.1, 0.5 + vAge * 0.5, abs(vUv.x))) * 0.6); // the crown at the foot
  a *= vA * (1.0 - vAge * vAge);
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/* --------------------------------------------------------------- wet surfaces (patched in) */

const WET_PARS = /* glsl */`
varying vec3 vRnW;
uniform float uRnWet, uRnTime, uRnRipple;
uniform vec3 uRnSky;
float rnHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rnNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(rnHash(i), rnHash(i + vec2(1.0, 0.0)), f.x), mix(rnHash(i + vec2(0.0, 1.0)), rnHash(i + vec2(1.0)), f.x), f.y);
}
// one expanding ring per cell; returns its slope (xy) and how strong it is (z)
vec3 rnRing(vec2 g, float rate) {
  vec2 id = floor(g), f = fract(g) - 0.5;
  float h = rnHash(id);
  float age = fract(uRnTime * rate * (0.8 + 0.4 * h) + h * 7.0);
  vec2 at = f - (vec2(rnHash(id + 5.3), rnHash(id + 9.1)) - 0.5) * 0.3;
  float d = length(at);
  float x = (d - 0.03 - age * 0.3) / 0.045;
  float band = (1.0 - smoothstep(0.0, 1.0, abs(x))) * (1.0 - age) * (1.0 - age);
  return vec3(at / max(d, 0.001) * sin(x * 3.1416) * band, band);
}`;

const WET_VERT = `#include <project_vertex>
{
  vec4 rw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    rw = instanceMatrix * rw;
  #endif
  vRnW = (modelMatrix * rw).xyz;
}`;

const WET_FRAG = `#include <emissivemap_fragment>
if (uRnWet > 0.001) {
  vec3 w = vRnW;
  vec3 gn = normalize(cross(dFdx(w), dFdy(w)));      // always the side we are looking at
  float up = smoothstep(0.55, 0.9, gn.y);
  // under the canopy and inside the shops
  float roofed = step(abs(w.x), 20.3) * step(-3.4, w.z) * (1.0 - smoothstep(2.55, 2.75, w.z)) * step(-0.4, w.y) * step(w.y, 3.2);
  float open = 1.0 - roofed;
  float n = rnNoise(w.xz * 1.3) * 0.65 + rnNoise(w.xz * 4.1) * 0.35;
  float floorHere = roofed * up * step(w.y, 0.06) * step(-0.05, w.y);
  // feet and the wind bring the wet in: more toward the open edge, a few patches elsewhere
  float tracked = floorHere * clamp(smoothstep(1.4, 2.6, w.z + (n - 0.5) * 0.9) * 0.75 + smoothstep(0.55, 0.72, n) * 0.6, 0.0, 1.0);
  float wet = uRnWet * max(open, tracked);
  if (wet > 0.001) {
    float puddle = up * smoothstep(0.5, 0.68, n) * wet;
    diffuseColor.rgb *= 1.0 - wet * mix(0.2, 0.34, up) - puddle * 0.14;
    roughnessFactor = mix(roughnessFactor, mix(roughnessFactor * 0.6, 0.2, up), wet);
    roughnessFactor = mix(roughnessFactor, 0.05, puddle);
    // the bright sky lying in the water, strongest at a glancing angle
    vec3 eye = normalize(cameraPosition - w);
    float graze = pow(1.0 - clamp(eye.y, 0.0, 1.0), 3.0);
    totalEmissiveRadiance += uRnSky * up * wet * (0.025 + 0.3 * graze) * (0.45 + 0.55 * puddle);
    float rain = open * up * uRnWet * uRnRipple;
    if (rain > 0.001) {
      vec2 g = w.xz * 4.2;
      float fine = 1.0 - smoothstep(0.12, 0.4, length(fwidth(g)));   // too far away to draw rings
      if (fine > 0.001) {
        vec3 a = rnRing(g, 1.5), b = rnRing(g * 1.37 + 17.7, 1.8);
        vec2 s = (a.xy + b.xy) * rain * fine;
        normal = normalize(normal + (viewMatrix * vec4(s.x, 0.0, s.y, 0.0)).xyz * 0.45);
        totalEmissiveRadiance += uRnSky * max(a.z, b.z) * rain * fine * 0.35;
      }
    }
  }
}`;

// the skylights in the canopy: grey light through them and drops landing on top
const SKYLIGHT_FRAG = `if (uRnWet > 0.001) {
  float l = dot(outgoingLight, vec3(0.3, 0.55, 0.15));
  outgoingLight = mix(outgoingLight, vec3(0.82, 0.9, 1.04) * l * 0.6, uRnWet);
  vec2 g = vRnW.xz * 9.0;
  vec3 a = rnRing(g, 1.6), b = rnRing(g * 1.31 + 3.7, 2.1);
  outgoingLight *= 1.0 + (max(a.z, b.z) * 0.9 - 0.08) * uRnWet * uRnRipple;
}
#include <opaque_fragment>`;

function wetPatch(world, U) {
  const done = new Set();
  world.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m || Array.isArray(m) || done.has(m)) return;
    // lit surfaces, plus the paint lying on the floor; the canopy's skylights are unlit
    const lit = m.isMeshStandardMaterial && (!m.transparent || m.polygonOffset);
    const skylight = m.isMeshBasicMaterial && m.map?.image?.width === 128 && m.map.image.height === 512;
    if (!lit && !skylight) return;
    done.add(m);
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
    const key = prevKey();
    m.onBeforeCompile = (shader, renderer) => {
      prev.call(m, shader, renderer);
      Object.assign(shader.uniforms, U);
      shader.vertexShader = 'varying vec3 vRnW;\n' + shader.vertexShader.replace('#include <project_vertex>', WET_VERT);
      shader.fragmentShader = `${WET_PARS}\n` + shader.fragmentShader.replace(
        lit ? '#include <emissivemap_fragment>' : '#include <opaque_fragment>', lit ? WET_FRAG : SKYLIGHT_FRAG,
      );
    };
    m.customProgramCacheKey = () => `rain|${lit ? 'lit' : 'sky'}|${key}`;
    m.needsUpdate = true;
  });
}

/* ------------------------------------------------------------------------------- particles */

function instanced(T, count, attributes) {
  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  for (const [name, array, size] of attributes) geo.setAttribute(name, new T.InstancedBufferAttribute(array, size));
  geo.instanceCount = count;
  return geo;
}

function makeParticles(T, shared) {
  const r = random(8181);
  const layer = (geo, vertexShader, fragmentShader, alpha) => {
    const uniforms = { ...shared, uAlpha: { value: 0 } };
    const mesh = new T.Mesh(geo, new T.ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: T.DoubleSide }));
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 6;
    return { mesh, geo, uniforms, alpha, count: geo.instanceCount };
  };

  // rain: thick just beyond the canopy, thinner over the city, and past both ends of the lane
  const N = 3400;
  const seed = new Float32Array(N * 4), pos = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) {
    seed.set([r(), r(), r(), r()], i * 4);
    const zone = r();
    let x, z;
    if (zone < 0.3) { x = -10 + r() * 20; z = DRY_Z + r() * 5.5; }
    else if (zone < 0.88) { x = -30 + r() * 60; z = DRY_Z + Math.pow(r(), 1.2) * 20; }
    else { x = (r() < 0.5 ? -1 : 1) * (21 + r() * 12); z = -3 + r() * 11; }
    if (x > 0 && x < 27 && z > -0.9 && z < 3.7) z += 4.6; // not through the roof of the station entrance
    pos.set([x, z], i * 2);
  }

  // drips along the gutter
  const D = 190;
  const drip = new Float32Array(D * 4);
  for (let i = 0; i < D; i++) {
    const x = -19.9 + ((i + r() * 0.8) / D) * 39.8;
    drip.set([x, 1.1 + r() * 1.9, r() * 9, 0.7 + r() * 0.6], i * 4);
  }

  // splashes: where the drips land (in step with them), on the open strip of paving, the road and roofs
  const at = [], sd = [];
  const splash = (x, y, z, size, period, phase) => { at.push(x, y, z); sd.push(size, period, phase, r() * 6.283); };
  for (let i = 0; i < 620; i++) {
    const kind = i % 10;
    if (kind < 2) {
      const d = ((i / 10) | 0) * 3 + kind;
      if (d < D) { // the drip starts falling at period - 0.78 and reaches the floor 0.78 s later, at period
        splash(drip[d * 4], 0.016, DRIP_Z, 0.11, drip[d * 4 + 1], drip[d * 4 + 2]);
        continue;
      }
    }
    if (kind < 5) splash(-13 + r() * 26, 0.016, DRY_Z + 0.04 + r() * 0.66, 0.06 + r() * 0.05, 0.35 + r() * 0.7, r() * 9);
    else if (kind < 8) splash(-26 + r() * 52, ROAD_Y, 13.9 + r() * 4.3, 0.2 + r() * 0.14, 0.3 + r() * 0.6, r() * 9);
    else {
      const [x, w, top] = ROOFS[(r() * ROOFS.length) | 0];
      splash(x + (r() - 0.5) * (w - 0.6), top + 0.02, 4.35 + r() * 2.3, 0.1 + r() * 0.08, 0.3 + r() * 0.7, r() * 9);
    }
  }

  return {
    rain: layer(instanced(T, N, [['aSeed', seed, 4], ['aPos', pos, 2]]), RAIN_VERT, STREAK_FRAG, 0.6),
    drips: layer(instanced(T, D, [['aSeed', drip, 4]]), DRIP_VERT, STREAK_FRAG, 0.65),
    splashes: layer(instanced(T, at.length / 3, [['aAt', new Float32Array(at), 3], ['aSeed', new Float32Array(sd), 4]]), SPLASH_VERT, SPLASH_FRAG, 0.6),
  };
}

/* --------------------------------------------------------------------------------- sound */

/** A seamless loop, synthesised once: `fill(data, rate, rnd)` writes it, wrapping round the end. */
function loop(ctx, seconds, seed, fill) {
  const len = Math.round(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  fill(buf.getChannelData(0), ctx.sampleRate, random(seed));
  return buf;
}

/** A small struck sound added into a loop. */
function tap(d, rate, rnd, freq, decay, vol, noisy) {
  const start = (rnd() * d.length) | 0, n = (rate * decay * 5) | 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, env = Math.exp(-t / decay) * Math.min(1, t / 0.0006);
    d[(start + i) % d.length] += (Math.sin(Math.PI * 2 * freq * t) * (1 - noisy) + (rnd() * 2 - 1) * noisy) * env * vol;
  }
}

// the wash of rain on the city
function hiss(d, rate, rnd) {
  let low = 0, soft = 0;
  const step = (white) => { low += (white - low) * 0.42; soft += (low - soft) * 0.06; return low - soft; };
  const white = Float32Array.from({ length: d.length }, () => rnd() * 2 - 1);
  for (let i = d.length - 4000; i < d.length; i++) step(white[i]); // settle the filters so the loop joins
  for (let i = 0; i < d.length; i++) d[i] = step(white[i]) * 0.16;
  for (let i = 0; i < 900; i++) tap(d, rate, rnd, 2200 + rnd() * 3800, 0.0015 + rnd() * 0.002, 0.02 + rnd() * rnd() * 0.07, 0.8);
}

// drops drumming on the tin roof overhead, and the heavier ones off the gutter
function patter(d, rate, rnd) {
  for (let i = 0; i < 620; i++) tap(d, rate, rnd, 380 + rnd() * 900, 0.004 + rnd() * 0.006, 0.02 + rnd() * rnd() * rnd() * 0.2, 0.55);
  for (let i = 0; i < 22; i++) tap(d, rate, rnd, 900 + rnd() * 900, 0.012 + rnd() * 0.012, 0.035 + rnd() * 0.04, 0.05);
}

function makeSound() {
  let playing = null, buffers = null;
  function stop(seconds) {
    const p = playing;
    if (!p) return;
    playing = null;
    const t = p.ctx.currentTime;
    p.gain.gain.cancelScheduledValues(t);
    p.gain.gain.setValueAtTime(p.gain.gain.value, t);
    p.gain.gain.linearRampToValueAtTime(0, t + seconds);
    for (const s of p.sources) s.stop(t + seconds + 0.05);
  }
  function start(bus) {
    const { ctx, master } = bus;
    buffers ||= [loop(ctx, 4.7, 51, hiss), loop(ctx, 6.1, 52, patter)];
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.75, ctx.currentTime + 1.4);
    gain.connect(master);
    const sources = buffers.map((buffer) => {
      const s = ctx.createBufferSource();
      s.buffer = buffer; s.loop = true;
      s.connect(gain);
      s.start();
      return s;
    });
    playing = { ctx, gain, sources };
  }
  addEventListener('visibilitychange', () => { if (document.hidden) stop(0.1); });
  return {
    /** Called every frame: plays while it rains, the page shows and sound is on. */
    follow(want) {
      const bus = want && !document.hidden ? audioBus() : null;
      if (bus && !playing) start(bus);
      else if (!bus && playing) stop(want ? 0.15 : FADE);
    },
    playing: () => !!playing,
  };
}

/* -------------------------------------------------------------------------------- control */

export function createRain(ctx) {
  const { T, scene, world, camera, renderer, sky, seasons, reduce } = ctx;
  const U = { uRnWet: { value: 0 }, uRnTime: { value: 0 }, uRnRipple: { value: reduce ? 0 : 1 }, uRnSky: { value: new T.Color() } };
  try { wetPatch(world, U); } catch (e) { console.warn('rain: wet surfaces unavailable', e); }

  const shared = { uTime: { value: 0 }, uPixel: { value: 0.001 }, uColor: { value: new T.Color() } };
  const parts = makeParticles(T, shared);
  const layers = [parts.rain, parts.drips, parts.splashes];
  const things = new T.Group();
  things.name = 'rain';
  things.add(...layers.map((l) => l.mesh));
  scene.add(things);
  const audio = makeSound();

  let on = false, k = 0, shown = -1, busyShown = null;
  const size = new T.Vector2();

  function fade(e) {
    seasons?.setWeather?.(e);
    U.uRnWet.value = e;
    const overcast = sky?.material?.uniforms.uOvercast;
    if (overcast) overcast.value = e;
    const visible = e > 0.001;
    for (const l of layers) {
      l.mesh.visible = visible && !(reduce && l === parts.splashes); // frozen splashes would be specks
      l.uniforms.uAlpha.value = l.alpha * e;
    }
  }

  function update(t, dt, busy) {
    const want = on ? 1 : 0;
    if (k !== want) k = reduce ? want : on ? Math.min(1, k + dt / FADE) : Math.max(0, k - dt / FADE);
    if (k !== shown) { shown = k; fade(k * k * (3 - 2 * k)); }
    audio.follow(on);
    if (k <= 0) return;

    const time = reduce ? 0 : t % 3600;
    shared.uTime.value = time;
    U.uRnTime.value = time;
    U.uRnRipple.value = reduce ? 0 : seasons?.get() === 'winter' ? 0.45 : 1; // snow takes the drops quietly
    renderer.getDrawingBufferSize(size);
    shared.uPixel.value = 2 / (size.y * camera.projectionMatrix.elements[5]);
    // the drops and the water take the colour of the sky of the hour
    const s = sky?.material?.uniforms;
    if (s) {
      U.uRnSky.value.copy(s.uCloudLit.value).lerp(s.uHaze.value, 0.5);
      shared.uColor.value.copy(U.uRnSky.value).multiplyScalar(0.85);
      shared.uColor.value.r += 0.13; shared.uColor.value.g += 0.16; shared.uColor.value.b += 0.21;
    }
    if (busyShown !== !!busy) {
      busyShown = !!busy;
      // fewer drops while a file is being converted, so the work gets the processor
      for (const l of layers) l.geo.instanceCount = Math.floor(l.count * (busy ? 0.4 : 1) * (reduce && l === parts.rain ? 0.5 : 1));
    }
  }

  return {
    set(next) { on = !!next; },
    get: () => on,
    update,
    /** for checking */
    info: () => ({ level: k, sound: audio.playing(), counts: layers.map((l) => l.geo.instanceCount) }),
  };
}
