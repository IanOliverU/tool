// Detailing for the railway seen over the lane's railing: catenary portals, billboard frames, the deck edge and
// its railings. Each call builds one finished piece, welded to one mesh per material (and per 32 m, so what is off
// screen is culled) plus instanced rivets. No lights: the lamps are unlit surfaces that daytime.js turns up at night.
import { T, tex, mat, glow, mesh } from './kit.js';

const PI = Math.PI;
const CHUNK = 32;

let shared = null;
function materials() {
  if (shared) return shared;
  // woven wire: cut out, not blended, so it merges and needs no sorting
  const wire = tex(64, 64, (g) => {
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = '#ffffff'; g.lineWidth = 7;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke();
  }, { repeat: [1, 1] });
  return (shared = {
    steel: mat('#8a949a', { roughness: 0.42, metalness: 0.68 }),
    steelDark: mat('#59636a', { roughness: 0.55, metalness: 0.55 }),
    girder: mat('#46635f', { roughness: 0.55, metalness: 0.35 }),
    girderLight: mat('#5d7d77', { roughness: 0.5, metalness: 0.35 }),
    concrete: mat('#a69d92', { roughness: 0.92 }),
    coping: mat('#c3bbae', { roughness: 0.85 }),
    cable: mat('#1d1a20', { roughness: 0.5, metalness: 0.4 }),
    ceramic: mat('#dfe5e0', { roughness: 0.2 }),
    brown: mat('#6e3b2c', { roughness: 0.3 }),
    yellow: mat('#e4b129', { roughness: 0.7 }),
    mesh: mat('#7e898e', { map: wire, alphaTest: 0.3, side: T.DoubleSide, roughness: 0.45, metalness: 0.6 }),
    lamp: glow('#ffd29a', 3),
    marker: glow('#ffb45a', 1.9),
  });
}

/* ================= welding ================= */

const unitBox = new T.BoxGeometry(1, 1, 1);
const rounds = new Map();
const round = (top, bottom, seg) => {
  const k = `${top},${bottom},${seg}`;
  let g = rounds.get(k);
  if (!g) rounds.set(k, (g = new T.CylinderGeometry(top, bottom, 1, seg)));
  return g;
};

