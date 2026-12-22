// The structure of the lane: paving, canopy, columns, railing and the two end gates.
import { T, LAYOUT, JP, MONO, random, tex, fit, mat, glow, lightPool, mesh, box, plane, cyl, ball, cable, group } from './kit.js';
import { weather, setLaneMap } from './surfaces.js';
import { dressPaving, pavingMaps, laneMap } from './surfaces-ground.js';

const { x0: X0, x1: X1, stallZ: SZ, railZ: RZ, roofY: RY, roofZ1: RZ1 } = LAYOUT;
const PI = Math.PI;
const COLUMNS = [-18, -14, -10, -6, -2, 2, 6, 10, 14, 18];
const COLZ = 3.25;
const BEAMS = [];
for (let k = 0; k < 8; k++) BEAMS.push(-(1.2 + k * 2.4), 1.2 + k * 2.4);
BEAMS.sort((a, b) => a - b);

/* ---------- small helpers ---------- */
const flat = (m) => { m.castShadow = false; return m; };
/** A flat decal lying on the floor, its picture's top toward -Z, then turned about Y. */
const lay = (m, turn = 0) => { m.rotation.set(-PI / 2, 0, turn); m.castShadow = false; return m; };
const turnY = (m, a) => { m.rotation.y = a; return m; };
/** A rod running along the lane (X). */
const railX = (p, r, len, m, x, y, z, seg = 8) => { const c = cyl(p, r, len, m, x, y, z, seg); c.rotation.z = PI / 2; return c; };
/** A rod running across the lane (Z). */
const railZ_ = (p, r, len, m, x, y, z, seg = 8) => { const c = cyl(p, r, len, m, x, y, z, seg); c.rotation.x = PI / 2; return c; };

const UP = new T.Vector3(0, 1, 0);
/** A square bar between two points. */
function strut(p, a, b, t, m) {
  const d = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = Math.round(d.length() * 1000) / 1000;
  const s = box(p, t, len, t, m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  s.quaternion.setFromUnitVectors(UP, d.normalize());
  return s;
}

/** A plane showing one rectangle [x, y, w, h] (canvas pixels) of an atlas of size aw x ah. */
const cellGeo = new Map();
function cell(p, w, h, m, [cx, cy, cw, ch], aw, ah, x, y, z) {
  const key = `${w},${h},${cx},${cy},${cw},${ch},${aw},${ah}`;
  let g = cellGeo.get(key);
  if (!g) {
    g = new T.PlaneGeometry(w, h);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, (cx + uv.getX(i) * cw) / aw, 1 - (cy + (1 - uv.getY(i)) * ch) / ah);
    }
    cellGeo.set(key, g);
  }
  return mesh(p, g, m, x, y, z);
}

function speckle(g, w, h, r, n, colors, s0 = 1, s1 = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(r() * colors.length) | 0];
    const s = s0 + r() * (s1 - s0);
    g.fillRect(r() * w, r() * h, s, s);
  }
}
function blot(g, x, y, rad, rgb, a) {
  const grad = g.createRadialGradient(x, y, 0, x, y, rad);
  grad.addColorStop(0, `rgba(${rgb},${a})`);
  grad.addColorStop(0.6, `rgba(${rgb},${a * 0.6})`);
  grad.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = grad;
  g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
}

/* ---------- materials and textures ---------- */
function makeMaterials() {
  const r = random(911);
  const steelMap = tex(256, 256, (g) => {
    g.fillStyle = '#c9c9c9'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 60; i++) blot(g, r() * 256, r() * 256, 10 + r() * 40, r() < 0.5 ? '255,255,255' : '60,50,40', 0.18);
    speckle(g, 256, 256, r, 700, ['rgba(120,60,20,.45)', 'rgba(0,0,0,.3)', 'rgba(255,255,255,.25)']);
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(70,40,20,.16)'; g.fillRect(r() * 256, r() * 200, 1 + r() * 2, 20 + r() * 60); }
  });
  const concreteMap = tex(512, 128, (g) => {
    g.fillStyle = '#a49d93'; g.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 90; i++) blot(g, r() * 512, r() * 128, 8 + r() * 40, r() < 0.5 ? '230,222,205' : '60,54,46', 0.22);
    speckle(g, 512, 128, r, 3000, ['rgba(0,0,0,.25)', 'rgba(255,255,255,.2)'], 1, 2.5);
    g.fillStyle = 'rgba(40,34,28,.6)'; g.fillRect(0, 0, 3, 128);
  });
  const M = {
    steel: mat('#3a4044', { map: steelMap, roughness: 0.52, metalness: 0.55 }),
    steelLight: mat('#8b9296', { map: steelMap, roughness: 0.45, metalness: 0.6 }),
    column: mat('#47565a', { map: steelMap, roughness: 0.5, metalness: 0.4 }),
    dark: mat('#1d2023', { roughness: 0.6, metalness: 0.35 }),
    black: mat('#111213', { roughness: 0.75 }),
    galv: mat('#a9adae', { map: steelMap, roughness: 0.38, metalness: 0.75 }),
    white: mat('#d9d6cc', { roughness: 0.5 }),
    cream: mat('#cfc3a4', { map: steelMap, roughness: 0.55 }),
    red: mat('#a5362b', { roughness: 0.5 }),
    vermilion: mat('#c4432a', { map: steelMap, roughness: 0.45 }),
    green: mat('#2f6150', { roughness: 0.5 }),
    yellow: mat('#d9a521', { roughness: 0.55 }),
    navy: mat('#26344d', { roughness: 0.45 }),
    wood: mat('#5a3d2a', { roughness: 0.7 }),
    stone: mat('#8e887c', { map: concreteMap, roughness: 0.9 }),
    concrete: mat('#ffffff', { map: concreteMap, roughness: 0.82 }),
    leafA: mat('#4f6a32', { roughness: 0.85 }),
    leafB: mat('#7b7a2c', { roughness: 0.85 }),
    leafC: mat('#b5782a', { roughness: 0.85 }),
  };
  for (const [kind, names] of [
    ['steel', ['steel', 'steelLight', 'dark']], ['paint', ['column', 'cream', 'red', 'vermilion', 'green', 'yellow', 'navy', 'white']],
    ['galv', ['galv']], ['wood', ['wood']], ['stone', ['stone']], ['concrete', ['concrete']],
  ]) for (const n of names) weather(M[n], kind);
  return M;
}

/* ======================================================================== floor */
function floor(p, M) {
  const S = 1024, depth = RZ - SZ, cols = 8, rows = 10;
  const tw = S / cols, th = S / rows;
  // the same layout drives colour, height and roughness
  const tiles = [];
  const rt = random(31);
  for (let j = 0; j < rows; j++) {
    for (let i = -1; i < cols; i++) {
      tiles.push({ x: i * tw + (j % 2) * tw / 2, y: j * th, v: rt(), warm: rt(), chip: rt() });
    }
  }
  const each = (fn) => tiles.forEach((t) => {
    fn(t, t.x);
    if (t.x < 0) fn(t, t.x + S);
  });
  const rc = random(57);
  const stains = Array.from({ length: 70 }, () => ({ x: rc() * S, y: rc() * S, r: 8 + rc() * rc() * 90, a: 0.1 + rc() * 0.22 }));

  const albedo = tex(S, S, (g) => {
    g.fillStyle = '#4b453f'; g.fillRect(0, 0, S, S);
    each((t, x) => {
      const l = 108 + (t.v - 0.5) * 30, w = (t.warm - 0.5) * 16;
      g.fillStyle = `rgb(${l + 8 + w},${l},${l - 8 - w * 0.6})`;
      if (t.v > 0.93) g.fillStyle = `rgb(${l + 20},${l - 8},${l - 26})`; // the odd brick-red replacement slab
      g.fillRect(x + 2.5, t.y + 2.5, tw - 5, th - 5);
      g.fillStyle = 'rgba(255,240,218,.16)'; g.fillRect(x + 2.5, t.y + 2.5, tw - 5, 2);
      g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x + 2.5, t.y + th - 5, tw - 5, 2.5);
      if (t.chip > 0.86) {
        g.strokeStyle = 'rgba(30,24,20,.55)'; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(x + 4, t.y + t.chip * th * 0.8); g.lineTo(x + tw * 0.4, t.y + th * 0.5); g.lineTo(x + tw * 0.55, t.y + th - 4); g.stroke();
      }
    });
    speckle(g, S, S, rc, 26000, ['rgba(30,22,16,.3)', 'rgba(255,238,212,.22)', 'rgba(90,60,40,.25)'], 1, 2.6);
    for (const s of stains) blot(g, s.x, s.y, s.r, '35,26,20', s.a);
    for (let i = 0; i < 30; i++) blot(g, rc() * S, S * (0.3 + rc() * 0.45), 40 + rc() * 70, '235,215,185', 0.09); // foot wear
    for (let i = 0; i < 110; i++) { // chewing gum
      g.fillStyle = rc() < 0.6 ? 'rgba(40,34,30,.7)' : 'rgba(190,180,165,.6)';
      g.beginPath(); g.ellipse(rc() * S, rc() * S, 2 + rc() * 3.5, 2 + rc() * 2.5, rc() * 3, 0, PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(20,16,14,.16)'; g.lineWidth = 3;
    for (let i = 0; i < 26; i++) { // scuffs
      const x = rc() * S, y = rc() * S;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 30, y + (rc() - 0.5) * 30, x + 30 + rc() * 50, y + (rc() - 0.5) * 30); g.stroke();
    }
    dressPaving(g, S, tiles, tw, th);
  });
  const { normal, roughness } = pavingMaps(S, tiles, tw, th);
  setLaneMap(laneMap());
  const paving = weather(mat('#ffffff', { map: albedo, normalMap: normal, roughnessMap: roughness, roughness: 0.95, metalness: 0.04 }), 'paving');

  for (let i = 0; i < 10; i++) {
    lay(plane(p, 4, depth, paving, X0 + 2 + i * 4, 0, (SZ + RZ) / 2), i % 2 ? PI : 0);
  }
  // a plinth under the slab so the edge of the deck is not paper thin when seen from the city
  for (let i = 0; i < 10; i++) box(p, 4, 0.3, depth + 0.08, M.stone, X0 + 2 + i * 4, -0.152, (SZ + RZ) / 2 + 0.02);
}

