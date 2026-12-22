// The 朝霧電鉄 (Asagiri Electric Railway) commuter set: brushed steel with a thin teal stripe.
//
// Car space: origin at the middle of the car at rail-top height, +x forward, side doors on +z and -z.
// cars[0] leads toward +x (cab at +x), the last car has its cab at -x, so place cars[i] behind
// cars[i-1] by CAR.length + CAR.gap along -x. Rails are expected at z = ±0.53.
// Everything is merged per material and flagged userData.dynamic, so bake() leaves it alone.
// Light comes from emissive and unlit surfaces only; daytime.js can scale them after dark.
import { T, JP, random, tex, fit } from './kit.js';

export const CAR = { length: 6.6, gap: 0.3, width: 2.2, height: 3.0 };

const HL = CAR.length / 2;
const HW = 1.075;                       // outer skin
const IW = 0.965;                       // inner lining; the doors slide between the two
const SILL = 0.72, FLOOR = 0.8, EAVE = 2.42, CROWN = 0.36, ROOF_N = 2.6;
const DOOR = { at: 1.75, w: 1.06, y0: FLOOR, y1: 2.24, slide: 0.5 };
const WIN = { y0: 1.5, y1: 2.14 };
const NOSE = { back: 2.84, tip: 3.28 };  // the cab's rounded front starts and ends here

/* ---------- painted sheets ---------- */

const SWATCH = ['#d9d5cb', '#8d8a86', '#2f6d6a', '#3f8f89', '#c9ccce', '#efe9da', '#8a5a3c', '#2b2d36',
  '#e8b896', '#c98e6c', '#2a1d18', '#5a3b28', '#e8e4dc', '#34405e', '#7a2f38', '#c7a35a',
  '#5d6b52', '#9aa6b8', '#b4573c', '#1d1f26', '#d88c9a', '#6f7480', '#45484f', '#f2efe6'];
const C = { lining: 0, floor: 1, seat: 2, seatTop: 3, steel: 4, strap: 5, wood: 6, dark: 7,
  skin: [8, 9], hair: [10, 11, 19], coat: [12, 13, 14, 15, 16, 17, 18, 20, 21], trouser: [13, 19, 21, 22], white: 23 };

// print atlas, 1024 x 512: [x, y, w, h] in pixels
const PRINT = {
  dest: [0, 0, 384, 80], side: [0, 80, 384, 72], logo: [0, 152, 384, 56], priority: [0, 208, 192, 80],
  nums: (i) => [384 + (i % 8) * 64, 0, 64, 64],
  ads: (i) => [384 + (i % 4) * 160, 72, 160, 224],
  wide: (i) => [(i % 3) * 341, 304, 340, 100],
};

function sheets() {
  const swatch = tex(128, 64, (g) => {
    SWATCH.forEach((c, i) => { g.fillStyle = c; g.fillRect((i % 8) * 16, Math.floor(i / 8) * 16, 16, 16); });
  });
  swatch.generateMipmaps = false;
  swatch.minFilter = T.LinearFilter;

  const print = tex(1024, 512, (g) => {
    g.textBaseline = 'middle'; g.textAlign = 'center';
    const panel = ([x, y, w, h], c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const say = (s, x, y, max, size, c) => { g.fillStyle = c; fit(g, s, x, y, max, size, JP, 700); };
    // front board
    panel(PRINT.dest, '#0c0d10');
    g.fillStyle = '#e2622f'; g.fillRect(12, 14, 100, 52);
    say('各停', 62, 41, 92, 34, '#fff'); say('朝霧台', 248, 41, 240, 50, '#ffd9a0');
    // side board
    panel(PRINT.side, '#0c0d10');
    g.fillStyle = '#2f9a92'; g.fillRect(12, 90, 92, 52);
    say('各停', 58, 117, 84, 30, '#fff'); say('朝霧台', 244, 105, 250, 38, '#ffd9a0'); say('for Asagiridai', 244, 137, 250, 22, '#8fe0a8');
    // company lettering, on bare metal colour
    panel(PRINT.logo, '#c4c7c9');
    g.fillStyle = '#1f7d77'; g.beginPath(); g.arc(34, 180, 20, Math.PI, 0); g.fill(); g.fillRect(14, 186, 40, 5); g.fillRect(22, 195, 24, 4);
    say('朝霧電鉄', 214, 181, 300, 40, '#22353a');
    // priority seat card
    panel(PRINT.priority, '#24506c');
    say('優先席', 96, 236, 176, 38, '#fff'); say('Priority Seats', 96, 270, 176, 22, '#dceaf2');
    // car numbers
    for (let i = 0; i < 8; i++) {
      const [x, y] = PRINT.nums(i);
      g.fillStyle = '#20242b'; g.fillRect(x, y, 64, 64); say(String(i + 1), x + 32, y + 34, 50, 46, '#fff');
    }
    // hanging posters
    [['#f3e8d2', '#b4443a', '朝霧温泉', '日帰りの湯', '週末きっぷ'], ['#1d2b4a', '#ffd27a', '夏まつり', '八月の夜に', '臨時列車運転'],
      ['#2a1712', '#f0b060', '一杯の秋', '味噌らーめん', '駅前通り'], ['#dff0ee', '#1f7d77', '沿線さんぽ', '朝霧電鉄', '一日乗車券']]
      .forEach(([bg, fg, a, b, c], i) => {
        const [x, y, w, h] = PRINT.ads(i);
        panel(PRINT.ads(i), bg);
        g.fillStyle = fg; g.globalAlpha = 0.85; g.beginPath();
        if (i % 2) { g.moveTo(x, y + 150); g.lineTo(x + 60, y + 85); g.lineTo(x + 100, y + 120); g.lineTo(x + w, y + 80); g.lineTo(x + w, y + 165); g.lineTo(x, y + 165); }
        else g.arc(x + w / 2, y + 116, 46, 0, 7);
        g.fill(); g.globalAlpha = 1;
        say(a, x + w / 2, y + 34, w - 16, 34, fg); say(b, x + w / 2, y + 185, w - 20, 22, fg); say(c, x + w / 2, y + h - 12, w - 20, 18, fg);
      });
    [['#fff6e4', '#7a2f38', '通勤には定期券が便利です'], ['#1f7d77', '#ffffff', '朝霧百貨店　冬の大市'], ['#f2d25c', '#2a2a2a', '駆け込み乗車はおやめください']]
      .forEach(([bg, fg, s], i) => {
        const [x, y, w, h] = PRINT.wide(i);
        panel(PRINT.wide(i), bg);
        say(s, x + w / 2, y + h / 2, w - 24, 34, fg);
      });
  });

  // brushed stainless: fine horizontal streaks; one repeat is 2 m along the car and 1 m up
  const rnd = random(5);
  const brushed = tex(512, 256, (g) => {
    g.fillStyle = '#c4c7c9'; g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 2600; i++) {
      const v = rnd() < 0.5 ? 255 : 80;
      g.fillStyle = `rgba(${v},${v},${v},${0.03 + rnd() * 0.07})`;
      const x = rnd() * 512, y = rnd() * 256, w = 30 + rnd() * 160;
      g.fillRect(x, y, w, 1); g.fillRect(x - 512, y, w, 1);
    }
  }, { repeat: [0.5, 1] });
  return { swatch, print, brushed };
}