/** Collects parts in world terms, then writes them out as few meshes. */
function builder(parent, frame) {
  const bins = new Map(), studs = [];
  const o = new T.Object3D(), a = new T.Vector3(), b = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  const nm = new T.Matrix3(), v = new T.Vector3();
  const root = new T.Matrix4();
  if (frame) root.makeRotationY(frame.turn).setPosition(frame.x, frame.y, frame.z);

  function add(m, geometry, uvScale) {
    o.updateMatrix();
    const world = o.matrix.clone().premultiply(root);
    const centre = new T.Vector3().setFromMatrixPosition(world);
    const key = `${m.uuid}|${Math.floor(centre.x / CHUNK)}`;
    let bin = bins.get(key);
    if (!bin) bins.set(key, (bin = { m, P: [], N: [], U: [], I: [] }));
    const at = geometry.attributes, first = bin.P.length / 3;
    nm.getNormalMatrix(world);
    for (let k = 0; k < at.position.count; k++) {
      v.fromBufferAttribute(at.position, k).applyMatrix4(world); bin.P.push(v.x, v.y, v.z);
      v.fromBufferAttribute(at.normal, k).applyMatrix3(nm).normalize(); bin.N.push(v.x, v.y, v.z);
      bin.U.push(at.uv.getX(k) * (uvScale?.[0] ?? 1), at.uv.getY(k) * (uvScale?.[1] ?? 1));
    }
    const idx = geometry.index;
    if (idx) for (let k = 0; k < idx.count; k++) bin.I.push(first + idx.getX(k));
    else for (let k = 0; k < at.position.count; k++) bin.I.push(first + k);
  }
  const pose = (x, y, z, rx = 0, ry = 0, rz = 0) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz); };

  const api = {
    box(m, w, h, d, x, y, z, rx, ry, rz) { pose(x, y, z, rx, ry, rz); o.scale.set(w, h, d); add(m, unitBox); },
    /** A square bar (or a tube, with seg) from p to q. */
    bar(m, p, q, size, seg) {
      a.set(...p); b.set(...q).sub(a);
      const len = b.length();
      o.position.copy(a).addScaledVector(b, 0.5);
      o.quaternion.setFromUnitVectors(up, b.divideScalar(len));
      if (seg) { o.scale.set(1, len, 1); add(m, round(size, size, seg)); }
      else { o.scale.set(size, len, size); add(m, unitBox); }
    },
    cyl(m, r, h, x, y, z, seg = 8, rx, ry, rz, r2 = r) { pose(x, y, z, rx, ry, rz); o.scale.set(1, h, 1); add(m, round(r, r2, seg)); },
    /** A flat panel facing +z, with its texture kept at `tile` metres a repeat. */
    panel(m, w, h, x, y, z, tile) { pose(x, y, z); o.scale.set(w, h, 1); add(m, flat, [w / tile, h / tile]); },
    stud(x, y, z) { studs.push(v.set(x, y, z).applyMatrix4(root).clone()); },
    done(studMaterial) {
      const out = new T.Group();
      out.name = 'trackside';
      parent.add(out);
      for (const bin of bins.values()) {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(bin.P, 3));
        g.setAttribute('normal', new T.Float32BufferAttribute(bin.N, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(bin.U, 2));
        g.setIndex(bin.I);
        const made = mesh(out, g, bin.m);
        made.castShadow = false;
        made.userData.dynamic = true; // already welded: bake() leaves it alone
      }
      // rivets and bolt heads, instanced per stretch
      const stretches = new Map();
      for (const p of studs) {
        const k = Math.floor(p.x / CHUNK);
        if (!stretches.has(k)) stretches.set(k, []);
        stretches.get(k).push(p);
      }
      const head = new T.Object3D();
      for (const list of stretches.values()) {
        const im = new T.InstancedMesh(rivet, studMaterial, list.length);
        list.forEach((p, i) => { head.position.copy(p); head.updateMatrix(); im.setMatrixAt(i, head.matrix); });
        im.computeBoundingSphere();
        im.castShadow = false;
        out.add(im);
      }
      return out;
    },
  };
  return api;
}
const flat = new T.PlaneGeometry(1, 1);
const rivet = new T.OctahedronGeometry(0.018);

/* ================= catenary portal ================= */

/** One lattice mast on its footing, from y to y + h, narrowing as it rises. */
function mast(b, M, x, y, z, h) {
  b.box(M.concrete, 0.46, 0.34, 0.42, x, y + 0.17, z);
  b.box(M.coping, 0.5, 0.05, 0.46, x, y + 0.36, z);
  b.box(M.steelDark, 0.36, 0.03, 0.34, x, y + 0.4, z);
  for (const i of [-1, 1]) for (const k of [-1, 1]) b.cyl(M.steelDark, 0.02, 0.07, x + i * 0.14, y + 0.45, z + k * 0.13, 6);
  const y0 = y + 0.41, y1 = y + h, half = (t) => [0.13 - 0.04 * t, 0.11 - 0.03 * t];
  const corner = (i, k, t) => { const [u, w] = half(t); return [x + i * u, y0 + (y1 - y0) * t, z + k * w]; };
  for (const i of [-1, 1]) for (const k of [-1, 1]) b.bar(M.steel, corner(i, k, 0), corner(i, k, 1), 0.036);
  const n = Math.max(4, Math.round((y1 - y0) / 0.42));
  for (let s = 0; s < n; s++) {
    const t = s / n, u = (s + 1) / n, f = s % 2 ? 1 : -1;
    for (const k of [-1, 1]) {
      b.bar(M.steel, corner(-f, k, t), corner(f, k, u), 0.018); // faces along the track
      b.bar(M.steel, corner(k, -f, t), corner(k, f, u), 0.018); // faces across it
    }
  }
  b.box(M.steelDark, 0.22, 0.03, 0.18, x, y1, z);
}

/** A string of insulator sheds along the axis from p to q. */
function insulator(b, M, p, q, r = 0.055) {
  b.bar(M.brown, p, q, r * 0.4, 6);
  const rz = Math.atan2(p[0] - q[0], q[1] - p[1]), rx = Math.atan2(q[2] - p[2], q[1] - p[1]);
  for (const t of [0.22, 0.5, 0.78]) b.cyl(M.ceramic, r, 0.028, p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t, 9, rx, 0, rz, r * 1.15);
}