function tactile(p, M) {
  const Z = 1.35;
  const base = weather(mat('#c99a1e', { roughness: 0.6 }), 'tactile');
  const bump = weather(mat('#e4b52a', { roughness: 0.48 }), 'tactile');
  const dotGeo = new T.CylinderGeometry(0.013, 0.02, 0.008, 9);
  const n = Math.floor((X1 - X0) / 0.3);
  const junctions = new Set([-19.5, -12, -6, 0, 6, 12, 19.5].map((x) => Math.round((x - X0 - 0.15) / 0.3)));
  for (let i = 0; i < n; i++) {
    const x = X0 + 0.15 + i * 0.3;
    flat(box(p, 0.294, 0.007, 0.3, base, x, 0.0035, Z));
    if (junctions.has(i)) {
      for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) flat(mesh(p, dotGeo, bump, x - 0.116 + a * 0.058, 0.011, Z - 0.116 + b * 0.058));
    } else {
      for (let k = 0; k < 4; k++) {
        const z = Z - 0.11 + k * 0.073;
        flat(box(p, 0.25, 0.004, 0.028, bump, x, 0.009, z));
        flat(box(p, 0.236, 0.003, 0.017, bump, x, 0.0122, z));
      }
    }
  }
}

function drains(p, M) {
  const grateMap = tex(512, 64, (g) => {
    g.fillStyle = '#5d5c58'; g.fillRect(0, 0, 512, 64);
    for (let x = 6; x < 512; x += 16) { g.fillStyle = '#0c0b0a'; g.fillRect(x, 9, 8, 46); g.fillStyle = '#8d8a82'; g.fillRect(x + 8, 9, 2, 46); }
    g.fillStyle = '#8b877f'; g.fillRect(0, 2, 512, 3); g.fillRect(0, 59, 512, 3);
    const r = random(5);
    speckle(g, 512, 64, r, 500, ['rgba(110,60,20,.5)', 'rgba(0,0,0,.35)']);
    for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? '#8a6a24' : '#4a3a20'; g.fillRect(r() * 512, 12 + r() * 40, 3 + r() * 5, 2 + r() * 3); }
  });
  const grate = weather(mat('#ffffff', { map: grateMap, roughness: 0.45, metalness: 0.5 }), 'ironwork');
  for (const z of [-0.45, 3.1]) {
    for (let i = 0; i < 40; i++) lay(plane(p, 1, 0.15, grate, X0 + 0.5 + i, 0.0025, z));
    for (const s of [-1, 1]) for (let i = 0; i < 10; i++) flat(box(p, 4, 0.006, 0.014, M.galv, X0 + 2 + i * 4, 0.003, z + s * 0.083));
  }
  // manholes and square inspection lids
  const lid = tex(256, 256, (g) => {
    g.fillStyle = '#55504a'; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = '#8c857a'; g.lineWidth = 9;
    for (const rad of [118, 92]) { g.beginPath(); g.arc(128, 128, rad, 0, PI * 2); g.stroke(); }
    g.fillStyle = '#807a70';
    for (let k = 0; k < 10; k++) { // blossom pattern
      const a = k / 10 * PI * 2;
      g.beginPath(); g.ellipse(128 + Math.cos(a) * 62, 128 + Math.sin(a) * 62, 22, 10, a, 0, PI * 2); g.fill();
    }
    g.beginPath(); g.arc(128, 128, 34, 0, PI * 2); g.fill();
    g.fillStyle = '#2c2925'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, '夕凪', 128, 128, 56, 26);
    speckle(g, 256, 256, random(6), 900, ['rgba(0,0,0,.35)', 'rgba(150,90,40,.35)', 'rgba(255,255,255,.2)']);
  });
  const lidMat = weather(mat('#ffffff', { map: lid, roughness: 0.42, metalness: 0.55 }), 'ironwork');
  const disc = new T.CircleGeometry(0.29, 28);
  for (const [x, z] of [[-3.4, 2.1], [4.7, 0.45], [-11.2, 0.7], [12.6, 2.3], [-17, 2]]) lay(mesh(p, disc, lidMat, x, 0.0028, z), x);
  const sq = weather(mat('#77746d', { map: grateMap, roughness: 0.4, metalness: 0.6 }), 'ironwork');
  for (const [x, z] of [[2.55, 2.25], [-7.9, 2.55], [8.8, 0.42], [15.5, 0.6]]) {
    lay(plane(p, 0.42, 0.42, M.galv, x, 0.002, z));
    lay(plane(p, 0.36, 0.36, sq, x, 0.0032, z));
  }
}

function markingsAndLitter(p) {
  const A = 1024;
  const cells = {
    arrowL: [0, 0, 256, 256], feet: [256, 0, 256, 256], wait: [512, 0, 512, 128], walk: [512, 128, 512, 128],
    queue: [0, 256, 512, 128], stop: [512, 256, 256, 256], nosmoke: [768, 256, 256, 256], line: [0, 384, 512, 64],
    exit: [0, 512, 512, 160],
  };
  const atlas = tex(A, A, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const white = 'rgba(233,228,214,.9)', yellow = 'rgba(226,172,38,.92)';
    g.fillStyle = white; // arrow
    g.beginPath(); g.moveTo(20, 128); g.lineTo(120, 40); g.lineTo(120, 92); g.lineTo(236, 92); g.lineTo(236, 164); g.lineTo(120, 164); g.lineTo(120, 216); g.fill();
    for (const x of [340, 430]) { // footprints
      g.beginPath(); g.ellipse(x, 100, 30, 52, 0, 0, PI * 2); g.fill();
      g.beginPath(); g.ellipse(x, 190, 22, 24, 0, 0, PI * 2); g.fill();
    }
    g.fillStyle = yellow; fit(g, '足元にご注意', 768, 68, 490, 76);
    g.fillStyle = white; fit(g, '左側通行にご協力ください', 768, 192, 490, 46);
    g.strokeStyle = yellow; g.lineWidth = 10; g.strokeRect(12, 268, 488, 104);
    g.fillStyle = yellow; fit(g, 'ここに並んでください  QUEUE', 256, 322, 460, 40);
    g.fillStyle = white; g.beginPath(); g.arc(640, 384, 112, 0, PI * 2); g.fill();
    g.fillStyle = 'rgba(170,48,36,.95)'; g.beginPath(); g.arc(640, 384, 96, 0, PI * 2); g.fill();
    g.fillStyle = white; fit(g, '止まれ', 640, 386, 160, 60);
    g.strokeStyle = 'rgba(170,48,36,.95)'; g.lineWidth = 20;
    g.beginPath(); g.arc(896, 384, 100, 0, PI * 2); g.moveTo(826, 314); g.lineTo(966, 454); g.stroke();
    g.fillStyle = white; fit(g, '禁煙', 896, 384, 140, 56);
    g.fillStyle = white; g.fillRect(0, 404, 512, 24);
    g.fillStyle = 'rgba(46,112,88,.92)'; g.fillRect(8, 520, 496, 144);
    g.fillStyle = white; fit(g, '← 夕凪坂駅  STATION →', 256, 592, 460, 46);
    // wear the paint away
    g.globalCompositeOperation = 'destination-out';
    speckle(g, A, 672, random(12), 9000, ['rgba(0,0,0,.55)', 'rgba(0,0,0,.9)', 'rgba(0,0,0,.3)'], 1.5, 5);
    g.globalCompositeOperation = 'source-over';
  });
  const paint = mat('#ffffff', { map: atlas, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 });
  const put = (name, w, h, x, z, turn = 0) => lay(cell(p, w, h, paint, cells[name], A, A, x, 0.0015, z), turn);
  put('wait', 1.5, 0.375, 0, 1.78);
  put('feet', 0.42, 0.42, 0, 2.22);
  put('queue', 1.4, 0.35, -2.9, 0.97);
  put('queue', 1.4, 0.35, 3.3, 0.97);
  // these read along the direction of travel
  for (const [x, dir] of [[-2.45, 1], [3.45, -1], [-9.5, 1], [9.5, -1], [-16, 1], [16, -1]]) put('arrowL', 0.55, 0.55, x, 2.25, dir > 0 ? 0 : PI);
  put('walk', 1.2, 0.3, 5.2, 2.14, -PI / 2);
  put('walk', 1.2, 0.3, -5.6, 2.14, PI / 2);
  put('exit', 0.95, 0.3, 10.7, 0.68, -PI / 2);
  put('exit', 0.95, 0.3, -12.3, 0.68, PI / 2);
  put('stop', 0.6, 0.6, 17.6, 2.1, -PI / 2);
  put('stop', 0.6, 0.6, -17.6, 2.1, PI / 2);
  put('nosmoke', 0.5, 0.5, 7.4, 2.5, -PI / 2);
  put('nosmoke', 0.5, 0.5, -13.3, 2.45, PI / 2);
  for (let x = -18.5; x < 19; x += 1.7) if (Math.abs(x) > 2.4) put('line', 0.9, 0.07, x, -0.22);

  // fallen leaves, ticket stubs, receipts
  const litterMap = tex(512, 256, (g) => {
    const cs = ['#d9a52c', '#b8641f', '#a9351f', '#8a7a2a'];
    for (let i = 0; i < 4; i++) {
      g.save(); g.translate(64 + i * 128, 64);
      g.fillStyle = cs[i];
      g.beginPath();
      if (i === 0) { // ginkgo fan
        g.moveTo(0, 36); g.quadraticCurveTo(-60, 0, -40, -36); g.quadraticCurveTo(-18, -52, -3, -30); g.lineTo(0, -16); g.lineTo(3, -30); g.quadraticCurveTo(18, -52, 40, -36); g.quadraticCurveTo(60, 0, 0, 36);
      } else {
        const pts = 5 + (i % 2) * 2;
        for (let k = 0; k <= pts * 2; k++) {
          const a = k / (pts * 2) * PI * 2 - PI / 2, rr = k % 2 ? 20 : 50 - (i === 3 ? 10 : 0);
          g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
      }
      g.fill();
      g.strokeStyle = 'rgba(80,40,10,.7)'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 56); g.lineTo(0, -24); g.stroke();
      g.restore();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const stub = (x, bg, a, b) => {
      g.fillStyle = bg; g.fillRect(x + 6, 164, 116, 66);
      g.fillStyle = '#3a3430'; fit(g, a, x + 64, 184, 100, 20); fit(g, b, x + 64, 210, 100, 18, MONO);
    };
    stub(0, '#e9c9a0', '夕凪坂→琴ノ浜', '¥210'); stub(128, '#cfe0d8', '入場券', '¥150');
    stub(256, '#eeeae0', 'ご利用明細', '0427-31'); stub(384, '#f0d66a', '福引き券', 'No.0816');
  });
  const litter = mat('#ffffff', { map: litterMap, alphaTest: 0.5, roughness: 0.8, side: T.DoubleSide });
  const r = random(204);
  const drop = (i, x, z, s) => {
    const c = [(i % 4) * 128, i < 4 ? 0 : 128, 128, 128];
    lay(cell(p, s, s, litter, c, 512, 256, x, 0.004 + r() * 0.012, z), r() * PI * 2);
  };
  for (let i = 0; i < 260; i++) { // leaves collect along the drains and the kerb
    const edge = r() < 0.72;
    const x = X0 + r() * (X1 - X0);
    const z = edge ? (r() < 0.45 ? -0.45 : 3.12) + (r() - 0.5) * 0.3 : -0.3 + r() * 3.4;
    drop((r() * 4) | 0, x, z, 0.07 + ((r() * 4) | 0) * 0.015);
  }
  for (let i = 0; i < 46; i++) drop(4 + ((r() * 4) | 0), X0 + r() * 40, -0.3 + r() * 3.3, i % 2 ? 0.075 : 0.095);
  for (const [x, z] of [[-0.7, 1.9], [0.9, 1.1], [1.25, 2.2], [-1.5, 0.95], [0.35, 2.45], [-2.1, 1.7]]) drop((r() * 4) | 0, x, z, 0.11);
}