let MAT = null;
function materials() {
  if (MAT) return MAT;
  const S = sheets();
  const std = (o) => new T.MeshStandardMaterial(o);
  const lamp = (c, k) => { const m = new T.MeshBasicMaterial({ color: c }); m.color.multiplyScalar(k); return m; };
  MAT = {
    steel: std({ color: '#ffffff', map: S.brushed, roughness: 0.38, metalness: 0.55 }),
    roof: std({ color: '#8f949a', roughness: 0.5, metalness: 0.5 }),
    trim: std({ color: '#d5d8da', roughness: 0.25, metalness: 0.75 }),
    teal: std({ color: '#178079', roughness: 0.35, metalness: 0.2 }),
    coral: std({ color: '#e8734f', roughness: 0.4, metalness: 0.15 }),
    black: std({ color: '#14161a', roughness: 0.55, metalness: 0.2 }),
    under: std({ color: '#383a40', roughness: 0.7, metalness: 0.45 }),
    wheel: std({ color: '#5a5550', roughness: 0.45, metalness: 0.8 }),
    screen: std({ color: '#1b2633', roughness: 0.05, metalness: 0.75 }),
    glass: std({ color: '#31424c', roughness: 0.04, metalness: 0.6, transparent: true, opacity: 0.24, depthWrite: false }),
    doorGlass: std({ color: '#141a22', roughness: 0.05, metalness: 0.65, transparent: true, opacity: 0.62, depthWrite: false }),
    inside: std({ color: '#ffffff', map: S.swatch, roughness: 0.75, emissive: 0xffffff, emissiveMap: S.swatch, emissiveIntensity: 0.36 }),
    ceiling: std({ color: '#fff6e2', roughness: 0.9, emissive: 0xffffff, emissiveIntensity: 1.25 }),
    print: std({ color: '#ffffff', map: S.print, roughness: 0.5, metalness: 0.1 }),
    lit: std({ color: '#ffffff', map: S.print, roughness: 0.5, emissive: 0xffffff, emissiveMap: S.print, emissiveIntensity: 0.9 }),
    head: lamp('#fff1d0', 3.2),
    tail: lamp('#ff0804', 1.7),
    off: std({ color: '#4a3a38', roughness: 0.15, metalness: 0.5 }),
  };
  return MAT;
}

/* ---------- geometry ---------- */

