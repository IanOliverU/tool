// The railways of 夕凪坂駅.
//   viaduct()      - the upper 朝霧電鉄 line, high behind the station end of the lane (+X).
//   lowerStation() - the platform below the open side of the lane, and the line at the lane's own level: it runs
//                    along X behind that platform, turns left (-Z) in behind the station entrance and ends there,
//                    at the platform the ticket gates lead on to.
//   createTrains() - the two trains (lane level and high line) and their timetable; city.js calls update() every frame.
// The low line behind the platform below the railing carries no train.
// Every line ends in buffers and its train reverses, so nothing ever has to jump.
import { T, JP, MONO, tex, fit, mat, glow, mesh, group, random } from './kit.js';
import { CAR, makeTrain } from './trainset.js';
import { buildPlatform } from './platform-kit.js';
import { deckEdge, railingRun } from './trackside-kit.js';

const GROUND = -5;
const PI = Math.PI;

/** The line below: height of its ballast bed, the z of its one track, and where the train's origin stops. */
export const LOWER = { y: -2.8, z: 8.95, end: 20.8 };

/** The two trains of the street, and the cars in each; 0 takes that train away. (The station's gates are laid out for two.) */
export const TRAIN_CARS = { upper: 2, floor: 2 };

const FLOOR_H = 0.8;                      // car floor above the rail heads (trainset.js)
const DOORS = [-1.75, 1.75];              // door centres along a car
const STEP = CAR.length + CAR.gap;

/** The line at lane level: height of its rail heads (so the car floor is flush with the lane) and the z of its straight. */
export const FLOOR = { rail: -FLOOR_H, z: 14.5 };
// straight along +X to TURN, a quarter turn to the left, then -Z to the buffers behind the station.
// d is the distance along it, and equals x on the straight.
const RADIUS = 7.5, SWEPT = (RADIUS * Math.PI) / 2, TURN = 28.1 - RADIUS;
const END = TURN + SWEPT + 18.3;                        // buffers at z = -11.3
const STOP = TURN + SWEPT + 7.0 + STEP / 2;             // middle of the pair: the rear car is centred at z = 0
/** The station's platform at lane level, in world terms. */
const PLATFORM = { x0: 23.7, x1: 26.97, z0: -10.5, z1: 3.2 };
function track(d) {
  if (d <= TURN) return { x: d, z: FLOOR.z, tx: 1, tz: 0, nx: 0, nz: -1 };
  const a = Math.min(Math.PI / 2, (d - TURN) / RADIUS), c = Math.cos(a), k = Math.sin(a);
  const over = Math.max(0, d - TURN - SWEPT);
  return { x: TURN + RADIUS * k, z: FLOOR.z - RADIUS + RADIUS * c - over, tx: c, tz: -k, nx: -k, nz: -c };
}

/* ================= the path of the upper line ================= */

// straight along +Z at x = 31.4, then a quarter turn toward +X, away from the view of the mountain
const CX = 31.4, BEND = 20, R = 12, ARC = (R * PI) / 2;
const S0 = -8.6, S1 = BEND + ARC + 82;

/** Centre of the deck at distance s along the line, with its tangent (t) and its far side (n, "+u"). */
function frame(s) {
  if (s <= BEND) return { x: CX, z: s, tx: 0, tz: 1, nx: 1, nz: 0 };
  const a = Math.min(PI / 2, (s - BEND) / R), c = Math.cos(a), k = Math.sin(a);
  const over = Math.max(0, s - BEND - ARC);
  return { x: CX + R - R * c + over, z: BEND + R * k, tx: k, tz: c, nx: c, nz: -k };
}
const point = (s, u, y) => { const f = frame(s); return [f.x + f.nx * u, y, f.z + f.nz * u]; };

const SAMPLES = [];
for (let s = S0; s <= S1; s += 1) SAMPLES.push({ ...frame(s), r: 3.5 });
for (let d = TURN - 2; d <= END + 0.5; d += 0.5) SAMPLES.push({ ...track(d), r: 1.5 });
/** Whether a footprint on the ground (x0..x1, z0..z1) is in the way of any line or platform here. */
export function underViaduct(x0, x1, z0, z1) {
  if (z0 < 15.8 && z1 > 7.4 && (x1 > 50 || x0 < -50)) return true; // keeps the far ends of the low lines clear
  if (x0 < PLATFORM.x1 && x1 > PLATFORM.x0 && z0 < PLATFORM.z1 && z1 > PLATFORM.z0) return true;
  return SAMPLES.some((f) => Math.hypot(Math.max(x0 - f.x, 0, f.x - x1), Math.max(z0 - f.z, 0, f.z - z1)) < f.r);
}

/* ================= shared materials and helpers ================= */

function speckled(base, seed, n, size, light = 0.2) {
  const r = random(seed);
  return tex(256, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < n; i++) {
      g.fillStyle = r() < 0.5 ? `rgba(255,245,228,${r() * light})` : `rgba(30,22,20,${r() * light * 1.6})`;
      g.fillRect(r() * 256, r() * 256, 1 + r() * size, 1 + r() * size);
    }
  }, { repeat: [1, 1] });
}

let shared = null;
function materials() {
  return shared ||= {
    concrete: mat(0xffffff, { map: speckled('#aaa195', 11, 2400, 3), roughness: 0.92 }),
    paving: mat(0xffffff, { map: speckled('#8d8880', 12, 2000, 2), roughness: 0.9 }),
    ballast: mat(0xffffff, { map: speckled('#77695f', 13, 5200, 5, 0.45), roughness: 1 }),
    girder: mat('#4d6b69', { roughness: 0.55, metalness: 0.35 }),
    girderDark: mat('#35494a', { roughness: 0.6, metalness: 0.35 }),
    sleeper: mat('#4e3d34', { roughness: 0.9 }),
    rail: mat('#7d6458', { roughness: 0.3, metalness: 0.85 }),
    head: mat('#e3d3c0', { roughness: 0.18, metalness: 0.95 }),
    steel: mat('#8c9296', { roughness: 0.4, metalness: 0.7 }),
    dark: mat('#2b2a30', { roughness: 0.7, metalness: 0.25 }),
    green: mat('#2a6b55', { roughness: 0.55, metalness: 0.2 }),
    cream: mat('#d9d0b8', { roughness: 0.65 }),
    roof: mat('#56606a', { roughness: 0.5, metalness: 0.35 }),
    white: mat('#ece8dc', { roughness: 0.6 }),
    yellow: mat('#e4b129', { roughness: 0.7 }),
    wood: mat('#7a573a', { roughness: 0.85 }),
    red: mat('#b23b30', { roughness: 0.5 }),
    wire: mat('#1d1a20', { roughness: 0.5, metalness: 0.4 }),
    lamp: glow('#ffe0a8', 2.6),
    window: glow('#ffd48c', 1.35),
    head_: glow('#f4f8ff', 3),
    tail: glow('#ff4030', 3.5),
  };
}

