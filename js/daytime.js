// Times of day: early morning to midnight, layered on top of the season.
// seasons.js blends the season values, then asks compose() to apply the light levels of the hour and
// paint() to set everything seasons do not own (sun direction, sky extras, haze colour, lit things).
//   set('auto' | name), get() current time, mode() the saved choice
// Cross-fades in about 1.2 s. Nothing is allocated per frame.
import { lightPool } from './world/kit.js';

export const TIMES = ['early', 'morning', 'noon', 'afternoon', 'dusk', 'evening', 'night', 'midnight'];
const KEY = 'kitbag-time';
const DURATION = 1.2;

export function timeByClock(d = new Date()) {
  const h = d.getHours();
  return h < 5 ? 'midnight' : h < 7 ? 'early' : h < 11 ? 'morning' : h < 13 ? 'noon' : h < 16 ? 'afternoon'
    : h < 18 ? 'dusk' : h < 20 ? 'evening' : h < 23 ? 'night' : 'midnight';
}

// Numbers prefixed k multiply the season's own value, so dusk (all 1, mix 0) is the season's golden hour.
// mix: how far the colours move from the season's colours toward this hour's (0 to 1).
const DEFAULTS = {
  khemi: 1, ksun: 1, kspill: 1, kexposure: 1, kenv: 1, khaze: 1, kbloom: 1, kshafts: 1, kemis: 1,
  lamp: 1, sign: 1, emi: 1, fill: 1, pool: 1, street: 0, lantern: 1, fly: 1, stars: 0, moon: 0, disc: 1, glow: 1,
  mix: 0, sunMix: 0, spillMix: 0, win: 0,
  night: 0, shut: 0, // after dark (world/night.js), and closing time
  // the grade, and how much the distance washes into the haze
  sat: 1, con: 0, air: 0, gain: [1, 1, 1], lift: [0, 0, 0],
};
const PROFILES = {
  early: {
    sat: 0.98, con: 0.05, air: 0.38, gain: [1.0, 0.98, 1.03], lift: [0.012, 0.008, 0.02],
    khemi: 0.95, ksun: 0.45, kspill: 1.3, kenv: 0.6, khaze: 1.8, kbloom: 0.95, kshafts: 0.7, kemis: 0.6,
    lamp: 1.0, sign: 0.9, emi: 0.95, fill: 0.7, pool: 0.9, street: 0.35, lantern: 0.95, fly: 0.3, disc: 0.5, glow: 0.7,
    mix: 0.85, sunMix: 0.8, win: 0.1, dir: [0.72, 0.24, 0.62],
    hemiSky: '#b8bce4', hemiGnd: '#5a4a52', sun: '#ffb6a2', spill: '#ffe4d0',
    skyLow: '#f2a8b4', skyMid: '#9298cc', skyTop: '#41548e', skyHaze: '#d8c0d0', skyHazeSun: '#ffb09a', cloudLit: '#ffd0cc', cloudShade: '#8884ac', skyDeep: '#6a5c6c',
    hazeCool: [0.3, 0.32, 0.46], hazeWarm: [0.85, 0.55, 0.52], sunCol: [1.0, 0.6, 0.52], tint: [0.76, 0.76, 0.95], far: [0.68, 0.72, 1.0],
  },
  morning: {
    sat: 1.05, con: 0.14, air: 0.2, gain: [1.01, 1.01, 1.02], lift: [0.002, 0.006, 0.012],
    khemi: 1.4, ksun: 0.8, kspill: 0.8, kexposure: 0.98, khaze: 0.8, kbloom: 0.8, kshafts: 0.7, kemis: 0.8,
    lamp: 0.55, sign: 0.6, emi: 0.4, fill: 0.6, pool: 0.15, lantern: 0.5, fly: 0.15, disc: 0.8, glow: 0.45,
    mix: 0.9, sunMix: 0.9, spillMix: 0.6, dir: [0.5, 0.56, 0.66],
    hemiSky: '#cfe2ff', hemiGnd: '#72624c', sun: '#fff0d4', spill: '#fff2e0',
    skyLow: '#cfe6fa', skyMid: '#86b6ee', skyTop: '#3c74cc', skyHaze: '#cfe0ee', skyHazeSun: '#fff0d0', cloudLit: '#ffffff', cloudShade: '#a4b4cc', skyDeep: '#7c8490',
    hazeCool: [0.36, 0.46, 0.66], hazeWarm: [0.8, 0.74, 0.66], sunCol: [1.0, 0.86, 0.66], tint: [1.0, 1.02, 1.05], far: [0.95, 1.15, 1.4],
  },
  noon: {
    sat: 1.06, con: 0.08, air: 0.14, gain: [1.02, 1.02, 1.0],
    khemi: 1.7, ksun: 1.02, kspill: 0.6, kexposure: 0.95, kenv: 1.1, khaze: 0.55, kbloom: 0.6, kshafts: 0.45, kemis: 0.8,
    lamp: 0.45, sign: 0.55, emi: 0.3, fill: 0.55, pool: 0, lantern: 0.45, fly: 0, glow: 0.3,
    mix: 0.92, sunMix: 0.95, spillMix: 0.8, dir: [-0.14, 0.9, 0.42],
    hemiSky: '#d4e6ff', hemiGnd: '#8a7a62', sun: '#fffaf0', spill: '#fffaf0',
    skyLow: '#b4dcfa', skyMid: '#5ea4ee', skyTop: '#1e5ec4', skyHaze: '#c4def4', skyHazeSun: '#f4f8ff', cloudLit: '#ffffff', cloudShade: '#b0c0d8', skyDeep: '#8a9098',
    hazeCool: [0.4, 0.55, 0.78], hazeWarm: [0.75, 0.78, 0.82], sunCol: [1.0, 0.95, 0.86], tint: [1.05, 1.07, 1.1], far: [1.0, 1.25, 1.55],
  },
  afternoon: {
    sat: 1.08, con: 0.22, air: 0.24, gain: [1.05, 1.0, 0.94], lift: [0, 0.002, 0.01],
    khemi: 1.15, ksun: 1.08, kspill: 0.85, kexposure: 0.98, khaze: 0.85, kbloom: 0.85, kshafts: 1.2,
    lamp: 0.6, sign: 0.65, emi: 0.5, fill: 0.7, pool: 0.25, lantern: 0.6, fly: 0.2, disc: 0.9, glow: 0.7,
    mix: 0.6, sunMix: 0.55, spillMix: 0.3, dir: [-0.6, 0.5, 0.62],
    hemiSky: '#cadcfc', hemiGnd: '#7a5c42', sun: '#ffe0b4', spill: '#ffecd4',
    skyLow: '#f0d8bc', skyMid: '#88b0e4', skyTop: '#3264b8', skyHaze: '#e4d4c4', skyHazeSun: '#ffdca4', cloudLit: '#fff0d8', cloudShade: '#9498b8', skyDeep: '#806c64',
    hazeCool: [0.3, 0.34, 0.48], hazeWarm: [0.95, 0.68, 0.4], sunCol: [1.0, 0.76, 0.46], tint: [1.02, 1.0, 0.98], far: [1.0, 1.08, 1.2],
  },
  dusk: {
    sat: 1.04, con: 0.13, air: 0.28, gain: [1.045, 0.995, 0.93], lift: [0.002, 0.002, 0.016],
    lamp: 1.05, sign: 1.05, emi: 1.2, pool: 1.1, street: 0.25, lantern: 1.05, win: 0.15,
    dir: [-0.62, 0.31, 0.72], khemi: 0.98, ksun: 1.0, kshafts: 1.3, kbloom: 1.1,
    hemiSky: '#c4b4d8', hemiGnd: '#5a3a26', sun: '#ffb372', spill: '#ffe2b4',
    skyLow: '#e3a9a6', skyMid: '#97a0c8', skyTop: '#4668a8', skyHaze: '#d9a896', skyHazeSun: '#ffbe72', cloudLit: '#ffd2a0', cloudShade: '#8b7398', skyDeep: '#6d5258',
    hazeCool: [0.22, 0.17, 0.2], hazeWarm: [0.95, 0.52, 0.24], sunCol: [1.0, 0.6, 0.28], tint: [1, 1, 1], far: [1, 1, 1],
  },
  evening: {
    sat: 1.08, con: 0.1, air: 0.18, gain: [1.02, 0.98, 1.04], lift: [0.008, 0.004, 0.016],
    khemi: 0.95, ksun: 0.2, kspill: 1.15, kexposure: 1.04, kenv: 0.45, khaze: 0.8, kbloom: 1.2, kshafts: 0.25, kemis: 0.3,
    lamp: 1.2, sign: 1.1, emi: 1.8, fill: 0.8, pool: 1.5, street: 0.75, lantern: 1.25, fly: 1.3, stars: 0.35, moon: 0.6, disc: 0, glow: 0.35,
    mix: 0.9, sunMix: 0.9, spillMix: 0.3, win: 1, dir: [-0.62, 0.3, 0.72],
    hemiSky: '#7e8ad8', hemiGnd: '#4a3448', sun: '#c08ab8', spill: '#ffd4a0',
    skyLow: '#b4607c', skyMid: '#3c4488', skyTop: '#141c50', skyHaze: '#8a5478', skyHazeSun: '#ff7c4c', cloudLit: '#c06c78', cloudShade: '#2c2c5a', skyDeep: '#2a2038',
    hazeCool: [0.06, 0.07, 0.17], hazeWarm: [0.34, 0.14, 0.14], sunCol: [0.8, 0.4, 0.4], tint: [0.62, 0.6, 0.82], far: [0.34, 0.34, 0.56],
  },
  night: {
    sat: 1.06, con: 0.1, air: 0.1, gain: [0.97, 1.0, 1.06], lift: [0, 0.003, 0.01],
    khemi: 1.4, ksun: 0.28, kspill: 1.15, kexposure: 1.05, kenv: 0.26, khaze: 0.6, kbloom: 1.4, kshafts: 0.15, kemis: 0.12,
    lamp: 1.2, sign: 1.05, emi: 1.8, fill: 0.72, pool: 1.15, street: 0.45, lantern: 1.25, fly: 1.4, stars: 1, moon: 1, disc: 0, glow: 0,
    mix: 1, sunMix: 1, spillMix: 0.2, win: 1.25, night: 1, dir: [-0.4, 0.68, 0.62],
    hemiSky: '#7488d4', hemiGnd: '#584048', sun: '#98b4ff', spill: '#ffd8a8',
    skyLow: '#26305a', skyMid: '#111a3e', skyTop: '#050a20', skyHaze: '#2c3458', skyHazeSun: '#34406a', cloudLit: '#3a4470', cloudShade: '#121834', skyDeep: '#141628',
    hazeCool: [0.018, 0.026, 0.062], hazeWarm: [0.06, 0.06, 0.11], sunCol: [0.3, 0.4, 0.75], tint: [0.34, 0.4, 0.62], far: [0.12, 0.16, 0.34],
  },
  midnight: {
    sat: 1.0, con: 0, air: 0.1, gain: [0.95, 0.99, 1.08], lift: [0.004, 0.008, 0.018],
    khemi: 1.4, ksun: 0.36, kspill: 1.0, kexposure: 1.05, kenv: 0.18, khaze: 0.6, kbloom: 1.35, kshafts: 0.1, kemis: 0.08,
    lamp: 1.05, sign: 0.75, emi: 1.25, fill: 0.45, pool: 1.0, street: 0.12, lantern: 0.95, fly: 1.2, stars: 1, moon: 1, disc: 0, glow: 0,
    mix: 1, sunMix: 1, spillMix: 0.4, win: 0.35, night: 1, shut: 1, dir: [0.35, 0.76, 0.55],
    hemiSky: '#6884dc', hemiGnd: '#343250', sun: '#809cf0', spill: '#f4dcc0',
    skyLow: '#141d40', skyMid: '#0a1030', skyTop: '#020512', skyHaze: '#182044', skyHazeSun: '#202a50', cloudLit: '#222c52', cloudShade: '#0a0e22', skyDeep: '#0c0e1c',
    hazeCool: [0.008, 0.013, 0.038], hazeWarm: [0.025, 0.03, 0.065], sunCol: [0.2, 0.3, 0.65], tint: [0.24, 0.3, 0.52], far: [0.07, 0.1, 0.24],
  },
};

