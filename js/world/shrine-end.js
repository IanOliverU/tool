// The shrine end of the lane (x < -20): the great gate, a stone stairway climbing through two more torii
// between terraced banks, fox guardians and lanterns, and the little hall of 鈴掛宮 at the top with its lamps
// lit. All real geometry. The trees round it are planted by city.js (SHRINE_TREES), so they share the city's
// foliage and follow the seasons. Nothing here adds a light; the warmth is unlit and additive surfaces.
import { T, LAYOUT, random, tex, fit, mat, glow, lightPool, mesh, box, plane, cyl, ball, cable, group } from './kit.js';
import { weather } from './surfaces.js';

const PI = Math.PI;
const X = LAYOUT.x0;
const ZM = (LAYOUT.stallZ + LAYOUT.railZ) / 2;
const GROUND = -5;                       // the town below, as in city.js
const Z_A = -2.4, Z_B = 3.7;             // the two outer faces of the hill the shrine stands on
const BACK = X - 11;
const HALF = 1.0;                        // half the width of the stairs
const RISE = 0.13, TREAD = 0.28, STEPS = 6;
const F1 = X - 1.2;                      // foot of the first flight
const L0 = F1 - STEPS * TREAD;           // the landing runs from here...
const F2 = L0 - 1.04;                    // ...to the foot of the second flight
const TOP = F2 - STEPS * TREAD;          // edge of the upper terrace
const MID = STEPS * RISE, UPPER = 2 * STEPS * RISE;

/** Trees of the shrine grove: [x, y, z, crown radius, leaf cards]. */
export const SHRINE_TREES = [
  [-22.5, 2.5, -1.75, 1.1, 520], [-24.9, 3.1, -2.0, 1.35, 620], [-27.7, 3.7, -2.5, 1.55, 620], [-30.6, 3.8, -0.9, 1.6, 650],
  [-31.3, 3.5, 2.5, 1.9, 750], [-23.6, 1.9, 4.05, 0.85, 320], [-28.0, 2.7, 4.5, 1.15, 450],
  [-33.6, 2.6, -3.2, 2.2, 450], [-33.9, 3.0, 5.0, 2.3, 450], [-34.6, 4.4, 0.8, 2.4, 650],
];