/**
 * A portal over the track: two lattice masts at z = zA and zB, a box truss between them, and for every entry of
 * `wires` (z of a wire) the gear that holds it. Wire heights match city.js: baseY + height - 0.72 and - 1.2.
 * `x` may be a list: the whole line of portals is then welded together, which costs far fewer draw calls.
 */
export function catenaryPortal(parent, { x, baseY, zA, zB, height = 5.5, wires = [8.95, 12.9] }) {
  const M = materials(), b = builder(parent);
  const lo = baseY + height - 0.55, hi = baseY + height - 0.1;
  for (const at of [].concat(x)) portal(b, M, at, baseY, zA, zB, height, wires, lo, hi);
  return b.done(M.steelDark);
}
function portal(b, M, x, baseY, zA, zB, height, wires, lo, hi) {
  mast(b, M, x, baseY, zA, height + 0.3);
  mast(b, M, x, baseY, zB, height + 0.3);
  // the truss: four chords, warren bracing on the faces, ties across
  for (const i of [-0.11, 0.11]) for (const y of [lo, hi]) b.bar(M.steel, [x + i, y, zA - 0.16], [x + i, y, zB + 0.16], 0.045);
  const n = Math.max(2, Math.round((zB - zA) / 0.45)), step = (zB - zA) / n;
  for (let s = 0; s < n; s++) {
    const p = zA + s * step, q = p + step, a = s % 2 ? hi : lo, c = s % 2 ? lo : hi;
    for (const i of [-0.11, 0.11]) b.bar(M.steel, [x + i, a, p], [x + i, c, q], 0.022);
    b.bar(M.steel, [x - 0.11, hi, p], [x + 0.11, hi, q], 0.018);
    if (s % 2 === 0) b.box(M.steelDark, 0.24, 0.025, 0.025, x, lo, p);
  }
  for (const z of [zA, zB]) {
    for (const y of [lo, hi]) b.box(M.steelDark, 0.3, 0.09, 0.26, x, y, z); // gussets at the joints
    const toward = z === zA ? 1 : -1;
    b.bar(M.steel, [x, lo - 0.6, z + toward * 0.08], [x, lo, z + toward * 0.62], 0.035); // knee brace
    insulator(b, M, [x, baseY + height + 0.3, z], [x, baseY + height + 0.52, z]); // earth wire seat
  }
  b.bar(M.cable, [x, baseY + height + 0.52, zA], [x, baseY + height + 0.52, zB], 0.008, 4);
  // over each wire: hanger, insulator, dropper, and the registration arm that holds the contact wire in place
  const carrier = baseY + height - 0.72, contact = baseY + height - 1.2;
  for (const z of wires) {
    const out = z - zA < zB - z ? 1 : -1; // the arm reaches in from the side away from the nearer mast
    const post = z + out * 0.55;
    b.box(M.steelDark, 0.14, 0.07, 0.12, x, lo - 0.02, z);
    insulator(b, M, [x, lo - 0.05, z], [x, carrier + 0.02, z]);
    b.box(M.steelDark, 0.07, 0.05, 0.11, x, carrier, z); // messenger clamp
    b.bar(M.steel, [x, carrier, z], [x, contact + 0.03, z], 0.007, 4);
    b.box(M.steelDark, 0.04, 0.05, 0.04, x, contact + 0.02, z);
    b.bar(M.steel, [x, lo, post], [x, contact + 0.02, post], 0.022, 6); // drop tube
    insulator(b, M, [x, contact + 0.09, post], [x, contact + 0.09, post - out * 0.2], 0.042);
    b.bar(M.steel, [x, contact + 0.09, post - out * 0.18], [x, contact + 0.015, z], 0.013, 5);
    b.bar(M.cable, [x, contact + 0.3, post], [x, contact + 0.06, z + out * 0.12], 0.006, 4);
  }
  // number plate, warning band and a small service lamp on the lane-side mast
  b.box(M.yellow, 0.27, 0.09, 0.23, x, baseY + 1.25, zA);
  b.box(M.ceramic, 0.2, 0.26, 0.02, x, baseY + 1.75, zA - 0.13);
  b.box(M.cable, 0.13, 0.04, 0.005, x, baseY + 1.79, zA - 0.142);
  b.box(M.cable, 0.09, 0.04, 0.005, x, baseY + 1.7, zA - 0.142);
  b.box(M.steelDark, 0.16, 0.05, 0.18, x, lo - 0.68, zA - 0.14);
  b.box(M.lamp, 0.11, 0.035, 0.11, x, lo - 0.72, zA - 0.17);
}