/* ======================================================================== canopy */
function corrugated(x0, x1, z0, z1, y) {
  const period = 0.152, per = 6, step = period / per;
  const n = Math.max(1, Math.round((x1 - x0) / step));
  const pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), index = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, h = y + Math.sin(x / period * PI * 2) * 0.018;
    pos.set([x, h, z0, x, h, z1], i * 6);
    uv.set([x / 2.4, 0, x / 2.4, 1], i * 4);
    if (i < n) { const a = i * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function roofSheet(p, M) {
  const r = random(44);
  const sheetMap = tex(512, 512, (g) => {
    g.fillStyle = '#8d9390'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 90; i++) blot(g, r() * 512, r() * 512, 10 + r() * 60, r() < 0.65 ? '110,62,30' : '220,225,220', 0.25);
    for (let i = 0; i < 80; i++) { g.fillStyle = 'rgba(96,54,26,.2)'; g.fillRect(r() * 512, r() * 400, 2 + r() * 3, 30 + r() * 120); }
    g.fillStyle = 'rgba(30,30,30,.55)'; g.fillRect(0, 250, 512, 3);
    for (let x = 8; x < 512; x += 32) for (const y of [16, 240, 268, 496]) { g.beginPath(); g.arc(x, y, 3, 0, PI * 2); g.fill(); }
  }, { repeat: [1, 1] });
  const sheet = weather(mat('#8a8f92', { map: sheetMap, roughness: 0.55, metalness: 0.45, side: T.DoubleSide }), 'roof');
  const skyMap = tex(128, 512, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#e9c89a'); grad.addColorStop(1, '#ffe4b4');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 512);
    for (let x = 0; x < 128; x += 16) { g.fillStyle = 'rgba(120,80,40,.28)'; g.fillRect(x, 0, 4, 512); g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 8, 0, 3, 512); }
    for (let i = 0; i < 40; i++) blot(g, r() * 128, r() * 512, 6 + r() * 26, '100,70,40', 0.35);
    for (let i = 0; i < 24; i++) { g.fillStyle = 'rgba(90,60,25,.55)'; g.beginPath(); g.ellipse(r() * 128, r() * 512, 3 + r() * 6, 2 + r() * 3, r() * 3, 0, PI * 2); g.fill(); }
  });
  const sky = glow('#ffffff', 1.15, { map: skyMap, side: T.DoubleSide });
  const z0 = SZ - 0.05, z1 = RZ1 + 0.06, y = RY + 0.075, zm = (z0 + z1) / 2;

  // alternate runs of sheet with skylights and open slats
  const openings = [[-17.1, 0.2, 0], [-13.9, 0.55, 1], [-9.5, 0.16, 0], [-7.2, 0.55, 1], [-4.2, 0.18, 0], [-2.4, 0.6, 1], [2.4, 0.6, 1], [4.5, 0.18, 0], [7.2, 0.55, 1], [9.7, 0.16, 0], [12, 0.55, 1], [16.8, 0.2, 0]];
  let at = X0;
  const run = (a, b) => {
    for (let s = a; s < b - 0.01; s += 2) mesh(p, corrugated(s, Math.min(s + 2, b), z0, z1, y), sheet);
  };
  for (const [x, w, isSky] of openings) {
    run(at, x - w / 2);
    at = x + w / 2;
    for (const s of [-1, 1]) box(p, 0.035, 0.05, z1 - z0, M.steel, x + s * w / 2, y - 0.01, zm);
    if (isSky) {
      lay(plane(p, w, z1 - z0 - 0.1, sky, x, y + 0.012, zm));
      for (let z = z0 + 0.5; z < z1; z += 0.55) box(p, w, 0.018, 0.022, M.steel, x, y - 0.008, z);
    } else {
      for (let z = z0 + 0.15; z < z1; z += 0.3) box(p, w, 0.012, 0.05, M.steel, x, y, z);
    }
  }
  run(at, X1);
}