const still = (m) => { m.castShadow = false; return m; };
const boxes = new Map();
function box(p, w, h, d, m, x, y, z) {
  const key = `${w},${h},${d}`;
  let g = boxes.get(key);
  if (!g) boxes.set(key, (g = new T.BoxGeometry(w, h, d)));
  return still(mesh(p, g, m, x, y, z));
}
/** A box whose texture keeps its real size (one repeat per 2 m). */
function slab(p, w, h, d, m, x, y, z) {
  const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = f * 4; k < f * 4 + 4; k++) uv.setXY(k, (uv.getX(k) * size[f][0]) / 2, (uv.getY(k) * size[f][1]) / 2);
  return still(mesh(p, g, m, x, y, z));
}
function rod(p, a, b, r, m, seg = 4) {
  const va = new T.Vector3(...a), d = new T.Vector3(...b).sub(va), len = d.length();
  const o = still(mesh(p, new T.CylinderGeometry(r, r, len, seg), m));
  o.position.copy(va).addScaledVector(d, 0.5);
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
  return o;
}

/* ---------- signs, on one atlas ---------- */
const CELL = { lower: [0, 0, 640, 240], girder: [0, 240, 1024, 160], upper: [640, 0, 384, 240], exit: [0, 400, 256, 112], dest: [256, 400, 384, 80], ad: [640, 400, 384, 112] };
let signMat = null;
function signs() {
  return signMat ||= glow('#ffffff', 1.12, { map: tex(1024, 512, (g) => {
    const at = (name, draw) => {
      const [x, y, w, h] = CELL[name];
      g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
      g.textAlign = 'center'; g.textBaseline = 'middle'; draw(w, h); g.restore();
    };
    const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const text = (c, t, x, y, max, size, font = JP, weight = 800) => { g.fillStyle = c; fit(g, t, x, y, max, size, font, weight); };
    at('lower', (w, h) => {
      fill('#f7f4ea', 0, 0, w, h); fill('#e07a3c', 0, 168, w, 16); fill('#2f6e72', 0, 184, w, 8);
      text('#15191c', '夕凪坂', w / 2, 68, w - 40, 112);
      text('#44484c', 'ゆうなぎざか　YUNAGIZAKA', w / 2, 144, w - 40, 36);
      text('#1f3b4a', '← 白波港', 130, 216, 230, 38);
      text('#1f3b4a', '琴ノ浜 →', w - 130, 216, 230, 38);
    });
    at('girder', (w, h) => {
      fill('#f7f4ea', 0, 0, w, h); fill('#2f6e72', 0, h - 22, w, 22); fill('#e07a3c', 0, h - 34, w, 12);
      text('#15191c', '朝霧電鉄　夕凪坂駅', w / 2, 66, w - 60, 100);
    });
    at('upper', (w, h) => {
      fill('#f7f4ea', 0, 0, w, h); fill('#e07a3c', 0, 166, w, 18);
      text('#15191c', '夕凪坂', w / 2, 66, w - 30, 100);
      text('#44484c', 'YUNAGIZAKA', w / 2, 136, w - 30, 40, MONO);
      text('#1f3b4a', '1番線　朝霧台方面', w / 2, 212, w - 24, 36);
    });
    at('exit', (w, h) => { fill('#f2c230', 0, 0, w, h); text('#17140f', '出口 ↓', w / 2, h / 2, w - 20, 60); });
    at('dest', (w, h) => { fill('#0b0e10', 0, 0, w, h); text('#ff8a5a', '急行', 72, h / 2, 110, 50); text('#ffd27a', '朝霧台', 250, h / 2, 220, 54); });
    at('ad', (w, h) => { fill('#22406b', 0, 0, w, h); text('#ffe2a8', 'ほしぞら温泉', w / 2, 40, w - 30, 52); text('#dfe8ff', '駅からバスで十二分', w / 2, 88, w - 30, 28); });
  }) });
}
/** A printed face; `turn` is its heading (0 faces +Z). */
function print(p, name, w, h, x, y, z, turn) {
  const [cx, cy, cw, ch] = CELL[name];
  const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + 1 + uv.getX(i) * (cw - 2)) / 1024, 1 - (cy + 1 + (1 - uv.getY(i)) * (ch - 2)) / 512);
  const o = still(mesh(p, g, signs(), x, y, z));
  o.rotation.y = turn;
  return o;
}

function bench(p, M, x, y, z, turn) {
  const g = group(p, x, y, z, turn); // sitter faces local -z
  // four linked seats on a beam, with slatted backs and arm rests
  box(g, 1.7, 0.06, 0.08, M.dark, 0, 0.36, 0.02);
  for (const s of [-0.62, 0.62]) { box(g, 0.06, 0.36, 0.08, M.dark, s, 0.18, 0.02); box(g, 0.1, 0.03, 0.42, M.dark, s, 0.015, 0.02); }
  for (let k = 0; k < 4; k++) {
    const x2 = -0.63 + k * 0.42;
    for (const dz of [-0.13, 0, 0.13]) box(g, 0.37, 0.035, 0.11, M.wood, x2, 0.45, dz);
    for (const dy of [0.64, 0.78]) box(g, 0.37, 0.11, 0.03, M.wood, x2, dy, 0.22 + (dy - 0.64) * 0.2);
    box(g, 0.035, 0.42, 0.03, M.dark, x2, 0.62, 0.23);
  }
  for (let k = 0; k <= 4; k++) box(g, 0.035, 0.035, 0.36, M.steel, -0.84 + k * 0.42, 0.62, 0.02);
}

/* ================= the upper line ================= */