/* ================= billboard frame ================= */

/**
 * Steelwork round a flat billboard. (x, y, z) is where city.js's billboard() stands (the roof under it); the face is
 * width x height with its bottom `lift` above y. faceZ (+1 or -1) is the way it looks along z; `turn` overrides it
 * for boards that look along x. Nothing is placed in front of the face rectangle.
 */
export function billboardFrame(parent, { x, y, z, width, height, faceZ = -1, turn, lift = 0.55 }) {
  const M = materials();
  const b = builder(parent, { x, y, z, turn: turn ?? (faceZ < 0 ? PI : 0) });
  const w = width, h = height;
  const left = -w / 2 - 0.13, right = w / 2 + 0.13, foot = lift - 0.13, head = lift + h + 0.13;
  // the surround
  for (const yy of [foot, head]) { b.box(M.steelDark, right - left + 0.09, 0.09, 0.17, 0, yy, 0); b.box(M.steel, right - left + 0.09, 0.02, 0.19, 0, yy + (yy > lift ? 0.045 : -0.045), 0); }
  for (const xx of [left, right]) b.box(M.steelDark, 0.09, head - foot, 0.17, xx, (head + foot) / 2, 0);
  for (const xx of [left, right]) for (let yy = foot + 0.12; yy < head; yy += 0.3) b.stud(xx, yy, 0.09);
  // back: posts, girts and crossed ties
  const n = Math.max(2, Math.round(w / 1.6)), cols = Array.from({ length: n + 1 }, (_, i) => -w * 0.46 + (w * 0.92 * i) / n);
  for (const xx of cols) b.box(M.steel, 0.09, head, 0.07, xx, head / 2, -0.13);
  const girts = [foot, lift + h / 2, head];
  for (const yy of girts) b.box(M.steel, w, 0.06, 0.05, 0, yy, -0.19);
  for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
    b.bar(M.steel, [cols[i], girts[k], -0.22], [cols[i + 1], girts[k + 1], -0.22], 0.025);
    b.bar(M.steel, [cols[i + 1], girts[k], -0.23], [cols[i], girts[k + 1], -0.23], 0.025);
  }
  // legs: base plates and raking struts down to the roof behind
  for (const xx of cols) {
    b.box(M.concrete, 0.26, 0.09, 0.26, xx, 0.045, -0.13);
    b.box(M.concrete, 0.24, 0.09, 0.24, xx, 0.045, -0.95);
    b.bar(M.steel, [xx, lift + h * 0.72, -0.16], [xx, 0.09, -0.95], 0.055);
    b.bar(M.steel, [xx, lift + h * 0.25, -0.16], [xx, lift + h * 0.25, -0.62], 0.035);
    b.bar(M.steel, [xx, 0.12, -0.95], [xx, 0.12, -0.13], 0.035);
  }
  // catwalk under the face: brackets, grating and a low handrail that stays below the picture
  const deck = lift - 0.44;
  for (const xx of cols) {
    b.box(M.steelDark, 0.05, 0.05, 0.62, xx, deck - 0.035, 0.18);
    b.bar(M.steelDark, [xx, Math.max(0.03, deck - 0.3), -0.1], [xx, deck - 0.05, 0.4], 0.028);
  }
  for (let k = 0; k < 5; k++) b.box(M.steel, w + 0.3, 0.018, 0.05, 0, deck, 0.11 + k * 0.09);
  for (let xx = left; xx <= right + 0.01; xx += (right - left) / Math.max(2, Math.round(w / 0.9))) b.box(M.steel, 0.028, 0.32, 0.028, xx, deck + 0.16, 0.5);
  b.box(M.steel, right - left, 0.03, 0.035, 0, deck + 0.32, 0.5);
  b.box(M.steel, right - left, 0.018, 0.02, 0, deck + 0.17, 0.5);
  // ladder up the back
  const lx = w * 0.46 - 0.22;
  for (const k of [-0.13, 0.13]) b.box(M.steelDark, 0.028, head, 0.028, lx + k, head / 2, -0.3);
  for (let yy = 0.18; yy < head; yy += 0.24) b.box(M.steelDark, 0.26, 0.02, 0.02, lx, yy, -0.3);
  // goosenecks over the top, lamps looking back down at the face
  const lamps = Math.max(2, Math.round(w / 1.3));
  for (let i = 0; i < lamps; i++) {
    const xx = -w / 2 + (w * (i + 0.5)) / lamps;
    const neck = [[xx, head, 0], [xx, head + 0.2, 0.04], [xx, head + 0.31, 0.17], [xx, head + 0.31, 0.33], [xx, head + 0.23, 0.43]];
    for (let k = 0; k + 1 < neck.length; k++) b.bar(M.steelDark, neck[k], neck[k + 1], 0.016, 5);
    b.cyl(M.steelDark, 0.04, 0.1, xx, head + 0.19, 0.43, 9, 0.5, 0, 0, 0.1);
    b.cyl(M.lamp, 0.072, 0.014, xx, head + 0.14, 0.403, 9, 0.5, 0, 0);
  }
  return b.done(M.steel);
}