function canopy(p, M) {
  roofSheet(p, M);
  const len = X1 - X0, seg = 8, nseg = len / seg;
  const along = (fn) => { for (let i = 0; i < nseg; i++) fn(X0 + seg / 2 + i * seg); };

  // purlins
  for (const z of [-0.52, 0.22, 0.95, 1.68, 2.34]) along((x) => {
    box(p, seg, 0.012, 0.07, M.steel, x, RY + 0.048, z);
    box(p, seg, 0.05, 0.012, M.steel, x, RY + 0.02, z - 0.03);
    box(p, seg, 0.01, 0.045, M.steel, x, RY - 0.006, z - 0.012);
  });

  // I-beams across the lane
  const z0 = SZ, z1 = RZ1;
  for (const x of BEAMS) {
    const L = z1 - z0, zm = (z0 + z1) / 2;
    box(p, 0.09, 0.014, L, M.steel, x, RY - 0.017, zm);
    box(p, 0.014, 0.14, L, M.steel, x, RY - 0.094, zm);
    box(p, 0.09, 0.014, L, M.steel, x, RY - 0.171, zm);
    for (const z of [z0 + 0.2, 1.0, z1 - 0.2]) {
      box(p, 0.08, 0.14, 0.012, M.steel, x, RY - 0.094, z); // stiffeners
      for (const s of [-1, 1]) ball(p, 0.009, M.galv, x + s * 0.028, RY - 0.18, z, 6);
    }
    box(p, 0.13, 0.18, 0.02, M.steelLight, x, RY - 0.095, z0 + 0.01);
    box(p, 0.11, 0.2, 0.015, M.steelLight, x, RY - 0.1, z1);
  }

  // open-side lattice girder, gutter and fascia
  const bot = 2.74, top = 2.99, tz = RZ1 - 0.03;
  along((x) => {
    box(p, seg, 0.035, 0.035, M.steel, x, top, tz);
    box(p, seg, 0.035, 0.035, M.steel, x, bot, tz);
    box(p, seg, 0.015, 0.13, M.galv, x, RY + 0.015, RZ1 + 0.1);
    box(p, seg, 0.11, 0.012, M.column, x, RY + 0.065, RZ1 + 0.165);
    box(p, seg, 0.025, 0.02, M.galv, x, RY + 0.125, RZ1 + 0.17);
  });
  for (let x = X0; x < X1 - 0.01; x += 0.4) {
    const up = Math.round((x - X0) / 0.4) % 2 === 0;
    strut(p, [x, up ? bot : top, tz], [x + 0.4, up ? top : bot, tz], 0.018, M.steel);
    if (up) box(p, 0.022, top - bot, 0.022, M.steel, x, (top + bot) / 2, tz);
  }
  // back girder, kept shallow so the shop signs stay visible
  along((x) => {
    box(p, seg, 0.03, 0.03, M.steel, x, RY - 0.02, SZ + 0.04);
    box(p, seg, 0.03, 0.03, M.steel, x, RY - 0.15, SZ + 0.04);
  });
  for (let x = X0; x < X1 - 0.01; x += 0.26) {
    const up = Math.round((x - X0) / 0.26) % 2 === 0;
    strut(p, [x, up ? RY - 0.15 : RY - 0.02, SZ + 0.04], [x + 0.26, up ? RY - 0.02 : RY - 0.15, SZ + 0.04], 0.012, M.steel);
  }
  // timber louvres hanging from the open edge: the low sun stripes the shopfronts through them
  for (const [a, b] of [[-17, -14.5], [-12.6, -10.4], [-8.6, -5.2], [-4.6, -2.6], [2.6, 4.8], [7.2, 9.6], [11.4, 13.6], [15, 17.4]]) {
    for (let x = a; x <= b; x += 0.11) box(p, 0.035, 0.24, 0.022, M.wood, x, 2.61, tz + 0.04);
    for (const y of [2.72, 2.5]) box(p, b - a + 0.08, 0.02, 0.03, M.dark, (a + b) / 2, y, tz + 0.02);
  }

  // cable tray with its bundle
  const trayY = 2.84, trayZ = 0.06;
  for (const s of [-1, 1]) along((x) => box(p, seg, 0.05, 0.012, M.galv, x, trayY, trayZ + s * 0.11));
  for (let x = X0 + 0.1; x < X1; x += 0.25) box(p, 0.025, 0.01, 0.22, M.galv, x, trayY - 0.02, trayZ);
  const cables = [[-0.06, M.black, 0.014], [-0.015, M.black, 0.01], [0.025, M.navy, 0.009], [0.06, M.yellow, 0.007]];
  for (const [dz, m, r] of cables) along((x) => railX(p, r, seg, m, x, trayY - 0.006, trayZ + dz, 5));
  for (const x of BEAMS) for (const s of [-1, 1]) box(p, 0.012, RY - 0.18 - trayY + 0.04, 0.012, M.galv, x, (RY - 0.18 + trayY - 0.04) / 2, trayZ + s * 0.12);

  // conduits
  for (const [z, y, r, m] of [[0.6, 2.862, 0.016, M.galv], [0.66, 2.862, 0.011, M.galv], [2.14, 2.862, 0.014, M.cream], [2.2, 2.862, 0.02, M.galv]]) {
    along((x) => railX(p, r, seg, m, x, y, z, 7));
    for (const x of BEAMS) { box(p, 0.03, 0.045, r * 2 + 0.014, M.dark, x + 0.02, y + 0.012, z); }
    for (let x = X0 + 3.1; x < X1; x += 6.2) railX(p, r + 0.006, 0.07, M.steelLight, x, y, z, 7); // couplers
  }
  const r = random(61);
  for (let i = 0; i < 15; i++) { // junction boxes and their drops
    const x = BEAMS[i] + (r() < 0.5 ? -1 : 1) * (0.25 + r() * 0.5);
    const z = r() < 0.5 ? 0.63 : 2.17;
    box(p, 0.2, 0.09, 0.15, r() < 0.3 ? M.cream : M.steelLight, x, 2.88, z);
    box(p, 0.17, 0.008, 0.12, M.galv, x, 2.832, z);
    cable(p, [x + 0.08, 2.86, z], [BEAMS[i], 2.9, z + 0.35], 0.06, 0.006, M.black);
    cable(p, [x - 0.08, 2.87, z], [x - 0.55, trayY, trayZ + 0.06], 0.07, 0.006, M.black);
  }
  for (let i = 0; i < BEAMS.length - 1; i++) {
    cable(p, [BEAMS[i], 2.92, 1.95], [BEAMS[i + 1], 2.92, 1.98], 0.05 + r() * 0.07, 0.006, M.black);
    if (i % 2) cable(p, [BEAMS[i], 2.93, -0.2], [BEAMS[i + 1], 2.93, -0.25], 0.04 + r() * 0.08, 0.008, M.black);
  }
}

function tubes(p, M) {
  const tube = glow('#fff1d6', 3);
  // every third tube is a street lamp and stays on at midnight; the rest (and their pools) go out
  const off = tube.clone();
  off.userData.late = 0.05;
  const offPools = new Map();
  const out = (pool) => {
    let m = offPools.get(pool.material);
    if (!m) { offPools.set(pool.material, (m = pool.material.clone())); m.userData.late = 0.1; }
    pool.material = m;
  };
  const Z = 1.6, Y = 2.765;
  for (let k = -8; k <= 8; k++) {
    const x = k * 2.4;
    if (Math.abs(x) > 19.3) continue;
    box(p, 1.26, 0.045, 0.16, M.white, x, Y + 0.05, Z);
    box(p, 1.18, 0.02, 0.09, M.steelLight, x, Y + 0.082, Z);
    for (const s of [-1, 1]) {
      flat(railX(p, 0.016, 1.14, k % 3 ? off : tube, x, Y + 0.008, Z + s * 0.038, 8));
      box(p, 0.035, 0.05, 0.13, M.galv, x + s * 0.6, Y + 0.018, Z);
      box(p, 0.01, RY - Y - 0.05, 0.01, M.galv, x + s * 0.46, (RY + Y + 0.05) / 2, Z);
    }
    if (Math.abs(x) < 15) {
      const pool = lightPool(p, 2.4, 2.2, 0xffe6bd, 0.07);
      lay(pool).position.set(x, 0.006, 1.45);
      const up = lightPool(p, 1.7, 0.55, 0xffe6bd, 0.1); // spill on the sheet above
      up.rotation.x = PI / 2; up.position.set(x, RY + 0.045, Z);
      if (k % 3) { out(pool); out(up); }
    }
  }
}

/* ---------- hanging things ---------- */
/** Two rods from the roof down to a hanging unit whose top is at `top`, spread along Z. */
function hangers(p, M, x, z, spread, top) {
  for (const s of [-1, 1]) {
    box(p, 0.016, RY - top, 0.016, M.galv, x, (RY + top) / 2, z + s * spread);
    box(p, 0.07, 0.012, 0.07, M.galv, x, RY - 0.006, z + s * spread);
  }
}

function ledBoards(p, M) {
  const boards = [
    [3.72, 1.15, '琴ノ浜線 のりば', [['17:42', '各停', '琴ノ浜', '1'], ['17:49', '急行', '朝霧台', '2'], ['17:55', '各停', '星見ヶ丘', '1']]],
    [-6.12, 1.2, '鈴掛バスのりば', [['17:45', '03系', '灯台前', 'A'], ['17:58', '11系', '夕凪団地', 'B'], ['18:10', '03系', '灯台前', 'A']]],
    [10.92, 1.15, '朝霧線 のりば', [['17:44', '快速', '白波港', '3'], ['17:52', '各停', '朝霧台', '4'], ['18:03', '各停', '白波港', '3']]],
  ];
  boards.forEach(([x, z, title, rows], n) => {
    const map = tex(512, 160, (g) => {
      g.fillStyle = '#070808'; g.fillRect(0, 0, 512, 160);
      g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillStyle = '#f2efe4'; fit(g, title, 14, 20, 320, 24);
      g.textAlign = 'right'; g.fillStyle = '#ff9a2a'; fit(g, '17:40', 498, 20, 120, 24, MONO);
      g.fillStyle = '#333a3a'; g.fillRect(8, 37, 496, 2);
      g.textAlign = 'left';
      rows.forEach(([time, kind, dest, track], i) => {
        const y = 60 + i * 34;
        g.fillStyle = '#ffb43c'; fit(g, time, 14, y, 90, 28, MONO);
        g.fillStyle = kind === '各停' ? '#7ee07a' : '#ff6a50'; fit(g, kind, 120, y, 80, 27);
        g.fillStyle = '#ffd27a'; fit(g, dest, 224, y, 200, 29);
        g.fillStyle = '#8fd4ff'; fit(g, track, 470, y, 34, 28, MONO);
      });
      g.fillStyle = '#ff9a2a'; fit(g, n === 1 ? 'お忘れ物にご注意ください' : 'まもなく電車がまいります　黄色い線の内側へ', 14, 150, 484, 15);
      g.fillStyle = 'rgba(0,0,0,.55)'; // dot matrix
      for (let i = 0; i < 512; i += 3) g.fillRect(i, 0, 1, 160);
      for (let j = 0; j < 160; j += 3) g.fillRect(0, j, 512, 1);
    });
    const screen = glow('#ffffff', 2.1, { map });
    box(p, 0.11, 0.37, 1.14, M.black, x, 2.66, z);
    box(p, 0.15, 0.03, 1.18, M.dark, x, 2.86, z);
    for (const s of [-1, 1]) turnY(plane(p, 1.06, 0.31, screen, x + s * 0.0565, 2.66, z), s * PI / 2);
    hangers(p, M, x, z, 0.42, 2.87);
  });
}

