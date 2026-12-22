// A summer festival night (夏祭り): strings of chochin, nobori banners, two yatai on the open side and fireworks
// over the city behind, round Mount Fuji. Switched on from the season menu.
//   set(on), get(), update(t, dt, busy)
// Turning it on shows a summer night without touching the saved season and time; turning it off goes back.
// Everything is built once, on the first switch-on, and nothing is allocated per frame after that.
import { T, LAYOUT, JP, random, tex, fit, lightPool, bake } from './kit.js';
import { audioBus } from '../sounds.js';

const SEASON_KEY = 'kitbag-season', TIME_KEY = 'kitbag-time';

const read = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
/** Runs fn, then puts the saved choice under `key` back exactly as it was. */
function keeping(key, fn) {
  const was = read(key);
  fn();
  try { if (was === null) localStorage.removeItem(key); else localStorage.setItem(key, was); } catch { /* private mode */ }
}

export function createFestival(ctx) {
  const { scene, camera, renderer, seasons, time, reduce } = ctx;
  let on = false, built = null, fallback = null;

  function set(next) {
    next = !!next;
    if (next === on) return;
    on = next;
    if (on) {
      built ||= build();
      fallback = { season: seasons.get(), time: time.mode() };
      keeping(SEASON_KEY, () => seasons.set('summer'));
      keeping(TIME_KEY, () => time.set('night'));
      built.start();
    } else {
      // whatever is saved now is the user's choice, including one made during the festival
      const season = read(SEASON_KEY), hour = read(TIME_KEY);
      keeping(SEASON_KEY, () => seasons.set(seasons.names.includes(season) ? season : fallback.season));
      keeping(TIME_KEY, () => time.set(hour === 'auto' || time.names.includes(hour) ? hour : fallback.time));
    }
    built.root.visible = on;
  }

  function build() {
    const root = new T.Group();
    root.name = 'festival';
    root.visible = false;
    scene.add(root);
    const clock = { value: 0 };
    const lanterns = makeLanterns(root, clock);
    makeStrings(root, lanterns);
    // everything that never moves is merged by material once it is built
    const still = new T.Group();
    root.add(still);
    makeYatai(still, lanterns);
    lanterns.finish();
    makeNobori(root, still, clock);
    makeAndon(still);
    bake(still);
    const works = makeFireworks(root, { camera, renderer, reduce });
    return {
      root,
      start: () => works.start(),
      update(t, busy) {
        if (!reduce) clock.value = t;
        works.update(t, busy);
      },
    };
  }

  return {
    set,
    get: () => on,
    update(t, dt, busy) { if (on) built.update(t, busy); },
  };
}

/* ================= helpers ================= */

const unlit = (o) => new T.MeshBasicMaterial(o);
function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geometry, material);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const boxer = () => {
  const geos = new Map();
  return (parent, w, h, d, material, x, y, z) => {
    const key = `${w},${h},${d}`;
    if (!geos.has(key)) geos.set(key, new T.BoxGeometry(w, h, d));
    return add(parent, geos.get(key), material, x, y, z);
  };
};

/** Sways what hangs below its own origin. Positions are in the instance's space. */
function sway(material, clock, key, code) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSway = clock;
    shader.vertexShader = 'uniform float uSway;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${code}`);
  };
  material.customProgramCacheKey = () => key;
}

/* ================= chochin ================= */

function lanternMap(paper, ink, rib) {
  return tex(512, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, paper[0]); grad.addColorStop(0.52, paper[1]); grad.addColorStop(1, paper[0]);
    g.fillStyle = grad; g.fillRect(0, 0, 512, 128);
    g.fillStyle = rib;
    for (let y = 9; y < 128; y += 12) g.fillRect(0, y, 512, 2);
    g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      // widened, as the lantern stretches the picture upwards
      g.save(); g.translate(64 + i * 128, 68); g.scale(1.4, 1);
      fit(g, '祭', 0, 0, 80, 66, JP, 800);
      g.restore();
    }
  });
}