/* ================= deck edge ================= */

/**
 * The open edge of a railway deck from x0 to x1: y is the top of the deck, z the face of its slab, side the way that
 * face looks along z (-1 toward the lane). A plate girder hangs on the face, a kerb of height `parapet` stands on it,
 * and a cable trough and drains hang outside. Reaches about 0.4 m out from the face and 0.75 m below y.
 */
export function deckEdge(parent, { x0, x1, y, z, side = -1, parapet = 0.2, drop = 1.15 }) {
  const M = materials(), b = builder(parent);
  const s = Math.sign(side) || -1, at = (u) => z + s * u; // u: metres out from the face
  const span = (m, h, d, yy, u, a = x0, c = x1) => {
    // in pieces, so that off-screen stretches are culled
    for (let p = a; p < c - 1e-6;) {
      const q = Math.min(c, (Math.floor(p / CHUNK + 1e-6) + 1) * CHUNK);
      b.box(m, q - p, h, d, (p + q) / 2, yy, at(u));
      p = q;
    }
  };
  // girder: web and two flanges with their rivets
  span(M.girder, 0.6, 0.03, y - 0.42, 0.03);
  for (const yy of [y - 0.115, y - 0.72]) span(M.girderLight, 0.035, 0.14, yy, 0.08);
  span(M.girder, 0.05, 0.02, y - 0.16, 0.052);
  span(M.girder, 0.05, 0.02, y - 0.675, 0.052);
  for (let x = x0 + 0.09; x < x1; x += 0.2) for (const yy of [y - 0.16, y - 0.675]) b.stud(x, yy, at(0.066));
  for (let x = x0 + 0.65; x < x1 - 0.1; x += 1.25) {
    b.box(M.girder, 0.06, 0.57, 0.08, x, y - 0.418, at(0.08));
    for (let yy = y - 0.6; yy < y - 0.2; yy += 0.13) b.stud(x, yy, at(0.126));
  }
  for (let x = x0 + 5.3; x < x1 - 0.3; x += 10) {
    b.box(M.girderLight, 0.46, 0.4, 0.025, x, y - 0.42, at(0.056));
    for (let i = -0.17; i <= 0.18; i += 0.113) for (let yy = y - 0.56; yy < y - 0.26; yy += 0.093) b.stud(x + i, yy, at(0.074));
  }
  // kerb and coping, jointed every few metres
  span(M.concrete, parapet, 0.14, y + parapet / 2, -0.03);
  span(M.coping, 0.05, 0.2, y + parapet + 0.02, -0.03);
  span(M.coping, 0.09, 0.14, y - 0.045, 0.05);
  for (let x = x0 + 3; x < x1; x += 3) b.box(M.steelDark, 0.022, parapet + 0.05, 0.205, x, y + parapet / 2 + 0.02, at(-0.03));
  // brackets and the cable trough they carry
  for (let x = x0 + 1.3; x < x1 - 0.1; x += 2.5) {
    b.box(M.steelDark, 0.07, 0.035, 0.28, x, y - 0.235, at(0.24));
    b.bar(M.steelDark, [x, y - 0.56, at(0.1)], [x, y - 0.25, at(0.33)], 0.03);
    b.box(M.steelDark, 0.07, 0.36, 0.015, x, y - 0.4, at(0.1));
  }
  span(M.steelDark, 0.02, 0.24, y - 0.208, 0.25);
  span(M.steel, 0.12, 0.018, y - 0.15, 0.365);
  span(M.cable, 0.035, 0.035, y - 0.18, 0.22);
  span(M.cable, 0.028, 0.028, y - 0.186, 0.28);
  for (let x = x0; x < x1 - 0.2; x += 1.6) b.box(M.coping, Math.min(1.05, x1 - x), 0.022, 0.17, x + Math.min(1.05, x1 - x) / 2, y - 0.1, at(0.27));
  // one cable clipped under the girder, sagging between clips
  for (let x = x0; x < x1 - 1e-6; x += 2.5) {
    const q = Math.min(x1, x + 2.5), mid = (x + q) / 2;
    b.bar(M.cable, [x, y - 0.76, at(0.07)], [mid, y - 0.81, at(0.07)], 0.011, 4);
    b.bar(M.cable, [mid, y - 0.81, at(0.07)], [q, y - 0.76, at(0.07)], 0.011, 4);
    b.box(M.steel, 0.04, 0.07, 0.05, x, y - 0.75, at(0.07));
  }
  // drains: a spout through the face, a hopper, the pipe down and its clips
  for (let x = x0 + 4.4; x < x1 - 0.5; x += 8) {
    b.box(M.steelDark, 0.2, 0.14, 0.14, x, y - 0.3, at(0.17));
    b.cyl(M.steelDark, 0.075, 0.09, x, y - 0.415, at(0.17), 8, 0, 0, 0, 0.042);
    b.bar(M.steel, [x, y - 0.45, at(0.17)], [x, y - drop, at(0.17)], 0.042, 7);
    b.bar(M.steel, [x, y - drop, at(0.17)], [x + 0.14, y - drop - 0.14, at(0.17)], 0.042, 7);
    for (const yy of [y - 0.62, y - drop + 0.12]) b.cyl(M.steelDark, 0.056, 0.035, x, yy, at(0.17), 8);
  }
  // marker lamps under the coping
  for (let x = x0 + 2.4; x < x1; x += 12) {
    b.box(M.steelDark, 0.16, 0.07, 0.09, x, y - 0.055, at(0.14));
    b.box(M.marker, 0.11, 0.035, 0.02, x, y - 0.06, at(0.19));
  }
  return b.done(M.girderLight);
}