function wayfinding(p, M) {
  const AW = 1024, AH = 1024, H = 204;
  const signs = [
    (g) => { panel(g, '#f0c22c', '#17140f'); txt(g, '←', 80, 102, 100, 120); txt(g, '夕凪坂駅 北口', 560, 74, 780, 92); txt(g, 'Yunagizaka Sta. North Exit', 560, 160, 780, 44); },
    (g) => { panel(g, '#f4f2ea', '#1c2430'); chip(g, '#2f8f6a', 'K', 110); txt(g, '琴ノ浜線 のりば 1·2', 600, 74, 780, 88); txt(g, 'Kotonohama Line  Platforms', 600, 160, 780, 42); },
    (g) => { panel(g, '#14495a', '#f2efe4'); txt(g, '鈴掛横丁', 370, 82, 660, 106); txt(g, 'Suzukake Alley', 370, 164, 500, 36); txt(g, '→', 900, 102, 160, 130); g.fillStyle = '#e9a13c'; g.fillRect(730, 30, 8, 144); },
    (g) => { panel(g, '#f4f2ea', '#1c2430'); chip(g, '#c4512c', 'A', 110); txt(g, '朝霧線・バスのりば', 590, 74, 780, 86); txt(g, 'Asagiri Line / Bus  →', 590, 160, 780, 44); },
    (g) => { panel(g, '#f0c22c', '#17140f'); txt(g, '南口', 230, 90, 360, 124); txt(g, 'South Exit', 230, 176, 340, 38); txt(g, 'お手洗い　コインロッカー', 710, 76, 560, 62); txt(g, 'Toilets / Lockers  →', 710, 152, 560, 46); },
  ];
  function panel(g, bg, fg) {
    g.fillStyle = bg; g.fillRect(0, 0, AW, H);
    g.strokeStyle = fg; g.lineWidth = 5; g.strokeRect(10, 10, AW - 20, H - 20);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  }
  function txt(g, t, x, y, max, size) { fit(g, t, x, y, max, size); }
  function chip(g, color, letter, x) {
    const prev = g.fillStyle;
    g.fillStyle = color; g.beginPath(); g.arc(x, H / 2, 72, 0, PI * 2); g.fill();
    g.fillStyle = '#fff'; fit(g, letter, x, H / 2 + 4, 90, 92, MONO);
    g.fillStyle = prev;
  }
  const map = tex(AW, AH, (g) => {
    signs.forEach((draw, i) => { g.save(); g.translate(0, i * H); draw(g); g.restore(); });
  });
  const face = glow('#ffffff', 1.05, { map });
  const places = [[-3.6, 0, 1.25], [6, 2, 1.3], [-10.8, 1, 1.2], [13.2, 3, 1.2], [-15.6, 4, 1.3]];
  for (const [bx, i, z] of places) {
    const x = bx + 0.12, y = 2.62;
    box(p, 0.08, 0.28, 1.32, M.dark, x, y, z);
    for (const s of [-1, 1]) turnY(cell(p, 1.28, 0.255, face, [0, i * H, AW, H], AW, AH, x + s * 0.0415, y, z), s * PI / 2);
    hangers(p, M, x, z, 0.5, y + 0.14);
  }
}

function clockAndSpeakers(p, M) {
  const map = tex(256, 256, (g) => {
    g.fillStyle = '#f3efe2'; g.fillRect(0, 0, 256, 256);
    g.translate(128, 128); g.fillStyle = '#181614';
    for (let k = 0; k < 60; k++) {
      g.save(); g.rotate(k / 60 * PI * 2); g.fillRect(k % 5 ? -1.5 : -5, -118, k % 5 ? 3 : 10, k % 5 ? 10 : 26); g.restore();
    }
    g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, '夕凪時計', 0, 40, 100, 18);
    const hand = (a, len, w, c) => { g.save(); g.rotate(a); g.fillStyle = c; g.fillRect(-w / 2, -len, w, len + 18); g.restore(); };
    hand((5 + 40 / 60) / 12 * PI * 2, 62, 12, '#181614'); hand(40 / 60 * PI * 2, 96, 8, '#181614'); hand(0.9, 100, 3, '#b83224');
    g.beginPath(); g.arc(0, 0, 9, 0, PI * 2); g.fill();
  });
  const face = glow('#fff6e2', 1.0, { map });
  const x = 8.52, y = 2.66, z = 1.2;
  const rim = new T.TorusGeometry(0.19, 0.022, 8, 28);
  const disc = new T.CircleGeometry(0.182, 28);
  const drum = cyl(p, 0.19, 0.11, M.dark, x, y, z, 28); drum.rotation.z = PI / 2;
  for (const s of [-1, 1]) {
    turnY(mesh(p, disc, face, x + s * 0.057, y, z), s * PI / 2);
    turnY(mesh(p, rim, M.galv, x + s * 0.056, y, z), PI / 2);
  }
  box(p, 0.025, RY - (y + 0.19), 0.025, M.galv, x, (RY + y + 0.19) / 2, z);

  const horn = new T.CylinderGeometry(0.11, 0.035, 0.2, 14, 1, true);
  const hornMat = mat('#c9c6ba', { roughness: 0.45, metalness: 0.3, side: T.DoubleSide });
  for (const [bx, dir] of [[-8.4, 1], [8.4, -1], [-13.2, 1], [15.6, -1], [-1.2, -1]]) {
    const hx = bx + dir * 0.15;
    const m = mesh(p, horn, hornMat, hx, 2.76, 2.1); m.rotation.z = -dir * (PI / 2 + 0.2);
    ball(p, 0.04, M.dark, hx - dir * 0.04, 2.768, 2.1, 8);
    box(p, 0.035, 0.14, 0.035, M.galv, bx + dir * 0.06, 2.83, 2.1);
  }
  for (const bx of [-6, 3.6, -15.6]) { // box speakers
    box(p, 0.13, 0.22, 0.18, M.cream, bx - 0.11, 2.76, 0.42);
    for (let k = 0; k < 7; k++) box(p, 0.006, 0.012, 0.14, M.dark, bx - 0.178, 2.69 + k * 0.022, 0.42);
  }
  // camera domes and green exit lamps
  for (const bx of [-13.2, -6, 6, 13.2]) {
    cyl(p, 0.08, 0.03, M.white, bx - 0.12, RY - 0.19, 2.0);
    ball(p, 0.055, M.black, bx - 0.12, RY - 0.21, 2.0);
  }
  const exit = glow('#59ffb0', 1.6);
  for (const bx of [-18, -8.4, 8.4, 18]) {
    box(p, 0.07, 0.11, 0.3, M.white, bx + 0.09, 2.78, 0.35);
    for (const s of [-1, 1]) turnY(plane(p, 0.26, 0.075, exit, bx + 0.09 + s * 0.036, 2.78, 0.35), s * PI / 2);
  }
}

