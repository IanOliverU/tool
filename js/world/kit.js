// Shared foundation for the street. Every module in js/world/ builds with this kit.
//
// Space: metres. The lane runs along X. The viewer stands at z = 2.7 looking toward -Z at the machine.
// The scene is rendered in linear HDR and tone-mapped at the very end, so light sources and signs
// may be brighter than 1 (that is what makes them glow).
import * as T from '../../vendor/three.js';

export { T };

export const LAYOUT = {
  x0: -20, x1: 20,          // ends of the lane
  stallZ: -0.62,            // front line of the stalls (their depth goes toward -Z)
  railZ: 3.4,               // open side: railing here, the city lies beyond it and below
  roofY: 3.05,              // underside of the canopy
  roofZ0: -0.62, roofZ1: 2.45, // canopy covers this; beyond it the low sun gets in
  // keep these clear: the Kitbag machine, and the spot the camera stands in
  machine: { x0: -0.82, x1: 0.82, z0: -0.62, z1: 0.8 },
  camera: { x0: -1.0, x1: 1.0, z0: 1.0, z1: 3.3 },
  vendingX: 1.6,            // the two neighbouring vending machines are centred at ±vendingX
  stallStartX: 2.35,        // stalls begin beyond |x| = this
  // unit vector pointing TOWARD the sun (low, on the open side, off to the left)
  sun: new T.Vector3(-0.55, 0.36, 0.75).normalize(),
};

export const JP = '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", "Meiryo", sans-serif';
export const MONO = '"Geist Mono", ui-monospace, monospace';

