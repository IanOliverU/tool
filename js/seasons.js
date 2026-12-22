// The four Japanese seasons: 桜 spring, 夏 summer, 紅葉 autumn, 雪 winter.
// street.js calls createSeasons once and seasons.update every frame; the rest lives in ./world/season-*.js.
//   set('spring' | 'summer' | 'autumn' | 'winter'), get(), update(t, dt, busy), setWeather(0..1) for rain
// Switching cross-fades light, sky, haze, tree colours, ground cover, particles and decorations in ~1.2 s,
// using only uniforms and a few preallocated buffers: nothing is compiled or allocated after start-up.
import { makeSkinUniforms, patchWorld, createFoliage } from './world/season-skin.js';
import { createParticles, createDecor } from './world/season-fx.js';

const NAMES = ['spring', 'summer', 'autumn', 'winter'];
const KEY = 'kitbag-season';
const DURATION = 1.2;
const FLOOR_Y = 0;

// sRGB hex strings, or [r, g, b] arrays for linear multipliers
const PROFILES = {
  spring: {
    n: { hemiI: 0.66, sunI: 3.0, spillI: 0.55, exposure: 1.05, env: 0.6, haze: 0.0095, bloom: 0.25, shafts: 0.9, snow: 0, lit: 0.6, gAmt: 1, emisI: 0.7, flyTint: 1 },
    c: {
      hemiSky: '#f4d0e2', hemiGnd: '#704650', sun: '#ffc6a8', spill: '#ffe4d2', emis: '#9a4a60',
      skyLow: '#f4b8c0', skyMid: '#b8a8d8', skyTop: '#6a88c8', skyHaze: '#e8b8b8', skyHazeSun: '#ffc6a0', cloudLit: '#ffd8d6', cloudShade: '#a68aae', skyDeep: '#7a5a64',
      litA: '#ffc4d2', litB: '#fff0f4', gMul: [0.9, 1.25, 0.75], tint: [1.05, 0.94, 0.96],
    },
  },
  summer: {
    n: { hemiI: 0.52, sunI: 4.3, spillI: 0.5, exposure: 1.0, env: 0.5, haze: 0.0095, bloom: 0.32, shafts: 1.15, snow: 0, lit: 0, gAmt: 1, emisI: 0.55, flyTint: 1 },
    c: {
      hemiSky: '#b4d0ff', hemiGnd: '#4c3a1c', sun: '#ffa04a', spill: '#ffd890', emis: '#4e6a16',
      skyLow: '#ff9a5a', skyMid: '#6c9cdc', skyTop: '#2652b4', skyHaze: '#eaa068', skyHazeSun: '#ff9230', cloudLit: '#ffc07c', cloudShade: '#66608e', skyDeep: '#6a4c44',
      litA: '#ffffff', litB: '#ffffff', gMul: [0.78, 1.3, 0.7], tint: [1, 1, 1],
    },
  },
  autumn: {
    n: { hemiI: 0.52, sunI: 3.9, spillI: 0.55, exposure: 1.02, env: 0.5, haze: 0.0085, bloom: 0.23, shafts: 0.85, snow: 0, lit: 0.65, gAmt: 1, emisI: 0.7, flyTint: 1 },
    c: {
      hemiSky: '#e8b48c', hemiGnd: '#6c3a1a', sun: '#ff8c3a', spill: '#ffc07a', emis: '#8a3a0c',
      skyLow: '#e8905e', skyMid: '#c4909a', skyTop: '#566a9e', skyHaze: '#d89870', skyHazeSun: '#ff8030', cloudLit: '#ffa866', cloudShade: '#785870', skyDeep: '#6a4640',
      litA: '#d6451c', litB: '#e8962a', gMul: [4.2, 0.8, 0.45], tint: [1.0, 0.92, 0.82],
    },
  },
  winter: {
    n: { hemiI: 0.95, sunI: 2.1, spillI: 1.0, exposure: 1.1, env: 0.65, haze: 0.0175, bloom: 0.34, shafts: 0.7, snow: 1, lit: 0, gAmt: 1, emisI: 0.1, flyTint: 1 },
    c: {
      hemiSky: '#a6bff0', hemiGnd: '#46547c', sun: '#ffd2c4', spill: '#ffe2b4', emis: '#2c3c5c',
      skyLow: '#cdbada', skyMid: '#8ea6d2', skyTop: '#3c5490', skyHaze: '#bcbcd4', skyHazeSun: '#ffcab4', cloudLit: '#eadcec', cloudShade: '#6c6c94', skyDeep: '#58607c',
      litA: '#ffffff', litB: '#ffffff', gMul: [1.9, 1.7, 2.1], tint: [0.9, 0.95, 1.1],
    },
  },
};

function seasonByMonth(d = new Date()) {
  const m = d.getMonth() + 1;
  return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
}
function savedSeason() {
  try { const s = localStorage.getItem(KEY); if (NAMES.includes(s)) return s; } catch { /* private mode */ }
  return seasonByMonth();
}