/** Instanced paper lanterns. hang(x, y, z, scale, white) places one by its hook; finish() builds the meshes. */
function makeLanterns(root, clock) {
  const list = [];
  return {
    hang(x, y, z, s = 1, white = false) { list.push({ x, y, z, s, white }); },
    finish() {
      // unit lantern: hook at the origin, body about 0.19 tall and 0.15 wide
      const pts = [[0.038, -0.205], [0.064, -0.188], [0.076, -0.15], [0.078, -0.115], [0.076, -0.08], [0.064, -0.042], [0.038, -0.025]].map(([r, y]) => new T.Vector2(r, y));
      const body = new T.LatheGeometry(pts, 14);
      const cap = new T.CylinderGeometry(0.04, 0.04, 0.02, 10);
      const code = `float sw = sin(uSway * 1.4 + instanceMatrix[3].x * 2.3 + instanceMatrix[3].z) * 0.07;
        transformed.x += sw * -position.y;
        transformed.z += sw * 0.5 * -position.y;`;
      const paper = (map) => {
        const m = unlit({ map, color: new T.Color(1.3, 1.3, 1.3) });
        sway(m, clock, 'festival-lantern', code);
        return m;
      };
      const red = paper(lanternMap(['#c22614', '#ff6a30'], '#fff0d0', 'rgba(70,0,0,.35)'));
      const white = paper(lanternMap(['#d8b884', '#fff0c8'], '#b81c10', 'rgba(110,70,30,.3)'));
      const dark = unlit({ color: 0x1a100c });
      sway(dark, clock, 'festival-lantern', code);
      const dummy = new T.Object3D();
      const instanced = (geometry, material, items) => {
        const m = new T.InstancedMesh(geometry, material, items.length);
        items.forEach((l, i) => {
          dummy.position.set(l.x, l.y, l.z); dummy.scale.setScalar(l.s); dummy.updateMatrix();
          m.setMatrixAt(i, dummy.matrix);
        });
        m.computeBoundingSphere();
        root.add(m);
      };
      instanced(body, red, list.filter((l) => !l.white));
      instanced(body, white, list.filter((l) => l.white));
      // two caps and the loop it hangs by, as one geometry drawn for every lantern
      const fittings = merge([cap.clone().translate(0, -0.022, 0), cap.clone().translate(0, -0.208, 0), new T.CylinderGeometry(0.003, 0.003, 0.014, 4).translate(0, -0.007, 0)]);
      instanced(fittings, dark, list);
      // a soft halo round each
      const pos = new Float32Array(list.length * 3), col = new Float32Array(list.length * 3);
      list.forEach((l, i) => {
        pos.set([l.x, l.y - 0.115 * l.s, l.z], i * 3);
        col.set(l.white ? [1, 0.7, 0.35] : [1, 0.3, 0.1], i * 3);
      });
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('color', new T.BufferAttribute(col, 3));
      const dot = tex(64, 64, (c) => {
        const r = c.createRadialGradient(32, 32, 0, 32, 32, 32);
        r.addColorStop(0, 'rgba(255,255,255,.8)'); r.addColorStop(0.4, 'rgba(255,255,255,.25)'); r.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = r; c.fillRect(0, 0, 64, 64);
      });
      const halo = new T.Points(g, new T.PointsMaterial({ size: 0.36, map: dot, vertexColors: true, transparent: true, opacity: 0.3, blending: T.AdditiveBlending, depthWrite: false }));
      halo.renderOrder = 3;
      root.add(halo);
    },
  };
}

/** Joins indexed geometries (position and index only). */
function merge(list) {
  const pos = [], index = [];
  let base = 0;
  for (const g of list) {
    pos.push(...g.attributes.position.array);
    for (const i of g.index.array) index.push(base + i);
    base += g.attributes.position.count;
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setIndex(index);
  return out;
}

/* ================= strings of lanterns ================= */

// Rows along the lane: [z, height of the cord, from x, to x]. The gaps skip what already hangs there.
const BOARDS = [-15.71, -15.48, -9.85, -6.12, 3.72, 8.52, 10.3]; // signs, boards, clock, baskets
const ROWS = [
  { z: 2.27, y: 2.7, from: -19.4, to: 16.4 }, // clear of the station name
  { z: 0.34, y: 2.72, from: 2.5, to: 16.4 },
  { z: 0.34, y: 2.72, from: -19.4, to: -5.4 }, // stops short of the sweet shop's curtain lettering
];

function makeStrings(root, lanterns) {
  const cord = [];
  for (const row of ROWS) {
    const span = 2.4, step = 0.4;
    let n = 0, last = null;
    for (let x = row.from; x <= row.to + 1e-6; x += step, n++) {
      const u = (((x - 1.2) / span) % 1 + 1) % 1; // sags between the roof beams
      const y = row.y - Math.sin(u * Math.PI) * 0.035;
      if (BOARDS.some((b) => Math.abs(x - b) < 0.2)) { last = null; continue; }
      lanterns.hang(x, y, row.z, 0.9, n % 2 === 1);
      if (last) cord.push(last[0], last[1], row.z, x, y, row.z);
      last = [x, y];
    }
  }
  // three small ones each side of the lane's name board, in view from the machine
  for (const s of [-1, 1]) {
    const xs = [1.195, 1.31, 1.425];
    xs.forEach((x, i) => lanterns.hang(s * x, 2.69 - (i === 1 ? 0.02 : 0), -0.5, 0.72, i === 1));
    cord.push(s * 1.14, 2.72, -0.5, s * 1.31, 2.67, -0.5, s * 1.31, 2.67, -0.5, s * 1.48, 2.72, -0.5);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(cord, 3));
  root.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x1c1410 })));
}