/* ======================================================================== notices atlas */
function notices() {
  const W = 1024, H = 1024;
  const cells = [];
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) cells.push([i * 256, j * 360, 256, 360]);
  const small = [];
  for (let i = 0; i < 8; i++) small.push([(i % 4) * 256, 720 + Math.floor(i / 4) * 150, 256, 150]);
  const posters = [
    ['#f2e8cf', '#a3301f', '秋の夕市', '鈴掛横丁 商店会', '十月十九日'], ['#1f3550', '#f4e9c8', '琴ノ浜 花火', '臨時列車 運行', '夕凪坂駅'],
    ['#f6f4ee', '#1c5a48', '駆け込み乗車', 'は おやめください', '朝霧電鉄'], ['#e7b23a', '#1f1a14', '足元注意', '雨の日は滑ります', 'Watch your step'],
    ['#c9d8d2', '#23303a', '忘れ物の傘', 'お預かりしています', '駅事務室まで'], ['#8d2f24', '#f7e6c4', 'だしの香り', 'そば処 つきかげ', '横丁の奥'],
    ['#f3efe6', '#2a2a6a', '迷い猫', '三毛・鈴の首輪', '見かけた方は'], ['#20302a', '#e8d9a8', '夜の読書会', '古本 ひだまり堂', '毎週木曜'],
  ];
  const stickers = [
    ['#f0c22c', '#17140f', '立入禁止', 'NO ENTRY'], ['#b23527', '#fff', '非常ボタン', 'EMERGENCY'], ['#f4f2ea', '#b23527', '禁煙', 'NO SMOKING'], ['#1f5c8a', '#fff', '防犯カメラ', '作動中'],
    ['#f4f2ea', '#1c2430', '駐輪禁止', '夕凪坂駅長'], ['#f0c22c', '#17140f', '高電圧注意', 'DANGER'], ['#2f7a58', '#fff', '消火器', 'FIRE EXTINGUISHER'], ['#eee8d8', '#3a3430', '身を乗り出さない', 'DO NOT LEAN'],
  ];
  const map = tex(W, H, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const r = random(321);
    posters.forEach(([bg, fg, a, b, c], i) => {
      const [x, y, w, h] = cells[i];
      g.fillStyle = bg; g.fillRect(x, y, w, h);
      // a simple picture block in the middle
      const hue = (i * 47 + 20) % 360;
      g.fillStyle = `hsl(${hue},45%,55%)`; g.fillRect(x + 20, y + 130, w - 40, 130);
      g.fillStyle = `hsl(${(hue + 30) % 360},60%,75%)`; g.beginPath(); g.arc(x + 70 + r() * 110, y + 175, 22 + r() * 16, 0, PI * 2); g.fill();
      g.fillStyle = `hsl(${(hue + 190) % 360},30%,28%)`;
      g.beginPath(); g.moveTo(x + 20, y + 260); g.lineTo(x + 90, y + 180 + r() * 30); g.lineTo(x + 150, y + 230); g.lineTo(x + 190, y + 195); g.lineTo(x + 236, y + 260); g.fill();
      g.fillStyle = fg; fit(g, a, x + 128, y + 54, 228, 46); fit(g, b, x + 128, y + 102, 228, 24); fit(g, c, x + 128, y + 292, 228, 26);
      for (let k = 0; k < 3; k++) g.fillRect(x + 36, y + 318 + k * 10, 100 + r() * 90, 3);
      g.fillStyle = 'rgba(120,90,50,.15)'; blot(g, x + 40 + r() * 180, y + 40 + r() * 280, 60, '110,80,40', 0.2);
      g.fillStyle = 'rgba(255,255,230,.55)'; g.fillRect(x + 104, y, 48, 16); // tape
    });
    stickers.forEach(([bg, fg, a, b], i) => {
      const [x, y, w, h] = small[i];
      g.fillStyle = bg; g.fillRect(x, y, w, h);
      g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(x + 9, y + 9, w - 18, h - 18);
      g.fillStyle = fg; fit(g, a, x + 128, y + 60, 216, 56); fit(g, b, x + 128, y + 116, 216, 26);
      for (let k = 0; k < 60; k++) { g.fillStyle = 'rgba(60,50,40,.25)'; g.fillRect(x + r() * w, y + r() * h, 2 + r() * 3, 1.5); }
    });
  });
  const material = mat('#ffffff', { map, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -1 });
  return {
    /** kind 'poster' or 'sticker'; faces +Z before turning. */
    put(p, kind, i, w, h, x, y, z, turn = 0) {
      const c = (kind === 'poster' ? cells : small)[i % 8];
      return turnY(flat(cell(p, w, h, material, c, W, H, x, y, z)), turn);
    },
  };
}

/* ======================================================================== columns */
function umbrella(p, M, color, x, y, z, lean) {
  const g = group(p, x, y, z);
  g.rotation.z = lean;
  const canopyMat = mat(color, color === '#e6eef0' ? { roughness: 0.15, transparent: true, opacity: 0.45 } : { roughness: 0.55 });
  const cone = new T.CylinderGeometry(0.055, 0.008, 0.62, 10);
  mesh(g, cone, canopyMat, 0, -0.45, 0);
  cyl(g, 0.007, 0.9, M.galv, 0, -0.38, 0, 6);
  cyl(g, 0.014, 0.1, M.wood, 0, 0.0, 0, 8);
  turnY(mesh(g, new T.TorusGeometry(0.038, 0.011, 6, 12, PI), M.wood, 0, 0.05, 0.038), -PI / 2); // hook over the rail
  box(g, 0.1, 0.022, 0.1, M.dark, 0, -0.3, 0);
}

function columns(p, M, N) {
  const hazardMap = tex(256, 256, (g) => {
    g.fillStyle = '#e8b21e'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#17150f';
    for (let i = -256; i < 512; i += 96) { g.beginPath(); g.moveTo(i, 256); g.lineTo(i + 48, 256); g.lineTo(i + 304, 0); g.lineTo(i + 256, 0); g.fill(); }
    const r = random(8);
    speckle(g, 256, 256, r, 500, ['rgba(80,60,40,.5)', 'rgba(255,255,255,.3)'], 1, 4);
    for (let i = 0; i < 18; i++) blot(g, r() * 256, 180 + r() * 76, 10 + r() * 30, '60,45,30', 0.35);
  });
  const hazard = weather(mat('#ffffff', { map: hazardMap, roughness: 0.6 }), 'paint');
  const vmap = tex(512, 512, (g) => {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const names = [['#14495a', '鈴掛横丁'], ['#2f6150', '夕凪坂駅'], ['#8d2f24', '足元注意'], ['#26344d', '琴ノ浜線']];
    names.forEach(([bg, name], i) => {
      const x = i * 128;
      g.fillStyle = bg; g.fillRect(x, 0, 128, 512);
      g.strokeStyle = '#efe8d4'; g.lineWidth = 4; g.strokeRect(x + 8, 8, 112, 496);
      g.fillStyle = '#efe8d4';
      [...name].forEach((ch, k) => fit(g, ch, x + 64, 74 + k * 96, 92, 84));
      fit(g, `柱 ${String.fromCharCode(65 + i)}-${i * 3 + 2}`, x + 64, 468, 100, 28);
    });
  });
  const vsign = glow('#ffffff', 0.85, { map: vmap });

  COLUMNS.forEach((x, i) => {
    // H section, flanges facing along the lane
    for (const s of [-1, 1]) box(p, 0.014, RY, 0.14, M.column, x + s * 0.058, RY / 2, COLZ);
    box(p, 0.105, RY, 0.016, M.column, x, RY / 2, COLZ);
    box(p, 0.24, 0.025, 0.22, M.steel, x, 0.0125, COLZ);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(p, 0.013, 0.03, M.galv, x + sx * 0.09, 0.035, COLZ + sz * 0.082, 6);
    box(p, 0.148, 0.62, 0.158, hazard, x, 0.335, COLZ);
    // head: arm back to the canopy, knee brace, end plates
    box(p, 0.09, 0.12, COLZ - RZ1 + 0.1, M.column, x, RY - 0.06, (COLZ + RZ1) / 2);
    strut(p, [x, 2.45, COLZ - 0.06], [x, RY - 0.11, RZ1 + 0.02], 0.045, M.column);
    box(p, 0.16, 0.02, 0.17, M.steelLight, x, RY - 0.13, COLZ);
    cyl(p, 0.028, RY - 0.1, M.galv, x + 0.04, (RY - 0.1) / 2, COLZ + 0.105, 8); // downpipe
    for (const y of [0.9, 1.9, 2.6]) box(p, 0.11, 0.025, 0.07, M.dark, x + 0.035, y, COLZ + 0.095);

    // sign faces down the lane both ways and across it
    const c = [(i % 4) * 128, 0, 128, 512];
    for (const s of [-1, 1]) turnY(cell(p, 0.13, 0.52, vsign, c, 512, 512, x + s * 0.0665, 1.92, COLZ), s * PI / 2);
    box(p, 0.15, 0.56, 0.012, M.dark, x, 1.92, COLZ - 0.078);
    turnY(cell(p, 0.13, 0.52, vsign, c, 512, 512, x, 1.92, COLZ - 0.085), PI);
    const toward = x < 0 ? 1 : -1;
    // the button box takes the top of its post, so the notices sit below it there
    const button = i % 3 === 1;
    // a device's own label only where the device is: 1 is the emergency button, 6 the extinguisher
    const label = button ? 1 : [1, 6].includes((i + 2) % 8) ? 2 : i + 2;
    N.put(p, 'poster', i, 0.14, 0.2, x + toward * 0.0665, button ? 1.2 : 1.38, COLZ, toward * PI / 2);
    N.put(p, 'sticker', label, 0.13, 0.077, x + toward * 0.0668, button ? 0.96 : 1.12, COLZ, toward * PI / 2);
    N.put(p, 'poster', i + 3, 0.135, 0.19, x, 1.4, COLZ - 0.0795, PI);
    if (i % 3 === 0) { // extinguisher cabinet
      box(p, 0.22, 0.46, 0.14, M.red, x + toward * 0.18, 0.86, COLZ + 0.01);
      N.put(p, 'sticker', 6, 0.16, 0.096, x + toward * 0.18, 0.95, COLZ - 0.062, PI);
      box(p, 0.16, 0.012, 0.008, M.white, x + toward * 0.18, 0.74, COLZ - 0.063);
    }
    if (button) { // emergency button post box
      box(p, 0.12, 0.2, 0.09, M.yellow, x + toward * 0.115, 1.46, COLZ);
      const b = cyl(p, 0.03, 0.03, M.red, x + toward * 0.185, 1.47, COLZ, 12); b.rotation.z = PI / 2;
    }
  });
  // forgotten umbrellas, hung from the rail beside a column
  umbrella(p, M, '#e6eef0', -2.28, 1.035, 3.362, 0.07);
  umbrella(p, M, '#26344d', 2.3, 1.035, 3.362, -0.1);
  umbrella(p, M, '#8d2f24', 2.45, 1.035, 3.362, 0.12);
  umbrella(p, M, '#2f6150', -10.3, 1.035, 3.362, -0.05);
}

