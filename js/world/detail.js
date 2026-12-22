// The lived-in layer: crates and buckets against the shopfronts, ducts, pipes and coiled cable under the
// canopy, things hanging from its open edge, and the service wires that reach it from the street poles.
// Everything shares two painted materials (one swatch sheet), so bake() merges it into very few meshes.
// Positions were checked box by box against the rest of the street: keep them clear when moving anything.
import { T, LAYOUT, tex, fit, mat, mesh, group } from './kit.js';

const PI = Math.PI;
const RY = LAYOUT.roofY;

/* ---------- one sheet of swatches and printed labels ---------- */
const COLOURS = {
  steel: '#4a5054', galv: '#a9adae', dark: '#202224', black: '#121314', wood: '#7a5434', darkWood: '#4a3020',
  red: '#a5362b', blue: '#2f5a86', green: '#2f6150', yellow: '#d9a521', cream: '#cfc3a4', white: '#e4e0d4',
  straw: '#c49a52', card: '#a5815a', glass: '#35584a', amber: '#8a5a22', terra: '#a8583a', leaf: '#4f6a32',
  copper: '#8a5a3a', feather: '#6a4a34', belly: '#c8b498', brass: '#b08a3a',
};
const NAMES = Object.keys(COLOURS);
const LABELS = { crate: [0, 128, 256, 96], meter: [256, 128, 128, 128], tag: [384, 128, 96, 192], parcel: [0, 224, 256, 96] };
const S = 512;

function makeSheet() {
  return tex(S, S, (g) => {
    NAMES.forEach((n, i) => {
      const x = (i % 16) * 32, y = Math.floor(i / 16) * 32;
      g.fillStyle = COLOURS[n]; g.fillRect(x, y, 32, 32);
    });
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const [cx, cy, cw, ch] = LABELS.crate;
    g.fillStyle = COLOURS.yellow; g.fillRect(cx, cy, cw, ch);
    g.fillStyle = '#4a2a10';
    fit(g, '夕凪サイダー', cx + cw / 2, cy + 38, cw - 24, 44);
    fit(g, 'びんは お返しください', cx + cw / 2, cy + 74, cw - 24, 22);
    const [mx, my] = LABELS.meter;
    g.fillStyle = COLOURS.white; g.fillRect(mx, my, 128, 128);
    g.fillStyle = '#1c1a18'; g.fillRect(mx + 24, my + 56, 80, 26);
    g.fillStyle = '#f0ead8'; fit(g, '0 4 2 7', mx + 64, my + 70, 72, 20);
    g.fillStyle = '#1c1a18'; fit(g, '電力量計', mx + 64, my + 28, 100, 22); fit(g, 'kWh', mx + 64, my + 104, 60, 20);
    const [tx, ty, tw, th] = LABELS.tag;
    g.fillStyle = COLOURS.cream; g.fillRect(tx, ty, tw, th);
    g.strokeStyle = '#8d2f24'; g.lineWidth = 5; g.strokeRect(tx + 7, ty + 7, tw - 14, th - 14);
    g.fillStyle = '#2a1a10';
    [...'頭上注意'].forEach((c, i) => fit(g, c, tx + tw / 2, ty + 36 + i * 40, 60, 36));
    const [px, py, pw, ph] = LABELS.parcel;
    g.fillStyle = COLOURS.card; g.fillRect(px, py, pw, ph);
    g.fillStyle = 'rgba(230,214,170,.8)'; g.fillRect(px + 100, py, 34, ph);
    g.fillStyle = '#5a3018'; fit(g, '鈴掛青果', px + 52, py + 36, 92, 28); fit(g, 'みかん 10kg', px + 190, py + 62, 110, 24);
  });
}