/** Extrudes a convex cross-section [[u, y], ...] along a line from s0 to s1. */
const UPPER = { at: frame, from: BEND, to: BEND + ARC };
const BELOW = { at: track, from: TURN, to: TURN + SWEPT };
function sweep(p, profile, m, s0, s1, path = UPPER) {
  const { at, from, to } = path;
  const point = (s, u, y) => { const f = at(s); return [f.x + f.nx * u, y, f.z + f.nz * u]; };
  const stations = [s0];
  for (let k = 0; k <= 16; k++) {
    const s = from + ((to - from) * k) / 16;
    if (s > s0 + 0.01 && s < s1 - 0.01) stations.push(s);
  }
  stations.push(s1);
  const P = [], U = [];
  const cu = profile.reduce((a, q) => a + q[0], 0) / profile.length, cy = profile.reduce((a, q) => a + q[1], 0) / profile.length;
  const e1 = new T.Vector3(), e2 = new T.Vector3();
  const tri = (a, b, c, out, ua, ub, uc) => {
    e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    const flip = e1.cross(e2).dot(out) < 0;
    P.push(...a, ...(flip ? c : b), ...(flip ? b : c));
    U.push(...ua, ...(flip ? uc : ub), ...(flip ? ub : uc));
  };
  const out = new T.Vector3();
  for (let i = 0; i + 1 < stations.length; i++) {
    const a = stations[i], b = stations[i + 1], f = at((a + b) / 2);
    let v = 0;
    profile.forEach((q, k) => {
      const r = profile[(k + 1) % profile.length], len = Math.hypot(r[0] - q[0], r[1] - q[1]) / 2;
      // outward normal of this edge, chosen on the side away from the section's middle
      let du = r[1] - q[1], dy = q[0] - r[0];
      if (du * ((q[0] + r[0]) / 2 - cu) + dy * ((q[1] + r[1]) / 2 - cy) < 0) { du = -du; dy = -dy; }
      out.set(f.nx * du, dy, f.nz * du);
      const A = point(a, ...q), B = point(b, ...q), C = point(b, ...r), D = point(a, ...r);
      tri(A, B, C, out, [a / 2, v], [b / 2, v], [b / 2, v + len]);
      tri(A, C, D, out, [a / 2, v], [b / 2, v + len], [a / 2, v + len]);
      v += len;
    });
  }
  for (const [s, dir] of [[s0, -1], [s1, 1]]) {
    const f = at(s);
    out.set(f.tx * dir, 0, f.tz * dir);
    for (let k = 1; k + 1 < profile.length; k++) {
      const [a, b, c] = [profile[0], profile[k], profile[k + 1]];
      tri(point(s, ...a), point(s, ...b), point(s, ...c), out, [a[0] / 2, a[1] / 2], [b[0] / 2, b[1] / 2], [c[0] / 2, c[1] / 2]);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
  g.computeVertexNormals();
  return still(mesh(p, g, m));
}
const rect = (p, u0, u1, y0, y1, m, s0, s1, path) => sweep(p, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], m, s0, s1, path);

/* ---------- steelwork ---------- */

/** A lattice mast: four angle irons, zig-zag lacing on each face, a base plate. */
function lattice(p, M, x, y0, y1, z, w = 0.24) {
  const h = w / 2, H = y1 - y0;
  for (const a of [-h, h]) for (const b of [-h, h]) box(p, 0.035, H, 0.035, M.steel, x + a, y0 + H / 2, z + b);
  const n = Math.max(2, Math.round(H / (w * 1.9))), dy = H / n;
  for (let i = 0; i < n; i++) {
    const a = y0 + i * dy, b = a + dy, k = i % 2 ? h : -h;
    for (const f of [-h, h]) {
      rod(p, [x - k, a, z + f], [x + k, b, z + f], 0.011, M.steel, 3);
      rod(p, [x + f, a, z + k], [x + f, b, z - k], 0.011, M.steel, 3);
    }
  }
  box(p, w + 0.1, 0.05, w + 0.1, M.dark, x, y1, z);
  box(p, w + 0.16, 0.1, w + 0.16, M.dark, x, y0 + 0.05, z);
}
/** A string of three insulator discs along the axis from a to b. */
function insulator(p, M, a, b) {
  const va = new T.Vector3(...a), d = new T.Vector3(...b).sub(va);
  for (const t of [0.2, 0.5, 0.8]) {
    const c = va.clone().addScaledVector(d, t), e = va.clone().addScaledVector(d, t + 0.14);
    rod(p, c.toArray(), e.toArray(), 0.075, M.white, 8);
  }
  rod(p, a, b, 0.022, M.dark, 4);
}

/** Something set on the line: a group at (s, u) whose local +z runs along it and +x to the far side. */
function on(p, s, u = 0) {
  const f = frame(s);
  return group(p, f.x + f.nx * u, 0, f.z + f.nz * u, Math.atan2(f.tx, f.tz));
}

const TRACK = -1.5;                // the track's place across the deck
const RAIL = 5.52;                 // top of the rails
const PLAT = RAIL + 0.8;           // platform, level with a car's floor
const EAVE = 9.25;                 // underside of the canopy
const PIERS = [-5.5, 6.5, 20.8, 31, 41.5, 52, 66, 80, 94, 108];

function structure(p, M) {
  // two plate girders with flanges and stiffeners, and the deck they carry
  for (const u of [-2.45, 2.45]) {
    rect(p, u - 0.07, u + 0.07, 4.28, 4.9, M.girder, S0, S1);
    rect(p, u - 0.2, u + 0.2, 4.18, 4.28, M.girderDark, S0, S1);
    rect(p, u - 0.2, u + 0.2, 4.9, 4.98, M.girderDark, S0, S1);
  }
  for (let s = S0 + 0.3; s < S1; s += 1.45) {
    const g = on(p, s);
    for (const u of [-2.58, 2.58]) box(g, 0.12, 0.62, 0.07, M.girder, u, 4.59, 0);
    box(g, 4.76, 0.1, 0.12, M.girderDark, 0, 4.38, 0); // cross beams, seen from below
  }
  rect(p, -2.7, 2.95, 4.98, 5.14, M.concrete, S0, S1);
  // parapet with its coping on the lane side, the cantilever brackets under it, and a cable trough
  rect(p, -2.7, -2.6, 5.14, 5.62, M.concrete, S0, S1);
  rect(p, -2.75, -2.55, 5.62, 5.69, M.cream, S0, S1);
  rect(p, -2.5, -2.2, 5.14, 5.24, M.dark, S0, S1);
  for (let s = S0 + 1; s < S1; s += 2.9) {
    const g = on(p, s);
    for (const u of [-2.7, 2.93]) rod(g, [u * 0.93, 4.45, 0], [u, 5.0, 0], 0.045, M.girderDark);
    box(g, 0.02, 0.4, 0.05, M.girderDark, -2.71, 5.36, 0);
  }
  // ballast with its sloped shoulders, sleepers, rails
  sweep(p, [[TRACK - 1.18, 5.14], [TRACK + 1.18, 5.14], [TRACK + 0.98, 5.3], [TRACK - 0.98, 5.3]], M.ballast, S0, S1);
  const n = Math.floor((S1 - S0 - 0.3) / 0.62);
  const sleepers = new T.InstancedMesh(new T.BoxGeometry(2.3, 0.09, 0.22), M.sleeper, n);
  const d = new T.Object3D();
  for (let i = 0; i < n; i++) {
    const s = S0 + 0.3 + i * 0.62, f = frame(s);
    d.position.set(...point(s, TRACK, 5.33));
    d.rotation.y = Math.atan2(f.tx, f.tz);
    d.updateMatrix();
    sleepers.setMatrixAt(i, d.matrix);
  }
  sleepers.computeBoundingSphere();
  sleepers.castShadow = false;
  p.add(sleepers);
  for (const k of [-0.53, 0.53]) {
    rect(p, TRACK + k - 0.05, TRACK + k + 0.05, 5.37, 5.495, M.rail, S0, S1);
    rect(p, TRACK + k - 0.055, TRACK + k + 0.055, 5.495, RAIL, M.head, S0, S1);
  }
  // buffer stop where the line begins, behind the hillside
  {
    const g = on(p, S0 + 0.25, TRACK);
    for (const x of [-0.53, 0.53]) { box(g, 0.14, 0.65, 0.14, M.red, x, 5.7, 0); rod(g, [x, 5.4, 0.8], [x, 5.95, 0], 0.05, M.red); }
    box(g, 1.5, 0.22, 0.16, M.white, 0, 5.95, 0.02);
    box(g, 0.14, 0.14, 0.05, M.tail, 0, 5.95, 0.11);
  }
  // piers: two columns and a cap beam, on footings
  for (const s of PIERS) {
    const g = on(p, s);
    for (const u of [-1.8, 1.8]) {
      slab(g, 0.7, 3.66 - GROUND, 0.7, M.concrete, u, (3.66 + GROUND) / 2, 0);
      slab(g, 1.0, 0.4, 1.0, M.concrete, u, GROUND + 0.2, 0);
      box(g, 0.45, 0.06, 0.45, M.dark, u * 1.36, 4.15, 0); // bearing under the girder
    }
    slab(g, 5.6, 0.52, 0.86, M.concrete, 0, 3.86, 0);
    box(g, 0.1, 0.22, 0.24, M.lamp, -2.21, 2.9, 0);
    box(g, 0.14, 0.08, 0.3, M.dark, -2.21, 3.05, 0);
  }
  // the station's name on the girder, facing the lane
  {
    const g = on(p, 5.0, -2.66);
    box(g, 0.06, 0.66, 3.9, M.dark, 0, 4.62, 0);
    print(g, 'girder', 3.8, 0.594, -0.04, 4.62, 0, -PI / 2);
  }
}

function platform(p, M) {
  const A = 0.5, B = 27.5;
  rect(p, -0.03, 2.9, 5.14, PLAT - 0.08, M.concrete, A, B);
  rect(p, -0.1, 2.9, PLAT - 0.08, PLAT, M.paving, A, B);
  rect(p, -0.1, 0.0, PLAT, PLAT + 0.012, M.white, A, B);
  rect(p, 0.14, 0.4, PLAT, PLAT + 0.014, M.yellow, A, B);
  // back fence
  for (let s = A + 0.1; s < B; s += 1.4) box(on(p, s, 2.82), 0.07, 1.15, 0.07, M.steel, 0, PLAT + 0.57, 0);
  for (const y of [0.15, 0.55, 1.1]) rect(p, 2.79, 2.85, PLAT + y, PLAT + y + 0.05, M.steel, A, B);
  for (let s = A + 0.45; s < B; s += 0.35) box(on(p, s, 2.82), 0.02, 0.95, 0.02, M.steel, 0, PLAT + 0.63, 0);
  // canopy: posts, roof, fascia, tube lamps
  for (let s = 2.2; s < 26; s += 4.6) {
    const g = on(p, s, 1.9);
    box(g, 0.14, EAVE - PLAT, 0.14, M.green, 0, (EAVE + PLAT) / 2, 0);
    box(g, 2.9, 0.12, 0.12, M.green, -0.55, EAVE - 0.06, 0);
    rod(g, [0, EAVE - 0.7, 0], [-0.8, EAVE - 0.1, 0], 0.035, M.green);
    // the truss under the roof, the post's base and its hazard sleeve
    box(g, 2.6, 0.06, 0.06, M.green, -0.55, EAVE - 0.42, 0);
    for (let k = 0; k < 6; k++) rod(g, [-1.85 + k * 0.43, EAVE - (k % 2 ? 0.1 : 0.42), 0], [-1.42 + k * 0.43, EAVE - (k % 2 ? 0.42 : 0.1), 0], 0.02, M.green);
    box(g, 0.24, 0.06, 0.24, M.dark, 0, PLAT + 0.03, 0);
    for (let k = 0; k < 4; k++) box(g, 0.165, 0.11, 0.165, k % 2 ? M.dark : M.yellow, 0, PLAT + 0.12 + k * 0.11, 0);
  }
  sweep(p, [[-0.2, EAVE], [3.05, EAVE + 0.14], [3.05, EAVE + 0.26], [-0.2, EAVE + 0.12]], M.roof, 1.2, 26.4);
  rect(p, -0.26, -0.2, EAVE - 0.14, EAVE + 0.14, M.cream, 1.2, 26.4);
  for (const u of [0.5, 1.4, 2.6]) rect(p, u - 0.04, u + 0.04, EAVE - 0.07, EAVE + 0.02, M.green, 1.2, 26.4);
  rect(p, 3.0, 3.14, EAVE + 0.08, EAVE + 0.22, M.dark, 1.2, 26.4);
  for (let s = 2.6; s < 26; s += 2.3) {
    const g = on(p, s, 0.45);
    box(g, 0.2, 0.05, 1.2, M.dark, 0, EAVE - 0.02, 0);
    box(g, 0.12, 0.05, 1.1, M.lamp, 0, EAVE - 0.065, 0);
  }
  // name boards under the eave, benches, a clock
  for (const s of [4.6, 13.8, 23]) {
    const g = on(p, s, 0.7);
    box(g, 0.07, 0.86, 1.34, M.dark, 0, 8.45, 0);
    print(g, 'upper', 1.28, 0.8, -0.04, 8.45, 0, -PI / 2);
    for (const z of [-0.5, 0.5]) box(g, 0.03, EAVE - 8.88, 0.03, M.steel, 0, (EAVE + 8.88) / 2, z);
  }
  for (const s of [6.6, 11.2, 18.5]) bench(p, M, ...point(s, 2.35, PLAT), Math.atan2(frame(s).tx, frame(s).tz) + PI / 2);
  // where the stairs come up
  {
    const g = on(p, 1.9, 1.9);
    box(g, 1.5, 0.1, 2.3, M.green, 0, PLAT + 2.2, 0);
    for (const x of [-0.7, 0.7]) for (const z of [-1.08, 1.08]) box(g, 0.08, 2.15, 0.08, M.green, x, PLAT + 1.08, z);
    for (const x of [-0.7, 0.7]) box(g, 0.05, 1.0, 2.1, M.cream, x, PLAT + 0.5, 0);
    box(g, 1.35, 1.0, 0.05, M.cream, 0, PLAT + 0.5, -1.08);
    box(g, 1.2, 0.02, 1.9, M.dark, 0, PLAT + 0.012, 0);
    box(g, 0.05, 0.4, 0.86, M.dark, -0.74, PLAT + 1.85, 0);
    print(g, 'exit', 0.8, 0.35, -0.772, PLAT + 1.85, 0, -PI / 2);
  }
}

/** Masts on the far side of the deck, reaching over the canopy to the wire above the track. */
function catenary(p, M) {
  const at = [-3.5, 6.5, 19.5, 31, 41.5, 52, 66, 80, 94, 108];
  for (const s of at) {
    const g = on(p, s);
    lattice(g, M, 3.14, 4.6, 11.05, 0, 0.26);
    box(g, 0.36, 0.3, 0.3, M.girderDark, 2.98, 4.75, 0);
    box(g, 4.8, 0.09, 0.09, M.steel, 0.82, 10.6, 0);
    rod(g, [3.14, 11.0, 0], [0.6, 10.62, 0], 0.025, M.steel);
    rod(g, [3.02, 9.9, 0], [0.7, 10.58, 0], 0.02, M.steel);
    insulator(g, M, [2.96, 10.6, 0], [2.6, 10.6, 0]);
    insulator(g, M, [TRACK, 10.55, 0], [TRACK, 10.22, 0]);
    rod(g, [TRACK, 10.22, 0], [TRACK, 8.52, 0], 0.02, M.steel);
  }
  const ends = [S0 + 0.3, ...at, S1 - 0.2];
  for (let i = 0; i + 1 < ends.length; i++) {
    const a = ends[i], b = ends[i + 1], steps = Math.max(2, Math.ceil((b - a) / 3));
    for (let k = 0; k < steps; k++) {
      const s = a + ((b - a) * k) / steps, t = a + ((b - a) * (k + 1)) / steps;
      const sag = (q) => 10.55 - 2.4 * (q - a) / (b - a) * (1 - (q - a) / (b - a));
      rod(p, point(s, TRACK, 8.52), point(t, TRACK, 8.52), 0.012, M.wire, 3);
      rod(p, point(s, TRACK, sag(s)), point(t, TRACK, sag(t)), 0.01, M.wire, 3);
      if (k) rod(p, point(s, TRACK, 8.52), point(s, TRACK, sag(s)), 0.006, M.wire, 3);
    }
  }
}

/** The stairs up to the high line: an enclosed passage off the station's roof to the room under the girders. */
function connection(p, M) {
  slab(p, 6.8, 0.7, 1.0, M.cream, 25.9, 3.76, 3.9);
  box(p, 6.9, 0.07, 1.14, M.roof, 25.9, 4.14, 3.9);
  for (const z of [3.395, 4.405]) for (let x = 23; x < 29; x += 0.8) box(p, 0.5, 0.34, 0.012, M.window, x, 3.78, z);
  // the room under the line, on its own two posts, with the ticket hall's lit windows
  slab(p, 4.7, 0.16, 5.2, M.concrete, 31.55, 2.12, 2.8);
  box(p, 4.5, 1.82, 4.9, M.cream, 31.55, 3.11, 2.8);
  box(p, 4.6, 0.16, 5.0, M.green, 31.55, 3.95, 2.8);
  for (let z = 0.9; z < 4.9; z += 0.95) {
    box(p, 0.04, 0.86, 0.74, M.window, 29.28, 3.22, z);
    box(p, 0.05, 0.86, 0.04, M.dark, 29.27, 3.22, z);
  }
  for (let x = 30; x < 33.5; x += 0.95) box(p, 0.74, 0.86, 0.04, M.window, x, 3.22, 5.27);
  for (const x of [29.5, 33.4]) slab(p, 0.34, 2.04 - GROUND, 0.34, M.concrete, x, (2.04 + GROUND) / 2, 5.0);
}

export function viaduct(parent) {
  const M = materials();
  const p = group(parent);
  p.name = 'viaduct';
  structure(p, M);
  platform(p, M);
  catenary(p, M);
  connection(p, M);
  upperSet = makeTrain({ cars: TRAIN_CARS.upper });
  for (const g of upperSet.cars) p.add(moving(g));
  return p;
}

/* ================= the station of the line below ================= */

export function lowerStation(parent) {
  const M = materials();
  const p = group(parent);
  p.name = 'lower-station';
  const Y = LOWER.y, TOP = Y + 0.85, ROOF = TOP + 2.55; // low enough for the far line's train to read above it from the lane
  // the low viaduct under the track and platform, end to end of the town
  for (let x = -140; x < 140; x += 20) {
    slab(p, 20, 0.5, 5.7, M.concrete, x + 10, Y - 0.23, 10.35);
  }
  deckEdge(p, { x0: -140, x1: 140, y: Y, z: 7.5, side: -1 });
  for (let x = -108; x <= 108; x += 8) {
    for (const z of [8.1, 12.65]) slab(p, 0.6, Y - 0.48 - GROUND, 0.6, M.concrete, x + 3, (Y - 0.48 + GROUND) / 2, z);
    slab(p, 0.7, 0.24, 5.3, M.concrete, x + 3, Y - 0.58, 10.37);
  }
  // platform, on the far side of the track so the train stops in front of it
  slab(p, 60, 0.74, 2.62, M.concrete, 0, Y + 0.4, 11.64);
  slab(p, 60, 0.09, 2.72, M.paving, 0, TOP - 0.045, 11.6);
  box(p, 60, 0.02, 0.12, M.white, 0, TOP + 0.01, 10.31);
  box(p, 60, 0.02, 0.26, M.yellow, 0, TOP + 0.01, 10.62);
  // back fence (left open where the upper-level line passes over) and end fences
  for (const [x0, x1] of [[-29.9, 23.4], [27, 30]]) railingRun(p, { x0, x1, y: TOP, z: 12.88 });
  for (const x of [-29.95, 29.95]) {
    for (const z of [10.45, 11.25, 12.05]) box(p, 0.07, 1.12, 0.07, M.green, x, TOP + 0.56, z);
    for (const y of [0.55, 1.08]) box(p, 0.05, 0.06, 2.42, M.green, x, TOP + y, 11.66);
  }
  // canopy: I-section columns, trussed brackets, purlins, a ribbed roof, gutter, downpipes and a cable tray
  for (let x = -22.5; x <= 22.5; x += 5) {
    box(p, 0.035, ROOF - TOP, 0.14, M.green, x, (ROOF + TOP) / 2, 12.3);
    for (const k of [-0.065, 0.065]) box(p, 0.15, ROOF - TOP, 0.025, M.green, x, (ROOF + TOP) / 2, 12.3 + k);
    box(p, 0.3, 0.05, 0.3, M.dark, x, TOP + 0.025, 12.3);
    for (let k = 0; k < 4; k++) box(p, 0.165, 0.12, 0.17, k % 2 ? M.dark : M.yellow, x, TOP + 0.14 + k * 0.12, 12.3);
    box(p, 0.07, 0.07, 2.35, M.green, x, ROOF - 0.04, 11.65);
    box(p, 0.06, 0.05, 2.1, M.green, x, ROOF - 0.4, 11.6);
    for (let k = 0; k < 6; k++) rod(p, [x, ROOF - (k % 2 ? 0.05 : 0.4), 10.6 + k * 0.34], [x, ROOF - (k % 2 ? 0.4 : 0.05), 10.94 + k * 0.34], 0.018, M.green, 3);
    rod(p, [x, ROOF - 0.95, 12.3], [x, ROOF - 0.4, 11.8], 0.035, M.green);
    box(p, 0.11, 0.34, 0.02, M.white, x, TOP + 1.6, 12.21);
    box(p, 0.07, 0.3, 0.022, M.girder, x, TOP + 1.6, 12.206);
    if ((x + 22.5) % 10 === 0) rod(p, [x + 0.12, TOP, 12.42], [x + 0.12, ROOF + 0.05, 12.42], 0.03, M.dark, 6);
  }
  for (const z of [10.75, 11.55, 12.6]) box(p, 45.8, 0.07, 0.07, M.green, -0.4, ROOF, z);
  box(p, 45.8, 0.03, 0.22, M.steel, -0.4, ROOF - 0.24, 12.05);
  for (const z of [11.99, 12.11]) box(p, 45.8, 0.025, 0.025, M.dark, -0.4, ROOF - 0.21, z);
  const bay = 46 / 6; // it stops short of the bend of the line above
  for (let i = 0; i < 6; i++) {
    const x = -23.5 + (i + 0.5) * bay;
    const g = group(p, x, ROOF + 0.11, 11.67);
    g.rotation.x = -0.03;
    box(g, bay, 0.06, 2.5, M.roof, 0, 0, 0);
    for (let r = -bay / 2 + 0.2; r < bay / 2; r += 0.42) box(g, 0.07, 0.05, 2.5, M.steel, r, 0.05, 0);
    box(p, bay, 0.24, 0.05, M.cream, x, ROOF + 0.03, 10.4);
    box(p, bay, 0.05, 0.06, M.green, x, ROOF - 0.11, 10.4);
    box(p, bay, 0.09, 0.12, M.dark, x, ROOF + 0.02, 12.98);
  }
  for (let x = -22.75; x < 22; x += 2.5) {
    box(p, 1.25, 0.05, 0.18, M.dark, x, ROOF - 0.07, 11.05);
    box(p, 1.15, 0.06, 0.11, M.lamp, x, ROOF - 0.12, 11.05);
  }
  // a station clock
  rod(p, [0, ROOF - 0.05, 11.35], [0, ROOF - 0.42, 11.35], 0.02, M.dark);
  rod(p, [0, ROOF - 0.62, 11.3], [0, ROOF - 0.62, 11.4], 0.23, M.dark, 16);
  rod(p, [0, ROOF - 0.62, 11.29], [0, ROOF - 0.62, 11.3], 0.19, M.white, 16);
  box(p, 0.02, 0.13, 0.01, M.dark, 0, ROOF - 0.56, 11.284);
  box(p, 0.09, 0.02, 0.01, M.dark, 0.035, ROOF - 0.62, 11.284);
  // name boards: hung high at the front, and standing at the back
  for (const x of [-13, -3.4, 3.4, 13]) {
    box(p, 1.62, 0.63, 0.06, M.dark, x, TOP + 2.05, 10.75);
    print(p, 'lower', 1.56, 0.585, x, TOP + 2.05, 10.715, PI);
    for (const k of [-0.6, 0.6]) box(p, 0.03, 0.2, 0.03, M.steel, x + k, TOP + 2.45, 10.75);
  }
  for (const x of [-27, 15]) {
    for (const k of [-0.75, 0.75]) box(p, 0.08, 1.85, 0.08, M.dark, x + k, TOP + 0.92, 11.9);
    box(p, 1.86, 0.74, 0.07, M.dark, x, TOP + 1.5, 11.9);
    print(p, 'lower', 1.78, 0.67, x, TOP + 1.5, 11.858, PI);
  }
  // lamps on the open ends
  for (const x of [-28.6, -25, 29.6]) {
    box(p, 0.08, 2.9, 0.08, M.dark, x, TOP + 1.45, 12.6);
    box(p, 0.06, 0.06, 0.6, M.dark, x, TOP + 2.88, 12.33);
    box(p, 0.22, 0.12, 0.34, M.lamp, x, TOP + 2.8, 12.04);
  }
  for (let x = -20; x <= 20; x += 5) bench(p, M, x, TOP, 12.35, 0);
  // ads on the fence, drink machines, a bin
  for (const x of [-20, -5, 10]) { box(p, 1.9, 0.6, 0.05, M.dark, x, TOP + 0.78, 12.83); print(p, 'ad', 1.82, 0.53, x, TOP + 0.78, 12.8, PI); }
  for (const [x, m] of [[-12.5, M.red], [17.5, M.white]]) {
    box(p, 0.85, 1.6, 0.55, m, x, TOP + 0.8, 12.5);
    box(p, 0.68, 0.75, 0.02, M.window, x, TOP + 1.08, 12.215);
    for (const y of [0.9, 1.22]) box(p, 0.66, 0.03, 0.02, M.dark, x, TOP + y, 12.2);
  }
  box(p, 0.4, 0.75, 0.4, M.steel, 2.5, TOP + 0.375, 12.45);
  // the way out: stairs down through the platform
  box(p, 2.2, 0.02, 1.1, M.dark, 22.5, TOP + 0.012, 11.9);
  for (const z of [11.32, 12.48]) {
    box(p, 2.3, 0.06, 0.05, M.green, 22.5, TOP + 0.95, z);
    for (const k of [-1.1, 0, 1.1]) box(p, 0.06, 0.95, 0.06, M.green, 22.5 + k, TOP + 0.475, z);
  }
  box(p, 0.86, 0.4, 0.05, M.dark, 22.5, TOP + 2.0, 11.3);
  print(p, 'exit', 0.8, 0.35, 22.5, TOP + 2.0, 11.272, PI);
  for (const k of [-0.36, 0.36]) box(p, 0.03, ROOF - TOP - 2.2, 0.03, M.steel, 22.5 + k, (ROOF + TOP + 2.2) / 2, 11.3);
  floorLine(p, M);
  return p;
}

/* ================= the line at lane level, and its end inside the station ================= */

let stationGates = null, upperSet = null;

function floorLine(p, M) {
  const R = FLOOR.rail, START = -160;
  // the deck with its girder edges, ballast, sleepers and rails, all the way round the bend
  rect(p, -1.2, 1.2, R - 0.55, R - 0.25, M.concrete, START, END, BELOW);
  for (const u of [-1.23, 1.23]) {
    rect(p, u - 0.03, u + 0.03, R - 0.52, R - 0.22, M.girder, START, END, BELOW);
    rect(p, u - 0.06, u + 0.06, R - 0.55, R - 0.5, M.girderDark, START, END, BELOW);
    rect(p, u - 0.06, u + 0.06, R - 0.22, R - 0.17, M.cream, START, END, BELOW);
  }
  sweep(p, [[-1.14, R - 0.25], [1.14, R - 0.25], [0.98, R - 0.18], [-0.98, R - 0.18]], M.ballast, START, END, BELOW);
  for (const k of [-0.53, 0.53]) {
    rect(p, k - 0.04, k + 0.04, R - 0.1, R - 0.02, M.rail, START, END, BELOW);
    rect(p, k - 0.042, k + 0.042, R - 0.02, R, M.head, START, END, BELOW);
  }
  {
    const n = Math.floor((END - START - 0.4) / 0.62);
    const sleepers = new T.InstancedMesh(new T.BoxGeometry(1.9, 0.08, 0.2), M.sleeper, n);
    const d = new T.Object3D();
    for (let i = 0; i < n; i++) {
      const f = track(START + 0.2 + i * 0.62);
      d.position.set(f.x, R - 0.14, f.z);
      d.rotation.y = Math.atan2(f.tx, f.tz);
      d.updateMatrix();
      sleepers.setMatrixAt(i, d.matrix);
    }
    sleepers.computeBoundingSphere();
    sleepers.castShadow = false;
    p.add(sleepers);
  }
  // one column under it at a time, none standing in the platform or the low track that it crosses
  const posts = [TURN + 1.8, TURN + SWEPT + 0.5, TURN + SWEPT + 9, END - 1];
  for (let d = TURN - 7; d > -115; d -= 9) posts.push(d);
  for (const d of posts) {
    const f = track(d), g = group(p, f.x, 0, f.z, Math.atan2(f.tx, f.tz));
    slab(g, 0.6, R - 0.85 - GROUND, 0.6, M.concrete, 0, (R - 0.85 + GROUND) / 2, 0);
    slab(g, 2.2, 0.3, 0.8, M.concrete, 0, R - 0.7, 0);
    box(g, 0.9, 0.08, 0.9, M.dark, 0, R - 0.89, 0);
  }
  // buffers
  {
    const f = track(END - 0.2), g = group(p, f.x, 0, f.z, Math.atan2(f.tx, f.tz));
    for (const x of [-0.53, 0.53]) { box(g, 0.14, 0.75, 0.14, M.red, x, R + 0.375, 0); rod(g, [x, R, -0.6], [x, R + 0.6, 0], 0.05, M.red); }
    box(g, 1.5, 0.22, 0.14, M.white, 0, R + 0.65, 0);
    box(g, 0.14, 0.14, 0.05, M.tail, 0, R + 0.65, -0.09);
  }

  // the platform, straight on from the station's floor: its edge faces the track (+x), its length runs along z
  const { x0, x1, z0, z1 } = PLATFORM;
  const mid = (z0 + z1) / 2;
  const holder = group(p, x1, 0, mid, PI / 2);
  holder.name = 'station-platform';
  // gate openings where the doors of the stopped cars come to rest
  const doorsAt = [-0.5, 0.5].flatMap((i) => DOORS.map((q) => mid - (track(STOP + i * STEP).z + q)));
  const built = buildPlatform(holder, { length: z1 - z0, depth: x1 - x0, canopy: true, doorsAt });
  stationGates = built.setGates;
  // the concourse opens onto it: no railing across the doorway (station-end.js leaves z 0.6 .. 3.0)
  openBack(built.group, mid - 3.0, mid - 0.6, -(x1 - x0) + 0.2);
  // a fence across each end of the platform
  for (const z of [z0 + 0.05, z1 - 0.05]) {
    for (let x = x0 + 0.2; x < x1 - 0.1; x += 0.3) box(p, 0.025, 1.05, 0.025, M.steel, x, 0.525, z);
    for (const y of [0.55, 1.07]) box(p, x1 - x0 - 0.2, 0.05, 0.05, M.green, (x0 + x1) / 2, y, z);
  }
  // what holds it up
  for (const z of [z0 + 0.4, -3, z1 - 0.4]) slab(p, 0.4, -0.3 - GROUND, 0.4, M.concrete, (x0 + x1) / 2, (-0.3 + GROUND) / 2, z);
}

/** Cuts away the part of a baked platform's back railing that would bar the doorway (its local x a..b). */
function openBack(root, a, b, back) {
  const clip = (poly, limit, keep) => {
    const res = [];
    poly.forEach((p, i) => {
      const q = poly[(i + 1) % poly.length], dp = (p[0] - limit) * keep, dq = (q[0] - limit) * keep;
      if (dp >= 0) res.push(p);
      if (dp * dq < 0) res.push(p.map((v, k) => v + (q[k] - v) * (dp / (dp - dq))));
    });
    return res;
  };
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    const { position: P, normal: N, uv: U } = g.attributes;
    if (!N || !U) return;
    const out = [];
    let cut = false;
    for (let i = 0; i < P.count; i += 3) {
      const tri = [0, 1, 2].map((k) => [P.getX(i + k), P.getY(i + k), P.getZ(i + k), N.getX(i + k), N.getY(i + k), N.getZ(i + k), U.getX(i + k), U.getY(i + k)]);
      const low = tri.every((v) => v[2] < back && v[1] > -0.001 && v[1] < 1.3);
      if (!low || tri.every((v) => v[0] <= a) || tri.every((v) => v[0] >= b)) { out.push(...tri); continue; }
      cut = true;
      for (const part of [clip(tri, a, -1), clip(tri, b, 1)]) for (let k = 1; k + 1 < part.length; k++) out.push(part[0], part[k], part[k + 1]);
    }
    if (!cut) return;
    const n = new T.BufferGeometry();
    n.setAttribute('position', new T.Float32BufferAttribute(out.flatMap((v) => v.slice(0, 3)), 3));
    n.setAttribute('normal', new T.Float32BufferAttribute(out.flatMap((v) => v.slice(3, 6)), 3));
    n.setAttribute('uv', new T.Float32BufferAttribute(out.flatMap((v) => v.slice(6, 8)), 2));
    o.geometry = n;
  });
}