/* ======================================================================== railing */
function railing(p, M, N) {
  const panelMap = tex(512, 256, (g) => {
    g.fillStyle = '#d6cfbd'; g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#c4512c'; g.fillRect(0, 62, 512, 34);
    g.fillStyle = '#e9a13c'; g.fillRect(0, 102, 512, 12);
    g.fillStyle = '#2f6150'; g.fillRect(0, 226, 512, 30);
    g.fillStyle = '#4a433a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, '朝霧電鉄　夕凪坂駅', 256, 162, 440, 40);
    fit(g, 'ASAGIRI ELECTRIC RAILWAY', 256, 202, 440, 20, MONO);
    for (const x of [14, 498]) for (const y of [16, 214]) { g.beginPath(); g.arc(x, y, 6, 0, PI * 2); g.fill(); }
    const r = random(19);
    for (let i = 0; i < 50; i++) { g.fillStyle = 'rgba(90,60,35,.18)'; g.fillRect(r() * 512, r() * 180, 1 + r() * 3, 10 + r() * 50); }
    for (let i = 0; i < 30; i++) blot(g, r() * 512, 190 + r() * 66, 10 + r() * 30, '70,52,34', 0.25);
  });
  const panel = weather(mat('#ffffff', { map: panelMap, roughness: 0.5, metalness: 0.15 }), 'enamel');
  const frame = weather(mat('#54696a', { roughness: 0.45, metalness: 0.45 }), 'paint');
  const z = RZ;

  // kerb
  for (let i = 0; i < 20; i++) {
    box(p, 1.992, 0.11, 0.17, M.concrete, X0 + 1 + i * 2, 0.055, z - 0.045);
    box(p, 1.992, 0.025, 0.13, M.concrete, X0 + 1 + i * 2, 0.122, z - 0.025);
  }
  for (let i = 0; i < 40; i++) {
    const x = X0 + i;
    box(p, 0.055, 1.06, 0.055, frame, x, 0.53, z);
    ball(p, 0.036, M.galv, x, 1.07, z, 8);
    box(p, 0.11, 0.014, 0.11, M.galv, x, 0.14, z);
  }
  box(p, 0.055, 1.06, 0.055, frame, X1, 0.53, z);
  for (let i = 0; i < 10; i++) {
    const x = X0 + 2 + i * 4;
    railX(p, 0.033, 4, M.galv, x, 1.085, z, 10);
    railX(p, 0.018, 4, frame, x, 0.88, z, 8);
    railX(p, 0.018, 4, frame, x, 0.23, z, 8);
  }
  for (let i = 0; i < 40; i++) {
    const xm = X0 + i + 0.5;
    if (i % 4 === 1) {
      // solid advertising/name panel
      box(p, 0.92, 0.6, 0.022, frame, xm, 0.555, z + 0.012);
      turnY(flat(plane(p, 0.9, 0.57, panel, xm, 0.555, z - 0.001)), PI);
      if (i % 8 === 5) N.put(p, 'poster', i, 0.3, 0.42, xm - 0.2, 0.56, z - 0.004, PI);
    } else {
      // open bars: these are what stripe the floor with the low sun
      for (let k = 1; k <= 7; k++) box(p, 0.022, 0.65, 0.022, frame, xm - 0.5 + k * 0.125, 0.555, z);
      if (i % 3 === 0) {
        box(p, 0.3, 0.2, 0.012, M.galv, xm, 0.66, z - 0.018);
        N.put(p, 'sticker', i, 0.28, 0.165, xm, 0.66, z - 0.027, PI);
      }
    }
  }
  // reflectors on the posts
  const amber = glow('#ffa23a', 1.3);
  for (let i = 0; i < 40; i += 2) turnY(plane(p, 0.035, 0.05, amber, X0 + i, 0.96, z - 0.029), PI);

  // small cabinets and a planter or two
  for (const [x, m, w, h] of [[-12.6, M.cream, 0.55, 0.7], [-4.5, M.steelLight, 0.42, 0.55], [4.4, M.cream, 0.5, 0.62], [8.6, M.green, 0.4, 0.75], [15.4, M.steelLight, 0.6, 0.66]]) {
    box(p, w, h, 0.18, m, x, 0.14 + h / 2, z - 0.13);
    box(p, w + 0.04, 0.025, 0.22, M.dark, x, 0.15 + h, z - 0.13);
    box(p, 0.008, h - 0.08, 0.006, M.dark, x, 0.14 + h / 2, z - 0.222);
    box(p, 0.025, 0.08, 0.02, M.black, x + 0.05, 0.14 + h * 0.55, z - 0.23);
    for (let k = 0; k < 5; k++) box(p, w * 0.3, 0.008, 0.006, M.dark, x - w * 0.24, 0.24 + k * 0.025, z - 0.222);
    N.put(p, 'sticker', 5, 0.18, 0.105, x + w * 0.18, 0.02 + h, z - 0.224, PI);
  }
  const r = random(93);
  for (const x of [-8.2, -3.2, 3.15, 11.3, 17]) {
    box(p, 0.7, 0.24, 0.22, M.wood, x, 0.12, z - 0.2);
    box(p, 0.74, 0.03, 0.25, M.dark, x, 0.245, z - 0.2);
    for (let k = 0; k < 26; k++) {
      ball(p, 0.035 + r() * 0.035, [M.leafA, M.leafA, M.leafB, M.leafC][(r() * 4) | 0], x - 0.3 + r() * 0.6, 0.29 + r() * 0.13, z - 0.2 + (r() - 0.5) * 0.14, 7);
    }
  }
}

/* ======================================================================== end gates */
function stationEnd(p, M) {
  const X = X1;
  const zm = (SZ + RZ) / 2;
  // the concourse beyond the gates
  const map = tex(1024, 768, (g) => {
    const W = 1024, H = 768;
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#6d5a44'); grad.addColorStop(0.5, '#d9b27a'); grad.addColorStop(1, '#7a6048');
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#fff3d2'; for (let x = 60; x < W; x += 180) g.fillRect(x, 40, 110, 16);
    // ticket machines and fare map
    g.fillStyle = '#f4efe0'; g.fillRect(60, 130, 560, 250);
    g.strokeStyle = '#2f8f6a'; g.lineWidth = 8; g.beginPath(); g.moveTo(100, 250); g.lineTo(580, 250); g.stroke();
    g.strokeStyle = '#c4512c'; g.beginPath(); g.moveTo(200, 340); g.quadraticCurveTo(340, 180, 540, 170); g.stroke();
    const stops = ['灯台前', '白波港', '夕凪坂', '琴ノ浜', '朝霧台', '星見ヶ丘'];
    stops.forEach((s, i) => {
      const x = 110 + i * 92;
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, 250, 12, 0, PI * 2); g.fill();
      g.strokeStyle = '#333'; g.lineWidth = 3; g.stroke();
      g.fillStyle = i === 2 ? '#c4301f' : '#222'; fit(g, s, x, 286, 86, 22); fit(g, `¥${150 + Math.abs(i - 2) * 60}`, x, 314, 80, 20, MONO);
    });
    g.fillStyle = '#222'; fit(g, 'きっぷ運賃表　Fare Map', 340, 160, 500, 34);
    for (let i = 0; i < 4; i++) {
      const x = 70 + i * 142;
      g.fillStyle = '#c9c4b6'; g.fillRect(x, 420, 126, 270);
      g.fillStyle = '#1d3a4a'; g.fillRect(x + 14, 444, 98, 76);
      g.fillStyle = '#9fe0d0'; fit(g, 'きっぷ', x + 63, 482, 84, 28);
      for (let k = 0; k < 9; k++) { g.fillStyle = ['#e7b23a', '#c4512c', '#2f8f6a'][k % 3]; g.fillRect(x + 18 + (k % 3) * 32, 540 + Math.floor(k / 3) * 30, 24, 20); }
      g.fillStyle = '#333'; g.fillRect(x + 20, 648, 86, 12);
    }
    g.fillStyle = '#2d241c'; g.fillRect(660, 140, 310, 560);
    for (let i = 0; i < 6; i++) { g.fillStyle = `hsl(${30 + i * 4},55%,${58 - i * 6}%)`; g.fillRect(680, 640 - i * 58, 270, 50); }
    g.fillStyle = '#ffe9bd'; g.fillRect(680, 160, 270, 150);
    g.fillStyle = '#4a3020'; fit(g, '↑ のりば 1·2', 815, 236, 240, 42);
    const r = random(71);
    for (let i = 0; i < 4; i++) { // commuters as soft silhouettes
      const x = 690 + i * 70 + r() * 20, y = 520 + r() * 60;
      g.fillStyle = 'rgba(30,22,20,.8)'; g.beginPath(); g.arc(x, y - 72, 18, 0, PI * 2); g.fill(); g.fillRect(x - 22, y - 56, 44, 90); g.fillRect(x - 18, y + 30, 14, 70); g.fillRect(x + 4, y + 30, 14, 70);
    }
  });
  turnY(plane(p, RZ - SZ + 0.3, 3.15, glow('#ffffff', 0.9, { map }), X + 0.95, 1.55, zm), -PI / 2);
  box(p, 1.1, 0.02, RZ - SZ + 0.3, M.stone, X + 0.5, -0.005, zm);
  for (const z of [SZ - 0.1, RZ + 0.12]) box(p, 1.0, 3.2, 0.14, M.cream, X + 0.5, 1.6, z);

  // portal
  for (const z of [SZ + 0.14, RZ - 0.14]) {
    box(p, 0.3, 2.95, 0.26, M.cream, X - 0.05, 1.475, z);
    box(p, 0.34, 0.3, 0.3, M.green, X - 0.05, 0.15, z);
  }
  box(p, 0.24, 0.62, RZ - SZ, M.green, X - 0.05, 2.66, zm);
  const name = tex(1024, 160, (g) => {
    g.fillStyle = '#f5f2e8'; g.fillRect(0, 0, 1024, 160);
    g.fillStyle = '#2f8f6a'; g.fillRect(0, 136, 1024, 24);
    g.fillStyle = '#1d2226'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, '夕凪坂駅', 400, 68, 520, 104);
    fit(g, 'YUNAGIZAKA', 820, 56, 320, 52, MONO); fit(g, '朝霧電鉄', 820, 106, 300, 36);
  });
  turnY(plane(p, 2.9, 0.45, glow('#ffffff', 1.25, { map: name }), X - 0.175, 2.66, zm), -PI / 2);

  // ticket gates
  const green = glow('#4cff9a', 1.8), red = glow('#ff4a3a', 1.6), blue = glow('#53b8ff', 1.5);
  [-0.05, 0.75, 1.55, 2.35].forEach((z, i) => {
    box(p, 0.95, 0.9, 0.17, M.steelLight, X - 0.3, 0.45, z + 0.16);
    box(p, 1.0, 0.07, 0.2, M.dark, X - 0.3, 0.935, z + 0.16);
    box(p, 0.95, 0.14, 0.178, M.green, X - 0.3, 0.68, z + 0.16);
    lay(plane(p, 0.14, 0.11, blue, X - 0.68, 0.975, z + 0.16));
    turnY(plane(p, 0.09, 0.09, i === 2 ? red : green, X - 0.781, 0.8, z + 0.16), -PI / 2);
    for (const s of [-1, 1]) box(p, 0.05, 0.28, 0.2, M.red, X - 0.25, 0.62, z + 0.16 + s * 0.185);
  });
}