/* ---------- textures ---------- */
/** Fitted stonework, one texture repeat per 2 m. */
function stonework(seed, rows, base, joint, moss) {
  const t = tex(512, 512, (g) => {
    const r = random(seed), h = 512 / rows;
    g.fillStyle = joint; g.fillRect(0, 0, 512, 512);
    for (let j = 0; j < rows; j++) {
      let x = -r() * 90;
      const first = x;
      while (x < 512 + first) {
        const w = h * (1.1 + r() * 1.1), v = base + (r() - 0.5) * 34;
        g.fillStyle = `rgb(${v + 8},${v + 2},${v - 8})`;
        for (const o of [0, 512, -512]) {
          g.beginPath();
          if (g.roundRect) g.roundRect(x + 3 + o, j * h + 3, w - 6, h - 6, 9 + r() * 8); else g.rect(x + 3 + o, j * h + 3, w - 6, h - 6);
          g.fill();
        }
        g.fillStyle = 'rgba(255,245,225,.16)'; g.fillRect(x + 8, j * h + 4, w - 18, 4);
        x += w;
      }
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(30,26,20,.28)' : 'rgba(255,248,230,.2)'; g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); }
    if (moss) for (let i = 0; i < 260; i++) {
      g.fillStyle = `rgba(${60 + r() * 30},${82 + r() * 30},40,${0.15 + r() * 0.3})`;
      g.beginPath(); g.arc(r() * 512, Math.floor(r() * rows) * h + r() * 14, 3 + r() * 11, 0, 7); g.fill();
    }
  }, { repeat: [0.5, 0.5] });
  return t;
}

/* ---------- geometry ---------- */
/** A box whose texture coordinates are in metres, so stonework keeps its size on any face. */
function block(p, w, h, d, m, x, y, z) {
  const g = new T.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) { const [a, b] = size[i >> 2]; uv.setXY(i, uv.getX(i) * a, uv.getY(i) * b); }
  return mesh(p, g, m, x, y, z);
}
/** A block given by its extents. */
const span = (p, x0, x1, y0, y1, z0, z1, m) => block(p, x1 - x0, y1 - y0, z1 - z0, m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

const UP = new T.Vector3(0, 1, 0);
/** A square bar between two points. */
function bar(p, a, b, t, m) {
  const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length();
  const s = mesh(p, new T.BoxGeometry(t, len, t), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  s.quaternion.setFromUnitVectors(UP, d.normalize());
  return s;
}
const taper = (p, rt, rb, h, m, x, y, z, seg = 10) => mesh(p, new T.CylinderGeometry(rt, rb, h, seg), m, x, y, z);

/** A tube along points, whose thickness follows radius(t). */
function sweep(p, points, radius, m, seg = 24, sides = 7) {
  const curve = new T.CatmullRomCurve3(points.map((v) => new T.Vector3(...v)));
  const g = new T.TubeGeometry(curve, seg, 1, sides);
  const a = g.attributes.position, c = new T.Vector3(), v = new T.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    const r = radius(i / seg);
    for (let k = 0; k <= sides; k++) {
      const n = i * (sides + 1) + k;
      v.fromBufferAttribute(a, n).sub(c).multiplyScalar(r).add(c);
      a.setXYZ(n, v.x, v.y, v.z);
    }
  }
  return mesh(p, g, m);
}

/** A clump of small pointed leaves, for shrubs. */
function leafClump(seed, n) {
  const r = random(seed), pos = [], uv = [];
  const a = new T.Vector3(), u = new T.Vector3(), v = new T.Vector3(), dir = new T.Vector3();
  for (let i = 0; i < n; i++) {
    const y = r(), th = r() * PI * 2, s = Math.sqrt(1 - y * y * 0.9);
    dir.set(s * Math.cos(th), y, s * Math.sin(th));
    a.copy(dir).multiplyScalar(0.72 + r() * 0.34);
    u.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(dir).normalize().multiplyScalar(0.23 + r() * 0.11);
    v.crossVectors(dir, u).multiplyScalar(0.55);
    const q = [a.clone().add(u), a.clone().add(v), a.clone().sub(u), a.clone().sub(v)];
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k].x, q[k].y, q[k].z); uv.push(0, 0); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

/* ---------- the pieces ---------- */
/** A torii across the lane at x. half: pillar spacing from the middle; rail, cap: heights of the two beams above base. */
function torii(p, M, K, x, base, half, rail, cap, r, over) {
  for (const s of [-1, 1]) {
    const h = cap - 0.08;
    taper(p, r * 0.86, r, h, K.red, x, base + h / 2, ZM + s * (half - 0.012), 14).rotation.x = -s * (0.024 / h);
    taper(p, r * 1.35, r * 1.5, 0.22, M.black, x, base + 0.11, ZM + s * half, 14);
    taper(p, r * 1.1, r * 1.1, 0.06, M.black, x, base + rail - 0.16, ZM + s * (half - 0.015), 14);
    // wedges where the tie passes through
    for (const e of [-1, 1]) box(p, r * 0.9, 0.1, 0.05, M.black, x, base + rail + 0.09, ZM + s * half + e * r * 1.15);
  }
  box(p, r * 1.05, 0.13, 2 * half + 0.34, K.red, x, base + rail, ZM);
  // the two lintels, both sweeping up at the ends
  const L = half + over;
  const lintel = (y, thick, depth, reach, m) => {
    const at = (u) => 0.13 * Math.pow(Math.abs(u) / reach, 3);
    const s = new T.Shape();
    for (let i = 0; i <= 20; i++) { const u = -reach + (i / 10) * reach; i ? s.lineTo(u, at(u)) : s.moveTo(u, at(u)); }
    for (let i = 20; i >= 0; i--) { const u = -reach + (i / 10) * reach; s.lineTo(u * 1.025, at(u) * 1.15 + thick); }
    const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    g.rotateY(PI / 2);
    mesh(p, g, m, x, base + y, ZM);
  };
  lintel(cap - 0.1, 0.1, r * 1.7, L - 0.08, K.red);
  lintel(cap, 0.085, r * 2.3, L, M.black);
}

/** A stone lantern, its firebox alight. */
function lantern(p, K, x, y, z, s = 1) {
  const g = group(p, x, y, z);
  g.scale.setScalar(s);
  taper(g, 0.17, 0.2, 0.1, K.stone, 0, 0.05, 0, 6);
  taper(g, 0.065, 0.095, 0.5, K.stone, 0, 0.35, 0, 8);
  taper(g, 0.17, 0.1, 0.1, K.stone, 0, 0.65, 0, 6);
  taper(g, 0.085, 0.085, 0.17, K.fire, 0, 0.785, 0, 6);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * PI * 2; box(g, 0.032, 0.18, 0.032, K.stone, Math.sin(a) * 0.1, 0.785, Math.cos(a) * 0.1); }
  taper(g, 0.13, 0.13, 0.035, K.stone, 0, 0.89, 0, 6);
  taper(g, 0.05, 0.25, 0.13, K.stone, 0, 0.97, 0, 6);
  ball(g, 0.042, K.stone, 0, 1.065, 0, 8);
  taper(g, 0.004, 0.02, 0.06, K.stone, 0, 1.12, 0, 8);
}