/* ================= moving things ================= */

/** Everything under it moves, so the street's bake must leave it alone. */
const moving = (o) => (o.traverse((m) => { m.userData.dynamic = true; if (m.isMesh) m.castShadow = m.receiveShadow = false; }), o);

const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** Poses a car (local +x forward) on its two bogies, d along the line. */
function place(g, at, d, rail, offset) {
  const h = CAR.length * 0.34;
  const a = at(d - h), b = at(d + h);
  const ax = a.x + a.nx * offset, az = a.z + a.nz * offset, bx = b.x + b.nx * offset, bz = b.z + b.nz * offset;
  g.position.set((ax + bx) / 2, rail, (az + bz) / 2);
  g.rotation.y = Math.atan2(az - bz, bx - ax);
}

/**
 * Waits at `stop` with its doors open, runs back out to `away`, rests there and comes in again. It only ever
 * drives: nothing jumps. pos is a distance along its line and `pose` puts the train there. `ready(state)`, if
 * given, can hold it at either end.
 */
function shuttle({ pose, stop, away, limit, accel, dwell, rest, wait, doors, direction, ready, arrived, start = 'stopped' }) {
  const s = { pos: start === 'away' ? away : stop, speed: 0, state: start, wait, span: wait, hurry: 1, open: -1 };
  const set = (t) => { if (t !== s.open) doors?.((s.open = t)); };
  pose(s.pos);
  direction?.(-1);
  set(0);
  s.update = (dt) => {
    if (s.state === 'stopped' || s.state === 'away') {
      s.wait -= dt;
      // held at the platform: the doors stay open until it may go
      if (s.state === 'stopped' && ready && s.wait < 2.4 && !ready(s.state)) s.wait = 2.4;
      if (s.state === 'stopped') set(clamp01(Math.min((s.span - s.wait - 0.8) / 1.2, (s.wait - 1.2) / 1.2)));
      if (s.wait <= 0 && (!ready || ready(s.state))) {
        s.state = s.state === 'stopped' ? 'out' : 'in';
        set(0);
        direction?.(s.state === 'in' ? 1 : -1);
      }
      return;
    }
    const goal = s.state === 'out' ? away : stop, left = Math.abs(goal - s.pos);
    s.speed = Math.min(limit(s.pos) * s.hurry, s.speed + accel * s.hurry * dt, Math.sqrt(2 * accel * left) + 0.25);
    const step = Math.min(left, s.speed * dt);
    s.pos += Math.sign(goal - s.pos) * step;
    if (left - step < 0.005) {
      s.pos = goal; s.speed = 0; s.hurry = 1;
      s.wait = s.span = s.state === 'out' ? rest : dwell;
      s.state = s.state === 'out' ? 'away' : 'stopped';
      arrived?.(s.state);
    }
    pose(s.pos);
  };
  /** Cuts a wait short, keeping the doors' closing in step. */
  s.leave = (seconds) => { if (s.wait > seconds) { s.span -= s.wait - seconds; s.wait = seconds; } };
  return s;
}