/* ================= yatai ================= */

function stripes(a, b, n, w = 256, h = 64) {
  return tex(w, h, (g) => {
    for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? b : a; g.fillRect((i * w) / n, 0, w / n + 1, h); }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, h - 6, w, 6);
  });
}
function board(w, h, bg, fg, text, sub) {
  return tex(w, h, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, text, w / 2, sub ? h * 0.42 : h * 0.54, w * 0.84, Math.round(h * (sub ? 0.58 : 0.68)), JP, 800);
    if (sub) fit(g, sub, w / 2, h * 0.8, w * 0.8, Math.round(h * 0.17), JP, 700);
  });
}

function makeYatai(root, lanterns) {
  const box = boxer();
  const lambert = (color, o = {}) => new T.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.18, ...o });
  const wood = lambert(0x7a4a28), woodDark = lambert(0x3c2416);
  const awning = (a, b) => { const map = stripes(a, b, 12); return new T.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.3 }); };
  const sign = (parent, w, h, map, x, y, z, turn = 0) => {
    const m = add(parent, new T.PlaneGeometry(w, h), unlit({ map, color: new T.Color(1.05, 1.05, 1.05) }), x, y, z);
    m.rotation.y = turn;
    return m;
  };

  // one each side, small and shallow between the camera's line (z = 2.7) and the planters, so from the lane view
  // they never stand in front of the shops, and stay below eye height; the front (local +z) faces the lane
  const Z = 2.87, S = 0.65, DEEP = 0.5;
  for (const [x, kind] of [[-2.65, 'ice'], [2.65, 'fish']]) {
    const g = new T.Group();
    g.position.set(x, 0, Z); g.rotation.y = Math.PI; g.scale.set(S, S, DEEP);
    root.add(g);
    const ice = kind === 'ice';
    const cloth = awning(ice ? '#2a6cc0' : '#c02c1c', '#f4ecd8');
    const W = 1.4, D = 0.5;
    box(g, W, 0.62, D - 0.06, woodDark, 0, 0.47, -0.02);
    sign(g, W - 0.04, 0.5, stripes(ice ? '#2a6cc0' : '#c02c1c', '#f4ecd8', 14), 0, 0.49, D / 2 - 0.045);
    for (const sx of [-1, 1]) {
      const side = sign(g, D - 0.08, 0.5, stripes(ice ? '#2a6cc0' : '#c02c1c', '#f4ecd8', 6), sx * (W / 2 + 0.012), 0.49, -0.02, sx * Math.PI / 2);
      side.material.color.setScalar(0.6);
    }
    box(g, W + 0.08, 0.04, D + 0.04, wood, 0, 0.8, 0);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) box(g, 0.04, 1.96, 0.04, wood, sx * (W / 2 - 0.01), 0.98, sz * (D / 2 - 0.03));
      box(g, 0.05, 0.1, 0.05, woodDark, sx * (W / 2 - 0.12), 0.05, 0);
    }
    for (const sz of [-1, 1]) {
      const slope = box(g, W + 0.14, 0.025, 0.34, cloth, 0, 2.04, sz * 0.15);
      slope.rotation.x = sz * 0.34;
      const drop = sign(g, W + 0.14, 0.09, stripes(ice ? '#2a6cc0' : '#c02c1c', '#f4ecd8', 12), 0, 1.945, sz * 0.312, sz > 0 ? 0 : Math.PI);
      drop.material.color.setScalar(0.85);
    }
    box(g, W + 0.16, 0.035, 0.05, woodDark, 0, 2.1, 0);
    const title = board(512, 112, '#fbeecb', ice ? '#1c4c9c' : '#a8200f', ice ? 'かき氷' : '金魚すくい');
    sign(g, 0.9, 0.2, title, 0, 1.79, D / 2 + 0.005);
    // the end that faces down the lane towards you
    const end = ice
      ? board(256, 320, '#f4f8ff', '#d0281c', '氷', 'いちご ・ 抹茶 ・ ラムネ')
      : board(256, 320, '#fff2d8', '#c8320f', '金魚', '一回 三百円');
    for (const sx of [-1, 1]) sign(g, 0.34, 0.42, end, sx * (W / 2 + 0.012), 1.4, 0, sx * Math.PI / 2);
    box(g, W, 0.5, 0.02, woodDark, 0, 1.2, -D / 2 + 0.03);
    box(g, W - 0.12, 0.02, 0.03, unlit({ color: new T.Color(3, 2.1, 1.1) }), 0, 1.9, 0.02);

    if (ice) {
      // the shaving machine, cups heaped with ice, and syrup bottles
      const iron = lambert(0x2f7a8c);
      box(g, 0.22, 0.04, 0.2, iron, -0.45, 0.84, 0);
      for (const s of [-1, 1]) box(g, 0.025, 0.3, 0.025, iron, -0.45 + s * 0.09, 1.0, 0);
      box(g, 0.24, 0.05, 0.14, iron, -0.45, 1.16, 0);
      add(g, new T.CylinderGeometry(0.065, 0.065, 0.11, 12), unlit({ color: 0xd8f0ff }), -0.45, 1.06, 0);
      const wheel = add(g, new T.TorusGeometry(0.07, 0.012, 6, 18), iron, -0.45, 1.27, 0);
      wheel.rotation.x = 0.3;
      const cup = new T.CylinderGeometry(0.05, 0.035, 0.08, 10);
      const heap = new T.SphereGeometry(0.052, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      const paper = lambert(0xf0ece0);
      ['#ff4a5a', '#8cd83a', '#4ab8ff', '#ffc020'].forEach((c, i) => {
        const cx = -0.14 + i * 0.19;
        add(g, cup, paper, cx, 0.86, 0.1);
        add(g, heap, unlit({ color: c }), cx, 0.9, 0.1).scale.y = 1.2;
        add(g, new T.CylinderGeometry(0.028, 0.028, 0.16, 10), lambert(new T.Color(c).getHex()), cx, 0.9, -0.12);
        add(g, new T.CylinderGeometry(0.01, 0.016, 0.06, 8), paper, cx, 1.01, -0.12);
      });
    } else {
      // the tank, its fish, the paper scoops, and bagged fish hung at the back
      const tank = lambert(0x1c5cb0);
      box(g, 1.1, 0.07, 0.3, tank, 0, 0.855, 0.03);
      const water = add(g, new T.PlaneGeometry(1.04, 0.26), unlit({ color: 0x3fa8d8 }), 0, 0.893, 0.03);
      water.rotation.x = -Math.PI / 2;
      const fish = new T.SphereGeometry(0.02, 8, 6);
      const tail = new T.ConeGeometry(0.016, 0.03, 4).rotateZ(-Math.PI / 2);
      const orange = unlit({ color: 0xff5a14 }), black = unlit({ color: 0x1a1414 });
      const r = random(77);
      for (let i = 0; i < 13; i++) {
        const f = new T.Group();
        f.position.set(-0.46 + r() * 0.92, 0.897, -0.05 + r() * 0.16);
        f.rotation.y = r() * Math.PI * 2;
        g.add(f);
        const m = i % 6 === 5 ? black : orange;
        add(f, fish, m).scale.set(1.5, 0.35, 0.8);
        add(f, tail, m, -0.042, 0, 0).scale.y = 0.5;
      }
      const bag = new T.SphereGeometry(0.06, 10, 8);
      const clear = unlit({ color: 0x9ad4f0, transparent: true, opacity: 0.45, depthWrite: false });
      for (let i = 0; i < 4; i++) {
        const bx = -0.42 + i * 0.28;
        add(g, bag, clear, bx, 1.18, -0.14).scale.y = 1.15;
        add(g, fish, orange, bx + 0.01, 1.17, -0.14).scale.set(1.3, 0.7, 0.6);
        box(g, 0.004, 0.22, 0.004, woodDark, bx, 1.34, -0.14);
      }
      const rim = new T.TorusGeometry(0.035, 0.005, 6, 16);
      for (let i = 0; i < 3; i++) add(g, rim, unlit({ color: [0xff6088, 0x60c8ff, 0xffd040][i] }), 0.42 + i * 0.03, 0.9 + i * 0.008, 0.19).rotation.x = Math.PI / 2;
    }
    const pool = lightPool(g, 2.0, 1.1, ice ? 0xffc890 : 0xff9450, 0.3);
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.02, 0.45);
    for (const s of [-1, 1]) lanterns.hang(x + s * 0.6 * S, 1.93 * S, Z - 0.11, 0.5, s < 0 === ice);
  }
}