/** Seeded random, so the street looks the same on every visit. */
export function random(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Canvas texture. draw(ctx, w, h). Options: repeat [x, y], data (not a colour map, e.g. normal or roughness). */
export function tex(w, h, draw, { repeat, data = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  if (!data) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

/** Turns a greyscale height canvas drawing into a tangent-space normal map. */
export function normalFrom(w, h, draw, strength = 2, opts = {}) {
  return tex(w, h, (g) => {
    draw(g, w, h);
    const src = g.getImageData(0, 0, w, h).data;
    const out = g.createImageData(w, h);
    const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (at(x - 1, y) - at(x + 1, y)) * strength;
        const ny = (at(x, y + 1) - at(x, y - 1)) * strength;
        const len = Math.hypot(nx, ny, 1);
        const i = (y * w + x) * 4;
        out.data[i] = (nx / len) * 127.5 + 127.5;
        out.data[i + 1] = (ny / len) * 127.5 + 127.5;
        out.data[i + 2] = (1 / len) * 127.5 + 127.5;
        out.data[i + 3] = 255;
      }
    }
    g.putImageData(out, 0, 0);
  }, { ...opts, data: true });
}

/** Fits text into a width by shrinking the font. */
export function fit(g, text, x, y, max, size, font = JP, weight = 700) {
  do { g.font = `${weight} ${size}px ${font}`; size -= 2; } while (g.measureText(text).width > max && size > 6);
  g.fillText(text, x, y);
}

const cache = new Map();
/** Shared PBR material. Same arguments give the same instance, which lets the meshes be merged. */
export function mat(color, o = {}) {
  const key = `${color}|${Object.entries(o).map(([k, v]) => `${k}:${v?.uuid ?? v}`).join(',')}`;
  let m = cache.get(key);
  if (!m) cache.set(key, (m = new T.MeshStandardMaterial({ color, roughness: 0.65, ...o })));
  return m;
}
/** Unlit surface, for lamps, screens and lit signs. brightness > 1 glows. */
export function glow(color, brightness = 1, o = {}) {
  const key = `glow|${color}|${brightness}|${Object.entries(o).map(([k, v]) => `${k}:${v?.uuid ?? v}`).join(',')}`;
  let m = cache.get(key);
  if (!m) {
    m = new T.MeshBasicMaterial({ color, ...o });
    m.color.multiplyScalar(brightness);
    cache.set(key, m);
  }
  return m;
}

let poolMap = null;
/** A soft additive patch of lamp light to lay on a floor or wall. Far cheaper than a real light. */
export function lightPool(parent, w, h, color = 0xffb060, strength = 0.35) {
  poolMap ||= tex(128, 128, (g) => {
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  });
  const m = glow(color, strength, { map: poolMap, transparent: true, blending: T.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  return plane(parent, w, h, m, 0, 0, 0);
}

/* ---------- meshes: helper(parent, sizes..., material, x, y, z) returns the mesh ---------- */
export function mesh(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geometry, material);
  m.position.set(x, y, z);
  const solid = !material.isMeshBasicMaterial && !material.transparent;
  m.castShadow = solid;
  m.receiveShadow = !material.isMeshBasicMaterial;
  parent.add(m);
  return m;
}
const geo = new Map();
const shared = (key, make) => geo.get(key) || (geo.set(key, make()), geo.get(key));
export const box = (parent, w, h, d, material, x, y, z) => mesh(parent, shared(`b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d)), material, x, y, z);
export const plane = (parent, w, h, material, x, y, z) => mesh(parent, shared(`p${w},${h}`, () => new T.PlaneGeometry(w, h)), material, x, y, z);
export const cyl = (parent, r, h, material, x, y, z, seg = 14) => mesh(parent, shared(`c${r},${h},${seg}`, () => new T.CylinderGeometry(r, r, h, seg)), material, x, y, z);
export const ball = (parent, r, material, x, y, z, seg = 12) => mesh(parent, shared(`s${r},${seg}`, () => new T.SphereGeometry(r, seg, Math.max(6, seg - 4))), material, x, y, z);
/** A thin cable between two points, sagging by `sag` metres. */
export function cable(parent, a, b, sag, radius, material) {
  const va = new T.Vector3(...a), vb = new T.Vector3(...b);
  const mid = va.clone().add(vb).multiplyScalar(0.5); mid.y -= sag * 2;
  const m = mesh(parent, new T.TubeGeometry(new T.QuadraticBezierCurve3(va, mid, vb), 24, radius, 4), material);
  m.castShadow = false;
  return m;
}
export function group(parent, x = 0, y = 0, z = 0, turn = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  g.rotation.y = turn;
  parent.add(g);
  return g;
}

/**
 * Merges every static mesh under `root` into one mesh per material (and per 8 m stretch of lane,
 * so off-screen parts are still culled). Meshes with userData.dynamic = true are left alone.
 * Do not use negative scales: they would flip the merged faces.
 */
export function bake(root) {
  root.updateMatrixWorld(true);
  const bins = new Map();
  const taken = [];
  const centre = new T.Vector3();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.dynamic || Array.isArray(o.material) || !o.visible) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    o.geometry.boundingBox.getCenter(centre).applyMatrix4(o.matrixWorld);
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}|${o.renderOrder}|${Math.floor(centre.x / 8)}`;
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(o);
    taken.push(o);
  });
  const nm = new T.Matrix3(), v = new T.Vector3();
  for (const list of bins.values()) {
    let verts = 0, idx = 0;
    for (const o of list) {
      verts += o.geometry.attributes.position.count;
      idx += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
    }
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), uv = new Float32Array(verts * 2);
    const index = new Uint32Array(idx);
    let p = 0, i = 0;
    for (const o of list) {
      const a = o.geometry.attributes;
      nm.getNormalMatrix(o.matrixWorld);
      for (let k = 0; k < a.position.count; k++) {
        v.fromBufferAttribute(a.position, k).applyMatrix4(o.matrixWorld).toArray(pos, (p + k) * 3);
        if (a.normal) v.fromBufferAttribute(a.normal, k).applyMatrix3(nm).normalize().toArray(nor, (p + k) * 3);
        if (a.uv) { uv[(p + k) * 2] = a.uv.getX(k); uv[(p + k) * 2 + 1] = a.uv.getY(k); }
      }
      const gi = o.geometry.index;
      if (gi) for (let k = 0; k < gi.count; k++) index[i++] = p + gi.getX(k);
      else for (let k = 0; k < a.position.count; k++) index[i++] = p + k;
      p += a.position.count;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(new T.BufferAttribute(index, 1));
    const first = list[0];
    const merged = new T.Mesh(g, first.material);
    merged.castShadow = first.castShadow;
    merged.receiveShadow = first.receiveShadow;
    merged.renderOrder = first.renderOrder;
    merged.matrixAutoUpdate = false;
    root.add(merged);
  }
  for (const o of taken) o.removeFromParent();
  return { meshes: bins.size, merged: taken.length };
}
