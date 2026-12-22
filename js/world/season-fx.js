// Seasonal effects: falling petals / leaves / snow, summer fireflies, and the hanging decorations.
// All motion is computed in the vertex shader from one time uniform, so the CPU does nothing per frame
// except set a few uniforms. Nothing is allocated after construction.
import { LAYOUT, random } from './kit.js';
import { leafMap } from './season-skin.js';

const ROOF = LAYOUT.roofY;

/* ---------------------------------------------------------------------------- falling things */

const FALL_GLSL = `
uniform float uTime, uOpacity, uFall, uWind, uMask;
uniform vec3 uBox, uCenter;
attribute vec4 aSeed;
attribute vec4 aSeed2;
varying float vA;
// where particle i is at time t (and how high above the bottom of the box it is)
vec3 fallPos(out float h) {
  float t = uTime;
  float fall = uFall * (0.65 + 0.7 * aSeed2.x);
  float u = fract(aSeed.x + t * uWind * (0.5 + aSeed2.y) / uBox.x);
  float s = u * 2.0 - 1.0;
  float x = sign(s) * pow(abs(s), 1.4) * uBox.x * 0.5 + uCenter.x;
  h = mod(aSeed.y * uBox.y - t * fall, uBox.y);
  float z = fract(aSeed.z + t * uWind * 0.22 * (aSeed2.z - 0.3) / uBox.z) * uBox.z + uCenter.z;
  x += sin(t * (0.7 + aSeed2.y) + aSeed.w * 40.0) * 0.35;
  z += cos(t * (0.55 + aSeed2.z) + aSeed.z * 40.0) * 0.3;
  return vec3(x, h + uCenter.y, z);
}
float fallAlpha(vec3 p, float h, float dist) {
  // under the canopy only some of it blows in
  float under = step(-0.62, p.z) * step(p.z, 2.45) * step(abs(p.x), 20.0) * (1.0 - step(3.05, p.y));
  float edge = smoothstep(0.0, 0.7, h) * smoothstep(0.0, 0.7, uBox.y - h);
  // none inside the station entrance past the +X end of the lane
  float station = step(20.0, p.x) * step(p.x, 25.9) * step(-0.8, p.z) * step(p.z, 3.6) * step(p.y, 3.1);
  return uOpacity * edge * smoothstep(0.35, 1.3, dist) * (1.0 - under * step(aSeed.w, uMask)) * (1.0 - station);
}`;

const SPRITE_VERT = `${FALL_GLSL}
uniform float uSize, uSpin, uFlut;
uniform vec3 uSun;
varying vec2 vUv;
varying float vLit, vPick;
mat3 rotZ(float a) { float c = cos(a), s = sin(a); return mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0); }
mat3 rotX(float a) { float c = cos(a), s = sin(a); return mat3(1.0, 0.0, 0.0, 0.0, c, s, 0.0, -s, c); }
void main() {
  float h;
  vec3 c = fallPos(h);
  float t = uTime;
  float a = t * (0.5 + aSeed2.x * 1.5) * uSpin + aSeed.z * 6.283;
  float b = sin(t * (0.9 + aSeed2.w) + aSeed.x * 6.283) * uFlut + aSeed.y * 3.0;
  mat3 R = rotZ(a) * rotX(b);
  vec3 off = R * vec3(position.xy * uSize * (0.7 + 0.6 * aSeed2.w) * smoothstep(0.5, 2.2, length(cameraPosition - c)), 0.0);
  vUv = position.xy * 2.0;
  vPick = aSeed2.w;
  vLit = 0.5 + 0.75 * abs(dot(R[2], uSun));
  vA = fallAlpha(c, h, length(cameraPosition - c));
  gl_Position = projectionMatrix * viewMatrix * vec4(c + off, 1.0);
}`;