// time: the hour layer from daytime.js, which adjusts the light levels on top of the season
export function createSeasons({ T, scene, renderer, world, sun, hemi, spill, sky, camera, getPost, time }) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const U = makeSkinUniforms(T);
  try { patchWorld(T, world, U); } catch (e) { console.warn('seasons: world patch failed', e); }
  const foliage = (() => { try { return createFoliage(T, world); } catch (e) { console.warn('seasons: foliage', e); return null; } })();

  /* the old always-on petals of the city: they belong to spring only */
  let oldPetals = null;
  world.traverse((o) => { if (o.isInstancedMesh && o.count === 90 && o.material?.color?.getHexString?.() === 'ffc4cc') oldPetals = o; });

  const parts = createParticles(T);
  const decor = createDecor(T, { floorY: FLOOR_Y });
  const things = new T.Group();
  things.name = 'seasons';
  for (const s of NAMES) {
    things.add(parts[s].mesh, decor[s].hang, decor[s].floor);
  }
  scene.add(things);
  time?.register(world, { skip: foliage ? [foliage.material] : [] });
  time?.register(things, { basic: 'lantern' });

  /* ---------- blended state ---------- */
  const numKeys = Object.keys(PROFILES.spring.n), colKeys = Object.keys(PROFILES.spring.c);
  const mkState = () => ({ n: {}, c: Object.fromEntries(colKeys.map((k) => [k, new T.Color()])), w: { spring: 0, summer: 0, autumn: 0, winter: 0 } });
  const setCol = (col, v) => (Array.isArray(v) ? col.setRGB(v[0], v[1], v[2]) : col.set(v));
  const target = {};
  for (const s of NAMES) {
    const p = PROFILES[s];
    target[s] = mkState();
    Object.assign(target[s].n, p.n);
    for (const k of colKeys) setCol(target[s].c[k], p.c[k]);
    target[s].w[s] = 1;
  }
  const cur = mkState(), from = mkState();
  const copyState = (a, b) => { Object.assign(a.n, b.n); for (const k of colKeys) a.c[k].copy(b.c[k]); Object.assign(a.w, b.w); };

  let now = savedSeason(), prev = now, k = 1, fading = false;
  const ease = (x) => x * x * (3 - 2 * x);

  const skyU = sky?.material?.uniforms;
  const SKYMAP = { skyLow: 'uLow', skyMid: 'uMid', skyTop: 'uTop', skyHaze: 'uHaze', skyHazeSun: 'uHazeSun', cloudLit: 'uCloudLit', cloudShade: 'uCloudShade', skyDeep: 'uDeep' };
  const fMat = foliage?.material;

  function blend(e) {
    const to = target[now];
    for (const key of numKeys) cur.n[key] = from.n[key] + (to.n[key] - from.n[key]) * e;
    for (const key of colKeys) cur.c[key].lerpColors(from.c[key], to.c[key], e);
    for (const s of NAMES) cur.w[s] = from.w[s] + (to.w[s] - from.w[s]) * e;
  }
  /* ---------- rain: rain.js sets how far it has come on (0 to 1) ---------- */
  let rain = 0;
  const grey = new T.Color(), wet = {};
  const luma = (r, g, b) => r * 0.3 + g * 0.55 + b * 0.15;
  /** toward a cool grey of about the same brightness */
  const dull = (col, amount, gain = 1) => {
    const l = luma(col.r, col.g, col.b) * gain;
    return col.lerp(grey.setRGB(l * 0.9, l * 0.97, l * 1.08), amount * rain);
  };
  const dullV = (v, amount) => {
    const l = luma(v.x, v.y, v.z), a = amount * rain;
    v.set(v.x + (l * 0.9 - v.x) * a, v.y + (l * 0.97 - v.y) * a, v.z + (l * 1.1 - v.z) * a);
  };
  // how much of each light level an overcast sky leaves
  const UNDER_CLOUD = { hemiI: 1.08, sunI: 0.24, exposure: 0.96, haze: 1.5, bloom: 1.1, shafts: 0.05 };
  /** an overcast copy of the state (the season's own values are never changed) */
  function overcast(state) {
    if (!wet.n) { wet.n = {}; wet.c = Object.fromEntries(colKeys.map((key) => [key, new T.Color()])); }
    Object.assign(wet.n, state.n);
    for (const key in UNDER_CLOUD) wet.n[key] *= 1 + (UNDER_CLOUD[key] - 1) * rain;
    for (const key of colKeys) wet.c[key].copy(state.c[key]);
    for (const key in SKYMAP) dull(wet.c[key], 0.82, 0.88);
    dull(wet.c.sun, 0.85); dull(wet.c.hemiSky, 0.65); dull(wet.c.hemiGnd, 0.4); dull(wet.c.emis, 0.35);
    return wet;
  }
  /** what daytime.js sets itself; it rewrites all of these each time, so dimming them here never adds up */
  function overcastExtras(post) {
    if (skyU?.uDisc) { skyU.uDisc.value *= 1 - rain; skyU.uSunGlow.value *= 1 - rain; skyU.uStars.value *= 1 - rain; skyU.uMoon.value *= 1 - rain; }
    const p = post?.params;
    if (p?.hazeCool) { dullV(p.hazeCool.value, 0.7); dullV(p.hazeWarm.value, 0.85); dullV(p.sunCol.value, 0.8); }
    if (p?.gain) {
      p.sat.value *= 1 - 0.16 * rain; p.con.value *= 1 - 0.4 * rain;
      p.gain.value.x *= 1 - 0.035 * rain; p.gain.value.z *= 1 + 0.035 * rain;
    }
    // nothing drifts or glows through the rain: it takes the place of the petals, leaves, snow and fireflies
    for (const s of NAMES) {
      const p2 = parts[s];
      p2.uniforms.uOpacity.value *= 1 - rain;
      if (rain > 0.995) p2.mesh.visible = false;
    }
  }
  function setWeather(k) {
    if (k === rain) return;
    rain = k;
    apply();
  }

  function apply() {
    let state = time ? time.compose(cur) : cur;
    if (rain > 0) state = overcast(state);
    const { n, c } = state;
    hemi.color.copy(c.hemiSky); hemi.groundColor.copy(c.hemiGnd); hemi.intensity = n.hemiI;
    sun.color.copy(c.sun); sun.intensity = n.sunI;
    spill.color.copy(c.spill); spill.intensity = n.spillI;
    renderer.toneMappingExposure = n.exposure;
    scene.environmentIntensity = n.env;
    if (skyU) for (const key in SKYMAP) skyU[SKYMAP[key]].value.copy(c[key]);
    const post = getPost?.();
    if (post?.params) {
      post.params.haze.value = n.haze; post.params.bloom.value = n.bloom; post.params.shafts.value = n.shafts;
    }
    U.uSnow.value = n.snow; U.uLit.value = n.lit;
    U.uLitA.value.copy(c.litA); U.uLitB.value.copy(c.litB); U.uGMul.value.copy(c.gMul);
    if (fMat) { fMat.emissive.copy(c.emis); fMat.emissiveIntensity = n.emisI; }
    for (const s of NAMES) {
      const w = cur.w[s], p = parts[s], d = decor[s];
      p.uniforms.uOpacity.value = w;
      if (p.uniforms.uTint) p.uniforms.uTint.value.setRGB(...PROFILES[s].c.tint);
      const on = w > 0.002;
      p.mesh.visible = on;
      d.hang.visible = d.floor.visible = on;
      d.hang.scale.y = d.floor.scale.y = Math.max(w, 0.001);
    }
    if (oldPetals) oldPetals.visible = cur.w.spring > 0.5 && rain < 0.5;
    time?.paint(cur.w, parts);
    if (rain > 0) overcastExtras(post);
  }

  /* initial state, no fade */
  for (const s of NAMES) cur.w[s] = 0;
  copyState(cur, target[now]);
  copyState(from, target[now]);
  foliage?.snap(now);
  apply();
  let warm = 4; // the first frames draw every effect once so their shaders are compiled before they are needed

  function set(name, opts = {}) {
    if (!NAMES.includes(name)) return;
    if (name === now && !fading) return;
    try { localStorage.setItem(KEY, name); } catch { /* ignore */ }
    prev = now; now = name;
    copyState(from, cur);
    foliage?.begin(now);
    k = reduce || opts.instant ? 1 : 0;
    fading = true;
    renderer.shadowMap.needsUpdate = true;
  }

  const drawn = new T.Vector2();
  let busyShown = null;
  function update(t, dt, busy) {
    if (time?.update(dt) && !fading) apply();
    if (fading) {
      k = Math.min(1, k + dt / DURATION);
      const e = ease(k);
      blend(e);
      foliage?.blend(e);
      apply();
      if (k >= 1) fading = false;
    }
    if (warm > 0) {
      for (const s of NAMES) { parts[s].mesh.visible = decor[s].hang.visible = decor[s].floor.visible = true; }
      if (--warm === 0) apply();
    }
    for (const s of NAMES) {
      const p = parts[s];
      if (!p.mesh.visible) continue;
      p.uniforms.uTime.value = t;
    }
    renderer.getDrawingBufferSize(drawn);
    const px = drawn.y * 0.5 * camera.projectionMatrix.elements[5];
    parts.winter.uniforms.uPx.value = px;
    parts.summer.uniforms.uPx.value = px;
    if (busyShown !== !!busy) {
      busyShown = !!busy;
      // while a file is being converted, draw fewer particles so the work gets the processor
      const f = busy ? 0.4 : 1;
      for (const s of NAMES) {
        const p = parts[s];
        if (p.points) p.geo.setDrawRange(0, Math.floor(p.count * f)); else p.geo.instanceCount = Math.floor(p.count * f);
      }
    }
    if (decor.summer.hang.visible) decor.summer.sway(t);
  }

  return {
    names: NAMES,
    set,
    setWeather,
    get: () => now,
    update,
    /** the month's own season, for the first visit */
    auto: seasonByMonth,
    info: () => ({ foliageCards: foliage?.count || 0, patched: !!U }),
  };
}