/* ================= nobori ================= */

function noboriMap(bg, fg, band, text) {
  return tex(128, 512, (g) => {
    g.fillStyle = bg; g.fillRect(0, 0, 128, 512);
    g.fillStyle = band; g.fillRect(0, 0, 128, 40); g.fillRect(0, 486, 128, 26);
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    const chars = [...text], step = 420 / chars.length, size = Math.min(92, step * 0.94);
    chars.forEach((c, i) => fit(g, c, 64, 52 + step * (i + 0.5), 108, size, JP, 800));
  });
}

// x of each banner on the open side (the cloth hangs across the walkway's edge, read from along the lane)
const NOBORI = [[-15.3, 0], [-11.9, 2], [-7.6, 1], [-4.45, 3], [4.55, 1], [8.45, 3], [11.75, 2], [15.75, 0]];

function makeNobori(root, still, clock) {
  const Z = 2.95; // beyond the camera's line, so they do not cut across the view down the lane
  const styles = [['#c8261a', '#fff2d8', '#f4c440', '夏祭り'], ['#f4ecd8', '#1c4ca0', '#1c4ca0', '花火大会'], ['#1c3c80', '#fff4d8', '#e8503a', 'かき氷'], ['#f0b424', '#5a1408', '#c8261a', '盆踊り']];
  const cloth = new T.PlaneGeometry(0.3, 1.25, 4, 16);
  const mats = styles.map(([bg, fg, band, text]) => {
    const m = unlit({ map: noboriMap(bg, fg, band, text), color: new T.Color(0.82, 0.78, 0.74) });
    // stirs more toward the free lower corner
    sway(m, clock, 'festival-nobori', `float free = 0.6 * (1.0 - uv.y * 0.75);
      transformed.z += sin(uSway * 2.1 + position.y * 4.0 + modelMatrix[3].x) * 0.035 * free * normal.z;`);
    return m;
  });
  const pole = new T.CylinderGeometry(0.009, 0.009, 2.14, 6), foot = new T.CylinderGeometry(0.075, 0.095, 0.08, 10), arm = new T.CylinderGeometry(0.006, 0.006, 0.33, 5);
  const metal = new T.MeshLambertMaterial({ color: 0xb8b4ac }), stone = new T.MeshLambertMaterial({ color: 0x4a4844 });
  for (const [x, i] of NOBORI) {
    const turn = x < 0 ? Math.PI / 2 : -Math.PI / 2; // the front faces the machine's end of the lane
    const post = x < 0 ? 0.16 : -0.16; // the pole stands on the walkway side, clear of what lines the railing
    const frame = new T.Group();
    frame.position.set(x, 0, Z); frame.rotation.y = turn;
    still.add(frame);
    add(frame, pole, metal, post, 1.07, 0);
    add(frame, foot, stone, post, 0.04, 0);
    add(frame, arm, metal, 0, 2.11, 0).rotation.z = Math.PI / 2;
    // two faces back to back, so the lettering reads from both sides
    for (const [face, dz] of [[0, 0.002], [Math.PI, -0.002]]) {
      const m = add(root, cloth, mats[i], x + Math.sin(turn) * dz, 1.475, Z + Math.cos(turn) * dz);
      m.rotation.y = turn + face;
    }
  }
}