/** A sitting fox in pale stone with a red bib, looking toward +X of its group. */
function fox(p, M, K, x, y, z, turn) {
  const g = group(p, x, y, z, turn);
  const orb = (r, m, px, py, pz, sx, sy, sz) => { const o = ball(g, r, m, px, py, pz, 12); o.scale.set(sx, sy, sz); return o; };
  for (const s of [-1, 1]) {
    orb(0.1, K.fox, -0.045, 0.1, s * 0.07, 1.15, 1, 0.75);                                   // haunches
    bar(g, [0.1, 0.02, s * 0.052], [0.065, 0.24, s * 0.05], 0.042, K.fox);                   // fore legs
    orb(0.035, K.fox, 0.125, 0.025, s * 0.054, 1.4, 0.75, 1);                                // paws
    const ear = taper(g, 0.002, 0.038, 0.12, K.fox, 0.055, 0.53, s * 0.052, 6); ear.rotation.x = s * 0.25;
  }
  orb(0.1, K.fox, -0.02, 0.17, 0, 0.95, 1.15, 0.9);                                          // belly
  orb(0.092, K.fox, 0.035, 0.26, 0, 0.95, 1.25, 0.9).rotation.z = -0.25;                     // chest
  taper(g, 0.047, 0.066, 0.14, K.fox, 0.062, 0.35, 0, 10).rotation.z = -0.2;                 // neck
  orb(0.072, K.fox, 0.085, 0.43, 0, 1.05, 0.95, 0.95);                                       // head
  const snout = taper(g, 0.012, 0.04, 0.12, K.fox, 0.18, 0.41, 0, 8); snout.rotation.z = -PI / 2 - 0.15;
  ball(g, 0.013, M.black, 0.242, 0.4, 0, 6);
  for (const s of [-1, 1]) ball(g, 0.011, M.black, 0.142, 0.45, s * 0.038, 6);
  sweep(g, [[-0.1, 0.07, 0], [-0.22, 0.12, 0.02], [-0.2, 0.28, 0.03], [-0.13, 0.42, 0.02], [-0.15, 0.53, 0]],
    (t) => 0.018 + 0.052 * Math.sin(PI * Math.min(0.95, t * 0.95)), K.fox, 20, 8);
  // bib and cord
  const bib = new T.Shape([new T.Vector2(-0.075, 0), new T.Vector2(0.075, 0), new T.Vector2(0.045, -0.085), new T.Vector2(0, -0.115), new T.Vector2(-0.045, -0.085)]);
  const b = mesh(g, new T.ShapeGeometry(bib), K.bib, 0.14, 0.34, 0); b.rotation.set(-0.3, PI / 2, 0, 'YXZ'); b.castShadow = false;
  const cord = mesh(g, new T.TorusGeometry(0.062, 0.011, 6, 16), K.bib, 0.066, 0.355, 0); cord.rotation.set(PI / 2, 0.2, 0, 'YXZ');
}

/** A heavy twisted straw rope hung between two points, with tassels. */
function shimenawa(p, K, x, y, z0, z1, sag, R) {
  const centre = (t) => [x, y - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t];
  const fat = (t) => 0.5 + 0.5 * Math.sin(PI * t);
  for (let k = 0; k < 2; k++) {
    const pts = [];
    for (let i = 0; i <= 56; i++) {
      const t = i / 56, a = t * PI * 2 * 9 + k * PI, c = centre(t), o = R * 0.55 * fat(t);
      pts.push([c[0] + Math.cos(a) * o, c[1] + Math.sin(a) * o, c[2]]);
    }
    sweep(p, pts, (t) => R * 0.72 * fat(t), K.straw, 112, 6);
  }
  for (const t of [0.27, 0.5, 0.73]) {
    const c = centre(t);
    taper(p, 0.012, 0.045, 0.14, K.straw, c[0], c[1] - R - 0.06, c[2], 8);
  }
}

/** A folded paper streamer: one zig-zag strip, facing down the lane, hanging from y. */
let zigzag = null;
function shide(p, K, x, y, z) {
  zigzag ||= new T.ShapeGeometry(new T.Shape([[-0.036, 0.035], [-0.004, 0.035], [-0.004, -0.02], [0.022, -0.02], [0.022, -0.075], [0.048, -0.075],
    [0.048, -0.145], [0.016, -0.145], [0.016, -0.09], [-0.01, -0.09], [-0.01, -0.035], [-0.036, -0.035]].map(([a, b]) => new T.Vector2(a, b))));
  const s = mesh(p, zigzag, K.paper, x, y, z);
  s.rotation.y = PI / 2; s.castShadow = false;
}

/** A paper lantern with its ribs and lettering, bellied, with black rings top and bottom. */
function chochin(p, M, m, x, y, z) {
  const profile = [[0.075, -0.14], [0.105, -0.105], [0.12, -0.05], [0.125, 0], [0.12, 0.05], [0.105, 0.105], [0.075, 0.14]];
  mesh(p, new T.LatheGeometry(profile.map(([a, b]) => new T.Vector2(a, b)), 16), m, x, y, z);
  for (const h of [-0.155, 0.155]) cyl(p, 0.078, 0.035, M.black, x, y + h, z, 14);
}