/* ================= railing ================= */

/** Posts, three rails and wire mesh panels from x0 to x1, standing on y. */
export function railingRun(parent, { x0, x1, y, z, height = 1.1, pitch = 1.3 }) {
  const M = materials(), b = builder(parent);
  const n = Math.max(1, Math.round((x1 - x0) / pitch)), step = (x1 - x0) / n;
  const low = y + Math.min(0.12, height * 0.16), high = y + height - Math.min(0.14, height * 0.2);
  for (let i = 0; i <= n; i++) {
    const x = x0 + i * step;
    b.box(M.steelDark, 0.14, 0.025, 0.14, x, y + 0.012, z);
    for (const k of [-0.045, 0.045]) b.stud(x + k, y + 0.035, z - 0.045);
    b.box(M.steel, 0.055, height, 0.055, x, y + height / 2, z);
    b.cyl(M.steelDark, 0.022, 0.035, x, y + height + 0.05, z, 8, 0, 0, 0, 0.042);
  }
  for (let i = 0; i < n; i++) {
    const a = x0 + i * step, c = a + step, mid = (a + c) / 2;
    b.bar(M.steel, [a, y + height, z], [c, y + height, z], 0.033, 8);
    for (const yy of [low, high]) b.box(M.steel, step, 0.035, 0.028, mid, yy, z);
    b.panel(M.mesh, step - 0.11, high - low - 0.05, mid, (low + high) / 2, z, 0.17);
    for (const k of [a + 0.055, c - 0.055]) b.box(M.steelDark, 0.022, high - low, 0.022, k, (low + high) / 2, z);
  }
  return b.done(M.steelDark);
}