const SPRITE_FRAG = `
uniform vec3 uPal[4];
uniform vec3 uTint;
varying vec2 vUv;
varying float vA, vLit, vPick;
void main() {
  if (vA < 0.01) discard;
  vec2 p = vUv;
  float m;
  vec3 col;
  float pick = vPick * 3.999;
  vec3 base = uPal[int(pick)];
  #if SHAPE == 0
    float e = length(vec2(p.x * 1.15, (p.y - 0.05) * 0.85));
    m = 1.0 - smoothstep(0.78, 0.92, e);
    float notch = smoothstep(0.0, 0.1, abs(p.x) - max(0.0, p.y - 0.5) * 0.4);
    m *= mix(1.0, notch, step(0.5, p.y));
    col = base * mix(0.78, 1.12, smoothstep(-0.9, 0.9, p.y)) + 0.05 * smoothstep(0.3, 1.0, p.y);
  #else
    float r = length(p);
    float ang = atan(p.x, p.y);
    if (vPick > 0.72) { // ginkgo fan
      vec2 q = p + vec2(0.0, 0.8);
      float rq = length(q), aq = atan(q.x, q.y);
      m = step(rq, 1.15) * step(abs(aq), 0.95) * (1.0 - step(abs(aq), 0.05) * step(0.75, rq));
      col = uPal[2] * (0.9 + 0.25 * sin(aq * 22.0));
    } else {
      float lobe = pow(0.5 + 0.5 * cos(5.0 * ang), 1.5);
      float er = 0.36 + 0.64 * lobe;
      m = 1.0 - smoothstep(er - 0.06, er, r);
      m = max(m, (1.0 - smoothstep(0.03, 0.07, abs(p.x))) * step(-1.0, p.y) * step(p.y, -0.05));
      col = base * (0.82 + 0.3 * smoothstep(-0.2, 0.9, p.y)) * (0.9 + 0.12 * cos(ang * 10.0));
    }
  #endif
  if (m < 0.04) discard;
  gl_FragColor = vec4(col * vLit * uTint, m * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const SNOW_VERT = `${FALL_GLSL}