/** The small hall at the head of the stairs, facing +X. */
function hall(p, M, K) {
  const y = UPPER, floor = y + 0.22, front = X - 7.35, back = X - 9.05;
  // stone footing, two steps and the timber floor
  span(p, back - 0.1, front + 0.14, y, y + 0.12, ZM - 1.6, ZM + 1.6, K.wall);
  span(p, back, front + 0.04, y + 0.12, floor, ZM - 1.5, ZM + 1.5, M.wood);
  span(p, front + 0.14, front + 0.36, y, y + 0.08, ZM - 0.6, ZM + 0.6, K.tread);
  span(p, front + 0.04, front + 0.2, y + 0.12, y + 0.17, ZM - 0.55, ZM + 0.55, M.wood);
  // body: white plaster in a vermilion frame
  const face = front - 0.34, eave = floor + 0.96;
  span(p, back + 0.08, face - 0.03, floor, eave, ZM - 1.28, ZM + 1.28, K.plaster);
  for (const z of [-1.3, -0.72, 0.72, 1.3]) {
    taper(p, 0.055, 0.06, 1.0, K.red, face + 0.02, floor + 0.5, ZM + z, 10);
    taper(p, 0.05, 0.055, 1.0, K.red, front - 0.05, floor + 0.5, ZM + z, 10); // veranda posts
    taper(p, 0.085, 0.085, 0.05, M.black, front - 0.05, floor + 0.025, ZM + z, 10);
  }
  for (const h of [0.07, 0.78]) box(p, 0.07, 0.07, 2.66, K.red, face + 0.015, floor + h, ZM);
  box(p, 0.1, 0.11, 2.8, K.red, front - 0.05, eave - 0.06, ZM);
  // the lit lattice doors, and the lit side windows
  const door = plane(p, 1.34, 0.68, K.shoji, face, floor + 0.43, ZM); door.rotation.y = PI / 2;
  for (const z of [-1.01, 1.01]) { const w = plane(p, 0.42, 0.36, K.shoji, face, floor + 0.48, ZM + z); w.rotation.y = PI / 2; }
  box(p, 0.03, 0.68, 0.035, K.red, face + 0.015, floor + 0.43, ZM);
  // veranda rail at the sides of the steps
  for (const s of [-1, 1]) {
    for (const z of [0.72, 1.02, 1.31]) box(p, 0.045, 0.24, 0.045, K.red, front - 0.02, floor + 0.12, ZM + s * z);
    box(p, 0.055, 0.05, 0.66, K.red, front - 0.02, floor + 0.25, ZM + s * 1.02);
    ball(p, 0.032, K.gold, front - 0.02, floor + 0.31, ZM + s * 0.72, 8);
  }
  // offertory box, bell and its red and white rope
  span(p, front - 0.26, front - 0.06, floor, floor + 0.22, ZM - 0.26, ZM + 0.26, M.wood);
  for (let k = -3; k <= 3; k++) box(p, 0.16, 0.012, 0.03, M.black, front - 0.16, floor + 0.226, ZM + k * 0.07);
  ball(p, 0.07, K.gold, front + 0.04, eave - 0.16, ZM, 10);
  for (let k = 0; k < 9; k++) cyl(p, 0.022, 0.062, k % 2 ? M.white : K.bib, front + 0.04, eave - 0.25 - k * 0.062, ZM, 8);
  // paper lanterns under the eaves
  for (const z of [-0.98, 0.98]) {
    const o = ball(p, 0.11, K.lamp, front + 0.06, eave - 0.27, ZM + z, 12); o.scale.y = 1.25;
    for (const h of [-0.145, 0.145]) cyl(p, 0.055, 0.03, M.black, front + 0.06, eave - 0.27 + h, ZM + z, 10);
    cyl(p, 0.006, 0.09, M.black, front + 0.06, eave - 0.09, ZM + z, 5);
  }
  // roof: a deep, hollow curve with the eaves lifting
  const mid = (front + back) / 2, reach = 1.34, ridge = 0.74;
  const rise = (u) => { const s = 1 - Math.abs(u) / reach; return ridge * Math.pow(s, 1.5) + 0.07 * Math.pow(1 - s, 6); };
  const shape = new T.Shape();
  const us = [];
  for (let i = -10; i <= 10; i++) us.push((i / 10) * reach);
  us.forEach((u, i) => (i ? shape.lineTo(u, rise(u) + 0.11) : shape.moveTo(u, rise(u) + 0.11)));
  [...us].reverse().forEach((u) => shape.lineTo(u, rise(u)));
  const width = 3.5;
  const g = new T.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
  g.translate(0, 0, -width / 2);
  mesh(p, g, K.roof, mid, eave, ZM);
  for (let z = -width / 2 + 0.09; z <= width / 2 - 0.08; z += 0.17) {
    for (let i = 10; i < 19; i += 2) {
      const a = us[i], b = us[i + 2];
      bar(p, [mid + a, eave + rise(a) + 0.125, ZM + z], [mid + b, eave + rise(b) + 0.125, ZM + z], 0.04, K.roofRib);
    }
  }
  for (const s of [-1, 1]) { // barge boards along both gable edges
    for (let i = 0; i < 20; i += 2) {
      bar(p, [mid + us[i], eave + rise(us[i]) + 0.05, ZM + s * (width / 2 + 0.02)], [mid + us[i + 2], eave + rise(us[i + 2]) + 0.05, ZM + s * (width / 2 + 0.02)], 0.08, K.red);
    }
  }
  box(p, 0.06, 0.07, width + 0.04, K.gold, mid + reach, eave + rise(reach) + 0.02, ZM);
  const top = eave + ridge + 0.14;
  box(p, 0.24, 0.16, width + 0.08, M.black, mid, top, ZM);
  for (let z = -1.0; z <= 1.01; z += 0.5) { const c = cyl(p, 0.06, 0.52, K.gold, mid, top + 0.13, ZM + z, 8); c.rotation.z = PI / 2; }
  for (const s of [-1, 1]) for (const a of [-1, 1]) {
    bar(p, [mid + a * 0.16, top - 0.02, ZM + s * 1.66], [mid - a * 0.28, top + 0.44, ZM + s * 1.66], 0.07, M.black);
  }
  // the warmth of the lamps on the doors and the ground before them
  const sheen = lightPool(p, 2.9, 1.5, 0xffa246, 0.22); sheen.rotation.y = PI / 2; sheen.position.set(front + 0.12, floor + 0.46, ZM);
  const spill = lightPool(p, 1.6, 2.6, 0xffa040, 0.34); spill.rotation.x = -PI / 2; spill.position.set(front + 0.75, y + 0.008, ZM);
}

