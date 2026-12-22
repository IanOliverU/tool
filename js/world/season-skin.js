// Seasonal skin for the baked world: one shared shader patch (snow on top faces, petals and leaves lying
// on the ground, green things changing colour) and the recolouring of the instanced tree foliage.
// Everything is driven by a handful of shared uniforms, so switching seasons never recompiles anything.
import { random } from './kit.js';

/** Shared uniforms of the patch. Values are blended by the season controller. */
export function makeSkinUniforms(T) {
  return {
    uSnow: { value: 0 },
    uLit: { value: 0 },
    uLitA: { value: new T.Color('#ffc9d6') },
    uLitB: { value: new T.Color('#fff0f3') },
    uGMul: { value: new T.Color(1, 1, 1) },
    uGAmt: { value: 1 },
  };
}

const VERT_DECL = 'varying vec3 vSW;\n';
const VERT_BODY = `#include <project_vertex>
{
  vec4 sw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    sw = instanceMatrix * sw;
  #endif
  vSW = (modelMatrix * sw).xyz;
}`;
const FRAG_DECL = `varying vec3 vSW;
uniform float uSnow, uLit, uGAmt;
uniform vec3 uLitA, uLitB, uGMul;
float ssHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ssNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ssHash(i), ssHash(i + vec2(1.0, 0.0)), f.x), mix(ssHash(i + vec2(0.0, 1.0)), ssHash(i + vec2(1.0)), f.x), f.y);
}
/** Coverage of one lying leaf at q (radius about 1): a five-lobed maple with its stem, or a notched sakura petal. */
float ssLeaf(vec2 q, float maple, float aa) {
  float len = length(q);
  if (maple > 0.5) {
    float a = atan(q.x, q.y);
    float lobe = pow(0.5 + 0.5 * cos(5.0 * a), 1.7);
    float r = 0.34 + 0.66 * lobe + 0.05 * cos(20.0 * a) * lobe;
    float blade = 1.0 - smoothstep(r - aa, r + aa, len);
    float stem = (1.0 - smoothstep(0.035, 0.035 + aa, abs(q.x + q.y * 0.08))) * step(-1.12, q.y) * step(q.y, -0.2);
    return max(blade, stem);
  }
  float wide = 0.66 * (0.5 + 0.5 * smoothstep(-1.0, 0.45, q.y));
  float body = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, length(vec2(q.x / wide, q.y)));
  return body * (1.0 - smoothstep(-aa, aa, q.y - 0.68 - abs(q.x) * 1.5));
}
`;
const FRAG_BODY = `#include <normal_fragment_maps>
{
  float cUp = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
  vec3 sw = vSW;
  #ifndef USE_MAP
  if (uGAmt > 0.001) {
    float gr = smoothstep(0.015, 0.09, diffuseColor.g - max(diffuseColor.r, diffuseColor.b) * 1.05);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * uGMul, gr * uGAmt);
  }
  #endif
  if (uSnow > 0.002 || uLit > 0.002) {
    // under the canopy it stays mostly dry, except the ground, which drifts in from the open edge and the stall fronts
    float shelter = (1.0 - smoothstep(2.6, 3.0, sw.y)) * (1.0 - smoothstep(1.9, 2.5, sw.z)) * step(-3.2, sw.z) * step(abs(sw.x), 20.0);
    if (uSnow > 0.002) {
      float n = ssNoise(sw.xz * 2.6) * 0.6 + ssNoise(sw.xz * 9.0 + sw.y * 3.0) * 0.4;
      float exposed = uSnow * smoothstep(0.42, 0.8, cUp + (n - 0.5) * 0.55);
      float ground = 1.0 - smoothstep(0.2, 0.5, sw.y);
      float drift = 0.14 + 0.6 * smoothstep(0.9, 2.4, sw.z) + 0.35 * smoothstep(-0.05, -0.55, sw.z);
      float gcov = uSnow * smoothstep(0.55, 0.9, cUp) * clamp(drift, 0.0, 1.0) * smoothstep(0.3, 0.62, n + 0.12 * drift);
      float cov = mix(exposed, mix(exposed * 0.07, gcov, ground), shelter);
      vec3 sc = vec3(0.7, 0.76, 0.86) * (0.92 + 0.12 * n);
      diffuseColor.rgb = mix(diffuseColor.rgb, sc, cov);
      roughnessFactor = mix(roughnessFactor, 0.6, cov);
      metalnessFactor *= 1.0 - cov;
    }
    if (uLit > 0.002) {
      float lw = smoothstep(0.62, 0.92, cUp) * mix(1.0, 0.1, smoothstep(0.25, 1.1, sw.y));
      // only up here on the walkway: not the road, roofs or cars below
      lw *= step(-0.3, sw.y) * step(-3.2, sw.z) * step(sw.z, 3.5) * step(abs(sw.x), 22.0);
      // maple leaves in autumn (an orange litA), sakura petals in spring (a pale one)
      float maple = 1.0 - smoothstep(0.3, 0.45, uLitA.g);
      float cell = mix(0.085, 0.145, maple);
      float px = length(fwidth(sw.xz)) / cell; // one screen pixel, in cells
      lw *= 1.0 - smoothstep(0.16, 0.42, px);
      if (lw > 0.01) {
        float clump = smoothstep(0.38, 0.85, ssNoise(sw.xz * 1.1));
        float edge = smoothstep(0.1, -0.55, sw.z) + smoothstep(2.9, 3.35, sw.z);
        float dens = uLit * (0.05 + 0.34 * clump + 0.3 * edge);
        // two staggered grids, so no rows show
        for (int layer = 0; layer < 2; layer++) {
          vec2 g = sw.xz / cell + float(layer) * vec2(0.47, 0.61);
          vec2 id = floor(g) + float(layer) * 57.0, f = fract(g) - 0.5;
          if (ssHash(id) > dens) continue;
          vec2 o = (vec2(ssHash(id + 7.1), ssHash(id + 3.3)) - 0.5) * 0.2;
          float turn = ssHash(id + 5.7) * 6.2832, size = 0.3 + 0.09 * ssHash(id + 2.2);
          mat2 rot = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
          vec2 q = rot * (f - o) / size; // the leaf is about 1 across the radius here
          float aa = max(px / size, 0.04);
          float on = ssLeaf(q, maple, aa);
          float shade = ssLeaf(q + rot * vec2(-0.12, 0.14), maple, aa * 2.0) * (1.0 - on);
          diffuseColor.rgb *= 1.0 - 0.35 * shade * lw; // it lies on the paving, a little lifted
          vec3 lc = mix(uLitA, uLitB, ssHash(id + 1.9));
          float a = atan(q.x, q.y);
          float vein = maple * (1.0 - smoothstep(0.02, 0.02 + aa, abs(sin(a * 2.5)) * length(q) * 0.4)) * step(abs(a), 2.6);
          vein = max(vein, (1.0 - maple) * (1.0 - smoothstep(0.02, 0.02 + aa, abs(q.x))) * step(q.y, 0.1));
          lc *= (0.82 + 0.3 * smoothstep(-0.7, 0.7, q.x)) * (1.0 - 0.3 * vein);
          lc = mix(lc, lc * vec3(1.0, 0.8, 0.85), (1.0 - maple) * smoothstep(0.1, -0.9, q.y)); // petals blush at the base
          diffuseColor.rgb = mix(diffuseColor.rgb, lc, on * lw);
          roughnessFactor = mix(roughnessFactor, 0.75, on * lw);
        }
      }
    }
  }
}`;