/** Collects placed geometry by material, then turns each pile into a single mesh. */
function builder() {
  const bins = new Map();
  const e = new T.Euler(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1), p = new T.Vector3(), m4 = new T.Matrix4();
  const add = (material, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    geo.applyMatrix4(m4.compose(p.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one));
    let list = bins.get(material);
    if (!list) bins.set(material, (list = []));
    list.push(geo);
    return geo;
  };
  const build = (into) => {
    let tris = 0;
    for (const [material, list] of bins) {
      let verts = 0, count = 0;
      for (const g of list) { verts += g.attributes.position.count; count += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), uv = new Float32Array(verts * 2);
      const index = new Uint32Array(count);
      let v = 0, i = 0;
      for (const g of list) {
        const a = g.attributes, gi = g.index;
        pos.set(a.position.array, v * 3);
        nor.set(a.normal.array, v * 3);
        uv.set(a.uv.array, v * 2);
        if (gi) for (let k = 0; k < gi.count; k++) index[i++] = v + gi.getX(k);
        else for (let k = 0; k < a.position.count; k++) index[i++] = v + k;
        v += a.position.count;
        g.dispose();
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geo.setIndex(new T.BufferAttribute(index, 1));
      const mesh = new T.Mesh(geo, material);
      mesh.userData.dynamic = true;
      mesh.castShadow = mesh.receiveShadow = false;
      into.add(mesh);
      tris += count / 3;
    }
    return tris;
  };
  return { add, build };
}

const box = (w, h, d) => new T.BoxGeometry(w, h, d);
const cyl = (r0, r1, h, seg, open = false) => new T.CylinderGeometry(r0, r1, h, seg, 1, open);

/** Gives every vertex one swatch colour. */
function paint(geo, i) {
  const uv = geo.attributes.uv, u = ((i % 8) + 0.5) / 8, v = 1 - (Math.floor(i / 8) + 0.5) / 4;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, u, v);
  return geo;
}

/** A plane showing one rectangle of the print atlas. */
function card(w, h, [x, y, pw, ph]) {
  const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (x + uv.getX(k) * pw) / 1024, 1 - (y + (1 - uv.getY(k)) * ph) / 512);
  return g;
}