/** A fence of vermilion posts and rails along x at z, standing on height y. */
function fence(p, M, K, x0, x1, y, z) {
  const n = Math.max(1, Math.round((x0 - x1) / 0.42));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    box(p, 0.06, 0.52, 0.06, K.red, x, y + 0.26, z);
    box(p, 0.075, 0.04, 0.075, M.black, x, y + 0.54, z);
  }
  for (const h of [0.2, 0.42]) box(p, x0 - x1, 0.045, 0.035, K.red, (x0 + x1) / 2, y + h, z);
}

export function shrineEnd(p, M) {
  const r = random(505);
  const wallMap = stonework(71, 8, 128, '#3b372e', true);
  const paveMap = stonework(72, 6, 146, '#4a453a', false);
  const lit = (color, map, kind, o = {}) => weather(mat(color, { map, roughness: 0.9, ...o }), kind);
  const shojiMap = tex(256, 128, (g) => {
    const grad = g.createRadialGradient(128, 78, 8, 128, 70, 150);
    grad.addColorStop(0, '#fff0c4'); grad.addColorStop(0.55, '#ffbe6a'); grad.addColorStop(1, '#b8642c');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#4a2416';
    for (let x = 0; x <= 256; x += 21) g.fillRect(x - 2, 0, 4, 128);
    for (let y = 0; y <= 92; y += 23) g.fillRect(0, y, 256, 4);
    g.fillRect(0, 96, 256, 32); g.fillRect(124, 0, 8, 128);
  });
  const K = {
    wall: lit('#ffffff', wallMap, 'stone'),
    tread: lit('#cfc6b4', paveMap, 'stone'),
    nose: lit('#ddd3bd', paveMap, 'stone'),
    stone: lit('#aaa393', paveMap, 'stone'),
    fox: weather(mat('#d8d2c2', { roughness: 0.75 }), 'stone'),
    moss: mat('#465430', { map: paveMap, roughness: 1 }),
    red: weather(mat('#bd3b22', { roughness: 0.42 }), 'paint'),
    bib: mat('#c02a1c', { roughness: 0.75, side: T.DoubleSide }),
    gold: mat('#c9a24a', { roughness: 0.35, metalness: 0.7 }),
    plaster: weather(mat('#e4dcc8', { roughness: 0.85 }), 'plaster'),
    roof: mat('#2c3a3c', { roughness: 0.55, metalness: 0.25 }),
    roofRib: mat('#46575a', { roughness: 0.5, metalness: 0.25 }),
    straw: mat('#c2a566', { roughness: 0.9 }),
    paper: mat('#efe9da', { roughness: 0.8, side: T.DoubleSide, emissive: 0x2a241a }),
    fire: glow('#ffb45a', 2.2),
    lamp: glow('#ff9a4a', 1.9),
    shoji: glow('#ffffff', 1.3, { map: shojiMap }),
    leafA: mat('#3f5e2c', { roughness: 0.85, side: T.DoubleSide }),
    leafB: mat('#5b7a30', { roughness: 0.85, side: T.DoubleSide }),
    leafC: mat('#2f4c2a', { roughness: 0.85, side: T.DoubleSide }),
  };

  /* --- the hill itself, from the town below up to the lane, and the terrace at the head of the stairs --- */
  span(p, BACK, X - 0.02, GROUND, -0.02, Z_A, Z_B, K.wall);
  span(p, BACK, TOP, -0.02, UPPER - 0.04, Z_A, Z_B, K.wall);
  span(p, BACK, TOP, UPPER - 0.04, UPPER, Z_A, ZM - 1.6, K.moss);
  span(p, BACK, TOP, UPPER - 0.04, UPPER, ZM + 1.6, Z_B, K.moss);
  span(p, BACK, TOP, UPPER - 0.04, UPPER, ZM - 1.6, ZM + 1.6, K.tread);

  /* --- the paved approach, stairs and landing --- */
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 4; k++) {
      const x = X - 0.3 * i - 0.15, z = ZM - HALF + 0.25 + k * 0.5;
      span(p, x - 0.144, x + 0.144, -0.02, 0.008 + r() * 0.006, z - 0.243, z + 0.243, K.tread);
    }
  }
  const flight = (x, y) => {
    for (let i = 0; i < STEPS; i++) {
      const h = y + (i + 1) * RISE, x1 = x - i * TREAD;
      span(p, x1 - TREAD, x1, -0.02, h - 0.035, ZM - HALF, ZM + HALF, K.stone);
      span(p, x1 - TREAD, x1 + 0.025, h - 0.035, h, ZM - HALF, ZM + HALF, K.nose);
    }
  };
  flight(F1, 0);
  span(p, F2, L0, -0.02, MID, ZM - HALF, ZM + HALF, K.tread);
  flight(F2, MID);

  /* --- cheek walls, coping and hand rails --- */
  const profile = [[F1, 0.24], [L0, MID + 0.2], [F2, MID + 0.2], [TOP, UPPER + 0.2], [TOP - 0.2, UPPER + 0.2]];
  const side = new T.Shape([new T.Vector2(F1, -0.02), ...profile.map(([x, y]) => new T.Vector2(x, y)), new T.Vector2(TOP - 0.2, -0.02)]);
  const cheek = new T.ExtrudeGeometry(side, { depth: 0.26, bevelEnabled: false });
  for (const s of [-1, 1]) {
    mesh(p, cheek, K.wall, 0, 0, ZM + s * (HALF + 0.13) - 0.13);
    const z = ZM + s * (HALF + 0.13);
    for (let i = 0; i + 1 < profile.length; i++) {
      const [ax, ay] = profile[i], [bx, by] = profile[i + 1];
      bar(p, [ax, ay, z], [bx, by, z], 0.09, K.nose).scale.z = 3.3;
      bar(p, [ax, ay + 0.5, z], [bx, by + 0.5, z], 0.055, K.red);
      bar(p, [ax, ay + 0.3, z], [bx, by + 0.3, z], 0.03, K.red);
    }
    for (const [x, y] of [[F1 - 0.05, 0.26], [(F1 + L0) / 2, MID / 2 + 0.22], [L0, MID + 0.2], [F2, MID + 0.2], [(F2 + TOP) / 2, MID * 1.5 + 0.2], [TOP - 0.05, UPPER + 0.2]]) {
      box(p, 0.075, 0.56, 0.075, K.red, x, y + 0.26, z);
      box(p, 0.095, 0.05, 0.095, M.black, x, y + 0.56, z);
      // small lamps on the middle posts lead the eye up the stairs; gilt knobs on the rest
      if (x === L0 || x === F2) { box(p, 0.085, 0.11, 0.085, K.fire, x, y + 0.645, z); box(p, 0.12, 0.025, 0.12, M.black, x, y + 0.715, z); }
      else ball(p, 0.04, K.gold, x, y + 0.62, z, 8);
    }
  }

  /* --- planted terraces on both banks --- */
  const clumps = [11, 12, 13].map((s) => leafClump(s, 80));
  const shrub = (x, y, z, s, m) => {
    const o = mesh(p, clumps[(r() * 3) | 0], m ?? [K.leafA, K.leafA, K.leafB, K.leafC][(r() * 4) | 0], x, y, z);
    o.scale.set(s * (0.9 + r() * 0.3), s * (0.8 + r() * 0.35), s * (0.9 + r() * 0.3));
    o.rotation.y = r() * PI * 2;
    o.castShadow = false;
  };
  const tiers = [[X - 0.6, X - 2.45, 0.46], [X - 2.45, X - 4.25, 0.94], [X - 4.25, TOP, 1.36]];
  const lanternX = [X - 3.2, TOP - 0.45];
  for (const [z0, z1, s] of [[Z_A, ZM - HALF - 0.26, -1], [ZM + HALF + 0.26, Z_B, 1]]) {
    for (const [x0, x1, h] of tiers) {
      span(p, x1, x0, -0.02, h - 0.07, z0, z1, K.wall);
      span(p, x1, x0 + 0.04, h - 0.07, h, z0, z1, K.moss);
      for (let i = 0; i < 26; i++) {
        const x = x1 + 0.14 + r() * (x0 - x1 - 0.28), z = z0 + 0.14 + r() * (z1 - z0 - 0.28), size = 0.11 + r() * 0.14;
        if (lanternX.some((lx) => Math.abs(x - lx) < 0.45 && Math.abs(z - (ZM + s * 1.55)) < 0.4)) continue;
        shrub(x, h + size * 0.15, z, size);
      }
    }
    // taller growth toward the outer face, so the banks close in round the path
    for (let x = X - 1.6; x > BACK + 0.6; x -= 0.75) {
      const h = x < TOP ? UPPER : x < X - 4.25 ? 1.36 : x < X - 2.45 ? 0.94 : 0.46;
      shrub(x + r() * 0.2, h + 0.16, s < 0 ? Z_A + 0.45 + r() * 0.3 : Z_B - 0.4 - r() * 0.1, 0.3 + r() * 0.16);
    }
  }
  // red guard rail along the open drop, and across the head of the terrace
  fence(p, M, K, X - 0.65, X - 2.4, 0.46, Z_B - 0.08);
  fence(p, M, K, X - 2.5, X - 4.2, 0.94, Z_B - 0.08);
  fence(p, M, K, X - 4.3, TOP + 0.05, 1.36, Z_B - 0.08);
  fence(p, M, K, TOP - 0.1, BACK + 0.2, UPPER, Z_B - 0.08);
  // green along the back of the terrace
  for (let z = Z_A + 0.3; z < Z_B - 0.2; z += 0.5) {
    for (const [dx, h] of [[0.55, 0.3], [1.1, 0.75]]) shrub(BACK + dx + r() * 0.3, UPPER + h + r() * 0.25, z + r() * 0.2, 0.45 + r() * 0.2, r() < 0.6 ? K.leafC : K.leafA);
  }

  /* --- the torii: the great gate, then two more up the stairs --- */
  const gx = X + 0.45, z0 = ZM - 1.5, z1 = ZM + 1.5;
  torii(p, M, K, gx, 0, 1.5, 2.36, 2.8, 0.105, 0.42);
  torii(p, M, K, (L0 + F2) / 2, MID, HALF + 0.13, 1.7, 2.04, 0.07, 0.3);
  torii(p, M, K, TOP - 0.15, UPPER, HALF + 0.13, 1.12, 1.44, 0.065, 0.28);
  const plaque = tex(128, 192, (g) => {
    g.fillStyle = '#17130e'; g.fillRect(0, 0, 128, 192);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 8; g.strokeRect(8, 8, 112, 176);
    g.fillStyle = '#e8cd85'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [...'鈴掛宮'].forEach((c, i) => fit(g, c, 64, 44 + i * 54, 80, 50));
  });
  box(p, 0.06, 0.32, 0.25, M.black, gx + 0.07, 2.52, ZM);
  plane(p, 0.23, 0.3, mat('#ffffff', { map: plaque, roughness: 0.4, emissive: 0xffffff, emissiveMap: plaque, emissiveIntensity: 0.3 }), gx + 0.102, 2.52, ZM).rotation.y = PI / 2;
  shimenawa(p, K, gx + 0.14, 2.26, z0 + 0.1, z1 - 0.1, 0.07, 0.048);
  for (const z of [ZM - 0.82, ZM - 0.27, ZM + 0.27, ZM + 0.82]) {
    const t = (z - z0 - 0.1) / (z1 - z0 - 0.2);
    shide(p, K, gx + 0.2, 2.26 - 0.28 * t * (1 - t) - 0.065, z);
  }
  shimenawa(p, K, TOP - 0.05, UPPER + 1.0, ZM - HALF - 0.05, ZM + HALF + 0.05, 0.06, 0.03);
  // the lathe's u starts at +Z, so a quarter and three quarters of the way round face along the lane
  const paperMap = tex(512, 256, (g) => {
    const glowing = g.createLinearGradient(0, 0, 0, 256);
    glowing.addColorStop(0, '#c4542a'); glowing.addColorStop(0.45, '#ffc476'); glowing.addColorStop(0.6, '#ffd08a'); glowing.addColorStop(1, '#c4542a');
    g.fillStyle = glowing; g.fillRect(0, 0, 512, 256);
    g.fillStyle = 'rgba(90,30,10,.35)';
    for (let y = 14; y < 256; y += 19) g.fillRect(0, y, 512, 3);
    g.fillStyle = '#4a120a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const u of [128, 384]) [...'稲荷'].forEach((c, i) => fit(g, c, u, 86 + i * 86, 90, 80));
  });
  const lanternPaper = glow('#ffffff', 1.55, { map: paperMap });
  for (const z of [z0 + 0.34, z1 - 0.34]) { // paper lanterns of the great gate
    chochin(p, M, lanternPaper, gx, 2.06, z);
    cyl(p, 0.006, 0.16, M.black, gx, 2.305, z, 5);
  }

  /* --- guardians and lanterns --- */
  for (const s of [-1, 1]) {
    const z = ZM + s * 1.17, x = X - 1.02;
    span(p, x - 0.2, x + 0.2, -0.02, 0.12, z - 0.2, z + 0.2, K.wall);
    span(p, x - 0.15, x + 0.15, 0.12, 0.66, z - 0.15, z + 0.15, K.stone);
    span(p, x - 0.19, x + 0.19, 0.66, 0.74, z - 0.18, z + 0.18, K.nose);
    fox(p, M, K, x, 0.74, z, s * 0.45);
    lantern(p, K, X + 0.2, 0, ZM + s * 1.02);
    const pool = lightPool(p, 1.1, 1.1, 0xffa040, 0.3); pool.rotation.x = -PI / 2; pool.position.set(X + 0.2, 0.012, ZM + s * 1.02);
    lantern(p, K, lanternX[0], 0.94, ZM + s * 1.55, 0.92);
    lantern(p, K, lanternX[1], UPPER, ZM + s * 1.55, 0.92);
    // lamp light on the steps
    const step = lightPool(p, 1.3, 1.5, 0xffa040, 0.2); step.rotation.x = -PI / 2; step.position.set((L0 + F2) / 2, MID + 0.006, ZM + s * 0.5);
  }

  hall(p, M, K);

  /* --- the name pillar at the foot of the approach --- */
  const carved = tex(128, 640, (g) => {
    g.fillStyle = '#b7b0a0'; g.fillRect(0, 0, 128, 640);
    const q = random(33);
    for (let i = 0; i < 900; i++) { g.fillStyle = q() < 0.5 ? 'rgba(40,36,30,.22)' : 'rgba(255,250,235,.25)'; g.fillRect(q() * 128, q() * 640, 1 + q() * 3, 1 + q() * 3); }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1d1711';
    [...'鈴掛稲荷神社'].forEach((c, i) => fit(g, c, 64, 62 + i * 103, 112, 100));
  });
  const px = X + 3.0, pz = 2.95;                     // on the railing side, so it hides no shop
  span(p, px - 0.19, px + 0.19, 0, 0.2, pz - 0.19, pz + 0.19, K.wall);
  span(p, px - 0.14, px + 0.14, 0.2, 0.58, pz - 0.15, pz + 0.15, K.stone);
  span(p, px - 0.1, px + 0.1, 0.58, 2.06, pz - 0.12, pz + 0.12, K.stone);
  taper(p, 0.02, 0.18, 0.12, K.stone, px, 2.12, pz, 4).rotation.y = PI / 4;
  plane(p, 0.21, 1.4, mat('#ffffff', { map: carved, roughness: 0.85, emissive: 0xffffff, emissiveMap: carved, emissiveIntensity: 0.12 }), px + 0.102, 1.31, pz).rotation.y = PI / 2;

  /* --- prayer banners --- */
  const banner = tex(128, 512, (g) => {
    g.fillStyle = '#b8321f'; g.fillRect(0, 0, 128, 512);
    g.fillStyle = '#f3ead4'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [...'鈴掛稲荷大祭'].forEach((c, i) => fit(g, c, 64, 52 + i * 80, 96, 74));
  });
  const bm = mat('#ffffff', { map: banner, roughness: 0.85, side: T.DoubleSide, emissive: 0x1a0805 });
  const flag = (x, y, z, s) => {
    cyl(p, 0.015, 2.1 * s, M.wood, x, y + 1.05 * s, z - 0.17 * s, 6);
    const arm = cyl(p, 0.008, 0.34 * s, M.wood, x, y + 2.07 * s, z - 0.01 * s, 5); arm.rotation.x = PI / 2;
    plane(p, 0.3 * s, 1.2 * s, bm, x, y + 1.45 * s, z).rotation.y = PI / 2;
    box(p, 0.22 * s, 0.09, 0.22 * s, K.stone, x, y + 0.045, z - 0.17 * s);
  };
  flag(X + 0.6, 0, -0.4, 1);                         // at the end post, clear of the last shop
  flag(X + 1.5, 0, 3.05, 1);
  flag(X - 1.75, 0.46, -0.12, 0.8);
  flag(X - 1.85, 0.46, 3.22, 0.8);
  flag(X - 4.7, 1.36, -0.12, 0.72);
  flag(X - 4.8, 1.36, 3.22, 0.72);
}