const COLORS = ['hemiSky', 'hemiGnd', 'sun', 'spill', 'skyLow', 'skyMid', 'skyTop', 'skyHaze', 'skyHazeSun', 'cloudLit', 'cloudShade', 'skyDeep'];
const TRIPLES = ['dir', 'hazeCool', 'hazeWarm', 'sunCol', 'tint', 'far', 'gain', 'lift'];
// a slight cast for each season, multiplied into the hour's gain
const SEASON_GAIN = { spring: [1.02, 0.99, 1.01], summer: [1.0, 1.01, 0.99], autumn: [1.03, 0.99, 0.95], winter: [0.97, 1.0, 1.04] };
// season value -> the hour's multiplier for it
const SCALED = { hemiI: 'khemi', sunI: 'ksun', spillI: 'kspill', exposure: 'kexposure', env: 'kenv', haze: 'khaze', bloom: 'kbloom', shafts: 'kshafts', emisI: 'kemis' };

function savedMode() {
  try { const s = localStorage.getItem(KEY); if (s === 'auto' || TIMES.includes(s)) return s; } catch { /* private mode */ }
  return 'auto';
}

export function createDaytime({ T, scene, renderer, sun, sky, getPost, night }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- blended state ---------- */
  const numKeys = Object.keys(DEFAULTS);
  const mk = () => ({
    n: {}, c: Object.fromEntries(COLORS.map((k) => [k, new T.Color()])), v: Object.fromEntries(TRIPLES.map((k) => [k, new T.Vector3()])),
  });
  const targets = {};
  for (const name of TIMES) {
    const p = { ...DEFAULTS, ...PROFILES[name] }, s = (targets[name] = mk());
    for (const k of numKeys) s.n[k] = p[k];
    for (const k of COLORS) s.c[k].set(p[k]);
    for (const k of TRIPLES) s.v[k].fromArray(p[k]);
    s.v.dir.normalize();
  }
  const cur = mk(), from = mk();
  const copy = (a, b) => {
    Object.assign(a.n, b.n);
    for (const k of COLORS) a.c[k].copy(b.c[k]);
    for (const k of TRIPLES) a.v[k].copy(b.v[k]);
  };

  let mode = savedMode();
  let now = mode === 'auto' ? timeByClock() : mode;
  let k = 1, fading = false, tick = 0;
  copy(cur, targets[now]);

  function go(name, instant) {
    if (name === now) return;
    now = name;
    copy(from, cur);
    k = reduce || instant ? 1 : 0;
    fading = true;
  }
  function set(choice, opts = {}) {
    if (choice !== 'auto' && !TIMES.includes(choice)) return;
    mode = choice;
    try { localStorage.setItem(KEY, choice); } catch { /* ignore */ }
    go(choice === 'auto' ? timeByClock() : choice, opts.instant);
  }
  setInterval(() => { if (mode === 'auto') go(timeByClock()); }, 30000);

  /** Advances the fade. True while the light is changing. */
  function update(dt) {
    if (!fading) return false;
    k = Math.min(1, k + dt / DURATION);
    const e = k * k * (3 - 2 * k), to = targets[now];
    for (const key of numKeys) cur.n[key] = from.n[key] + (to.n[key] - from.n[key]) * e;
    for (const key of COLORS) cur.c[key].lerpColors(from.c[key], to.c[key], e);
    for (const key of TRIPLES) cur.v[key].lerpVectors(from.v[key], to.v[key], e);
    cur.v.dir.normalize();
    if (k >= 1) fading = false;
    return true;
  }

  /* ---------- layering over the season ---------- */
  let out = null;
  /** season state { n, c } in, the state to show out (one reused object). */
  function compose(season) {
    if (!out) out = { n: {}, c: Object.fromEntries(Object.keys(season.c).map((key) => [key, new T.Color()])) };
    for (const key in season.n) out.n[key] = season.n[key];
    for (const key in SCALED) out.n[key] *= cur.n[SCALED[key]];
    for (const key in season.c) out.c[key].copy(season.c[key]);
    const { mix, sunMix, spillMix } = cur.n;
    for (const key of COLORS) out.c[key].lerp(cur.c[key], key === 'sun' ? sunMix : key === 'spill' ? spillMix : mix);
    return out;
  }

  /* ---------- everything that glows, or is unlit and has to darken ---------- */
  const things = [];
  const seen = new Set();
  const winGlow = { value: 0 };
  /** far windows stay lit while the walls around them darken */
  function patchWindows(m) {
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uWinGlow = winGlow;
      shader.fragmentShader = 'uniform float uWinGlow;\n' + shader.fragmentShader.replace('#include <opaque_fragment>',
        `#ifdef USE_MAP
          outgoingLight += vec3(0.75, 0.46, 0.18) * uWinGlow * smoothstep(0.85, 0.98, texture2D(map, vMapUv).g);
        #endif
        #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => 'daytime-far';
    m.needsUpdate = true;
  }
  function kindOf(m) {
    if (m.isMeshStandardMaterial) {
      if (!m.emissive.getHex() || !(m.emissiveIntensity > 0)) return null;
      // white emissive is a lit screen, window or sign; a tinted one is only the warm fill on walls and wood
      return m.emissive.getHex() === 0xffffff ? 'emis' : 'fill';
    }
    if (m.isShaderMaterial || !m.color) return null;
    if (m.blending === T.AdditiveBlending) return m.isMeshBasicMaterial ? 'pool' : 'flat';
    if (!m.isMeshBasicMaterial) return 'flat';
    if (m.toneMapped === false) return 'people';
    if (m.fog === false) return 'far';
    if (Math.max(m.color.r, m.color.g, m.color.b) > 1.5) return 'lamp';
    if (m.map) return m.side === T.DoubleSide ? 'skylight' : 'sign';
    return 'flat';
  }
  /** Notes the materials under root. skip: ones someone else drives. basic: kind for plain unlit ones. */
  function register(root, { skip = [], basic } = {}) {
    root.traverse((o) => {
      if (o.name === 'sky') return;
      for (const m of [].concat(o.material || [])) {
        if (seen.has(m) || skip.includes(m)) continue;
        seen.add(m);
        let kind = kindOf(m);
        if (basic && m.isMeshBasicMaterial && !m.map && m.blending !== T.AdditiveBlending) kind = basic;
        if (!kind) continue;
        things.push({ m, kind, color: m.color.clone(), i: m.isMeshStandardMaterial ? m.emissiveIntensity : 0 });
        if (kind === 'far' && m.map) patchWindows(m);
      }
    });
  }

  /* ---------- warm patches on the pavement under the lanterns, after dark ---------- */
  const holder = new T.Group();
  const poolMat = lightPool(holder, 1, 1, 0xff9c48, 1).material.clone();
  poolMat.color.set(0xff9c48);
  const spots = [0];
  for (let x = 1.9; x < 19; x += 2.7) spots.push(x, -x);
  const street = new T.InstancedMesh(new T.PlaneGeometry(2.4, 2.0), poolMat, spots.length);
  const dummy = new T.Object3D();
  dummy.rotation.x = -Math.PI / 2;
  spots.forEach((x, i) => { dummy.position.set(x, 0.012, 1.3); dummy.updateMatrix(); street.setMatrixAt(i, dummy.matrix); });
  street.frustumCulled = false;
  street.renderOrder = 2;
  scene.add(street);

  /* ---------- the sky: a moon and stars patched into the existing shader ---------- */
  const skyU = sky?.material?.uniforms;
  if (skyU) {
    Object.assign(skyU, {
      uStars: { value: 0 }, uMoon: { value: 0 }, uDisc: { value: 1 }, uSunGlow: { value: 1 },
      uMoonDir: { value: new T.Vector3(-0.8, 0.25, 0.55).normalize() },
    });
    // behind.js may have put its hills into this shader first: hide the stars behind those too
    const hills = sky.material.fragmentShader.includes('float fuji') ? '(1.0 - town) * (1.0 - fuji)' : '(1.0 - town)';
    sky.material.fragmentShader = sky.material.fragmentShader
      .replace('varying vec3 vDir;', 'uniform float uStars, uMoon, uDisc, uSunGlow;\nuniform vec3 uMoonDir;\nvarying vec3 vDir;')
      .replace('pow(mu, 350.0) * 3.0;', 'pow(mu, 350.0) * 3.0 * uSunGlow;')
      .replace('pow(mu, 40.0) * 0.9);', 'pow(mu, 40.0) * 0.9) * uSunGlow;')
      .replace(/(\* disc \*[^;]*);/, `$1 * uDisc;
        // stars and moon stand behind the far rooftops
        if (uStars > 0.001 && h > 0.0) {
          vec3 sp = d * 150.0;
          vec3 cell = floor(sp);
          float r = hash(cell.xy + cell.z * 17.31);
          float dot1 = 1.0 - smoothstep(0.12, 0.34, length(fract(sp) - 0.5));
          float twinkle = 0.75 + 0.25 * sin(uTime * 1.7 + r * 300.0);
          col += vec3(0.85, 0.9, 1.0) * step(0.975, r) * dot1 * (r - 0.975) * 55.0 * twinkle * uStars * (1.0 - cloudA) * smoothstep(0.04, 0.16, h) * ${hills};
        }
        if (uMoon > 0.001) {
          float md = dot(d, uMoonDir);
          float face = smoothstep(0.99965, 0.99973, md);
          float blot = 0.8 + 0.2 * noise((d.xy - uMoonDir.xy) * 170.0 + 3.0);
          col = mix(col, vec3(1.7, 1.7, 1.55) * blot, face * uMoon * (1.0 - cloudA * 0.6) * ${hills});
          col += vec3(0.25, 0.32, 0.55) * pow(max(md, 0.0), 400.0) * 0.35 * uMoon * ${hills};
        }`);
    sky.material.needsUpdate = true;
  }

  /* ---------- reflections: metal and glass mirror the sky of the hour, redrawn once a change settles ---------- */
  let envScene = null, envTarget = null, envTimer = 0, envShown = '';
  function reflectSky(n) {
    // after dark the baked golden sky stays: the night sky alone would leave the metal black
    if (!skyU || n.night > 0.5) return;
    const sig = skyU.uTop.value.getHexString() + skyU.uHazeSun.value.getHexString() + skyU.uMid.value.getHexString();
    if (sig === envShown) return;
    clearTimeout(envTimer);
    envTimer = setTimeout(() => {
      envShown = sig;
      if (!envScene) { envScene = new T.Scene(); envScene.add(sky.clone()); }
      const pmrem = new T.PMREMGenerator(renderer);
      const next = pmrem.fromScene(envScene, 0.04, 0.1, 400);
      pmrem.dispose();
      scene.environment = next.texture;
      envTarget?.dispose();
      envTarget = next;
    }, 500);
  }

  const lastDir = new T.Vector3();
  const times = (c, v) => { c.r *= v.x; c.g *= v.y; c.b *= v.z; };
  const dim = (x) => 0.35 + 0.65 * Math.min(1.1, x);
  /** Sets what the season does not own. weights are the season blend, parts the season particles. */
  function paint(weights, parts) {
    const n = cur.n, v = cur.v;
    // moving the sun means redrawing its shadows: every third step while fading, and once at the end
    if (v.dir.distanceToSquared(lastDir) > 1e-7 && (!fading || tick++ % 3 === 0)) {
      lastDir.copy(v.dir);
      sun.position.copy(v.dir).multiplyScalar(40);
      renderer.shadowMap.needsUpdate = true;
    }
    const p = getPost?.()?.params;
    if (p?.sunDir) {
      p.sunDir.value.copy(lastDir);
      p.hazeCool.value.copy(v.hazeCool); p.hazeWarm.value.copy(v.hazeWarm); p.sunCol.value.copy(v.sunCol);
    }
    if (p?.gain) {
      p.air.value = n.air; p.sat.value = n.sat; p.con.value = n.con; p.lift.value.copy(v.lift);
      const gain = p.gain.value.set(0, 0, 0);
      for (const name in SEASON_GAIN) {
        const s = SEASON_GAIN[name], w = weights[name];
        gain.x += s[0] * w; gain.y += s[1] * w; gain.z += s[2] * w;
      }
      gain.multiply(v.gain);
    }
    if (skyU?.uStars) {
      skyU.uSun.value.copy(v.dir);
      if (skyU.uCityLit) skyU.uCityLit.value = n.win;
      skyU.uStars.value = n.stars; skyU.uMoon.value = n.moon; skyU.uDisc.value = n.disc; skyU.uSunGlow.value = n.glow;
    }
    winGlow.value = n.win;
    for (let i = 0; i < things.length; i++) {
      const e = things[i], m = e.m;
      // userData.late: how bright this is at midnight, when most of the lane has shut (1 if unset)
      const late = 1 + ((m.userData.late ?? 1) - 1) * n.shut;
      if (e.kind === 'emis' || e.kind === 'fill') { m.emissiveIntensity = e.i * n[e.kind === 'emis' ? 'emi' : 'fill'] * late; continue; }
      m.color.copy(e.color);
      switch (e.kind) {
        case 'pool': m.color.multiplyScalar(n.pool); break;
        case 'lamp': m.color.multiplyScalar(n.lamp); break;
        case 'lantern': m.color.multiplyScalar(n.lantern); break;
        case 'sign': m.color.multiplyScalar(n.sign); break;
        case 'far': times(m.color, v.far); break;
        case 'people': m.color.r *= 0.3 + 0.7 * Math.min(1, v.tint.x); m.color.g *= 0.3 + 0.7 * Math.min(1, v.tint.y); m.color.b *= 0.3 + 0.7 * Math.min(1, v.tint.z); break;
        default: times(m.color, v.tint);
      }
      if (late !== 1) m.color.multiplyScalar(late);
    }
    night?.set(n);
    reflectSky(n);
    poolMat.opacity = n.street * 0.16;
    street.visible = n.street > 0.01;
    if (parts) {
      // petals, leaves and snow are unlit, so the hour dims them; fireflies belong to the dark
      for (const name in parts) {
        const u = parts[name].uniforms;
        if (u.uTint) u.uTint.value.setRGB(u.uTint.value.r * dim(v.tint.x), u.uTint.value.g * dim(v.tint.y), u.uTint.value.b * dim(v.tint.z));
        if (u.uCol) u.uCol.value.setRGB(0.95 * dim(v.tint.x), 0.98 * dim(v.tint.y), 1.08 * dim(v.tint.z));
      }
      const fly = parts.summer?.uniforms.uOpacity;
      if (fly) fly.value = weights.summer * n.fly;
    }
  }

  return {
    names: TIMES, set, update, compose, paint, register,
    get: () => now,
    mode: () => mode,
  };
}