/* ---------- parts: every shape is built once and shared ---------- */
function makeKit() {
  const map = makeSheet();
  const paint = mat('#ffffff', { map, roughness: 0.68 });
  const metal = mat('#ffffff', { map, roughness: 0.4, metalness: 0.65 });
  const geos = new Map();
  const at = (key, make, rect) => {
    let g = geos.get(key);
    if (!g) {
      g = make();
      const uv = g.attributes.uv;
      const [x, y, w, h] = rect;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / S, 1 - (y + (1 - uv.getY(i)) * h) / S);
      geos.set(key, g);
    }
    return g;
  };
  const swatch = (c) => {
    const i = NAMES.indexOf(c);
    return [(i % 16) * 32 + 16, Math.floor(i / 16) * 32 + 16, 0, 0];
  };
  const shiny = new Set(['steel', 'galv', 'copper', 'brass']);
  const put = (p, key, make, c, x, y, z) => mesh(p, at(`${key}|${c}`, make, swatch(c)), shiny.has(c) ? metal : paint, x, y, z);
  return {
    box: (p, w, h, d, c, x, y, z) => put(p, `b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d), c, x, y, z),
    cyl: (p, rt, rb, h, c, x, y, z, seg = 10, open = false) => put(p, `c${rt},${rb},${h},${seg},${open}`, () => new T.CylinderGeometry(rt, rb, h, seg, 1, open), c, x, y, z),
    ball: (p, r, c, x, y, z) => put(p, `s${r}`, () => new T.SphereGeometry(r, 8, 6), c, x, y, z),
    ring: (p, r, t, c, x, y, z, arc = PI * 2) => put(p, `t${r},${t},${arc}`, () => new T.TorusGeometry(r, t, 5, 18, arc), c, x, y, z),
    label: (p, w, h, name, x, y, z) => mesh(p, at(`l${w},${h},${name}`, () => new T.PlaneGeometry(w, h), LABELS[name]), paint, x, y, z),
    wire: (p, a, b, sag, radius, c = 'black', seg = 14) => {
      const va = new T.Vector3(...a), vb = new T.Vector3(...b);
      const mid = va.clone().add(vb).multiplyScalar(0.5); mid.y -= sag * 2;
      const curve = new T.QuadraticBezierCurve3(va, mid, vb);
      const g = new T.TubeGeometry(curve, seg, radius, 3);
      const uv = g.attributes.uv, [u, v] = swatch(c);
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u / S, 1 - v / S);
      const m = mesh(p, g, paint);
      m.castShadow = false;
      return curve;
    },
  };
}

/* ---------- things that stand on the paving (origin on the floor, about 40 cm wide, under 25 cm deep) ---------- */
const STANDING = {
  // two stacked bottle crates, the top one half full
  crates(K, p) {
    for (const [y, c, dx] of [[0, 'red', 0], [0.215, 'yellow', 0.015]]) {
      K.box(p, 0.36, 0.02, 0.24, c, dx, y + 0.01, 0);
      for (const s of [-1, 1]) {
        K.box(p, 0.36, 0.07, 0.014, c, dx, y + 0.055, s * 0.113);
        K.box(p, 0.36, 0.03, 0.014, c, dx, y + 0.19, s * 0.113);
        for (const e of [-1, 0, 1]) K.box(p, 0.02, 0.2, 0.014, c, dx + e * 0.17, y + 0.105, s * 0.113);
        K.box(p, 0.014, 0.2, 0.212, c, dx + s * 0.173, y + 0.105, 0);
      }
    }
    for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
      if (i === 3 && k === 0) continue;
      const x = -0.11 + i * 0.077, z = -0.045 + k * 0.09;
      K.cyl(p, 0.03, 0.03, 0.17, k ? 'glass' : 'amber', x, 0.32, z, 8);
      K.cyl(p, 0.011, 0.028, 0.05, k ? 'glass' : 'amber', x, 0.43, z, 8);
      K.cyl(p, 0.014, 0.014, 0.012, 'galv', x, 0.461, z, 8);
    }
    K.label(p, 0.2, 0.075, 'crate', 0.015, 0.32, 0.1215);
  },
  // a tin bucket with a ladle, and a watering can beside it
  bucket(K, p) {
    K.cyl(p, 0.11, 0.085, 0.2, 'galv', -0.09, 0.1, 0, 14);
    for (const y of [0.04, 0.17]) K.ring(p, y > 0.1 ? 0.108 : 0.092, 0.006, 'steel', -0.09, y, 0).rotation.x = PI / 2;
    K.ring(p, 0.108, 0.004, 'steel', -0.09, 0.2, 0, PI).rotation.z = 0;
    const ladle = K.cyl(p, 0.008, 0.008, 0.32, 'wood', -0.05, 0.29, 0.02, 6);
    ladle.rotation.z = -0.4;
    K.cyl(p, 0.07, 0.07, 0.15, 'green', 0.13, 0.075, 0, 12);
    const spout = K.cyl(p, 0.012, 0.02, 0.17, 'green', 0.23, 0.13, 0, 8);
    spout.rotation.z = -0.9;
    K.cyl(p, 0.028, 0.012, 0.025, 'brass', 0.305, 0.19, 0, 10).rotation.z = -0.9;
    K.ring(p, 0.055, 0.008, 'green', 0.11, 0.15, 0, PI);
  },
  // flattened and tied cardboard, waiting for collection day
  cardboard(K, p) {
    let y = 0;
    for (const [w, h, dx] of [[0.42, 0.045, 0], [0.38, 0.03, 0.015], [0.4, 0.025, -0.01], [0.34, 0.02, 0]]) {
      K.box(p, w, h, 0.23, 'card', dx, y + h / 2, 0);
      y += h + 0.001;
    }
    K.box(p, 0.3, 0.17, 0.21, 'card', -0.03, y + 0.085, 0);
    K.label(p, 0.3, 0.11, 'parcel', -0.03, y + 0.085, 0.1062);
    for (const x of [-0.11, 0.07]) {
      K.box(p, 0.008, 0.008, 0.235, 'straw', x, y + 0.174, 0);
      K.box(p, 0.008, y + 0.17, 0.008, 'straw', x, (y + 0.17) / 2, 0.118);
    }
  },
  // a bamboo broom and a long-handled dustpan
  broom(K, p) {
    K.cyl(p, 0.035, 0.09, 0.26, 'straw', -0.08, 0.13, 0, 9);
    K.ring(p, 0.052, 0.008, 'darkWood', -0.08, 0.2, 0).rotation.x = PI / 2;
    K.cyl(p, 0.012, 0.012, 0.82, 'wood', -0.08, 0.66, 0, 7);
    K.box(p, 0.2, 0.015, 0.16, 'blue', 0.12, 0.0075, 0);
    K.box(p, 0.2, 0.12, 0.015, 'blue', 0.12, 0.074, -0.072);
    for (const s of [-1, 1]) K.box(p, 0.012, 0.06, 0.16, 'blue', 0.12 + s * 0.094, 0.044, 0);
    K.cyl(p, 0.01, 0.01, 0.66, 'galv', 0.12, 0.46, -0.072, 6);
    K.box(p, 0.09, 0.024, 0.024, 'blue', 0.12, 0.79, -0.072);
  },
  // two gas bottles chained together
  gas(K, p) {
    for (const s of [-1, 1]) {
      const x = s * 0.095;
      K.cyl(p, 0.088, 0.088, 0.04, 'steel', x, 0.02, 0, 14);
      K.cyl(p, 0.09, 0.09, 0.56, 'cream', x, 0.32, 0, 14);
      const dome = K.ball(p, 0.09, 'cream', x, 0.6, 0); dome.scale.y = 0.55;
      K.cyl(p, 0.055, 0.055, 0.07, 'steel', x, 0.67, 0, 12, true);
      K.cyl(p, 0.018, 0.018, 0.06, 'brass', x, 0.68, 0, 8);
    }
    K.wire(p, [-0.19, 0.43, 0.085], [0.19, 0.43, 0.085], 0.012, 0.006, 'steel');
    K.wire(p, [-0.095, 0.71, 0], [0.095, 0.71, 0], -0.05, 0.008, 'black');
  },
  // an electricity meter on a short post, fed from the ground
  meter(K, p) {
    K.box(p, 0.16, 0.02, 0.12, 'dark', 0, 0.01, 0);
    K.box(p, 0.045, 0.62, 0.045, 'steel', 0, 0.33, -0.02);
    K.box(p, 0.22, 0.28, 0.09, 'cream', 0, 0.76, -0.02);
    K.box(p, 0.25, 0.022, 0.115, 'dark', 0, 0.911, -0.015);
    K.label(p, 0.14, 0.14, 'meter', 0, 0.77, 0.0262);
    for (const [x, c] of [[-0.07, 'galv'], [0.07, 'dark']]) {
      K.cyl(p, 0.013, 0.013, 0.62, c, x, 0.31, -0.02, 7);
      for (const y of [0.18, 0.46]) K.box(p, 0.075, 0.018, 0.02, 'dark', x * 0.6, y, -0.028);
    }
  },
  // a green hose wound on its stand
  hose(K, p) {
    for (const s of [-1, 1]) {
      K.box(p, 0.025, 0.34, 0.025, 'steel', s * 0.15, 0.17, 0);
      K.box(p, 0.05, 0.018, 0.2, 'steel', s * 0.15, 0.009, 0);
    }
    K.cyl(p, 0.035, 0.035, 0.3, 'dark', 0, 0.3, 0, 10).rotation.z = PI / 2;
    for (let i = 0; i < 6; i++) K.ring(p, 0.085 + (i % 2) * 0.012, 0.014, 'green', -0.075 + i * 0.03, 0.3, 0).rotation.y = PI / 2;
    K.wire(p, [0.075, 0.21, 0.04], [0.21, 0.016, 0.08], 0.03, 0.012, 'green');
    K.cyl(p, 0.016, 0.02, 0.07, 'brass', 0.235, 0.016, 0.085, 8).rotation.z = PI / 2;
  },
};

// [kind, x, z, turn]
const FLOOR = [
  // against the shopfronts
  ['bucket', 3.2, -0.38, 0], ['cardboard', -3.45, -0.38, 0], ['meter', -5.8, -0.38, 0], ['meter', 6.65, -0.38, 0],
  ['meter', 8.65, -0.38, 0], ['crates', -9.65, -0.38, 0], ['broom', -9.1, -0.45, 0], ['gas', 14.4, -0.42, 0],
  // along the railing, facing back into the lane
  ['hose', 5.2, 3.14, PI], ['bucket', -4.7, 3.05, PI], ['broom', -11.8, 3.14, PI],
  ['crates', -13.5, 3.05, PI], ['cardboard', 12.6, 3.1, PI],
];

/* ---------- under the canopy ---------- */
// a ventilation duct running from beam to beam, on two straps in each bay: [x from, x to]
const DUCTS = [2.4, 4.8, 7.2, 9.6, 12].flatMap((c) => [[c - 1.15, c + 1.15], [-c - 1.15, -c + 1.15]]);
const DUCT = { y: 2.93, z: 0.255, r: 0.062 };
function duct(K, p, a, b) {
  const { y, z, r } = DUCT;
  const along = (m) => { m.rotation.z = PI / 2; return m; };
  along(K.cyl(p, r, r, b - a, 'galv', (a + b) / 2, y, z, 12));
  for (let x = a + 0.02; x < b; x += 0.66) along(K.cyl(p, r + 0.007, r + 0.007, 0.022, 'steel', x, y, z, 12));
  along(K.cyl(p, r + 0.009, r + 0.009, 0.03, 'steel', b - 0.015, y, z, 12));
  for (const x of [a + 0.25, b - 0.25]) {
    K.ring(p, r + 0.005, 0.005, 'dark', x, y, z).rotation.y = PI / 2;
    K.box(p, 0.012, RY + 0.07 - y - r, 0.012, 'dark', x, (RY + 0.07 + y + r) / 2, z);
  }
}
// coils of spare cable hung from a purlin
const COILS = [[-8.2, 2.66, 1.68], [8.3, 2.66, 1.68]]; // between the tube fittings
function coil(K, p, x, y, z) {
  K.box(p, 0.012, RY - y - 0.085, 0.012, 'steel', x, (RY + y + 0.085) / 2 + 0.012, z);
  for (let i = 0; i < 4; i++) K.ring(p, 0.082 - (i % 2) * 0.01, 0.008, 'black', x - 0.024 + i * 0.016, y, z).rotation.y = PI / 2;
  K.box(p, 0.09, 0.025, 0.035, 'yellow', x, y + 0.078, z);
}

/* ---------- hanging from the open edge ---------- */
const HANG_Z = 2.41, HANG_Y = 2.722; // the underside of the lattice girder, between the runs of louvres
const HANGING = [
  ['bell', -2.25], ['bell', 2.25], ['plate', 3.3], ['plate', -4.9], ['bell', 5.3], ['basket', 6.2], ['bell', 6.85],
  ['plate', -6.8], ['plate', 8.2], ['bell', -9.1], ['basket', -9.85], ['basket', 10.3],
];
const HANGERS = {
  // a wind bell with its paper strip
  bell(K, p) {
    K.wire(p, [0, 0, 0], [0, -0.09, 0], 0, 0.003, 'dark', 2);
    K.ball(p, 0.045, 'blue', 0, -0.13, 0);
    K.cyl(p, 0.044, 0.05, 0.035, 'blue', 0, -0.15, 0, 12, true);
    K.cyl(p, 0.012, 0.012, 0.014, 'brass', 0, -0.082, 0, 8);
    K.wire(p, [0, -0.15, 0], [0, -0.23, 0], 0, 0.002, 'dark', 2);
    K.box(p, 0.045, 0.12, 0.003, 'white', 0, -0.29, 0);
    K.box(p, 0.045, 0.03, 0.0034, 'red', 0, -0.255, 0);
  },
  // "mind your head", a small wooden plate on two cords
  plate(K, p) {
    for (const s of [-1, 1]) K.wire(p, [s * 0.025, 0, 0], [s * 0.025, -0.085, 0], 0, 0.003, 'dark', 2);
    K.box(p, 0.09, 0.18, 0.014, 'darkWood', 0, -0.17, 0);
    for (const s of [-1, 1]) K.label(p, 0.08, 0.16, 'tag', 0, -0.17, s * 0.008).rotation.y = s > 0 ? 0 : PI;
  },
  // a basket of dried greens
  basket(K, p) {
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * PI * 2;
      K.wire(p, [0, 0, 0], [Math.cos(a) * 0.09, -0.19, Math.sin(a) * 0.09], 0, 0.003, 'straw', 2);
    }
    K.cyl(p, 0.1, 0.07, 0.07, 'straw', 0, -0.22, 0, 12);
    K.ring(p, 0.1, 0.008, 'wood', 0, -0.187, 0).rotation.x = PI / 2;
    for (let i = 0; i < 7; i++) K.ball(p, 0.03, i % 2 ? 'leaf' : 'terra', Math.cos(i * 2.4) * 0.05, -0.18, Math.sin(i * 2.4) * 0.05);
  },
};

/* ---------- the street's service wires ---------- */
const POLES = [[-13.5, 4.9], [-5.6, 4.5], [7.4, 4.8], [17.5, 4.5]]; // near poles in city.js: [x, top]
const POLE_Z = 4.15;

function sparrow(K, p, x, y, z, turn) {
  const g = group(p, x, y, z, turn);
  K.ball(g, 0.036, 'feather', 0, 0.038, 0).scale.set(1.35, 1, 1);
  K.ball(g, 0.03, 'belly', 0.015, 0.03, 0).scale.set(1.2, 0.9, 1.05);
  K.ball(g, 0.024, 'feather', 0.042, 0.072, 0);
  K.cyl(g, 0, 0.008, 0.022, 'dark', 0.07, 0.072, 0, 6).rotation.z = -PI / 2;
  K.box(g, 0.055, 0.009, 0.022, 'feather', -0.062, 0.05, 0).rotation.z = -0.35;
}

function wires(K, p) {
  // drops from each pole down to the canopy's gutter
  for (const [x, top] of POLES) {
    for (const [dy, k, dx] of [[0.62, -0.552, -0.9], [1.5, -0.368, 0.7]]) {
      const y = top - dy + 0.14, z = POLE_Z + k, end = [x + dx, RY + 0.13, LAYOUT.roofZ1 + 0.17];
      if (y < RY + 0.2) continue;
      const c = K.wire(p, [x, y, z], end, 0.06, 0.009);
      const bead = c.getPoint(0.12), dir = c.getTangent(0.12);
      for (let i = -1; i <= 1; i++) {
        const m = K.cyl(p, 0.035, 0.035, 0.018, 'white', bead.x + dir.x * i * 0.03, bead.y + dir.y * i * 0.03, bead.z + dir.z * i * 0.03, 8);
        m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
      }
      K.box(p, 0.06, 0.05, 0.05, 'dark', ...end);
    }
  }
  // a lashed telephone bundle slung pole to pole, with its ties and a closure box
  for (let i = 0; i < POLES.length - 1; i++) {
    const [xa, ta] = POLES[i], [xb, tb] = POLES[i + 1];
    const c = K.wire(p, [xa, ta - 1.12, POLE_Z + 0.12], [xb, tb - 1.12, POLE_Z + 0.12], 0.16, 0.022, 'black', 24);
    K.wire(p, [xa, ta - 1.04, POLE_Z + 0.12], [xb, tb - 1.04, POLE_Z + 0.12], 0.13, 0.006, 'steel', 20);
    for (let k = 1; k < 12; k++) {
      const q = c.getPoint(k / 12);
      K.cyl(p, 0.004, 0.004, 0.11, 'steel', q.x, q.y + 0.05, q.z, 3);
    }
    const q = c.getPoint(0.3);
    K.cyl(p, 0.07, 0.07, 0.42, 'dark', q.x, q.y - 0.02, q.z, 10).rotation.z = PI / 2;
    // sparrows on the thin wire above
    const lo = new T.QuadraticBezierCurve3(new T.Vector3(xa, ta - 1.04, POLE_Z + 0.12), new T.Vector3((xa + xb) / 2, (ta + tb) / 2 - 1.04 - 0.26, POLE_Z + 0.12), new T.Vector3(xb, tb - 1.04, POLE_Z + 0.12));
    for (const [t, turn] of [[0.55, 0.2], [0.58, PI - 0.3], [0.66, 0.4]]) {
      const s = lo.getPoint(t);
      sparrow(K, p, s.x, s.y, s.z, turn);
    }
  }
}

export function buildDetail(root) {
  const K = makeKit();
  const all = group(root);
  for (const [kind, x, z, turn] of FLOOR) STANDING[kind](K, group(all, x, 0, z, turn));
  for (const [a, b] of DUCTS) duct(K, all, a, b);
  for (const [x, y, z] of COILS) coil(K, all, x, y, z);
  for (const [kind, x] of HANGING) HANGERS[kind](K, group(all, x, HANG_Y, HANG_Z));
  wires(K, all);
}

/** For checking placement: each piece built by itself, so its boxes can be tested against the street. */
export const parts = { makeKit, STANDING, HANGERS, duct, coil, wires };