/**
 * Two trains, taking turns: one comes in, waits at its platform, pulls out again, and only then does the other
 * one come. So they never move together, and nothing is ever left standing behind you. At lane level the train
 * arrives heading +x; on the high line it arrives heading the other way.
 */
export function createTrains(root) {
  const set = makeTrain({ cars: TRAIN_CARS.floor });
  const train = new T.Group();
  train.name = 'floor-train';
  train.add(...set.cars);
  root.add(moving(train));
  // cars[0] has its cab toward the buffers
  const pair = (sets, at, rail, offset) => (pos) => sets.forEach((g, i) => place(g, at, pos + ((sets.length - 1) / 2 - i) * STEP, rail, offset));
  let turn = 'floor';
  const near = shuttle({
    pose: pair(set.cars, track, FLOOR.rail, 0), stop: STOP, away: -148, accel: 1.8, dwell: 18, rest: 4, wait: 9,
    limit: (d) => (d > 8 ? 6.5 : 13), direction: set.setDirection,
    doors: (t) => { set.setDoors(t); stationGates?.(t); },
    ready: (state) => state === 'stopped' || turn === 'floor',
    arrived: (state) => { if (state === 'away') turn = 'upper'; },
  });
  const up = upperSet && shuttle({
    pose: pair(upperSet.cars, frame, RAIL, TRACK), stop: 16.35, away: 112, accel: 1.3, dwell: 14, rest: 4, wait: 2,
    start: 'away', limit: () => 9.5, doors: upperSet.setDoors, direction: upperSet.setDirection,
    ready: (state) => state === 'stopped' || turn === 'upper',
    arrived: (state) => { if (state === 'away') turn = 'floor'; },
  });

  let now = 0, called = false;
  const x = () => track(near.pos).x;
  return {
    update(t) {
      const dt = Math.max(0, Math.min(0.1, t - now));
      now = t;
      near.update(dt);
      up?.update(dt);
      if (called && Math.abs(x()) < 4) called = false;
    },
    express: {
      /** The middle of the train at lane level. */
      get x() { return x(); },
      get speed() { return near.speed; },
      /** True while the called train has yet to pass behind you. */
      get coming() { return called; },
      /** Makes sure a train moves past behind you soon. */
      call() {
        called = true;
        if (near.state === 'stopped') near.leave(2.6);
        else if (near.state !== 'away') near.hurry = 1.5;
        else {
          // the high line finishes its visit first
          if (up?.state === 'away') turn = 'floor';
          up?.leave(0.5);
          if (up) up.hurry = 1.5;
          near.wait = Math.min(near.wait, 0.5);
        }
      },
    },
  };
}