/** Patches every lit (standard, opaque) material in the world. Call before the first render. */
export function patchWorld(T, world, U) {
  const done = new Set();
  world.traverse((o) => {
    const m = o.material;
    if (!o.isMesh || !m || done.has(m) || !m.isMeshStandardMaterial || m.transparent) return;
    done.add(m);
    const prev = m.onBeforeCompile;
    const prevKey = prev ? prev.toString() : '';
    m.onBeforeCompile = (shader, r) => {
      if (prev) prev.call(m, shader, r);
      Object.assign(shader.uniforms, U);
      shader.vertexShader = VERT_DECL + shader.vertexShader.replace('#include <project_vertex>', VERT_BODY);
      shader.fragmentShader = FRAG_DECL + shader.fragmentShader.replace('#include <normal_fragment_maps>', FRAG_BODY);
    };
    m.customProgramCacheKey = () => `season|${prevKey}`;
    m.needsUpdate = true;
  });
  return done.size;
}

/* ------------------------------------------------------------------------------------------ foliage */

export function leafMap(T, kind) {
  const rnd = random(kind === 'blossom' ? 77 : 31);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  if (kind === 'blossom') {
    // many tiny five-petal flowers: grey-white, so the instance colour sets the pink
    for (let i = 0; i < 120; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 112;
      const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      const R = 9 + rnd() * 7, L = 78 + rnd() * 22, rot = rnd() * 6.28;
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = `hsl(0,0%,${L}%)`;
      for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(Math.cos(p * 1.2566) * R * 0.62, Math.sin(p * 1.2566) * R * 0.62, R * 0.55, 0, 7); g.fill(); }
      g.fillStyle = `hsl(0,0%,${L - 26}%)`; g.beginPath(); g.arc(0, 0, R * 0.22, 0, 7); g.fill();
      g.restore();
    }
  } else if (kind === 'maple' || kind === 'petal' || kind === 'mapleOne') {
    const maple = (x, y, R, rot, L) => {
      g.save(); g.translate(x, y); g.rotate(rot); g.fillStyle = `hsl(0,0%,${L}%)`; g.beginPath();
      for (let k = 0; k <= 40; k++) {
        const a = (k / 40) * 6.2832, lobe = Math.pow(0.5 + 0.5 * Math.cos(5 * a), 1.5);
        const r = R * (0.36 + 0.64 * lobe);
        k ? g.lineTo(Math.sin(a) * r, -Math.cos(a) * r) : g.moveTo(0, -r);
      }
      g.fill();
      g.strokeStyle = `hsl(0,0%,${L - 30}%)`; g.lineWidth = Math.max(1, R * 0.05);
      g.beginPath(); g.moveTo(0, R * 0.2); g.lineTo(0, R * 1.05); g.moveTo(0, R * 0.1); g.lineTo(0, -R * 0.8); g.stroke();
      g.restore();
    };
    if (kind === 'maple') for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 104; maple(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 15 + rnd() * 10, rnd() * 6.28, 68 + rnd() * 32); }
    else if (kind === 'mapleOne') maple(128, 124, 104, 0, 100);
    else { // one petal
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(128, 238);
      g.bezierCurveTo(24, 200, 20, 60, 100, 16); g.lineTo(128, 52); g.lineTo(156, 16); g.bezierCurveTo(236, 60, 232, 200, 128, 238); g.fill();
    }
  } else {
    for (let i = 0; i < 150; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 100;
      const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      const L = 66 + rnd() * 34;
      g.save(); g.translate(x, y); g.rotate(a + (rnd() - 0.5) * 1.6);
      g.fillStyle = `hsl(0,0%,${L}%)`;
      g.beginPath(); g.moveTo(-23, 0); g.quadraticCurveTo(0, -13, 23, 0); g.quadraticCurveTo(0, 13, -23, 0); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-20, 0); g.lineTo(20, 0); g.stroke();
      g.restore();
    }
  }
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * Finds the instanced leaf cards of the trees and returns a controller that recolours / thins them.
 * `colours` is the per-season colouring recipe; see seasons.js.
 */