/* ================= andon: a standing lamp at the machine's left foot (Koko has the right one) ================= */

function makeAndon(root) {
  const face = (text) => tex(128, 224, (g) => {
    const grad = g.createRadialGradient(64, 130, 10, 64, 120, 150);
    grad.addColorStop(0, '#fff0c4'); grad.addColorStop(1, '#e8a458');
    g.fillStyle = grad; g.fillRect(0, 0, 128, 224);
    g.fillStyle = '#b01c10'; g.fillRect(0, 0, 128, 16);
    g.fillStyle = '#3a140a'; g.textAlign = 'center'; g.textBaseline = 'middle';
    [...text].forEach((c, i, all) => fit(g, c, 64, 30 + (180 / all.length) * (i + 0.5), 96, 62, JP, 800));
  });
  const wood = new T.MeshLambertMaterial({ color: 0x4a2a18, emissive: 0x1a0c06 });
  const box = boxer();
  const g = new T.Group();
  g.position.set(-0.97, 0, 0.56); g.rotation.y = 0.22;
  root.add(g);
  const paper = unlit({ map: face('夏祭り'), color: new T.Color(0.95, 0.95, 0.95) });
  box(g, 0.17, 0.3, 0.17, paper, 0, 0.245, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(g, 0.018, 0.43, 0.018, wood, x * 0.09, 0.215, z * 0.09);
  for (const y of [0.09, 0.4]) box(g, 0.21, 0.018, 0.21, wood, 0, y, 0);
  box(g, 0.12, 0.025, 0.12, wood, 0, 0.42, 0);
  const pool = lightPool(g, 0.95, 0.8, 0xffa050, 0.28);
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.018;
}

/* ================= fireworks ================= */

const SLOTS = 7, STARS = 110, TAIL = 6, RISE = 1.35;
// kinds: 0 peony, 1 chrysanthemum, 2 ring, 3 willow, 4 double shell, 5 crackle
const LIFE = [2.6, 3.0, 2.5, 4.4, 2.9, 3.0];
const PALETTE = [['#ff3a28', '#ffb060'], ['#3ad8ff', '#e8f8ff'], ['#58ff6a', '#e8ff70'], ['#c060ff', '#ff70c8'], ['#ffc040', '#ff5a20'], ['#ff5890', '#70b0ff'], ['#f0f4ff', '#ffd070']];

function makeFireworks(root, { camera, renderer, reduce }) {
  const count = SLOTS * STARS * TAIL;
  const dirs = new Float32Array(count * 3), info = new Float32Array(count * 4);
  const r = random(1207);
  let n = 0;
  for (let slot = 0; slot < SLOTS; slot++) {
    for (let star = 0; star < STARS; star++) {
      // evenly over a sphere (golden angle), a little roughened
      const y = 1 - (2 * (star + 0.5)) / STARS, rad = Math.sqrt(1 - y * y), a = star * 2.39996 + slot;
      const seed = r();
      for (let k = 0; k < TAIL; k++, n++) {
        dirs.set([Math.cos(a) * rad, y, Math.sin(a) * rad], n * 3);
        info.set([slot, k / (TAIL - 1), seed, star], n * 4);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(dirs, 3));
  geometry.setAttribute('aInfo', new T.BufferAttribute(info, 4));
  const uniforms = {
    uTime: { value: 0 }, uPx: { value: 600 },
    uOrigin: { value: Array.from({ length: SLOTS }, () => new T.Vector3()) },
    uShell: { value: Array.from({ length: SLOTS }, () => new T.Vector4(-100, 10, 0, 1)) }, // burst time, radius, kind, life
    uInner: { value: Array.from({ length: SLOTS }, () => new T.Color()) },
    uOuter: { value: Array.from({ length: SLOTS }, () => new T.Color()) },
  };
  const material = new T.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
    vertexShader: /* glsl */`
      attribute vec4 aInfo;   // slot, place along the tail, seed, star number
      uniform float uTime, uPx;
      uniform vec3 uOrigin[${SLOTS}], uInner[${SLOTS}], uOuter[${SLOTS}];
      uniform vec4 uShell[${SLOTS}];
      varying vec4 vCol;
      void main() {
        int s = int(aInfo.x + 0.5);
        float tail = aInfo.y, seed = aInfo.z, star = aInfo.w;
        vec4 shell = uShell[s];
        float age = uTime - shell.x, radius = shell.y, kind = shell.z, life = shell.w;
        vec3 origin = uOrigin[s], p = origin, col = vec3(0.0);
        float alpha = 0.0, size = 0.5;
        if (age < 0.0 && age > -${RISE.toFixed(2)} && star < 2.0) {
          // the shell climbing
          float u = max(0.0, 1.0 + age / ${RISE.toFixed(2)} - tail * 0.16 - star * 0.02);
          float e = 1.0 - (1.0 - u) * (1.0 - u);
          p.y -= (1.0 - e) * 19.0;
          p.x += sin(u * 14.0 + seed * 6.0) * 0.12;
          col = vec3(1.0, 0.72, 0.4);
          alpha = (1.0 - tail) * 0.55 * smoothstep(0.0, 0.2, u);
          size = 0.36;
        } else if (age >= 0.0 && age < life) {
          vec3 dir = position;
          float speed = 0.93 + seed * 0.12, drag = 2.6, gravity = 0.75, trail = 0.09;
          col = uOuter[s];
          if (kind > 0.5 && kind < 1.5) { trail = 0.42; drag = 2.2; col = mix(uInner[s], uOuter[s], smoothstep(0.3, 1.4, age)); }
          else if (kind > 1.5 && kind < 2.5) {
            // a ring, tipped differently in each shell, round a small heart of the other colour
            float a = star * 6.28318 / 74.0;
            float tip = 0.35 + fract(shell.x * 0.73) * 0.7, roll = fract(shell.x * 0.37) * 1.4 - 0.7;
            vec3 q = vec3(cos(a), sin(a) * cos(tip), sin(a) * sin(tip));
            q.xy = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * q.xy;
            if (star < 74.0) { dir = q; speed = 1.0; } else { speed = 0.36; col = uInner[s]; }
          }
          else if (kind > 2.5 && kind < 3.5) { trail = 0.95; drag = 1.7; gravity = 1.35; speed = 0.6 + seed * 0.45; col = vec3(1.0, 0.6, 0.2); }
          else if (kind > 3.5 && kind < 4.5) { if (mod(star, 3.0) < 1.0) { speed = 0.52; col = uInner[s]; } }
          else if (kind > 4.5) { col = mix(uOuter[s], vec3(1.0, 0.85, 0.55), smoothstep(0.9, 1.6, age)); speed = 0.6 + seed * 0.5; }
          else { col = mix(uInner[s], uOuter[s], smoothstep(0.2, 0.8, age)); }
          float a = max(age - tail * trail, 0.0);
          p += dir * radius * speed * (1.0 - exp(-drag * a));
          p.y -= gravity * a * a * 0.5;
          float fade = 1.0 - smoothstep(life * 0.45, life * (0.82 + seed * 0.18), age);
          alpha = fade * pow(1.0 - tail * 0.86, 1.6);
          if (kind > 4.5 && tail < 0.1) alpha *= 1.0 + 0.8 * step(1.1, age) * step(0.55, fract(seed * 17.0 + age * 3.0));
          col = mix(col, vec3(1.0), 0.7 * exp(-age * 7.0));
          size = 0.62 * (1.0 - tail * 0.5);
        }
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = alpha > 0.003 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0);
        gl_PointSize = max(1.5, uPx * size / max(1.0, -mv.z));
        vCol = vec4(col, alpha);
      }`,
    fragmentShader: /* glsl */`
      varying vec4 vCol;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float soft = max(0.0, 1.0 - d);
        gl_FragColor = vec4(vCol.rgb * (soft * soft * 1.6 + smoothstep(0.45, 0.0, d) * 1.6), vCol.a * step(d, 1.0));
      }`,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  root.add(points);

  // the faintest wash of each burst's colour on the walkway
  const washMat = new T.MeshBasicMaterial({ color: 0x000000, transparent: true, blending: T.AdditiveBlending, depthWrite: false });
  const wash = lightPool(root, 14, 4.4, 0xffffff, 1);
  washMat.map = wash.material.map;
  wash.material = washMat;
  wash.rotation.x = -Math.PI / 2; wash.position.set(0, 0.022, 1.5);
  const washTint = new T.Color();
  let washAt = -100;

  const eye = LAYOUT.camera, boomed = new Array(SLOTS).fill(true);
  let next = 0, slot = 0, volley = 0, noise = null;
  const rand = (a, b) => a + Math.random() * (b - a);

  /** Sets up shell `i` to burst at time `at`, seen `az` radians off straight behind and `el` above level. */
  function load(i, at, az, el, kind, colour, radius) {
    const dist = rand(68, 84);
    uniforms.uOrigin.value[i].set(Math.sin(az) * dist, 1.45 + Math.tan(el) * dist, (eye.z1 - 0.6) + Math.cos(az) * dist);
    uniforms.uShell.value[i].set(at, radius, kind, LIFE[kind]);
    uniforms.uInner.value[i].set(PALETTE[colour][1]);
    uniforms.uOuter.value[i].set(PALETTE[colour][0]);
  }

  // turns among the kinds and the colours, so neighbours in time differ
  let turn = 0;
  function launch(t) {
    turn++;
    const kind = (turn * 5) % 6, colour = (turn * 3 + (turn >> 3)) % PALETTE.length;
    const side = [-0.2, 0.27, 0.03, -0.38, 0.16, -0.07, 0.42][turn % 7] + rand(-0.06, 0.06);
    load(slot, t + RISE, side, rand(0.18, 0.29), kind, colour, kind === 2 ? rand(7.5, 9) : rand(6.5, 10));
    boomed[slot] = false;
    slot = (slot + 1) % SLOTS;
  }

  /** A far-off boom: a low thud and a soft rumble, a moment after the light. */
  function boom(crackle) {
    const bus = audioBus();
    if (!bus || bus.ctx.state !== 'running') return;
    const c = bus.ctx, at = c.currentTime + 0.25;
    if (!noise) {
      noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
      const d = noise.getChannelData(0);
      let v = 0;
      for (let i = 0; i < d.length; i++) { v += ((Math.random() * 2 - 1) - v) * 0.12; d[i] = v * 3; }
    }
    const src = c.createBufferSource(), low = c.createBiquadFilter(), g = c.createGain();
    src.buffer = noise;
    low.type = 'lowpass'; low.frequency.setValueAtTime(420, at); low.frequency.exponentialRampToValueAtTime(90, at + 1.2);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.11, at + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, at + 1.6);
    src.connect(low).connect(g).connect(bus.master);
    src.start(at); src.stop(at + 1.7);
    const o = c.createOscillator(), og = c.createGain();
    o.frequency.setValueAtTime(rand(70, 95), at); o.frequency.exponentialRampToValueAtTime(38, at + 0.5);
    og.gain.setValueAtTime(0.0001, at); og.gain.exponentialRampToValueAtTime(0.13, at + 0.02); og.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
    o.connect(og).connect(bus.master);
    o.start(at); o.stop(at + 0.75);
    if (crackle) {
      const s2 = c.createBufferSource(), high = c.createBiquadFilter(), g2 = c.createGain();
      s2.buffer = noise;
      high.type = 'highpass'; high.frequency.value = 1800;
      g2.gain.setValueAtTime(0.0001, at);
      for (let i = 0; i < 14; i++) {
        const k = at + 0.8 + i * 0.06 + Math.random() * 0.04;
        g2.gain.setValueAtTime(0.05, k); g2.gain.exponentialRampToValueAtTime(0.0001, k + 0.035);
      }
      s2.connect(high).connect(g2).connect(bus.master);
      s2.start(at); s2.stop(at + 1.8);
    }
  }

  const size = new T.Vector2();
  return {
    start() {
      next = 0; volley = 0;
      for (let i = 0; i < SLOTS; i++) { uniforms.uShell.value[i].x = -100; boomed[i] = true; }
      washAt = -100; wash.visible = false;
      if (reduce) {
        // three still blooms, nothing moving or flashing
        load(0, -1.0, -0.2, 0.25, 0, 0, 9);
        load(1, -1.1, 0.24, 0.22, 4, 1, 9);
        load(2, -1.2, 0.04, 0.28, 2, 4, 8);
        uniforms.uTime.value = 0;
      }
    },
    update(t, busy) {
      renderer.getDrawingBufferSize(size);
      uniforms.uPx.value = size.y * 0.5 * camera.projectionMatrix.elements[5];
      if (reduce) return;
      uniforms.uTime.value = t;
      if (!next) { launch(t - 0.9); launch(t - 0.2); next = t + 0.8; }
      if (t >= next) {
        launch(t);
        // now and then a quick run of shells; fewer while a file is being converted
        if (volley > 0) volley--;
        else if (!busy && Math.random() < 0.16) volley = 3;
        next = t + (busy ? rand(3.5, 5) : volley ? rand(0.3, 0.5) : rand(1, 2.2));
      }
      for (let i = 0; i < SLOTS; i++) {
        const shell = uniforms.uShell.value[i];
        if (boomed[i] || t < shell.x) continue;
        boomed[i] = true;
        if (t - shell.x > 0.5) continue; // the page was away
        washAt = t;
        washTint.copy(uniforms.uOuter.value[i]);
        if (!busy) boom(shell.z === 5);
      }
      const k = t - washAt, glow = k < 2 ? 0.035 * Math.min(1, k * 4) * (1 - k / 2) : 0;
      wash.visible = glow > 0.001;
      washMat.color.copy(washTint).multiplyScalar(glow);
    },
  };
}
