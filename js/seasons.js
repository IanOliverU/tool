// The four Japanese seasons: 桜 spring, 夏 summer, 紅葉 autumn, 雪 winter.
// street.js calls createSeasons once and seasons.update every frame; the rest lives in ./world/season-*.js.
//   set('spring' | 'summer' | 'autumn' | 'winter'), get(), update(t, dt, busy)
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
    n: { hemiI: 0.66, sunI: 3.0, spillI: 0.55, exposure: 1.05, env: 0.6, haze: 0.0135, bloom: 0.27, shafts: 1, snow: 0, lit: 0.6, gAmt: 1, emisI: 0.7, flyTint: 1 },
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
    n: { hemiI: 0.52, sunI: 3.9, spillI: 0.55, exposure: 1.02, env: 0.5, haze: 0.0125, bloom: 0.27, shafts: 1.2, snow: 0, lit: 0.65, gAmt: 1, emisI: 0.7, flyTint: 1 },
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
  const lastShown = {};
  function apply() {
    const { n, c } = time ? time.compose(cur) : cur;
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
    if (oldPetals) oldPetals.visible = cur.w.spring > 0.5;
    time?.paint(cur.w, parts);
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
    get: () => now,
    update,
    /** the month's own season, for the first visit */
    auto: seasonByMonth,
    info: () => ({ foliageCards: foliage?.count || 0, patched: !!U }),
  };
}