/** A surface from f(u, v) over nu x nv cells; its front is along du x dv. */
function grid(nu, nv, f, uvRect = null) {
  const pos = [], uv = [], index = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    pos.push(...f(i / nu, j / nv));
    if (uvRect) { const [x, y, w, h] = uvRect; uv.push((x + (i / nu) * w) / 1024, 1 - (y + (1 - j / nv) * h) / 512); }
    else uv.push(i / nu, j / nv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    index.push(a, b, c, b, d, c);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Half-width of the body at height y: straight sides, then the rounded roof. */
function halfWidth(y) {
  if (y <= EAVE) return HW;
  const k = Math.min(1, (y - EAVE) / CROWN);
  return HW * Math.pow(1 - Math.pow(k, ROOF_N), 1 / ROOF_N);
}
/** A point of the roof arc, a = 0 at the +z eave, PI at the -z eave. */
function arc(a, grow = 0) {
  const c = Math.cos(a), s = Math.sin(a);
  return [Math.sign(c) * Math.pow(Math.abs(c), 2 / ROOF_N) * (HW + grow), EAVE + Math.pow(Math.max(0, s), 2 / ROOF_N) * (CROWN + grow)];
}

/** How far forward the cab front reaches at height y: upright below, raked above. */
const front = (y) => NOSE.tip - Math.max(0, y - 1.42) * 0.14 - Math.pow(Math.max(0, y - EAVE), 2) * 1.2;
/** A point on the cab front; a runs from 1 (+z side) through 0 (middle) to -1. */
function nose(a, y, out = 0) {
  const t = (a * Math.PI) / 2;
  // a superellipse walked by angle, so the steps stay even and printed boards are not squeezed
  const co = Math.max(0, Math.cos(t)), si = Math.sin(t), r = Math.pow(co ** 4 + si ** 4, -0.25);
  const c = co * r, s = si * r;
  return [NOSE.back + (front(y) - NOSE.back + out) * c, y, s * (halfWidth(y) + out)];
}
/** A piece of the cab front, lifted `out` from the shell. */
function patch(a0, a1, y0, y1, out, nu, nv, uvRect) {
  return grid(nu, nv, (u, v) => nose(a0 + (a1 - a0) * u, y0 + (y1 - y0) * v, out), uvRect);
}

/** A wall in the x-y plane with rectangular holes [x0, x1, y0, y1], facing +z (or -z). */
function wall(x0, x1, y0, y1, holes, back) {
  const k = back ? -1 : 1; // drawn mirrored, then turned round, so the holes land where asked
  const rect = (a, b, c, d) => [[a * k, c], [b * k, c], [b * k, d], [a * k, d]].map(([x, y]) => new T.Vector2(x, y));
  const shape = new T.Shape(rect(x0, x1, y0, y1));
  for (const [a, b, c, d] of holes) shape.holes.push(new T.Path(rect(a, b, c, d)));
  const g = new T.ShapeGeometry(shape);
  if (back) g.rotateY(Math.PI);
  return g;
}

/* ---------- people ---------- */

/** A low-poly passenger in the round. Seated ones face along yaw with their knees bent. */
function passenger(B, M, rnd, x, z, yaw, seated) {
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const coat = pick(C.coat), leg = pick(C.trouser), skin = pick(C.skin), hair = pick(C.hair);
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  // local: +z is the way the person faces
  const put = (geo, colour, lx, y, lz, rx = 0, rz = 0) => {
    geo.rotateZ(rz); geo.rotateX(rx); geo.translate(lx, y, lz); geo.rotateY(yaw);
    B.add(M.inside, paint(geo, colour), x, 0, z);
  };
  const hip = seated ? 1.2 : FLOOR + 0.66;
  const torso = cyl(0.15, 0.115, 0.46, 9); torso.scale(1, 1, 0.68);
  put(torso, coat, 0, hip + 0.23, 0);
  const shoulder = new T.SphereGeometry(0.15, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2); shoulder.scale(1, 0.55, 0.68);
  put(shoulder, coat, 0, hip + 0.46, 0);
  put(cyl(0.045, 0.045, 0.08, 6, true), skin, 0, hip + 0.56, 0);
  const head = new T.SphereGeometry(0.108, 10, 7); head.scale(0.92, 1.08, 0.98);
  put(head, skin, 0, hip + 0.68, 0);
  put(new T.SphereGeometry(0.117, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, hip + 0.695, -0.014, -0.35);
  for (const s of [-1, 1]) {
    put(cyl(0.047, 0.037, 0.3, 6), coat, s * 0.176, hip + 0.29, 0, 0, s * 0.1);
    put(cyl(0.035, 0.03, 0.25, 6), coat, s * 0.165, hip + 0.08, seated ? 0.09 : 0.02, seated ? -1.1 : -0.15);
    put(new T.SphereGeometry(0.03, 6, 4), skin, s * 0.14, hip + (seated ? 0.03 : -0.05), seated ? 0.2 : 0.04);
    if (seated) {
      put(cyl(0.065, 0.052, 0.34, 7), leg, s * 0.078, hip - 0.02, 0.16, Math.PI / 2);
      put(cyl(0.048, 0.037, hip - FLOOR - 0.05, 7), leg, s * 0.078, (hip + FLOOR) / 2 - 0.01, 0.33);
    } else {
      put(cyl(0.066, 0.042, 0.64, 7), leg, s * 0.075, FLOOR + 0.34, 0);
    }
    put(box(0.085, 0.05, 0.17), C.dark, s * 0.078, FLOOR + 0.025, seated ? 0.37 : 0.04);
  }
  if (rnd() < 0.55) put(box(0.18, 0.2, 0.09), pick(C.coat), seated ? 0 : 0.23, seated ? hip + 0.1 : hip - 0.08, seated ? 0.16 : 0);
}

/* ---------- one car ---------- */

function makeCar(M, index, total) {
  const rnd = random(311 + index * 17);
  const car = new T.Group();
  car.name = `asagiri-car-${index + 1}`;
  const B = builder();
  const cabs = []; // +1: cab at +x, -1: cab at -x
  if (index === 0) cabs.push(1);
  if (index === total - 1) cabs.push(-1);
  const has = (end) => cabs.includes(end);
  const x0 = has(-1) ? -NOSE.back : -HL, x1 = has(1) ? NOSE.back : HL;
  const xm = (x0 + x1) / 2, len = x1 - x0;

  /* body sides */
  const doors = [-DOOR.at, DOOR.at];
  const windows = [[-0.72, 0.72]];
  if (!has(-1)) windows.push([-3.13, -2.82]);
  if (!has(1)) windows.push([2.82, 3.13]);
  const holes = [
    ...doors.map((d) => [d - DOOR.w / 2, d + DOOR.w / 2, DOOR.y0, DOOR.y1]),
    ...windows.map(([a, b]) => [a, b, WIN.y0, WIN.y1]),
  ];
  /** Stretches of [x0, x1] left after cutting out the given spans. */
  const between = (spans) => {
    const out = [];
    let at = x0;
    for (const [a, b] of [...spans].sort((p, q) => p[0] - q[0])) { out.push([at, a]); at = b; }
    out.push([at, x1]);
    return out.filter(([a, b]) => b - a > 0.02);
  };
  const doorSpans = holes.slice(0, 2);
  for (const s of [-1, 1]) {
    const face = s < 0 ? Math.PI : 0;
    B.add(M.steel, wall(x0, x1, SILL, EAVE, holes, s < 0), 0, 0, s * HW);
    B.add(M.inside, paint(wall(x0, x1, FLOOR, EAVE, holes, s > 0), C.lining), 0, 0, s * IW);
    // stripes: one unbroken under the roof, a pair below the windows that stops at the doors
    B.add(M.teal, box(len, 0.062, 0.008), xm, 2.345, s * (HW + 0.003));
    for (const [a, b] of between(doorSpans)) {
      B.add(M.teal, box(b - a, 0.085, 0.008), (a + b) / 2, 1.335, s * (HW + 0.003));
      B.add(M.coral, box(b - a, 0.018, 0.008), (a + b) / 2, 1.262, s * (HW + 0.003));
      B.add(M.black, box(b - a, 0.035, 0.014), (a + b) / 2, SILL + 0.02, s * (HW + 0.002));
    }
    // gutter at the eave
    B.add(M.trim, box(len, 0.026, 0.03), xm, EAVE, s * (HW + 0.008));
    for (const [a, b] of windows) {
      const w = b - a, cx = (a + b) / 2, h = WIN.y1 - WIN.y0, cy = (WIN.y0 + WIN.y1) / 2, mid = (HW + IW) / 2, deep = HW - IW;
      for (const y of [WIN.y0 - 0.012, WIN.y1 + 0.012]) B.add(M.black, box(w + 0.05, 0.028, deep + 0.012), cx, y, s * mid);
      for (const x of [a - 0.012, b + 0.012]) B.add(M.black, box(0.028, h, deep + 0.012), x, cy, s * mid);
      for (const y of [WIN.y0 - 0.034, WIN.y1 + 0.034]) B.add(M.trim, box(w + 0.09, 0.018, 0.012), cx, y, s * (HW + 0.006));
      for (const x of [a - 0.034, b + 0.034]) B.add(M.trim, box(0.018, h + 0.086, 0.012), x, cy, s * (HW + 0.006));
      if (w > 1) B.add(M.trim, box(0.028, h, 0.02), cx, cy, s * (HW - 0.012));
      B.add(M.glass, new T.PlaneGeometry(w, h), cx, cy, s * (HW - 0.016), 0, face);
    }
    for (const d of doors) {
      // jambs either side of the channel the leaves run in
      for (const [z, depth] of [[HW - 0.009, 0.02], [IW + 0.012, 0.024]]) {
        for (const x of [d - DOOR.w / 2 - 0.014, d + DOOR.w / 2 + 0.014]) B.add(M.black, box(0.028, DOOR.y1 - DOOR.y0, depth), x, (DOOR.y0 + DOOR.y1) / 2, s * z);
        B.add(M.black, box(DOOR.w + 0.056, 0.03, depth), d, DOOR.y1 + 0.015, s * z);
      }
      B.add(M.trim, box(DOOR.w + 0.08, 0.04, HW - IW + 0.03), d, DOOR.y0 - 0.02, s * ((HW + IW) / 2 + 0.008));
      B.add(M.coral, box(0.07, 0.045, 0.02), d, 2.285, s * (HW + 0.008)); // door lamp
    }
    // side destination board, lettering, car number, priority card
    B.add(M.black, box(0.78, 0.17, 0.018), 0, 2.232, s * (HW + 0.004));
    B.add(M.lit, card(0.73, 0.137, PRINT.side), 0, 2.232, s * (HW + 0.015), 0, face);
    B.add(M.print, card(0.62, 0.09, PRINT.logo), 0, 1.13, s * (HW + 0.004), 0, face);
    const nx = s > 0 ? -2.52 : 2.52;
    B.add(M.print, card(0.15, 0.15, PRINT.nums(index)), nx, 1.92, s * (HW + 0.004), 0, face);
    B.add(M.print, card(0.28, 0.115, PRINT.priority), -nx, 1.62, s * (HW + 0.004), 0, face);
  }

  /* roof */
  const roof = grid(1, 20, (u, v) => { const [z, y] = arc(v * Math.PI); return [x0 + u * len, y, z]; });
  B.add(M.roof, roof);
  for (const a of [0.5, Math.PI - 0.5]) { // rain ribs along the shoulders
    const [z, y] = arc(a, 0.008);
    B.add(M.trim, box(len - 0.1, 0.018, 0.03), xm, y, z);
  }
  const top = EAVE + CROWN;
  /** A low rounded casing on the roof. */
  const pod = (x, l, w, h) => {
    B.add(M.roof, grid(1, 8, (u, v) => {
      const a = v * Math.PI, c = Math.cos(a);
      return [x - l / 2 + u * l, top - 0.035 + Math.pow(Math.sin(a), 0.5) * h, Math.sign(c) * Math.sqrt(Math.abs(c)) * w / 2];
    }));
    for (const s of [-1, 1]) {
      const cap = new T.CircleGeometry(1, 10, 0, Math.PI);
      cap.scale(w / 2, h, 1);
      B.add(M.under, cap, x + (s * l) / 2, top - 0.035, 0, 0, (s * Math.PI) / 2);
    }
  };
  pod(-0.35, 1.7, 1.3, 0.16);
  for (let i = 0; i < 9; i++) B.add(M.under, box(0.05, 0.012, 0.78), -1.02 + i * 0.17, top + 0.125, 0);
  pod(1.75, 0.75, 0.8, 0.1);

  const panto = index === (total > 1 ? 1 : 0);
  if (!panto) pod(-2.05, 0.75, 0.8, 0.1);
  else {
    const px = -2.05, base = top + 0.035;
    const bar = (a, b, r, m = M.under) => {
      const va = new T.Vector3(...a), d = new T.Vector3(...b).sub(va), L = d.length();
      const g = cyl(r, r, L, 5);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()));
      B.add(m, g, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    };
    for (const z of [-0.34, 0.34]) {
      for (const x of [px - 0.28, px + 0.28]) B.add(M.black, cyl(0.035, 0.045, 0.06, 8), x, top - 0.01, z);
      B.add(M.under, box(0.75, 0.03, 0.04), px, base, z);
    }
    bar([px - 0.3, base, 0], [px + 0.34, 2.89, 0], 0.022);
    bar([px + 0.34, 2.89, 0], [px - 0.02, 2.965, 0], 0.016);
    bar([px - 0.3, base, 0.12], [px + 0.26, 2.87, 0.05], 0.009);
    for (const x of [-0.07, 0.07]) B.add(M.trim, box(0.035, 0.02, 0.95), px - 0.02 + x, 2.985, 0);
    for (const s of [-1, 1]) bar([px - 0.02, 2.985, s * 0.475], [px - 0.02, 2.93, s * 0.6], 0.012, M.trim);
    B.add(M.under, box(0.1, 0.02, 0.8), px - 0.02, 2.965, 0);
  }

  /* underframe, equipment boxes, bogies */
  B.add(M.under, box(len - 0.1, 0.13, 1.96), xm, SILL - 0.065, 0);
  for (const [x, l, h, w] of [[-0.82, 0.72, 0.33, 1.9], [0.02, 0.8, 0.27, 1.76], [0.85, 0.62, 0.36, 1.86]]) {
    B.add(M.under, box(l, h, w), x, 0.59 - h / 2, 0);
    for (const s of [-1, 1]) {
      B.add(M.black, box(l * 0.78, h * 0.62, 0.012), x, 0.59 - h / 2, s * (w / 2 + 0.006));
      for (let k = 0; k < 3; k++) B.add(M.wheel, box(l * 0.6, 0.012, 0.012), x, 0.59 - h * 0.3 - k * h * 0.17, s * (w / 2 + 0.014));
    }
  }
  for (const bx of [-2.12, 2.12]) {
    for (const s of [-1, 1]) {
      B.add(M.under, box(1.28, 0.1, 0.09), bx, 0.34, s * 0.7);
      B.add(M.under, box(0.42, 0.09, 0.1), bx, 0.25, s * 0.71);
      B.add(M.black, cyl(0.095, 0.095, 0.16, 10), bx, 0.47, s * 0.68); // air spring
      for (const dx of [-0.45, 0.45]) {
        B.add(M.under, box(0.15, 0.14, 0.07), bx + dx, 0.26, s * 0.73);
        B.add(M.wheel, cyl(0.26, 0.26, 0.085, 18), bx + dx, 0.26, s * 0.53, Math.PI / 2);
        B.add(M.under, cyl(0.285, 0.285, 0.022, 18), bx + dx, 0.26, s * 0.482, Math.PI / 2);
        B.add(M.trim, cyl(0.065, 0.065, 0.02, 10), bx + dx, 0.26, s * 0.775, Math.PI / 2);
      }
    }
    for (const dx of [-0.45, 0.45]) B.add(M.under, cyl(0.045, 0.045, 1.4, 6), bx + dx, 0.26, 0, Math.PI / 2);
    B.add(M.under, box(0.34, 0.13, 1.4), bx, 0.45, 0);
  }

  /* interior */
  const inX0 = x0 + 0.01, inX1 = x1 - 0.01, inLen = inX1 - inX0, inMid = (inX0 + inX1) / 2;
  const floor = new T.PlaneGeometry(inLen, 2 * HW - 0.04);
  B.add(M.inside, paint(floor, C.floor), inMid, FLOOR, 0, -Math.PI / 2);
  B.add(M.inside, paint(new T.PlaneGeometry(inLen, 2 * HW - 0.02), C.strap), inMid, EAVE - 0.01, 0, Math.PI / 2);
  for (const z of [-0.42, 0.42]) B.add(M.ceiling, box(inLen - 0.3, 0.02, 0.13), inMid, EAVE - 0.025, z);

  const benches = [[-0.95, 0.95]];
  if (!has(-1)) benches.push([-3.18, -2.36]);
  if (!has(1)) benches.push([2.36, 3.18]);
  for (const [a, b] of benches) {
    const l = b - a, cx = (a + b) / 2;
    for (const s of [-1, 1]) {
      B.add(M.inside, paint(box(l, 0.09, 0.36), C.seat), cx, 1.14, s * (IW - 0.18));
      B.add(M.inside, paint(box(l, 0.36, 0.07), C.seatTop), cx, 1.34, s * (IW - 0.035));
      B.add(M.inside, paint(box(l - 0.08, 0.22, 0.03), C.dark), cx, 0.98, s * (IW - 0.3));
      for (const x of [a, b]) B.add(M.inside, paint(box(0.035, 0.52, 0.4), C.lining), x, 1.34, s * (IW - 0.2));
    }
  }
  // poles, hand rails, straps
  for (const s of [-1, 1]) {
    for (const x of [-1.04, 0, 1.04]) B.add(M.inside, paint(cyl(0.017, 0.017, EAVE - 1.1, 6, true), C.steel), x, (EAVE + 1.1) / 2, s * (IW - 0.37));
    B.add(M.inside, paint(cyl(0.015, 0.015, inLen - 0.3, 5, true), C.steel), inMid, 2.24, s * 0.56, 0, 0, Math.PI / 2);
    for (let x = inX0 + 0.35; x < inX1 - 0.25; x += 0.34) {
      if (Math.abs(Math.abs(x) - DOOR.at) < 0.3) continue;
      B.add(M.inside, paint(box(0.014, 0.13, 0.014), C.strap), x, 2.17, s * 0.56);
      B.add(M.inside, paint(new T.TorusGeometry(0.052, 0.009, 4, 3), C.strap), x, 2.06, s * 0.56, 0, 0, Math.PI / 2);
    }
    // framed posters above the windows and doors
    [-1.0, 1.0].forEach((x, i) => B.add(M.lit, card(0.5, 0.147, PRINT.wide(index + i + (s > 0 ? 1 : 0))), x, 2.31, s * (IW - 0.006), 0, s > 0 ? Math.PI : 0));
    // poster beside the end of the bench
    B.add(M.lit, card(0.21, 0.3, PRINT.ads(index + (s > 0 ? 0 : 2))), s * 0.95, 1.86, s * (IW - 0.008), 0, s > 0 ? Math.PI : 0);
  }
  // hanging posters across the aisle
  [-0.55, 0.55].forEach((x, i) => {
    for (const [turn, dx, k] of [[Math.PI / 2, 0.004, 0], [-Math.PI / 2, -0.004, 2]]) {
      B.add(M.lit, card(0.3, 0.3, PRINT.ads(index + i + k)), x + dx, 2.225, 0, 0, turn);
    }
  });

  // passengers: a few seated, a few on their feet
  const seats = [[-0.66, -1], [0.3, -1], [0.66, 1], [-0.18, 1]];
  seats.forEach(([x, s], i) => {
    if (i === 3 && index % 2 === 0) return;
    passenger(B, M, rnd, x + (rnd() - 0.5) * 0.12, s * (IW - 0.25), s > 0 ? Math.PI : 0, true);
  });
  passenger(B, M, rnd, -1.42 + rnd() * 0.2, 0.3, 2.6, false);
  passenger(B, M, rnd, 0.95 + rnd() * 0.3, -0.25, -0.5, false);
  if (index % 2) passenger(B, M, rnd, 2.0, 0.1, -1.7, false);

  /* ends */
  for (const end of [-1, 1]) {
    const turn = (end * Math.PI) / 2;
    if (!has(end)) {
      // end wall with the way through to the next car, and half of the bellows
      const s = new T.Shape();
      s.moveTo(HW, SILL); s.lineTo(HW, EAVE);
      for (let i = 1; i <= 16; i++) s.lineTo(...arc((i / 16) * Math.PI));
      s.lineTo(-HW, SILL); s.closePath();
      s.holes.push(new T.Path([[-0.36, FLOOR], [0.36, FLOOR], [0.36, 2.2], [-0.36, 2.2]].map(([a, b]) => new T.Vector2(a, b))));
      B.add(M.steel, new T.ShapeGeometry(s, 1), end * HL, 0, 0, 0, turn);
      B.add(M.inside, paint(new T.ShapeGeometry(s, 1), C.lining), end * (HL - 0.035), 0, 0, 0, -turn);
      for (let i = 0; i < 3; i++) {
        const deep = CAR.gap / 6, x = end * (HL + deep * (i + 0.5)), grow = i === 1 ? 0 : 0.05;
        const w = 0.86 + grow, h = 1.5 + grow, cy = FLOOR - 0.02 + 0.73;
        for (const z of [-w / 2, w / 2]) B.add(M.black, box(deep, h, 0.09), x, cy, z);
        for (const y of [cy - h / 2, cy + h / 2]) B.add(M.black, box(deep, 0.08, w + 0.09), x, y, 0);
      }
      B.add(M.under, box(0.15, 0.1, 0.18), end * (HL + 0.075), 0.55, 0);
    }
  }

  const tris = B.build(car);

  /* cab fronts, built facing +x then turned */
  let extra = 0;
  const lamps = [];
  for (const end of cabs) {
    const N = builder(), head = builder(), tail = builder(), dark = builder();
    // the shell, with levels closer together over the roof curve
    const levels = [SILL - 0.1, 0.95, 1.2, 1.45, 1.75, 2.05, 2.3, EAVE, 2.53, 2.62, 2.69, 2.74, 2.768, EAVE + CROWN];
    N.add(M.steel, grid(28, levels.length - 1, (u, v) => nose(1 - 2 * u, levels[Math.round(v * (levels.length - 1))])));
    // grid() runs +z to -z, so patches are given from the larger a to the smaller
    const P = (m, a0, a1, y0, y1, out, nu = 12, nv = 3, rect) => N.add(m, patch(a0, a1, y0, y1, out, nu, nv, rect));
    P(M.black, 0.64, -0.64, 1.45, 2.57, 0.006, 24, 8);                     // black mask
    P(M.screen, 0.57, 0.018, 1.52, 2.23, 0.011, 12, 5);                    // windscreen, two panes
    P(M.screen, -0.018, -0.57, 1.52, 2.23, 0.011, 12, 5);
    P(M.lit, 0.35, -0.35, 2.29, 2.52, 0.013, 14, 2, PRINT.dest);           // destination board
    for (const s of [1, -1]) {                                              // cab side windows
      P(M.black, s > 0 ? 0.95 : -0.69, s > 0 ? 0.69 : -0.95, 1.5, 2.2, 0.006, 6, 4);
      P(M.screen, s > 0 ? 0.93 : -0.71, s > 0 ? 0.71 : -0.93, 1.54, 2.16, 0.011, 6, 4);
    }
    P(M.teal, 1, -1, 1.29, 1.378, 0.006, 28, 1);
    P(M.coral, 1, -1, 1.253, 1.271, 0.006, 28, 1);
    P(M.teal, 1, -1, 2.314, 2.376, 0.003, 28, 1);
    P(M.black, 1, -1, SILL - 0.1, SILL + 0.03, 0.006, 28, 1);
    for (const s of [1, -1]) {                                              // lamp housings
      P(M.black, s > 0 ? 0.66 : -0.32, s > 0 ? 0.32 : -0.66, 0.92, 1.15, 0.007, 8, 1);
    }
    // wipers, coupler, snow guard and the floor under the nose
    for (const z of [-0.45, 0.25]) N.add(M.under, box(0.014, 0.4, 0.014), front(1.72) + 0.012, 1.72, z, -0.5, 0, 0.14);
    N.add(M.under, box(0.34, 0.14, 1.66), 2.98, 0.37, 0);
    N.add(M.black, box(0.26, 0.12, 0.3), 3.12, 0.54, 0);
    for (const z of [-0.62, 0.62]) N.add(M.under, box(0.06, 0.26, 0.08), 3.05, 0.5, z);
    N.add(M.under, box(0.3, 0.06, 1.7), 2.98, SILL - 0.11, 0);
    N.add(M.print, card(0.16, 0.16, PRINT.nums(index)), front(1.16) + 0.01, 1.16, 0, 0, Math.PI / 2);
    // head lamps inboard, tail lamps outboard; the pair not in use shows as dull lenses
    for (const s of [1, -1]) {
      const lens = (B2, m, a, b) => B2.add(m, patch(Math.max(s * a, s * b), Math.min(s * a, s * b), 0.96, 1.11, 0.013, 4, 1));
      lens(head, M.head, 0.35, 0.47); lens(head, M.off, 0.51, 0.63);
      lens(tail, M.tail, 0.51, 0.63); lens(tail, M.off, 0.35, 0.47);
    }
    // a partition closes the passenger room off from the cab
    dark.add(M.inside, paint(new T.PlaneGeometry(2 * IW, EAVE - FLOOR), C.lining), NOSE.back - 0.02, (EAVE + FLOOR) / 2, 0, 0, -Math.PI / 2);
    dark.add(M.screen, new T.PlaneGeometry(1.3, 0.6), NOSE.back - 0.026, 1.82, 0, 0, -Math.PI / 2);

    const face = new T.Group();
    face.rotation.y = end > 0 ? 0 : Math.PI;
    car.add(face);
    extra += N.build(face) + dark.build(face);
    const white = new T.Group(), red = new T.Group();
    face.add(white, red);
    extra += head.build(white);
    tail.build(red);
    lamps.push({ end, white, red });
  }

  /* sliding door leaves: one group for those that travel toward +x, one for -x */
  const leaves = [-1, 1].map((way) => {
    const D = builder(), g = new T.Group();
    const w = DOOR.w / 2, h = DOOR.y1 - DOOR.y0, cy = (DOOR.y0 + DOOR.y1) / 2;
    const gw = [-0.17, 0.17], gy = [1.36, 2.08];
    for (const d of doors) for (const s of [-1, 1]) {
      const cx = d + (way * w) / 2, z = s * 1.03, face = s < 0 ? Math.PI : 0;
      const pane = [[gw[0], gw[1], gy[0], gy[1]]];
      D.add(M.steel, wall(-w / 2 + 0.003, w / 2 - 0.003, DOOR.y0, DOOR.y1, pane, s < 0), cx, 0, z + s * 0.014);
      D.add(M.inside, paint(wall(-w / 2 + 0.003, w / 2 - 0.003, DOOR.y0, DOOR.y1, pane, s > 0), C.lining), cx, 0, z - s * 0.014);
      for (const y of gy) D.add(M.black, box(gw[1] - gw[0] + 0.03, 0.022, 0.034), cx, y, z);
      for (const x of gw) D.add(M.black, box(0.022, gy[1] - gy[0], 0.034), cx + x, (gy[0] + gy[1]) / 2, z);
      D.add(M.doorGlass, new T.PlaneGeometry(gw[1] - gw[0], gy[1] - gy[0]), cx, (gy[0] + gy[1]) / 2, z + s * 0.004, 0, face);
      D.add(M.black, box(0.014, h, 0.032), cx - way * (w / 2 - 0.007), cy, z); // rubber edge
      D.add(M.teal, box(w - 0.02, 0.085, 0.006), cx, 1.335, z + s * 0.016);
      D.add(M.coral, box(w - 0.02, 0.018, 0.006), cx, 1.262, z + s * 0.016);
    }
    extra += D.build(g);
    car.add(g);
    return { g, way };
  });

  car.userData.triangles = Math.round(tris + extra);
  return { car, leaves, lamps };
}

/**
 * Builds the set. setDoors(0 closed .. 1 open) moves the doors on both sides; setDirection(+1 | -1) says
 * which way the train is running, so the leading cab shows white lamps and the trailing one red.
 */
export function makeTrain({ cars = 3 } = {}) {
  const M = materials();
  const made = Array.from({ length: cars }, (_, i) => makeCar(M, i, cars));
  const setDoors = (t) => {
    const k = Math.min(1, Math.max(0, t)) * DOOR.slide;
    for (const c of made) for (const l of c.leaves) l.g.position.x = l.way * k;
  };
  const setDirection = (sign) => {
    const s = sign < 0 ? -1 : 1;
    for (const c of made) for (const l of c.lamps) { l.white.visible = l.end === s; l.red.visible = l.end !== s; }
  };
  setDirection(1);
  return { cars: made.map((c) => c.car), setDoors, setDirection };
}