uniform float uPx, uSizeMul;
void main() {
  float h;
  vec3 c = fallPos(h);
  vec4 mv = viewMatrix * vec4(c, 1.0);
  float dist = max(-mv.z, 0.1);
  float sz = (0.012 + 0.02 * aSeed.w * aSeed.w) * uSizeMul;
  // flakes never grow into big blobs near the camera: small size cap, and they fade out up close
  gl_PointSize = clamp(uPx * sz / dist, 1.0, 7.0);
  vA = fallAlpha(c, h, dist) * smoothstep(1.6, 4.0, dist);
  gl_Position = projectionMatrix * mv;
}`;
const SNOW_FRAG = `
uniform vec3 uCol;
varying float vA;
void main() {
  if (vA < 0.01) discard;
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, 0.3, d);
  gl_FragColor = vec4(uCol, a * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const FLY_VERT = `
uniform float uTime, uOpacity, uPx;
attribute vec4 aSeed;
attribute vec4 aSeed2;
varying float vA, vBig;
void main() {
  float t = uTime;
  vec3 c = vec3((aSeed.x * 2.0 - 1.0) * 13.0, 0.25 + aSeed.y * 2.9, -0.3 + aSeed.z * 5.2);
  c += vec3(sin(t * 0.31 + aSeed2.x * 6.28) * 0.7 + sin(t * 0.77 + aSeed2.y * 6.28) * 0.25,
            sin(t * 0.43 + aSeed2.y * 6.28) * 0.35,
            cos(t * 0.27 + aSeed2.z * 6.28) * 0.6);
  float blink = pow(max(0.0, sin(t * (0.5 + aSeed2.w * 0.9) + aSeed.w * 60.0)), 3.0);
  float big = step(0.84, aSeed.w);
  vec4 mv = viewMatrix * vec4(c, 1.0);
  float dist = max(-mv.z, 0.1);
  float sz = mix(0.035, 0.24, big);
  gl_PointSize = clamp(uPx * sz / dist * mix(0.5 + blink, 1.0, big), 1.0, 70.0);
  vBig = big;
  vA = uOpacity * mix(blink, 0.16 + 0.06 * sin(t * 0.4 + aSeed.x * 30.0), big) * smoothstep(0.4, 1.4, dist);
  gl_Position = projectionMatrix * mv;
}`;
const FLY_FRAG = `
varying float vA, vBig;
void main() {
  if (vA < 0.004) discard;
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-d * d * mix(5.0, 2.6, vBig)) * (1.0 - smoothstep(0.85, 1.0, d));
  vec3 col = mix(vec3(1.0, 0.82, 0.3) * 2.4, vec3(1.0, 0.68, 0.34) * 0.9, vBig);
  gl_FragColor = vec4(col, a * vA);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function seeds(T, geo, n, seed, instanced) {
  const rnd = random(seed);
  const a = new Float32Array(n * 4), b = new Float32Array(n * 4);
  for (let i = 0; i < n * 4; i++) { a[i] = rnd(); b[i] = rnd(); }
  const A = instanced ? T.InstancedBufferAttribute : T.BufferAttribute;
  geo.setAttribute('aSeed', new A(a, 4));
  geo.setAttribute('aSeed2', new A(b, 4));
}
const fallUniforms = (T, o) => ({
  uTime: { value: 0 }, uOpacity: { value: 0 }, uFall: { value: o.fall }, uWind: { value: o.wind }, uMask: { value: o.mask },
  uBox: { value: new T.Vector3(...o.box) }, uCenter: { value: new T.Vector3(...o.center) },
});

/** Petals or leaves: small tumbling cards. */
function createSprites(T, o) {
  const quad = new T.PlaneGeometry(1, 1);
  const geo = new T.InstancedBufferGeometry();
  geo.index = quad.index;
  geo.setAttribute('position', quad.attributes.position);
  geo.instanceCount = o.count;
  seeds(T, geo, o.count, o.seed, true);
  const uniforms = {
    ...fallUniforms(T, o),
    uSize: { value: o.size }, uSpin: { value: o.spin }, uFlut: { value: o.flutter },
    uSun: { value: LAYOUT.sun.clone() },
    uPal: { value: o.palette.map((c) => new T.Color(c)) },
    uTint: { value: new T.Color(1, 0.96, 0.9) },
  };
  const material = new T.ShaderMaterial({
    uniforms, vertexShader: SPRITE_VERT, fragmentShader: SPRITE_FRAG, defines: { SHAPE: o.shape },
    transparent: true, depthWrite: false, side: T.DoubleSide,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return { mesh, uniforms, count: o.count, geo, max: 1 };
}

function createSnow(T, o) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(o.count * 3), 3));
  seeds(T, geo, o.count, o.seed, false);
  const uniforms = {
    ...fallUniforms(T, o), uPx: { value: 800 }, uSizeMul: { value: 1.7 }, uCol: { value: new T.Color(0.95, 0.98, 1.08) },
  };
  const material = new T.ShaderMaterial({ uniforms, vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG, transparent: true, depthWrite: false });
  const mesh = new T.Points(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  return { mesh, uniforms, count: o.count, geo, points: true, max: 1 };
}

function createFireflies(T, count) {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3));
  seeds(T, geo, count, 909, false);
  const uniforms = { uTime: { value: 0 }, uOpacity: { value: 0 }, uPx: { value: 800 } };
  const material = new T.ShaderMaterial({
    uniforms, vertexShader: FLY_VERT, fragmentShader: FLY_FRAG, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });
  const mesh = new T.Points(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  return { mesh, uniforms, count, geo, points: true, max: 1 };
}

export function createParticles(T) {
  const lane = { box: [34, 9, 8.5], center: [0, -1.2, -0.4] };
  return {
    spring: createSprites(T, {
      ...lane, count: 520, seed: 11, fall: 0.55, wind: 0.9, mask: 0.3, size: 0.075, spin: 1.0, flutter: 0.9, shape: 0,
      palette: ['#ffc2d0', '#ffd6df', '#ffaec4', '#fff0f3'],
    }),
    summer: createFireflies(T, 190),
    autumn: createSprites(T, {
      ...lane, count: 400, seed: 22, fall: 0.85, wind: 1.3, mask: 0.3, size: 0.085, spin: 0.45, flutter: 1.35, shape: 1,
      palette: ['#d6361c', '#ee7a1c', '#f2b52a', '#a8281a'],
    }),
    winter: createSnow(T, { ...lane, count: 4600, seed: 33, fall: 0.62, wind: 0.5, mask: 0.35 }),
  };
}

/* ---------------------------------------------------------------------------- decorations */

const mulColor = (T, hex, k) => new T.Color(hex).multiplyScalar(k);

// out at the open edge: the station signs and departure boards hang inside z 2.0
const LANTERNS_Z = 2.27;

/** A row of paper lanterns on a string. Returns { group, update }. */
function lanternRow(T, g, { z, y, xs, colors, rnd, scale = 1 }) {
  const n = xs.length;
  const body = new T.InstancedMesh(new T.SphereGeometry(0.11 * scale, 14, 10), new T.MeshBasicMaterial({ color: 0xffffff }), n);
  body.geometry.scale(1, 1.28, 1);
  const cap = new T.InstancedMesh(new T.CylinderGeometry(0.06 * scale, 0.06 * scale, 0.022, 10), new T.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.6 }), n * 2);
  const d = new T.Object3D();
  xs.forEach((x, i) => {
    const sag = -0.035 * Math.sin((i % 6) * 0.5);
    d.position.set(x, y - 0.17 * scale + sag, z); d.rotation.set(0, 0, 0); d.scale.setScalar(0.85 + rnd() * 0.3); d.updateMatrix();
    body.setMatrixAt(i, d.matrix);
    body.setColorAt(i, colors[i % colors.length]);
    d.scale.setScalar(1);
    d.position.y = y - 0.17 * scale + 0.15 * scale + sag; d.updateMatrix(); cap.setMatrixAt(i * 2, d.matrix);
    d.position.y = y - 0.17 * scale - 0.15 * scale + sag; d.updateMatrix(); cap.setMatrixAt(i * 2 + 1, d.matrix);
  });
  body.instanceMatrix.needsUpdate = true; body.instanceColor.needsUpdate = true; cap.instanceMatrix.needsUpdate = true;
  body.frustumCulled = cap.frustumCulled = false;
  g.add(body, cap);
  // the string, one thin tube per side
  for (const side of [-1, 1]) {
    const pts = [];
    const sx = xs.filter((x) => x * side > 0);
    if (!sx.length) continue;
    const a = Math.min(...sx.map((x) => Math.abs(x))) - 0.5, b = Math.max(...sx.map((x) => Math.abs(x))) + 0.5;
    for (let k = 0; k <= 24; k++) { const f = k / 24; pts.push(new T.Vector3(side * (a + (b - a) * f), y + 0.01 - 0.06 * Math.sin(f * Math.PI * 4) * 0.5, z)); }
    const cable = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 48, 0.006, 3), new T.MeshStandardMaterial({ color: 0x1b1612, roughness: 0.8 }));
    g.add(cable);
  }
}

function xsFor(from, to, step, rnd, jitter = 0.12) {
  const xs = [];
  for (let x = from; x < to; x += step) { xs.push(x + (rnd() - 0.5) * jitter); xs.push(-(x + (rnd() - 0.5) * jitter)); }
  return xs;
}

/** Blossom or leaf branches hanging from the canopy edge. */
function garland(T, g, { map, palette, seed, count = 22, per = 16, size = 0.3, z = 2.22, drop = 1, emissive }) {
  const rnd = random(seed);
  const cards = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshStandardMaterial({
    map, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.8, emissive: new T.Color(emissive), emissiveMap: map, emissiveIntensity: 0.5,
  }), count * per);
  const branchCurve = new T.QuadraticBezierCurve3(new T.Vector3(-0.5, -0.02, 0), new T.Vector3(0, -0.07, 0), new T.Vector3(0.55, -0.4, 0));
  const branches = new T.InstancedMesh(new T.TubeGeometry(branchCurve, 8, 0.011, 4), new T.MeshStandardMaterial({ color: 0x3a2a22, roughness: 0.9 }), count);
  const d = new T.Object3D(), c = new T.Color(), pt = new T.Vector3();
  let k = 0;
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (1.7 + Math.floor(i / 2) * 1.65 + rnd() * 0.5), zz = z + (rnd() - 0.5) * 0.24;
    const flip = rnd() < 0.5 ? -1 : 1, sc = 0.8 + rnd() * 0.5;
    d.position.set(x, 0, zz); d.rotation.set(0, 0, 0); d.scale.set(flip * sc, sc * drop, sc); d.updateMatrix();
    branches.setMatrixAt(i, d.matrix);
    for (let j = 0; j < per; j++) {
      branchCurve.getPoint(0.25 + rnd() * 0.75, pt);
      d.position.set(x + pt.x * flip * sc + (rnd() - 0.5) * 0.24, (pt.y * sc - rnd() * 0.22) * drop - 0.02, zz + (rnd() - 0.5) * 0.3);
      d.rotation.set(rnd() * 3.14, rnd() * 3.14, rnd() * 3.14);
      d.scale.setScalar(size * (0.65 + rnd() * 0.7));
      d.updateMatrix();
      cards.setMatrixAt(k, d.matrix);
      c.set(palette[(rnd() * palette.length) | 0]).multiplyScalar(0.85 + rnd() * 0.3);
      cards.setColorAt(k++, c);
    }
  }
  branches.instanceMatrix.needsUpdate = cards.instanceMatrix.needsUpdate = cards.instanceColor.needsUpdate = true;
  branches.frustumCulled = cards.frustumCulled = false;
  g.add(branches, cards);
}

/** Wind chimes with a glass bell and a paper strip, swaying. */
function furinSet(T, g, xs, rnd) {
  const glass = new T.MeshStandardMaterial({ color: 0xcfe8f6, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55, side: T.DoubleSide, emissive: 0x4a7a9a, emissiveIntensity: 0.18 });
  const bell = new T.SphereGeometry(0.05, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const stringM = new T.MeshStandardMaterial({ color: 0xe8e0d0, roughness: 0.8 });
  const bits = [];
  xs.forEach(([x, z, drop], i) => {
    const pivot = new T.Group();
    pivot.position.set(x, 0, z);
    const cord = new T.Mesh(new T.CylinderGeometry(0.003, 0.003, drop, 4), stringM); cord.position.y = -drop / 2; pivot.add(cord);
    const b = new T.Mesh(bell, glass); b.position.y = -drop; pivot.add(b);
    const rim = new T.Mesh(new T.TorusGeometry(0.05, 0.003, 4, 16), new T.MeshStandardMaterial({ color: 0xd8f0ff, roughness: 0.2 }));
    rim.rotation.x = Math.PI / 2; rim.position.y = -drop - 0.0 + 0.0; pivot.add(rim);
    const clap = new T.Mesh(new T.SphereGeometry(0.009, 6, 5), new T.MeshStandardMaterial({ color: 0x777777, metalness: 0.8, roughness: 0.3 }));
    clap.position.y = -drop - 0.006; pivot.add(clap);
    const tan = new T.Mesh(new T.PlaneGeometry(0.04, 0.14), new T.MeshStandardMaterial({
      color: ['#f2a7b8', '#9cd0e6', '#f6e29a', '#b9e0b0'][i % 4], side: T.DoubleSide, roughness: 0.9, emissive: 0x3a2a2a, emissiveIntensity: 0.12,
    }));
    tan.position.y = -drop - 0.1; pivot.add(tan);
    g.add(pivot);
    bits.push({ pivot, tan, ph: rnd() * 6.28, amp: 0.1 + rnd() * 0.08 });
  });
  return (t) => {
    for (const b of bits) {
      const gust = 0.55 + 0.45 * Math.sin(t * 0.37 + b.ph);
      b.pivot.rotation.z = Math.sin(t * 1.9 + b.ph) * b.amp * gust;
      b.pivot.rotation.x = Math.cos(t * 1.4 + b.ph * 1.3) * b.amp * 0.6 * gust;
      b.tan.rotation.y = Math.sin(t * 2.6 + b.ph) * 0.5 * gust;
    }
  };
}

/** Icicles along the canopy edge. */
function icicles(T, g, rnd) {
  const cone = new T.ConeGeometry(0.018, 1, 6, 1, true);
  cone.rotateX(Math.PI); cone.translate(0, -0.5, 0);
  const n = 150;
  const m = new T.InstancedMesh(cone, new T.MeshStandardMaterial({
    color: 0xdfeeff, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.82, emissive: 0x4a6a9a, emissiveIntensity: 0.25,
  }), n);
  const d = new T.Object3D();
  for (let i = 0; i < n; i++) {
    const x = -19.6 + (i / n) * 39.2 + (rnd() - 0.5) * 0.2;
    const len = 0.07 + Math.pow(rnd(), 2.2) * 0.34;
    d.position.set(x, 0.01, 2.43 + rnd() * 0.04); d.rotation.set(0, rnd() * 3, 0); d.scale.set(0.6 + rnd() * 0.9, len, 0.6 + rnd() * 0.9); d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
  }
  m.instanceMatrix.needsUpdate = true; m.frustumCulled = false;
  g.add(m);
}

/** Cards lying on the ground in the corners: petals or leaves. */
function litterPiles(T, g, { map, palette, seed, floorY, size, n = 64 }) {
  const rnd = random(seed);
  const spots = [];
  for (let i = 0; i < 30; i++) {
    const x = (rnd() < 0.5 ? -1 : 1) * (1.1 + rnd() * 18);
    spots.push([x, rnd() < 0.6 ? -0.5 + rnd() * 0.12 : 3.18 + rnd() * 0.16]);
  }
  for (const x of [-1.2, 1.2, -0.95, 0.95]) spots.push([x, 0.95 + rnd() * 0.7]); // a few around the machine
  const total = spots.length * n;
  const m = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshStandardMaterial({
    map, alphaTest: 0.4, side: T.DoubleSide, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1,
  }), total);
  const d = new T.Object3D(), c = new T.Color();
  let k = 0;
  for (const [x, z] of spots) {
    const r = 0.1 + rnd() * 0.22;
    for (let j = 0; j < n; j++) {
      const a = rnd() * 6.283, rr = Math.pow(rnd(), 0.6) * r;
      d.position.set(x + Math.cos(a) * rr * 1.6, floorY + 0.004 + rnd() * 0.03 * (1 - rr / r), z + Math.sin(a) * rr);
      d.rotation.set(-Math.PI / 2 + (rnd() - 0.5) * 0.5, 0, rnd() * 6.283);
      d.rotateX(0); d.scale.setScalar(size * (0.7 + rnd() * 0.6)); d.updateMatrix();
      m.setMatrixAt(k, d.matrix);
      c.set(palette[(rnd() * palette.length) | 0]).multiplyScalar(0.8 + rnd() * 0.35);
      m.setColorAt(k++, c);
    }
  }
  m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  m.frustumCulled = false;
  g.add(m);
}

function snowMounds(T, g, rnd, floorY) {
  const mat = new T.MeshStandardMaterial({ color: 0xc9d2e2, roughness: 0.85 });
  const geo = new T.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const m = new T.InstancedMesh(geo, mat, 30);
  const d = new T.Object3D();
  for (let i = 0; i < 30; i++) {
    const x = (rnd() < 0.5 ? -1 : 1) * (1.2 + rnd() * 18);
    const front = rnd() < 0.55;
    d.position.set(x, floorY, front ? -0.42 + rnd() * 0.1 : 3.2 + rnd() * 0.16);
    d.rotation.set(0, rnd() * 3, 0);
    d.scale.set(0.2 + rnd() * 0.35, 0.05 + rnd() * 0.07, 0.14 + rnd() * 0.18); d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
  }
  m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; m.receiveShadow = true;
  g.add(m);
}

/**
 * Decorations per season. Each has a `hang` group (anchored under the canopy, grows downward) and a `floor`
 * group (anchored on the ground), whose scale is blended by the controller.
 */
export function createDecor(T, { floorY = 0 } = {}) {
  const mk = (anchor) => { const g = new T.Group(); g.position.y = anchor; return g; };
  const out = {};
  const rnd = random(2025);

  // spring: sakura branches and pink paper lanterns, petals piled in the corners
  {
    const hang = mk(ROOF), floor = mk(floorY);
    garland(T, hang, { map: leafMap(T, 'blossom'), palette: ['#ffb7c9', '#ffc9d6', '#ffa3bb', '#ffe3ea', '#ff9cb5'], seed: 5, emissive: '#7a3a4a', per: 11, size: 0.27, drop: 0.5 }); // kept up by the roof edge, clear of the signs
    const xs = xsFor(1.55, 19, 1.25, rnd);
    lanternRow(T, hang, { z: LANTERNS_Z, y: -0.06, xs, colors: [mulColor(T, '#ff8fb0', 1.05), mulColor(T, '#ffd6e2', 1.0)], rnd, scale: 0.8 });
    litterPiles(T, floor, { map: leafMap(T, 'petal'), palette: ['#ffc2d0', '#ffd6df', '#ffaec4', '#fff0f3'], seed: 6, floorY: 0, size: 0.05 });
    out.spring = { hang, floor };
  }
  // summer: red and white chochin, wind chimes
  {
    const hang = mk(ROOF), floor = mk(floorY);
    const xs = xsFor(1.5, 19, 0.95, rnd);
    lanternRow(T, hang, { z: LANTERNS_Z, y: -0.06, xs, colors: [mulColor(T, '#ff3016', 1.25), mulColor(T, '#ffe2b0', 1.05), mulColor(T, '#ff3016', 1.25)], rnd });
    const fx = [[2.7, 1.98, 0.22], [-2.9, 1.98, 0.3], [5.2, 1.98, 0.2], [-5.6, 1.98, 0.26], [8.2, 1.98, 0.3], [-8.7, 1.98, 0.22], [11.8, 1.98, 0.26], [-12.2, 1.98, 0.2], [15.4, 1.98, 0.3], [-16, 1.98, 0.24]];
    const sway = furinSet(T, hang, fx, rnd);
    out.summer = { hang, floor, sway };
  }
  // autumn: momiji branches and amber lanterns, leaves in the corners
  {
    const hang = mk(ROOF), floor = mk(floorY);
    garland(T, hang, { map: leafMap(T, 'maple'), palette: ['#d6361c', '#ee7a1c', '#f2b52a', '#b82a18', '#e8581a'], seed: 8, emissive: '#6a2a0a', per: 9, size: 0.25, drop: 0.45 });
    const xs = xsFor(1.55, 19, 1.25, rnd);
    lanternRow(T, hang, { z: LANTERNS_Z, y: -0.06, xs, colors: [mulColor(T, '#ff8a22', 1.2), mulColor(T, '#ffb458', 1.1)], rnd, scale: 0.85 });
    litterPiles(T, floor, { map: leafMap(T, 'mapleOne'), palette: ['#d6361c', '#ee7a1c', '#f2b52a', '#a8281a', '#c85a14'], seed: 9, floorY: 0, size: 0.085, n: 44 });
    out.autumn = { hang, floor };
  }
  // winter: icicles, snow in the corners, warm lanterns
  {
    const hang = mk(ROOF), floor = mk(floorY);
    icicles(T, hang, rnd);
    const xs = xsFor(1.55, 19, 1.5, rnd);
    lanternRow(T, hang, { z: LANTERNS_Z, y: -0.06, xs, colors: [mulColor(T, '#ff9a30', 1.3), mulColor(T, '#ffc070', 1.15)], rnd, scale: 0.9 });
    snowMounds(T, floor, rnd, 0);
    out.winter = { hang, floor };
  }
  return out;
}