export function createFoliage(T, world, material) {
  const found = [];
  world.traverse((o) => { if (o.isInstancedMesh && o.instanceColor && o.material?.alphaTest === 0.45 && o.material.map) found.push(o); });
  if (!found.length) return null;
  const mat = found[0].material;
  const maps = { leaf: leafMap(T, 'leaf'), blossom: leafMap(T, 'blossom') };
  const rnd = random(4242);
  const bins = found.map((im, b) => {
    const n = im.count, e = im.instanceMatrix.array;
    const d = {
      im, n, orig: new Float32Array(e.subarray(0, n * 16)),
      r: new Float32Array(n * 4), up: new Float32Array(n), tree: new Float32Array(n),
      from: new Float32Array(im.instanceColor.array.subarray(0, n * 3)),
      fromF: new Float32Array(n).fill(1), cur: new Float32Array(n).fill(1),
      to: null, toF: null, cache: {},
    };
    let cx = 0, cy = 0, cz = 0, cnt = 0, id = b * 97;
    for (let i = 0; i < n; i++) {
      const o = i * 16;
      const x = e[o + 12], y = e[o + 13], z = e[o + 14];
      if (cnt && Math.hypot(x - cx / cnt, y - cy / cnt, z - cz / cnt) > 3.8) { cx = cy = cz = cnt = 0; id++; }
      cx += x; cy += y; cz += z; cnt++;
      const l = Math.hypot(e[o + 8], e[o + 9], e[o + 10]) || 1;
      d.up[i] = e[o + 9] / l;
      d.tree[i] = hash(id + 1);
      d.r.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    }
    return d;
  });
  const total = bins.reduce((a, b) => a + b.n, 0);
  const col = new T.Color();

  /** colour of one card for a season (written into out as linear rgb) */
  function paint(season, d, i, out, o) {
    const [r0, r1, r2] = [d.r[i * 4], d.r[i * 4 + 1], d.r[i * 4 + 2]];
    const tr = d.tree[i], up = d.up[i];
    let h, s, l;
    if (season === 'spring') {
      if (tr < 0.18) { h = 0.22 + r0 * 0.05; s = 0.55 + r1 * 0.15; l = 0.46 + r2 * 0.16; }
      else if (r0 < 0.1) { h = 0.97; s = 0.3; l = 0.95; }
      else if (r0 < 0.15) { h = 0.24; s = 0.5; l = 0.6; }
      else { h = 0.935 + r1 * 0.06; s = 0.5 + r2 * 0.35; l = 0.76 + r0 * 0.14 + up * 0.04; }
    } else if (season === 'summer') {
      h = 0.25 + r0 * 0.09 + tr * 0.02; s = 0.62 + r1 * 0.2; l = 0.22 + r2 * 0.17 + up * 0.09;
    } else if (season === 'autumn') {
      if (r0 > 0.93) { h = 0.19; s = 0.6; l = 0.4 + r2 * 0.1; }
      else if (tr < 0.36) { h = 0.005 + r1 * 0.03; s = 0.82 + r2 * 0.13; l = 0.34 + r2 * 0.16 + up * 0.06; }
      else if (tr < 0.72) { h = 0.055 + r1 * 0.035; s = 0.88 + r2 * 0.1; l = 0.44 + r2 * 0.12 + up * 0.06; }
      else { h = 0.115 + r1 * 0.03; s = 0.9; l = 0.5 + r2 * 0.12 + up * 0.06; }
    } else {
      h = 0.07 + r1 * 0.03; s = 0.15 + r2 * 0.12; l = 0.15 + r0 * 0.1;
    }
    col.setHSL(h, s, l, T.SRGBColorSpace);
    out[o] = col.r; out[o + 1] = col.g; out[o + 2] = col.b;
  }
  const keepOf = { spring: 1, summer: 1, autumn: 0.82, winter: 0.26 };
  const keep = (season, d, i) => (d.r[i * 4 + 3] < keepOf[season] ? 1 : 0.0001);

  function prepare(season) {
    for (const d of bins) {
      if (!d.cache[season]) {
        const c = new Float32Array(d.n * 3), f = new Float32Array(d.n);
        for (let i = 0; i < d.n; i++) { paint(season, d, i, c, i * 3); f[i] = keep(season, d, i); }
        d.cache[season] = { c, f };
      }
    }
  }
  const mapFor = { spring: maps.blossom, summer: maps.leaf, autumn: maps.leaf, winter: maps.leaf };

  let mapSwapped = null, active = null;
  function begin(season) {
    prepare(season);
    for (const d of bins) {
      d.from.set(d.im.instanceColor.array.subarray(0, d.n * 3));
      d.fromF.set(d.cur);
      d.to = d.cache[season].c; d.toF = d.cache[season].f;
    }
    active = season;
    mapSwapped = false;
  }
  /** k in 0..1 */
  function blend(k) {
    if (!active) return;
    if (!mapSwapped && k >= 0.45) { mapSwapped = true; mat.map = mat.emissiveMap = mapFor[active]; }
    for (const d of bins) {
      const ca = d.im.instanceColor.array, ma = d.im.instanceMatrix.array;
      for (let i = 0; i < d.n; i++) {
        const kk = Math.min(1, Math.max(0, k * 1.7 - d.r[i * 4 + 1] * 0.7));
        const f = d.fromF[i] + (d.toF[i] - d.fromF[i]) * kk;
        d.cur[i] = f;
        const o = i * 16, c = i * 3;
        ca[c] = d.from[c] + (d.to[c] - d.from[c]) * kk;
        ca[c + 1] = d.from[c + 1] + (d.to[c + 1] - d.from[c + 1]) * kk;
        ca[c + 2] = d.from[c + 2] + (d.to[c + 2] - d.from[c + 2]) * kk;
        const q = d.orig;
        ma[o] = q[o] * f; ma[o + 1] = q[o + 1] * f; ma[o + 2] = q[o + 2] * f;
        ma[o + 4] = q[o + 4] * f; ma[o + 5] = q[o + 5] * f; ma[o + 6] = q[o + 6] * f;
        ma[o + 8] = q[o + 8] * f; ma[o + 9] = q[o + 9] * f; ma[o + 10] = q[o + 10] * f;
      }
      d.im.instanceColor.needsUpdate = true;
      d.im.instanceMatrix.needsUpdate = true;
    }
  }
  function snap(season) { begin(season); mapSwapped = false; blend(1); mat.map = mat.emissiveMap = mapFor[season]; mapSwapped = true; }
  return { begin, blend, snap, count: total, material: mat };
}