function shrineEnd(p, M) {
  const X = X0;
  const zm = (SZ + RZ) / 2;
  const r = random(505);
  // warm evening haze with a hill path behind the trees
  const map = tex(512, 512, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.22, 'rgba(232,160,100,.9)'); grad.addColorStop(0.55, 'rgba(160,108,76,1)'); grad.addColorStop(1, 'rgba(60,46,36,1)');
    g.fillStyle = grad; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 260; i++) blot(g, r() * 512, 150 + r() * 240, 14 + r() * 34, r() < 0.3 ? '130,100,40' : '45,55,32', 0.85);
    g.fillStyle = '#8f8474';
    for (let i = 0; i < 11; i++) g.fillRect(190 + i * 4, 500 - i * 18, 140 - i * 8, 13);
    g.fillStyle = '#a5351f'; g.fillRect(222, 236, 8, 80); g.fillRect(286, 236, 8, 80); g.fillRect(204, 228, 108, 10); g.fillRect(214, 248, 88, 6);
    for (let i = 0; i < 14; i++) blot(g, 120 + r() * 270, 300 + r() * 160, 9, '255,196,110', 0.95);
  });
  turnY(plane(p, RZ - SZ + 0.5, 3.2, glow('#ffffff', 0.85, { map, transparent: true, depthWrite: false }), X - 1.15, 1.6, zm), PI / 2);

  // stone steps and low wall
  box(p, 1.3, 0.02, RZ - SZ + 0.3, M.stone, X - 0.6, -0.005, zm);
  for (let i = 0; i < 4; i++) box(p, 0.22, 0.13 * (i + 1), 1.7, M.stone, X - 0.22 - i * 0.22, 0.065 * (i + 1), zm);
  for (const s of [-1, 1]) {
    const z = zm + s * 1.45;
    box(p, 0.9, 0.55, 1.1, M.stone, X - 0.55, 0.275, z);
    box(p, 0.96, 0.06, 1.16, M.concrete, X - 0.55, 0.58, z);
    for (let i = 0; i < 90; i++) {
      ball(p, 0.07 + r() * 0.1, [M.leafA, M.leafA, M.leafB, M.leafC][(r() * 4) | 0], X - 0.25 - r() * 0.75, 0.68 + r() * r() * 1.3, z + (r() - 0.5) * 1.05, 7);
    }
    // stone lantern
    const lz = zm + s * 1.02, lx = X + 0.22;
    box(p, 0.34, 0.12, 0.34, M.stone, lx, 0.06, lz);
    cyl(p, 0.075, 0.6, M.stone, lx, 0.42, lz, 8);
    box(p, 0.3, 0.07, 0.3, M.stone, lx, 0.755, lz);
    box(p, 0.19, 0.2, 0.19, glow('#ffb45a', 2.2), lx, 0.89, lz);
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(p, 0.045, 0.21, 0.045, M.stone, lx + a * 0.095, 0.89, lz + b * 0.095);
    turnY(mesh(p, new T.CylinderGeometry(0.03, 0.27, 0.14, 4), M.stone, lx, 1.06, lz), PI / 4);
    ball(p, 0.04, M.stone, lx, 1.15, lz, 8);
    const pool = lightPool(p, 1.1, 1.1, 0xffa040, 0.3); lay(pool).position.set(lx, 0.007, lz);
  }

  // the gate itself
  const gx = X + 0.45, z0 = zm - 1.5, z1 = zm + 1.5;
  for (const z of [z0, z1]) {
    cyl(p, 0.1, 2.72, M.vermilion, gx, 1.36, z, 16);
    cyl(p, 0.14, 0.24, M.black, gx, 0.12, z, 16);
    cyl(p, 0.115, 0.07, M.black, gx, 2.58, z, 16);
  }
  box(p, 0.11, 0.14, 3.42, M.vermilion, gx, 2.3, zm);
  box(p, 0.16, 0.13, 3.7, M.vermilion, gx, 2.71, zm);
  box(p, 0.22, 0.09, 3.9, M.black, gx, 2.82, zm);
  for (const s of [-1, 1]) {
    const tip = box(p, 0.22, 0.085, 0.42, M.black, gx, 2.855, zm + s * 2.02);
    tip.rotation.x = -s * 0.2;
  }
  const plaque = tex(128, 192, (g) => {
    g.fillStyle = '#17130e'; g.fillRect(0, 0, 128, 192);
    g.strokeStyle = '#c9a24a'; g.lineWidth = 8; g.strokeRect(8, 8, 112, 176);
    g.fillStyle = '#e8cd85'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [...'鈴掛宮'].forEach((c, i) => fit(g, c, 64, 44 + i * 54, 80, 50));
  });
  box(p, 0.06, 0.36, 0.26, M.black, gx, 2.5, zm);
  turnY(plane(p, 0.24, 0.34, mat('#ffffff', { map: plaque, roughness: 0.4 }), gx + 0.032, 2.5, zm), PI / 2);
  // rope and paper streamers, paper lanterns
  const straw = mat('#c2a566', { roughness: 0.9 });
  cable(p, [gx + 0.09, 2.2, z0], [gx + 0.09, 2.2, z1], 0.08, 0.028, straw);
  const paper = mat('#efe9da', { roughness: 0.8, side: T.DoubleSide });
  for (const z of [zm - 0.85, zm - 0.3, zm + 0.3, zm + 0.85]) {
    for (let k = 0; k < 3; k++) flat(turnY(plane(p, 0.06, 0.07, paper, gx + 0.11, 2.08 - k * 0.065, z + (k % 2) * 0.035), PI / 2));
  }
  const lamp = glow('#ff9a4a', 1.9);
  for (const z of [z0 + 0.34, z1 - 0.34]) {
    cyl(p, 0.11, 0.26, lamp, gx, 2.02, z, 14);
    for (const y of [1.875, 2.165]) cyl(p, 0.075, 0.035, M.black, gx, y, z, 14);
    cyl(p, 0.006, 0.08, M.black, gx, 2.21, z, 5);
  }
  // prayer-banner poles
  const banner = tex(128, 512, (g) => {
    g.fillStyle = '#b8321f'; g.fillRect(0, 0, 128, 512);
    g.fillStyle = '#f3ead4'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [...'鈴掛稲荷大祭'].forEach((c, i) => fit(g, c, 64, 52 + i * 80, 96, 74));
  });
  const bm = mat('#ffffff', { map: banner, roughness: 0.85, side: T.DoubleSide });
  for (const [bx, z] of [[X + 1.05, -0.25], [X + 1.5, 3.05]]) {
    cyl(p, 0.015, 2.1, M.wood, bx, 1.05, z - 0.17, 6);
    railZ_(p, 0.008, 0.34, M.wood, bx, 2.07, z - 0.01, 5);
    turnY(plane(p, 0.3, 1.2, bm, bx, 1.45, z), PI / 2);
    box(p, 0.22, 0.09, 0.22, M.stone, bx, 0.045, z - 0.17);
  }
}

/** Builds the structure of the lane into `root`. */
export function buildArchitecture(root) {
  const p = group(root);
  p.name = 'architecture';
  const M = makeMaterials();
  const N = notices();
  floor(p, M);
  tactile(p, M);
  drains(p, M);
  markingsAndLitter(p);
  canopy(p, M);
  tubes(p, M);
  ledBoards(p, M);
  wayfinding(p, M);
  clockAndSpeakers(p, M);
  columns(p, M, N);
  railing(p, M, N);
  stationEnd(p, M);
  shrineEnd(p, M);
  return p;
}
