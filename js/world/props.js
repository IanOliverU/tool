// Street furniture: the neighbouring vending machines and every loose object along the lane.
// All brands, names and artwork are invented and drawn on canvas here.
import { T, LAYOUT, JP, MONO, random, tex, fit, mat, glow, lightPool, mesh, box, plane, cyl, ball, cable, group } from './kit.js';

const TAU = Math.PI * 2;
const UP = new T.Vector3(0, 1, 0);

/* ================= shared geometry and drawing helpers ================= */

const geos = new Map();
const cached = (key, make) => { let g = geos.get(key); if (!g) geos.set(key, (g = make())); return g; };

/** Remaps a geometry's 0..1 UVs into a rectangle of an atlas. */
function reUV(geometry, u0, v0, u1, v1) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
  return geometry;
}

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const rect = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const disc = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
function words(g, text, x, y, max, size, color, font = JP, weight = 700) {
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, text, x, y, max, size, font, weight);
}

/** Many small printed pieces share a few textures, so they merge into a few draw calls. */
function atlas(makeMaterial, size = 1024) {
  let page = null, x = 0, y = 0, row = 0;
  const made = new Map();
  return (key, w, h, draw) => {
    let cell = made.get(key);
    if (cell) return cell;
    w = Math.round(w); h = Math.round(h);
    if (page && x + w + 4 > size) { x = 0; y += row + 4; row = 0; }
    if (!page || y + h + 4 > size) {
      const map = tex(size, size, () => {});
      page = { map, g: map.image.getContext('2d'), material: makeMaterial(map) };
      x = 0; y = 0; row = 0;
    }
    const g = page.g;
    g.save(); g.translate(x + 2, y + 2); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    draw(g, w, h);
    g.restore();
    cell = { material: page.material, uv: [(x + 2) / size, 1 - (y + 2 + h) / size, (x + 2 + w) / size, 1 - (y + 2) / size] };
    x += w + 4; row = Math.max(row, h);
    made.set(key, cell);
    return cell;
  };
}

/** A tube (cylinder) running between two points. */
function rod(parent, a, b, r, material, seg = 7) {
  const va = new T.Vector3(...a), d = new T.Vector3(...b).sub(va);
  const len = d.length();
  const g = cached(`rod${r},${seg}`, () => new T.CylinderGeometry(r, r, 1, seg, 1, true));
  const m = mesh(parent, g, material);
  m.scale.y = len;
  m.position.copy(va).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
/** A smooth bent tube through points. */
function bend(parent, points, r, material, seg = 16, radial = 6) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  return mesh(parent, new T.TubeGeometry(curve, seg, r, radial), material);
}
const torus = (parent, r, tube, material, x, y, z, seg = 32, radial = 6, arc = TAU) =>
  mesh(parent, cached(`t${r},${tube},${seg},${radial},${arc}`, () => new T.TorusGeometry(r, tube, radial, seg, arc)), material, x, y, z);
const lathe = (parent, key, profile, material, x, y, z, seg = 14) =>
  mesh(parent, cached(`l${key},${seg}`, () => new T.LatheGeometry(profile.map(([r, h]) => new T.Vector2(r, h)), seg)), material, x, y, z);
const flatDisc = (parent, r, material, x, y, z, seg = 16) => mesh(parent, cached(`d${r},${seg}`, () => new T.CircleGeometry(r, seg)), material, x, y, z);
const noShadow = (m) => { m.castShadow = false; return m; };

/* ================= build ================= */

export function buildProps(root) {
  const rnd = random(4721);
  const props = group(root);
  props.name = 'props';

  /* ---------- materials ---------- */
  const dark = mat(0x161412, { roughness: 0.55 });
  const rubber = mat(0x1b1a19, { roughness: 0.92 });
  const chrome = mat(0xc4c0b8, { roughness: 0.22, metalness: 0.9 });
  const alu = mat(0xb9bcc0, { roughness: 0.35, metalness: 0.75 });
  const iron = mat(0x2b2b2e, { roughness: 0.5, metalness: 0.6 });
  const red = mat(0xb3241c, { roughness: 0.35, metalness: 0.15 });
  const cream = mat(0xe8e0cc, { roughness: 0.55 });

  const printed = atlas((map) => mat(0xffffff, { map, roughness: 0.6 }));
  const lit = atlas((map) => glow(0xffffff, 1.08, { map }));
  /** A printed (or lit) rectangle facing +Z, drawn into an atlas. */
  function sign(parent, key, w, h, x, y, z, draw, { bright = false, px = 900, max = 480 } = {}) {
    const k = Math.min(px, max / Math.max(w, h));
    const cell = (bright ? lit : printed)(key, w * k, h * k, draw);
    const g = cached(`sign${key},${w},${h}`, () => reUV(new T.PlaneGeometry(w, h), ...cell.uv));
    return noShadow(mesh(parent, g, cell.material, x, y, z));
  }
  /** Plain multi-row card. rows: [text, share of height, colour?] */
  const card = (bg, fg, rows, border) => (g, w, h) => {
    rect(g, 0, 0, w, h, bg);
    if (border) { g.strokeStyle = border; g.lineWidth = Math.max(2, h * 0.04); g.strokeRect(g.lineWidth, g.lineWidth, w - g.lineWidth * 2, h - g.lineWidth * 2); }
    const total = rows.reduce((a, r) => a + r[1], 0);
    let y = h * 0.06;
    for (const [text, share, color] of rows) {
      const rh = (h * 0.88 * share) / total;
      words(g, text, w / 2, y + rh / 2, border ? w - Math.max(2, h * 0.04) * 7 : w * 0.9, Math.round(rh * 0.82), color || fg);
      y += rh;
    }
  };

  /* ---------- wood and cardboard textures ---------- */
  const woodMap = tex(512, 128, (g, w, h) => {
    rect(g, 0, 0, w, h, '#8e6238');
    const r = random(9);
    for (let i = 0; i < 260; i++) {
      g.strokeStyle = r() < 0.5 ? 'rgba(60,32,14,.28)' : 'rgba(225,175,115,.2)';
      g.lineWidth = 0.6 + r() * 2.4;
      const y = r() * h, x = r() * w - 80;
      g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 60, y + r() * 8 - 4, x + 130, y + r() * 8 - 4, x + 220, y + r() * 6 - 3); g.stroke();
    }
    for (let i = 0; i < 5; i++) { const x = r() * w, y = r() * h; disc(g, x, y, 3 + r() * 4, 'rgba(50,26,10,.6)'); }
  });
  const wood = mat(0xffffff, { map: woodMap, roughness: 0.6 });
  const darkWood = mat(0x8a6a58, { map: woodMap, roughness: 0.55 });
  const kraft = mat(0xffffff, {
    roughness: 0.9,
    map: tex(256, 256, (g) => {
      rect(g, 0, 0, 256, 256, '#b48a58');
      const r = random(12);
      for (let i = 0; i < 2200; i++) rect(g, r() * 256, r() * 256, 1 + r() * 3, 1, r() < 0.5 ? 'rgba(90,60,30,.25)' : 'rgba(230,200,160,.22)');
      g.strokeStyle = 'rgba(80,50,25,.5)'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 252);
    }),
  });

  /* =====================================================================
     Drinks: one atlas of wrap-around labels (brand faces +Z at u = 0.5)
     ===================================================================== */
  const drinks = [
    // [name, small line, background, ink, accent, motif]
    ['星見珈琲', 'BLACK 無糖', '#17110e', '#f0dcb0', '#b8863a', 'star'],
    ['星見珈琲', '微糖', '#7a1d18', '#fbeed0', '#e0b050', 'star'],
    ['MILK雲', 'カフェオレ', '#e8d3ad', '#4a2a18', '#a86a38', 'wave'],
    ['朝霧', '緑茶', '#2f6a44', '#f4f0dc', '#b8d070', 'leaf'],
    ['朝霧', 'ほうじ茶', '#6a3a1e', '#f6e6c8', '#d88a40', 'leaf'],
    ['麦の風', '麦茶', '#d9a63c', '#3a2408', '#f6e2a0', 'wheat'],
    ['山清水', '天然水', '#e6f2f8', '#155a8a', '#7ac0e0', 'peak'],
    ['SORA', 'ソーダ', '#1f8fd0', '#ffffff', '#bfeaff', 'bubble'],
    ['ぱちぱち', 'LEMON', '#f4d628', '#24561e', '#ffffff', 'bubble'],
    ['ぶどう丸', 'GRAPE 果汁', '#5a2a74', '#fbe8ff', '#b070d0', 'fruit'],
    ['みかん日和', 'ORANGE', '#f08a1c', '#ffffff', '#ffd060', 'fruit'],
    ['もも色', 'PEACH WATER', '#f7b8bc', '#8a2440', '#ffffff', 'fruit'],
    ['KOKOA 灯', 'あったか ココア', '#4a241a', '#ffe8c8', '#c8603a', 'wave'],
    ['ゆず里', '柚子はちみつ', '#f6c22a', '#4a3006', '#fff2b0', 'fruit'],
    ['しろくも', '乳酸菌', '#f6f6fa', '#2a48a0', '#e85a70', 'wave'],
    ['雷ENERGY', 'RAIJIN', '#14141c', '#d8ff38', '#7a40e0', 'bolt'],
    ['梅しずく', '梅サイダー', '#b82c52', '#fff0e4', '#f0a0a8', 'bubble'],
    ['コーン畑', 'コーンスープ', '#f2c544', '#5a2a08', '#c8481c', 'wheat'],
    ['しるこ亭', 'おしるこ', '#5c1616', '#f8e4c0', '#c89048', 'star'],
    ['月光', 'ROYAL MILK TEA', '#23386a', '#f2e6c4', '#c8a858', 'star'],
    ['青りんご', 'APPLE SODA', '#8ac43c', '#ffffff', '#e8ffb0', 'fruit'],
    ['汗知らず', 'ION DRINK', '#2462c0', '#ffffff', '#8ad0f0', 'wave'],
    ['玄米茶', '香ばし仕立て', '#a8a860', '#24240c', '#f4f0c8', 'leaf'],
    ['トマト農園', '完熟', '#c83222', '#fff4e0', '#5a9a3a', 'leaf'],
  ];
  const labelMap = tex(1024, 1020, (g) => {
    drinks.forEach(([name, sub, bg, ink, accent, motif], i) => {
      const w = 256, h = 170;
      g.save(); g.translate((i % 4) * w, Math.floor(i / 4) * h); g.beginPath(); g.rect(0, 0, w, h); g.clip();
      rect(g, 0, 0, w, h, bg);
      g.globalAlpha = 0.85;
      if (motif === 'star') for (let k = 0; k < 14; k++) disc(g, (k * 73) % 256, 14 + (k * 29) % 140, 2 + (k % 3), accent);
      if (motif === 'wave') { g.fillStyle = accent; g.beginPath(); g.moveTo(0, 128); for (let x = 0; x <= 256; x += 8) g.lineTo(x, 122 + Math.sin(x / 26) * 14); g.lineTo(256, 170); g.lineTo(0, 170); g.fill(); }
      if (motif === 'leaf') for (let k = 0; k < 16; k++) { g.fillStyle = accent; g.beginPath(); g.ellipse((k * 67) % 256, k % 2 ? 24 : 142, 20, 8, k * 0.9, 0, TAU); g.fill(); }
      if (motif === 'bubble') for (let k = 0; k < 24; k++) { g.strokeStyle = accent; g.lineWidth = 2.5; g.beginPath(); g.arc((k * 59) % 256, (k * 43) % 170, 3 + (k % 5) * 2, 0, TAU); g.stroke(); }
      if (motif === 'wheat') for (let x = 14; x < 256; x += 30) { rect(g, x, 112, 3, 58, accent); for (let k = 0; k < 4; k++) { disc(g, x - 5, 114 + k * 9, 4, accent); disc(g, x + 8, 110 + k * 9, 4, accent); } }
      if (motif === 'peak') { g.fillStyle = accent; g.beginPath(); g.moveTo(40, 170); g.lineTo(108, 100); g.lineTo(140, 138); g.lineTo(176, 92); g.lineTo(236, 170); g.fill(); }
      if (motif === 'fruit') { disc(g, 128, 140, 34, accent); disc(g, 68, 34, 16, accent); disc(g, 196, 150, 18, accent); g.fillStyle = '#3a7a2a'; g.beginPath(); g.ellipse(146, 104, 16, 7, -0.6, 0, TAU); g.fill(); }
      if (motif === 'bolt') { g.fillStyle = accent; g.beginPath(); g.moveTo(150, 0); g.lineTo(96, 96); g.lineTo(128, 96); g.lineTo(100, 170); g.lineTo(176, 66); g.lineTo(140, 66); g.lineTo(186, 0); g.fill(); }
      g.globalAlpha = 1;
      rect(g, 0, 0, w, 9, accent); rect(g, 0, h - 7, w, 7, ink);
      // name plate on the front
      g.fillStyle = bg; g.globalAlpha = 0.82; g.beginPath(); g.roundRect(68, 38, 120, 74, 12); g.fill(); g.globalAlpha = 1;
      words(g, name, 128, 62, 114, 40, ink);
      words(g, sub, 128, 94, 108, 20, ink);
      // back of the label: barcode and nutrition lines
      rect(g, 8, 110, 36, 30, '#fff'); for (let k = 0; k < 14; k++) rect(g, 11 + k * 2.3, 113, k % 3 ? 1 : 1.8, 22, '#111');
      for (let k = 0; k < 7; k++) rect(g, 216, 40 + k * 9, 24 + (k * 7) % 12, 3, ink);
      words(g, i % 3 === 0 ? '185g' : '350ml', 26, 30, 36, 14, ink, MONO);
      g.restore();
    });
  });
  const labelMat = mat(0xffffff, { map: labelMap, emissiveMap: labelMap, emissive: 0xffffff, emissiveIntensity: 0.28, roughness: 0.3, metalness: 0.15 });
  const cellUV = (i) => {
    const c = i % 4, r = Math.floor(i / 4);
    return [(c * 256 + 1) / 1024, 1 - ((r + 1) * 170 - 1) / 1020, ((c + 1) * 256 - 1) / 1024, 1 - (r * 170 + 1) / 1020];
  };
  const wrap = (kind, i, r, h) => cached(`wrap${kind},${i}`, () => reUV(new T.CylinderGeometry(r, r, h, 14, 1, true, -Math.PI, TAU), ...cellUV(i)));

  const canEnd = mat(0xc8cacc, { roughness: 0.25, metalness: 0.85 });
  const liquids = [0x6b7a2a, 0x7a3c10, 0xc08a28, 0xbcd8e8, 0xd8c030, 0x58205a, 0xd87818, 0xe8a0a0, 0x3a2010, 0xb8303c];
  function drink(parent, type, i, x, y, z) {
    if (type === 'bottle') {
      const liquid = mat(liquids[(i * 3 + 1) % liquids.length], { roughness: 0.12, metalness: 0.2, emissive: 0x141008 });
      noShadow(lathe(parent, 'pet', [[0.0005, 0.004], [0.022, 0], [0.033, 0.012], [0.032, 0.035], [0.034, 0.05], [0.034, 0.125], [0.03, 0.14], [0.032, 0.152], [0.024, 0.178], [0.012, 0.196], [0.012, 0.204]], liquid, x, y, z, 11));
      noShadow(mesh(parent, wrap('pet', i, 0.0348, 0.07), labelMat, x, y + 0.087, z));
      noShadow(cyl(parent, 0.0145, 0.016, mat([0xf4f4f0, 0x2a7a3a, 0xc83020, 0xe8a020][i % 4], { roughness: 0.4 }), x, y + 0.209, z, 12));
    } else {
      const tall = type === 'tall';
      const h = tall ? 0.138 : 0.092, r = tall ? 0.033 : 0.029;
      noShadow(mesh(parent, wrap(type, i, r, h), labelMat, x, y + 0.009 + h / 2, z));
      noShadow(lathe(parent, `foot${type}`, [[0.0005, 0.006], [r * 0.82, 0], [r, 0.0092]], canEnd, x, y, z, 12));
      noShadow(lathe(parent, `top${type}`, [[r, 0], [r * 0.86, 0.008], [r * 0.82, 0.0105], [r * 0.76, 0.007], [0.0005, 0.007]], canEnd, x, y + 0.009 + h - 0.0002, z, 12));
    }
  }

  /* =====================================================================
     Vending machines
     ===================================================================== */
  const sheenMat = glow(0xffffff, 0.16, {
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    map: tex(256, 256, (g) => {
      rect(g, 0, 0, 256, 256, '#000');
      const band = (x, wd, a) => { g.fillStyle = `rgba(190,215,255,${a})`; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + wd, 0); g.lineTo(x + wd - 120, 256); g.lineTo(x - 120, 256); g.fill(); };
      band(90, 46, 0.55); band(152, 12, 0.4); band(250, 70, 0.22);
    }),
  });
  const flapMat = mat(0x8899a0, { roughness: 0.1, metalness: 0.5, transparent: true, opacity: 0.42 });

  const posterMap = (kind) => tex(320, 768, (g, w, h) => {
    const styles = {
      coffee: ['#2a140e', '#c8772e', '星見珈琲', '夜明けの一杯。', 'HOSHIMI BLACK'],
      tea: ['#173a28', '#9ab84a', '朝霧緑茶', '急須いらずの深み', 'ASAGIRI TEA'],
      soda: ['#0c3a70', '#38b8e8', 'SORAソーダ', '空まではじける', 'SPARKLING SKY'],
    };
    const [bg, accent, title, copy, latin] = styles[kind];
    const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, bg); grad.addColorStop(0.55, accent); grad.addColorStop(1, bg);
    rect(g, 0, 0, w, h, grad);
    disc(g, 160, 330, 128, 'rgba(255,230,170,.28)');
    for (let i = 0; i < 12; i++) { g.save(); g.translate(160, 330); g.rotate((i * TAU) / 12); rect(g, -5, 138, 10, 36, 'rgba(255,240,200,.22)'); g.restore(); }
    words(g, title, 160, 72, 292, 66, '#fff4dc');
    words(g, copy, 160, 136, 280, 30, '#ffe6b8');
    if (kind === 'soda') {
      g.fillStyle = 'rgba(230,248,255,.9)'; g.beginPath(); g.moveTo(104, 260); g.lineTo(216, 260); g.lineTo(198, 470); g.lineTo(122, 470); g.fill();
      rect(g, 112, 296, 96, 160, '#48b0e8');
      for (let i = 0; i < 40; i++) disc(g, 118 + ((i * 37) % 84), 300 + ((i * 53) % 150), 2 + (i % 4), 'rgba(255,255,255,.85)');
      rect(g, 168, 210, 8, 100, '#f05848');
    } else {
      // cup, saucer and steam
      g.strokeStyle = 'rgba(255,248,230,.75)'; g.lineWidth = 9; g.lineCap = 'round';
      for (const x of [122, 160, 198]) { g.beginPath(); g.moveTo(x, 300); g.bezierCurveTo(x - 26, 268, x + 28, 246, x - 4, 200); g.stroke(); }
      g.fillStyle = '#f6efe0';
      g.beginPath(); g.ellipse(160, 462, 122, 24, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(82, 336); g.bezierCurveTo(84, 420, 110, 456, 160, 456); g.bezierCurveTo(210, 456, 236, 420, 238, 336); g.fill();
      g.lineWidth = 16; g.strokeStyle = '#f6efe0'; g.beginPath(); g.arc(240, 376, 30, -1.4, 1.5); g.stroke();
      g.beginPath(); g.ellipse(160, 336, 78, 18, 0, 0, TAU); g.fillStyle = '#e0d4bc'; g.fill();
      g.beginPath(); g.ellipse(160, 339, 66, 13, 0, 0, TAU); g.fillStyle = kind === 'tea' ? '#7a9a28' : '#3a1a0a'; g.fill();
      words(g, kind === 'tea' ? '茶' : '珈琲', 160, 400, 90, 40, bg);
    }
    words(g, latin, 160, 548, 288, 34, '#fff4dc', MONO);
    rect(g, 40, 578, 240, 3, '#ffe6b8');
    words(g, '一本ごとに、ていねいに。', 160, 614, 260, 24, '#fff4dc');
    disc(g, 160, 690, 46, '#e8422c');
    words(g, '新発売', 160, 690, 78, 28, '#fff');
    words(g, '※画像はイメージです', 160, 752, 240, 14, 'rgba(255,255,255,.7)');
  });
  const posters = {};
  const poster = (kind) => (posters[kind] ||= mat(0xffffff, { map: posterMap(kind), roughness: 0.35, emissive: 0x181410 }));

  const stickers = [
    ['防犯カメラ作動中', '24時間録画', '#f4d830', '#181408'],
    ['電子マネー', 'ピッと使えます', '#1c58a8', '#ffffff'],
    ['空き缶は', 'くずかごへ', '#f4f2ea', '#1f6a3a'],
    ['住所表示', '灯町三丁目 4-7', '#15508a', '#ffffff'],
    ['災害時対応', '無料提供ベンダー', '#c8281c', '#ffffff'],
    ['ねこ見守り', '町内会', '#f6b8c0', '#4a1a24'],
    ['故障の時は', '0120-000-000', '#ffffff', '#222222'],
    ['硬貨・千円札', '新500円 OK', '#2a2a2e', '#f4d870'],
  ];
  function sticker(parent, i, w, x, y, z, tilt = 0) {
    const [a, b, bg, ink] = stickers[i % stickers.length];
    const m = sign(parent, `sticker${i}`, w, w * 0.62, x, y, z, card(bg, ink, [[a, 3], [b, 2]], ink), { px: 1800, max: 200 });
    m.rotation.z = tilt;
    return m;
  }

  const brands = {
    hoshimi: { name: '星見珈琲', latin: 'HOSHIMI COFFEE', body: 0x8e1f19, head: '#2a0e0a', ink: '#f8e2b0', poster: 'coffee', mix: [0, 1, 2, 12, 17, 18, 19, 0, 1], types: ['can', 'tall', 'can'] },
    asagiri: { name: '朝霧飲料', latin: 'ASAGIRI DRINKS', body: 0xe9e6dc, head: '#14503a', ink: '#f4f6e4', poster: 'tea', mix: [3, 4, 5, 6, 22, 13, 23, 14, 21], types: ['bottle', 'bottle', 'tall'] },
    sora: { name: 'SORAソーダ', latin: 'SPARKLING SKY', body: 0x1762a8, head: '#06305c', ink: '#dff4ff', poster: 'soda', mix: [7, 8, 9, 10, 16, 20, 15, 21, 11], types: ['tall', 'bottle', 'can'] },
    komore: { name: 'こもれび', latin: 'KOMOREBI', body: 0xd8a21c, head: '#4a3004', ink: '#fff2c0', poster: 'tea', mix: [13, 10, 5, 22, 17, 2, 11, 6, 4], types: ['can', 'bottle', 'tall'] },
    tsuki: { name: '月影商会', latin: 'TSUKIKAGE', body: 0x22242c, head: '#10122c', ink: '#e8e0ff', poster: 'coffee', mix: [19, 15, 0, 9, 18, 16, 12, 7, 14], types: ['bottle', 'can', 'can'] },
  };

  function vendingMachine(key, x, z, turn = 0) {
    const b = brands[key];
    const g = group(props, x, 0, z, turn);
    const body = mat(b.body, { roughness: 0.32, metalness: 0.25 });
    const F = 0.32; // front face, local
    const at = (name) => `${key}-${name}`;

    // carcass, leaving a recessed window in the front
    box(g, 0.99, 0.06, 0.64, dark, 0, 0.03, 0.01);
    box(g, 0.95, 1.79, 0.48, body, 0, 0.955, -0.06);
    box(g, 0.95, 0.15, 0.14, body, 0, 1.775, 0.25);
    box(g, 0.95, 0.74, 0.14, body, 0, 0.43, 0.25);
    for (const s of [-1, 1]) {
      box(g, 0.06, 0.9, 0.14, body, s * 0.445, 1.25, 0.25);
      box(g, 0.012, 1.78, 0.012, chrome, s * 0.472, 0.95, F - 0.004);
      box(g, 0.012, 0.91, 0.014, chrome, s * 0.418, 1.25, F);
    }
    box(g, 0.85, 0.014, 0.016, chrome, 0, 1.702, F);
    box(g, 0.85, 0.016, 0.022, chrome, 0, 0.8, F + 0.002);
    box(g, 0.97, 0.022, 0.64, dark, 0, 1.861, 0.01);
    for (let i = 0; i < 9; i++) box(g, 0.05, 0.008, 0.3, iron, -0.32 + i * 0.08, 1.874, -0.08); // roof vents

    // header sign
    sign(g, at('head'), 0.86, 0.118, 0, 1.775, F + 0.001, (c, w, h) => {
      rect(c, 0, 0, w, h, b.head);
      rect(c, 0, h - 5, w, 5, b.ink);
      words(c, b.name, w * 0.33, h * 0.48, w * 0.55, Math.round(h * 0.7), b.ink);
      words(c, b.latin, w * 0.78, h * 0.5, w * 0.36, Math.round(h * 0.32), b.ink, MONO);
    }, { bright: true, px: 560 });

    // lit interior
    noShadow(plane(g, 0.83, 0.9, glow(0xe8ecea, 0.86), 0, 1.25, 0.183));
    noShadow(box(g, 0.81, 0.016, 0.022, glow(0xfff6e0, 2.6), 0, 1.688, 0.292));
    for (const s of [-1, 1]) noShadow(box(g, 0.006, 0.88, 0.012, glow(0xfff6e0, 1.6), s * 0.41, 1.25, 0.3));

    for (let r = 0; r < 3; r++) {
      const y0 = 0.808 + r * 0.294;
      box(g, 0.83, 0.046, 0.055, alu, 0, y0 + 0.023, 0.288);
      box(g, 0.83, 0.008, 0.1, chrome, 0, y0 + 0.042, 0.235);
      const type = b.types[r];
      const hot = (key === 'hoshimi' && r === 0) || (key !== 'sora' && r === 0);
      for (let c = 0; c < 7; c++) {
        const px = -0.354 + c * 0.118;
        const id = b.mix[(c + r * 3 + (c > 4 ? r : 0)) % b.mix.length];
        drink(g, type, id, px, y0 + 0.046, 0.25);
        const warm = hot && c > 3;
        const price = (type === 'bottle' ? [140, 150, 160, 160] : type === 'tall' ? [130, 140, 140, 160] : [110, 120, 130, 130])[(c * 7 + r) % 4];
        sign(g, `price${price}${warm ? 'h' : 'c'}`, 0.072, 0.02, px, y0 + 0.033, F - 0.0025, (ctx, w, h) => {
          rect(ctx, 0, 0, w, h, '#fbfaf2');
          rect(ctx, 0, 0, w * 0.3, h, warm ? '#c82a1c' : '#1858b0');
          words(ctx, warm ? '温' : '冷', w * 0.15, h * 0.52, w * 0.26, Math.round(h * 0.7), '#fff');
          words(ctx, `¥${price}`, w * 0.65, h * 0.54, w * 0.64, Math.round(h * 0.82), '#141414', MONO);
        }, { bright: true, px: 1700 });
        const sold = (c * 5 + r * 3 + key.length) % 19 === 0;
        noShadow(box(g, 0.056, 0.012, 0.01, sold ? glow(0xff3020, 2.2) : warm ? glow(0xff7a40, 1.9) : glow(0x50b8ff, 1.9), px, y0 + 0.01, F - 0.003));
      }
    }
    noShadow(plane(g, 0.83, 0.9, sheenMat, 0, 1.25, F + 0.006));

    // hot / cold banner and display
    sign(g, at('temp'), 0.34, 0.034, -0.21, 0.768, F + 0.002, (c, w, h) => {
      rect(c, 0, 0, w / 2, h, '#1858b0'); rect(c, w / 2, 0, w / 2, h, '#c82a1c');
      words(c, 'つめた〜い', w * 0.25, h / 2, w * 0.45, Math.round(h * 0.75), '#fff');
      words(c, 'あったか〜い', w * 0.75, h / 2, w * 0.45, Math.round(h * 0.75), '#fff');
    }, { px: 1100 });
    box(g, 0.36, 0.11, 0.016, dark, -0.21, 0.68, F + 0.004);
    sign(g, at('lcd'), 0.33, 0.084, -0.21, 0.68, F + 0.0135, (c, w, h) => {
      rect(c, 0, 0, w, h, '#06140c');
      words(c, 'いらっしゃいませ', w / 2, h * 0.34, w * 0.92, Math.round(h * 0.38), '#7dffa8');
      words(c, `本日のおすすめ ▶ ${b.name}`, w / 2, h * 0.73, w * 0.92, Math.round(h * 0.26), '#ffc860');
      for (let y = 0; y < h; y += 3) rect(c, 0, y, w, 1, 'rgba(0,0,0,.3)');
    }, { bright: true, px: 1100 });

    // IC card reader
    box(g, 0.09, 0.11, 0.018, dark, 0.06, 0.7, F + 0.004);
    sign(g, at('ic'), 0.078, 0.096, 0.06, 0.7, F + 0.0145, (c, w, h) => {
      rect(c, 0, 0, w, h, '#123a70'); c.strokeStyle = '#9ad8ff'; c.lineWidth = 3;
      for (let k = 1; k < 4; k++) { c.beginPath(); c.arc(w * 0.3, h * 0.38, k * w * 0.13, -0.8, 0.8); c.stroke(); }
      words(c, 'タッチ', w / 2, h * 0.74, w * 0.9, Math.round(h * 0.18), '#fff');
      words(c, 'IC', w / 2, h * 0.9, w * 0.6, Math.round(h * 0.12), '#9ad8ff', MONO);
    }, { bright: true, px: 1500 });
    noShadow(ball(g, 0.005, glow(0x40ff70, 2.5), 0.06, 0.757, F + 0.014, 8));

    // coin slot
    box(g, 0.085, 0.125, 0.014, chrome, 0.23, 0.692, F + 0.004);
    box(g, 0.009, 0.048, 0.008, dark, 0.23, 0.705, F + 0.012);
    noShadow(torus(g, 0.031, 0.0035, glow(0xffb040, 1.7), 0.23, 0.705, F + 0.012, 24, 6));
    sign(g, at('coin'), 0.078, 0.024, 0.23, 0.646, F + 0.0115, card('#1a1a1c', '#f4e8c8', [['硬貨投入口', 1]]), { px: 1700 });
    // return lever
    cyl(g, 0.028, 0.012, chrome, 0.375, 0.69, F + 0.006, 18).rotation.x = Math.PI / 2;
    rod(g, [0.375, 0.69, F + 0.012], [0.4, 0.645, F + 0.045], 0.007, chrome, 8);
    ball(g, 0.013, dark, 0.402, 0.641, F + 0.048, 10);
    sign(g, at('ret'), 0.07, 0.022, 0.375, 0.735, F + 0.002, card('#f4f2ea', '#181818', [['返却レバー', 1]]), { px: 1700 });
    // bill acceptor
    box(g, 0.15, 0.085, 0.03, iron, 0.25, 0.568, F + 0.008);
    box(g, 0.102, 0.008, 0.008, dark, 0.25, 0.568, F + 0.024);
    noShadow(box(g, 0.11, 0.006, 0.006, glow(0x30ff90, 2), 0.25, 0.556, F + 0.025));
    sign(g, at('bill'), 0.12, 0.022, 0.25, 0.594, F + 0.0235, card('#203828', '#c8ffd8', [['千円札  ▶ INSERT', 1]]), { px: 1500 });
    // coin return cup
    box(g, 0.085, 0.07, 0.02, chrome, 0.34, 0.425, F + 0.004);
    box(g, 0.064, 0.046, 0.008, dark, 0.34, 0.428, F + 0.014);
    box(g, 0.07, 0.008, 0.026, chrome, 0.34, 0.4, F + 0.022);
    sign(g, at('change'), 0.07, 0.022, 0.34, 0.474, F + 0.002, card('#f4f2ea', '#181818', [['おつり', 1]]), { px: 1700 });

    // dispensing flap
    box(g, 0.6, 0.2, 0.012, dark, -0.11, 0.29, F);
    for (const s of [-1, 1]) box(g, 0.03, 0.22, 0.04, chrome, -0.11 + s * 0.31, 0.29, F + 0.01);
    box(g, 0.65, 0.022, 0.05, chrome, -0.11, 0.4, F + 0.012);
    box(g, 0.65, 0.026, 0.06, chrome, -0.11, 0.18, F + 0.016);
    const flap = noShadow(box(g, 0.585, 0.165, 0.008, flapMat, -0.11, 0.306, F + 0.022));
    flap.rotation.x = -0.09;
    sign(g, at('push'), 0.16, 0.034, -0.11, 0.33, F + 0.037, card('#20242a', '#e8eef4', [['PUSH  押す', 1]]), { px: 1100 }).rotation.x = -0.09;
    sign(g, at('take'), 0.3, 0.038, -0.11, 0.138, F + 0.002, card('#f4f2ea', '#181818', [['取り出し口', 1]]), { px: 900 });
    for (let i = 0; i < 12; i++) box(g, 0.05, 0.05, 0.006, dark, -0.33 + i * 0.06, 0.092, F);

    // stickers
    const off = key.length + Math.round(Math.abs(x));
    sticker(g, off, 0.11, -0.39, 0.56, F + 0.002, 0.05);
    sticker(g, off + 1, 0.1, -0.26, 0.55, F + 0.0025, -0.04);
    sticker(g, off + 2, 0.12, -0.1, 0.548, F + 0.003, 0.02);
    sticker(g, off + 4, 0.1, 0.07, 0.52, F + 0.002, -0.08);
    sticker(g, off + 3, 0.13, -0.33, 0.47, F + 0.0025, 0);
    sticker(g, off + 6, 0.085, 0.395, 0.2, F + 0.002, 0.03);
    sticker(g, 7, 0.085, 0.16, 0.45, F + 0.002, 0);

    // side poster, on the side that faces the middle of the lane
    const s = (x > 0 ? -1 : 1) * (turn ? -1 : 1);
    box(g, 0.006, 1.14, 0.47, chrome, s * 0.476, 1.08, 0);
    const ad = noShadow(plane(g, 0.44, 1.06, poster(b.poster), s * 0.4805, 1.08, 0));
    ad.rotation.y = (s * Math.PI) / 2;
    const st = sticker(g, off + 5, 0.14, s * 0.477, 0.34, 0.08, 0);
    st.rotation.y = (s * Math.PI) / 2;
    for (let i = 0; i < 7; i++) box(g, 0.004, 0.012, 0.3, dark, -s * 0.477, 0.18 + i * 0.035, -0.06);
    // power cable down the back corner
    bend(g, [[-s * 0.42, 0.5, -0.31], [-s * 0.45, 0.2, -0.33], [-s * 0.52, 0.02, -0.26], [-s * 0.6, 0.01, -0.3]], 0.008, rubber, 10, 5);

    const pool = lightPool(g, 1.5, 1.1, 0xffe4c0, 0.34);
    pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.016, 0.82);
    return g;
  }

  vendingMachine('hoshimi', -LAYOUT.vendingX, -0.05);
  vendingMachine('asagiri', LAYOUT.vendingX, -0.05);
  vendingMachine('sora', -10.4, 3.04, Math.PI);
  vendingMachine('komore', 9.3, 3.04, Math.PI);
  vendingMachine('tsuki', 15.2, 3.04, Math.PI);

  /* =====================================================================
     Plants
     ===================================================================== */
  const leafGeo = (() => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0, 0, 0, -0.5, 0.45, 0.1, 0, 0.5, -0.04, 0.5, 0.45, 0.1, 0, 1, 0.14], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0.5, 0, 0, 0.5, 0.5, 0.5, 1, 0.5, 0.5, 1], 2));
    g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 4, 2, 3, 4]);
    g.computeVertexNormals();
    return g;
  })();
  const greens = [0x35602c, 0x4e7a30, 0x6a9238, 0x2a4c30].map((c) => mat(c, { roughness: 0.7, side: T.DoubleSide, emissive: 0x081004 }));
  const blooms = [0xe86a88, 0xf2a030, 0xf4f0e4, 0x8a70d8, 0xd83828].map((c) => mat(c, { roughness: 0.6, emissive: 0x100404 }));
  const terra = mat(0x9a5236, { roughness: 0.85 });
  const glaze = [mat(0x2c4a6a, { roughness: 0.2 }), mat(0xd8d2c0, { roughness: 0.25 }), mat(0x3a5a48, { roughness: 0.2 })];
  const soil = mat(0x2a1c12, { roughness: 1 });

  function foliage(parent, x, y, z, rx, ry, rz, count, size, flower) {
    const gm = greens[Math.floor(rnd() * greens.length)];
    for (let i = 0; i < count; i++) {
      const a = rnd() * TAU, u = rnd() * 2 - 1, d = 0.45 + rnd() * 0.55, s = Math.sqrt(1 - u * u);
      const m = mesh(parent, leafGeo, i % 4 ? gm : greens[(i >> 2) % greens.length], x + Math.cos(a) * s * rx * d, y + u * ry * d, z + Math.sin(a) * s * rz * d);
      const k = size * (0.7 + rnd() * 0.6);
      m.scale.set(k * 0.65, k, k);
      m.rotation.set((rnd() - 0.5) * 2.2, rnd() * TAU, (rnd() - 0.5) * 1.6);
    }
    if (flower !== undefined) {
      for (let i = 0; i < 9; i++) {
        const a = rnd() * TAU, r = rnd() * 0.85;
        noShadow(ball(parent, 0.016, blooms[flower % blooms.length], x + Math.cos(a) * rx * r, y + ry * (0.55 + rnd() * 0.4), z + Math.sin(a) * rz * r, 8));
      }
    }
  }
  function pot(x, z, s = 1, kind = 0, flower) {
    const g = group(props, x, 0, z, rnd() * TAU);
    g.scale.setScalar(s);
    const m = kind === 0 ? terra : glaze[(kind - 1) % glaze.length];
    lathe(g, 'pot', [[0.0005, 0], [0.085, 0], [0.12, 0.2], [0.134, 0.205], [0.134, 0.235], [0.112, 0.237], [0.108, 0.2]], m, 0, 0, 0, 18);
    flatDisc(g, 0.11, soil, 0, 0.21, 0, 18).rotation.x = -Math.PI / 2;
    cyl(g, 0.012, 0.2, darkWood, 0, 0.3, 0, 6);
    foliage(g, 0, 0.42, 0, 0.18, 0.2, 0.18, 80, 0.095, flower);
  }
  /** Tall, thin bamboo in a square tub. */
  function bamboo(x, z) {
    const g = group(props, x, 0, z);
    box(g, 0.34, 0.3, 0.26, darkWood, 0, 0.15, 0);
    for (const y of [0.06, 0.25]) box(g, 0.35, 0.018, 0.27, iron, 0, y, 0);
    const stem = mat(0x7a8a3a, { roughness: 0.45 });
    for (let i = 0; i < 6; i++) {
      const bx = -0.12 + i * 0.048, bz = (rnd() - 0.5) * 0.12, h = 1.05 + rnd() * 0.55;
      rod(g, [bx, 0.28, bz], [bx + (rnd() - 0.5) * 0.08, h, bz], 0.009, stem, 6);
      for (let y = 0.5; y < h; y += 0.26) cyl(g, 0.012, 0.008, stem, bx, y, bz, 6);
      foliage(g, bx, h - 0.12, bz, 0.11, 0.2, 0.08, 30, 0.09);
    }
  }
  function planter(x, z, len, flower) {
    const g = group(props, x, 0, z);
    box(g, len, 0.2, 0.22, darkWood, 0, 0.13, 0);
    box(g, len + 0.03, 0.03, 0.25, wood, 0, 0.235, 0);
    box(g, len - 0.06, 0.012, 0.18, soil, 0, 0.253, 0);
    for (const s of [-1, 1]) box(g, 0.07, 0.04, 0.24, iron, s * (len / 2 - 0.08), 0.02, 0);
    const n = Math.max(2, Math.round(len / 0.2));
    for (let i = 0; i < n; i++) foliage(g, -len / 2 + (i + 0.5) * (len / n), 0.33, 0, 0.13, 0.11, 0.1, 40, 0.075, i % 2 ? flower : undefined);
  }

  /* =====================================================================
     Cats
     ===================================================================== */
  function cat(parent, x, y, z, turn, coat, patch) {
    const g = group(parent, x, y, z, turn);
    const fur = mat(coat, { roughness: 0.95 });
    const spot = mat(patch, { roughness: 0.95 });
    const body = ball(g, 0.1, fur, 0, 0.062, 0, 20); body.scale.set(1.45, 0.7, 1.05);
    const hip = ball(g, 0.075, spot, -0.075, 0.07, -0.012, 16); hip.scale.set(1.1, 0.82, 1.05);
    const head = ball(g, 0.058, fur, 0.13, 0.072, 0.045, 18); head.scale.set(1, 0.9, 1);
    const cap = ball(g, 0.04, spot, 0.127, 0.098, 0.04, 12); cap.scale.set(1.1, 0.7, 1.1);
    for (const s of [-1, 1]) {
      const ear = mesh(g, cached('ear', () => new T.ConeGeometry(0.022, 0.045, 4)), s < 0 ? spot : fur, 0.13 + s * 0.032, 0.128, 0.038);
      ear.rotation.z = -s * 0.35;
      // closed eyes
      torus(g, 0.01, 0.0018, dark, 0.13 + s * 0.022, 0.082, 0.1, 8, 4, Math.PI).rotation.z = Math.PI;
      const paw = ball(g, 0.026, cream, 0.13 + s * 0.028, 0.022, 0.092, 10); paw.scale.set(1, 0.7, 1.4);
    }
    ball(g, 0.006, mat(0xd8788a), 0.13, 0.064, 0.103, 8);
    bend(g, [[-0.14, 0.05, -0.02], [-0.15, 0.028, 0.08], [-0.06, 0.024, 0.125], [0.05, 0.024, 0.12]], 0.022, spot, 16, 8);
    ball(g, 0.022, spot, 0.05, 0.024, 0.12, 8);
  }

  /* =====================================================================
     Furniture
     ===================================================================== */
  function recycleBins(x, z, turn = 0) {
    const g = group(props, x, 0, z, turn);
    const kinds = [['かん', 'CANS', 0x2a5aa0], ['ペット', 'PET', 0x2a7a58]];
    kinds.forEach(([jp, en, color], i) => {
      const bx = (i - 0.5) * 0.23;
      const body = mat(color, { roughness: 0.4, metalness: 0.2 });
      box(g, 0.21, 0.74, 0.32, body, bx, 0.39, 0);
      box(g, 0.222, 0.06, 0.34, alu, bx, 0.79, 0);
      box(g, 0.19, 0.03, 0.3, dark, bx, 0.015, 0);
      torus(g, 0.052, 0.009, chrome, bx, 0.63, 0.163, 24, 6);
      flatDisc(g, 0.05, dark, bx, 0.63, 0.1615);
      sign(g, `bin${en}`, 0.17, 0.24, bx, 0.35, 0.1615, (c, w, h) => {
        rect(c, 0, 0, w, h, '#f4f2e8');
        words(c, jp, w / 2, h * 0.2, w * 0.9, Math.round(h * 0.2), hex(color));
        words(c, en, w / 2, h * 0.37, w * 0.8, Math.round(h * 0.11), '#222', MONO);
        c.fillStyle = hex(color);
        if (en === 'CANS') { c.fillRect(w * 0.36, h * 0.48, w * 0.28, h * 0.32); rect(c, w * 0.36, h * 0.52, w * 0.28, 3, '#fff'); }
        else { c.fillRect(w * 0.45, h * 0.47, w * 0.1, h * 0.07); c.beginPath(); c.roundRect(w * 0.35, h * 0.53, w * 0.3, h * 0.29, 8); c.fill(); }
        words(c, 'リサイクルにご協力を', w / 2, h * 0.91, w * 0.94, Math.round(h * 0.07), '#333');
      });
    });
  }

  function bench(x, z, turn = 0) {
    const g = group(props, x, 0, z, turn);
    for (let i = 0; i < 4; i++) box(g, 1.25, 0.032, 0.076, wood, 0, 0.42, -0.135 + i * 0.09);
    for (let i = 0; i < 3; i++) { const m = box(g, 1.25, 0.07, 0.026, wood, 0, 0.56 + i * 0.095, -0.19 - i * 0.014); m.rotation.x = -0.15; }
    for (const s of [-1, 1]) {
      const sx = s * 0.55;
      rod(g, [sx, 0, 0.15], [sx, 0.41, 0.13], 0.018, iron);
      rod(g, [sx, 0, -0.18], [sx, 0.41, -0.16], 0.018, iron);
      rod(g, [sx, 0.4, -0.16], [sx, 0.82, -0.235], 0.018, iron);
      rod(g, [sx, 0.39, -0.17], [sx, 0.39, 0.16], 0.015, iron);
      bend(g, [[sx, 0.42, 0.15], [sx, 0.57, 0.16], [sx, 0.6, 0.02], [sx, 0.59, -0.18]], 0.017, iron, 14, 6);
    }
    sign(g, 'benchad', 0.5, 0.055, 0, 0.66, -0.176, card('#f4ecd8', '#3a2a18', [['ひとやすみ　灯町商店会', 1]]), { px: 800 }).rotation.x = -0.15;
    return g;
  }

  const phoneGreen = mat(0x3c9a68, { roughness: 0.35, metalness: 0.1 });
  function publicPhone(x, z) {
    const g = group(props, x, 0, z);
    box(g, 0.14, 0.82, 0.14, alu, 0, 0.41, -0.04);
    box(g, 0.3, 0.03, 0.26, iron, 0, 0.015, -0.04);
    box(g, 0.5, 0.035, 0.36, alu, 0, 0.84, 0);
    for (const s of [-1, 1]) {
      box(g, 0.016, 0.62, 0.3, mat(0xb8d0d4, { roughness: 0.1, metalness: 0.4, transparent: true, opacity: 0.35 }), s * 0.245, 1.17, -0.02);
      rod(g, [s * 0.245, 0.85, 0.13], [s * 0.245, 1.55, 0.13], 0.009, alu);
    }
    box(g, 0.5, 0.64, 0.025, alu, 0, 1.17, -0.165);
    box(g, 0.56, 0.05, 0.42, phoneGreen, 0, 1.52, -0.01);
    sign(g, 'phonehead', 0.46, 0.085, 0, 1.59, 0.17, card('#e8f4ec', '#1c6a40', [['公衆電話  TELEPHONE', 1]]), { bright: true, px: 800 });
    box(g, 0.48, 0.1, 0.05, phoneGreen, 0, 1.59, 0.135);
    box(g, 0.3, 0.34, 0.16, phoneGreen, 0.02, 1.03, -0.07);
    box(g, 0.3, 0.06, 0.19, phoneGreen, 0.02, 1.22, -0.06);
    box(g, 0.12, 0.06, 0.008, glow(0x90e0a0, 1.1), 0.075, 1.13, 0.014);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) box(g, 0.024, 0.02, 0.012, chrome, 0.045 + c * 0.033, 1.07 - r * 0.029, 0.016);
    box(g, 0.012, 0.045, 0.006, dark, 0.14, 1.18, 0.013);
    const handset = mat(0x2a7a50, { roughness: 0.3 });
    rod(g, [-0.085, 0.93, 0.05], [-0.085, 1.14, 0.05], 0.018, handset, 10);
    for (const y of [0.935, 1.135]) { const e = ball(g, 0.03, handset, -0.085, y, 0.038, 12); e.scale.set(1, 0.85, 0.9); }
    bend(g, [[-0.085, 0.91, 0.05], [-0.12, 0.8, 0.09], [-0.05, 0.74, 0.08], [0.02, 0.87, 0.02]], 0.006, dark, 24, 5);
    sign(g, 'phonecard', 0.14, 0.12, -0.14, 1.36, -0.15, card('#ffffff', '#1a1a1a', [['緊急通報', 3, '#c8281c'], ['110  119', 3], ['10円・100円', 2]], '#c8281c'), { px: 1400 });
    sign(g, 'phonebook', 0.2, 0.08, 0.1, 1.38, -0.15, card('#f8e870', '#222', [['おかけ間違いに', 1], ['ご注意ください', 1]]), { px: 1200 });
  }

  function postBox(x, z) {
    const g = group(props, x, 0, z);
    cyl(g, 0.19, 0.08, dark, 0, 0.04, 0, 24);
    cyl(g, 0.17, 0.95, red, 0, 0.55, 0, 28);
    for (const y of [0.12, 0.99]) torus(g, 0.172, 0.014, red, 0, y, 0, 32, 8).rotation.x = Math.PI / 2;
    cyl(g, 0.215, 0.045, red, 0, 1.05, 0, 28);
    lathe(g, 'postcap', [[0.21, 0], [0.19, 0.05], [0.13, 0.095], [0.05, 0.118], [0.0005, 0.122]], red, 0, 1.07, 0, 28);
    ball(g, 0.026, red, 0, 1.2, 0, 10);
    box(g, 0.2, 0.075, 0.05, red, 0, 0.87, 0.155);
    box(g, 0.15, 0.016, 0.006, dark, 0, 0.872, 0.182);
    box(g, 0.21, 0.012, 0.07, red, 0, 0.916, 0.165);
    box(g, 0.19, 0.26, 0.03, red, 0, 0.42, 0.162);
    ball(g, 0.009, chrome, 0.065, 0.42, 0.18, 8);
    sign(g, 'postmark', 0.15, 0.14, 0, 0.74, 0.175, (c, w, h) => {
      rect(c, 0, 0, w, h, '#b3241c'); words(c, '〒', w / 2, h * 0.42, w, Math.round(h * 0.6), '#fff');
      words(c, '郵便 POST', w / 2, h * 0.83, w * 0.94, Math.round(h * 0.18), '#fff');
    }, { px: 1400 });
    sign(g, 'posttimes', 0.14, 0.11, 0, 0.44, 0.1785, card('#f4f2ea', '#181818', [['取集時刻', 2], ['平日 10:30  15:00', 1], ['土休 11:00', 1]]), { px: 1400 });
  }

  const paints = [0x2a6a7a, 0xa83a2a, 0xd8c8a0, 0x2c3a30].map((c) => mat(c, { roughness: 0.3, metalness: 0.45 }));
  function bicycle(x, z, turn, paint, lean = 0.07) {
    const g = group(props, x, 0, z, turn);
    const b = group(g);
    b.rotation.x = -lean;
    const p = paints[paint % paints.length];
    const R = 0.3;
    const wheel = (wx) => {
      torus(b, R, 0.019, rubber, wx, R + 0.019, 0, 32, 6);
      torus(b, R - 0.024, 0.008, chrome, wx, R + 0.019, 0, 32, 4);
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU, side = i % 2 ? 1 : -1;
        noShadow(rod(b, [wx, R + 0.019, side * 0.022], [wx + Math.cos(a + side * 0.25) * (R - 0.028), R + 0.019 + Math.sin(a + side * 0.25) * (R - 0.028), 0], 0.0016, chrome, 3));
      }
      rod(b, [wx, R + 0.019, -0.05], [wx, R + 0.019, 0.05], 0.016, alu, 8);
      // mudguard
      const guard = torus(b, R + 0.036, 0.014, p, wx, R + 0.019, 0, 24, 6, Math.PI * 0.78);
      guard.rotation.z = Math.PI * 0.14;
    };
    wheel(-0.5); wheel(0.52);
    const hubR = [-0.5, 0.319, 0], hubF = [0.52, 0.319, 0], crank = [-0.07, 0.28, 0], seat = [-0.19, 0.76, 0], head = [0.34, 0.75, 0], headLow = [0.38, 0.58, 0];
    rod(b, crank, [-0.21, 0.83, 0], 0.017, p);
    rod(b, crank, headLow, 0.021, p);                                      // down tube
    bend(b, [[-0.16, 0.6, 0], [0.04, 0.46, 0], [0.22, 0.52, 0], [0.36, 0.68, 0]], 0.016, p, 16, 6); // low step-through bar
    rod(b, headLow, [0.325, 0.8, 0], 0.023, p, 10);
    for (const s of [-1, 1]) {
      const off = (pt) => [pt[0], pt[1], pt[2] + s * 0.04];
      rod(b, off(hubR), off(crank), 0.01, p);
      rod(b, off(hubR), off(seat), 0.01, p);
      bend(b, [off(headLow), [0.44, 0.46, s * 0.04], off(hubF)], 0.012, chrome, 8, 6);
    }
    rod(b, head, [0.29, 0.93, 0], 0.012, chrome);
    bend(b, [[0.16, 0.93, -0.24], [0.26, 0.94, -0.18], [0.3, 0.93, 0], [0.26, 0.94, 0.18], [0.16, 0.93, 0.24]], 0.011, chrome, 24, 6);
    for (const s of [-1, 1]) rod(b, [0.16, 0.93, s * 0.24], [0.08, 0.93, s * 0.24], 0.017, rubber, 8);
    ball(b, 0.022, chrome, 0.25, 0.967, 0.15, 10); // bell
    rod(b, seat, [-0.215, 0.87, 0], 0.011, chrome);
    const saddle = ball(b, 0.06, mat(0x3a2418, { roughness: 0.6 }), -0.23, 0.885, 0, 14); saddle.scale.set(2, 0.55, 1.15);
    // chain ring, chain and pedals
    torus(b, 0.078, 0.008, iron, crank[0], crank[1], 0.052, 24, 5);
    for (let i = 0; i < 5; i++) rod(b, [crank[0], crank[1], 0.052], [crank[0] + Math.cos(i * 1.257) * 0.072, crank[1] + Math.sin(i * 1.257) * 0.072, 0.052], 0.005, iron, 4);
    rod(b, [-0.07, 0.358, 0.052], [-0.5, 0.352, 0.052], 0.004, iron, 4);
    rod(b, [-0.07, 0.202, 0.052], [-0.5, 0.287, 0.052], 0.004, iron, 4);
    for (const s of [-1, 1]) {
      rod(b, [crank[0], crank[1], s * 0.065], [crank[0] + s * 0.11, crank[1] - s * 0.08, s * 0.065], 0.008, chrome, 6);
      box(b, 0.08, 0.022, 0.06, rubber, crank[0] + s * 0.11, crank[1] - s * 0.08, s * 0.1);
    }
    // wire basket
    const bw = 0.11;
    const bx = 0.52;
    for (let i = 0; i <= 4; i++) {
      const k = -bw + (i / 4) * bw * 2;
      for (const s of [-1, 1]) { rod(b, [bx + k * 0.85, 0.72, s * 0.1], [bx + k, 0.9, s * 0.135], 0.0032, iron, 4); }
      rod(b, [bx - bw * 0.85, 0.72, k * 0.9], [bx - bw, 0.9, k * 1.22], 0.0032, iron, 4);
      rod(b, [bx + bw * 0.85, 0.72, k * 0.9], [bx + bw, 0.9, k * 1.22], 0.0032, iron, 4);
      rod(b, [bx + k * 0.85, 0.72, -0.1], [bx + k * 0.85, 0.72, 0.1], 0.0032, iron, 4);
    }
    for (const [y, hx, hz] of [[0.9, bw, 0.135], [0.81, bw * 0.93, 0.118], [0.72, bw * 0.85, 0.1]]) {
      for (const s of [-1, 1]) { rod(b, [bx - hx, y, s * hz], [bx + hx, y, s * hz], 0.0045, iron, 4); rod(b, [bx + s * hx, y, -hz], [bx + s * hx, y, hz], 0.0045, iron, 4); }
    }
    rod(b, [0.34, 0.76, 0], [bx, 0.715, 0], 0.008, iron, 5);
    // rear rack, lamp, reflector, stand
    for (const s of [-1, 1]) { rod(b, [-0.66, 0.68, s * 0.06], [-0.28, 0.68, s * 0.06], 0.007, chrome, 5); rod(b, [-0.6, 0.68, s * 0.06], [-0.5, 0.33, s * 0.05], 0.006, chrome, 5); }
    for (let i = 0; i < 4; i++) rod(b, [-0.64 + i * 0.1, 0.68, -0.06], [-0.64 + i * 0.1, 0.68, 0.06], 0.005, chrome, 4);
    box(b, 0.014, 0.035, 0.045, mat(0xd01810, { roughness: 0.2, emissive: 0x500400 }), -0.672, 0.66, 0);
    cyl(b, 0.026, 0.05, chrome, 0.44, 0.66, 0.06, 12).rotation.z = Math.PI / 2;
    noShadow(flatDisc(b, 0.022, glow(0xfff0c0, 0.9), 0.466, 0.66, 0.06, 12)).rotation.y = Math.PI / 2;
    for (const s of [-1, 1]) rod(b, [-0.45, 0.32, s * 0.05], [-0.56, 0.01, s * 0.12], 0.009, iron, 6);
  }

  const boardTexts = [
    ['#20342a', '#f2f0e0', [['本日のおすすめ', 3, '#ffd870'], ['焼きたて団子', 2], ['三本 ¥280', 2, '#ff9a80'], ['ほうじ茶つき', 2]]],
    ['#f4ecd8', '#3a2414', [['営業中', 4, '#c8281c'], ['どうぞ中へ', 2], ['席あります', 2]]],
    ['#2a2220', '#f8e8c0', [['珈琲', 4], ['自家焙煎', 2, '#e8a850'], ['モーニング 〜11時', 2]]],
    ['#e8e0c8', '#1c3a68', [['氷', 5, '#c8281c'], ['いちご・抹茶', 2], ['¥350より', 2]]],
    ['#402418', '#fff0d0', [['手打ちそば', 3], ['昼定食 ¥850', 2, '#ffcc60'], ['売切御免', 2]]],
    ['#1c2c48', '#eaf2ff', [['古本・古道具', 3], ['一冊百円より', 2, '#ffd870'], ['お気軽にどうぞ', 2]]],
  ];
  function aFrame(x, z, turn, i) {
    const g = group(props, x, 0, z, turn);
    const [bg, ink, rows] = boardTexts[i % boardTexts.length];
    for (const s of [-1, 1]) {
      const leaf = group(g, 0, 0.36, s * 0.085);
      leaf.rotation.x = -s * 0.22;
      box(leaf, 0.42, 0.7, 0.022, darkWood, 0, 0.02, 0);
      const face = sign(leaf, `board${i % boardTexts.length}`, 0.35, 0.56, 0, 0.04, s * 0.0135, card(bg, ink, rows, ink), { px: 800, max: 450 });
      if (s < 0) face.rotation.y = Math.PI;
    }
    rod(g, [-0.2, 0.73, 0], [0.2, 0.73, 0], 0.012, iron);
  }

  const crateColors = [0xc8a21c, 0xb02a20, 0x2a58a0, 0x2a7a50].map((c) => mat(c, { roughness: 0.5 }));
  const amber = mat(0x6a3a10, { roughness: 0.12, metalness: 0.3 });
  const greenGlass = mat(0x1e4a2a, { roughness: 0.12, metalness: 0.3 });
  const crateBrands = ['灯町ビール', '月影麦酒', '丸星サイダー', '松乃酒造'];
  function crate(parent, x, y, z, i, filled, turn = 0) {
    const g = group(parent, x, y, z, turn);
    const c = crateColors[i % 4];
    box(g, 0.42, 0.018, 0.32, c, 0, 0.012, 0);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.03, 0.27, 0.03, c, sx * 0.195, 0.135, sz * 0.145);
    for (const h of [0.035, 0.14, 0.255]) {
      const th = h === 0.14 ? 0.075 : 0.035;
      for (const s of [-1, 1]) { box(g, 0.42, th, 0.014, c, 0, h, s * 0.153); box(g, 0.014, th, 0.292, c, s * 0.203, h, 0); }
    }
    sign(g, `crate${i % 4}`, 0.3, 0.064, 0, 0.14, 0.1615, card(['#c8a21c', '#b02a20', '#2a58a0', '#2a7a50'][i % 4], '#fff8e0', [[crateBrands[i % 4], 1]]), { px: 1000 });
    if (filled) {
      for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) {
        const bx = -0.141 + k * 0.094, bz = -0.092 + r * 0.092;
        lathe(g, 'beer', [[0.032, 0.14], [0.032, 0.19], [0.026, 0.215], [0.012, 0.25], [0.012, 0.3], [0.015, 0.303], [0.0005, 0.31]], (k + r + i) % 3 ? amber : greenGlass, bx, 0.022, bz, 8);
        noShadow(cyl(g, 0.0155, 0.008, chrome, bx, 0.33, bz, 8));
      }
    }
  }
  function crateStack(x, z, i) {
    crate(props, x, 0, z, i, false, 0.04);
    crate(props, x + 0.01, 0.275, z, i + 1, false, -0.06);
    crate(props, x - 0.005, 0.55, z + 0.005, i + 2, true, 0.1);
    crate(props, x + 0.46, 0, z - 0.01, i, true, -0.03);
  }

  function extinguisher(x, z, turn = 0) {
    const g = group(props, x, 0, z, turn);
    box(g, 0.28, 0.06, 0.2, iron, 0, 0.03, 0);
    box(g, 0.3, 0.64, 0.2, red, 0, 0.38, -0.005);
    box(g, 0.33, 0.035, 0.23, red, 0, 0.715, 0);
    box(g, 0.22, 0.44, 0.004, mat(0x301410, { roughness: 0.15 }), 0, 0.34, 0.096);
    cyl(g, 0.065, 0.3, mat(0xd8281c, { roughness: 0.25, metalness: 0.3, emissive: 0x200402 }), -0.015, 0.3, 0.105, 16);
    ball(g, 0.065, mat(0xd8281c, { roughness: 0.25, metalness: 0.3, emissive: 0x200402 }), -0.015, 0.45, 0.105, 14).scale.y = 0.6;
    cyl(g, 0.02, 0.05, dark, -0.015, 0.51, 0.105, 10);
    bend(g, [[-0.01, 0.52, 0.12], [0.075, 0.5, 0.13], [0.08, 0.34, 0.13], [0.06, 0.24, 0.13]], 0.009, rubber, 14, 5);
    box(g, 0.075, 0.012, 0.022, dark, 0.005, 0.54, 0.11);
    sign(g, 'exlabel', 0.085, 0.11, -0.015, 0.3, 0.172, card('#f4f2e8', '#b02018', [['ABC', 1, '#222'], ['粉末', 1], ['消火器', 1]]), { px: 1600 });
    for (const s of [-1, 1]) box(g, 0.014, 0.46, 0.014, chrome, s * 0.11, 0.34, 0.172);
    sign(g, 'exhead', 0.24, 0.09, 0, 0.63, 0.097, card('#ffffff', '#c8281c', [['消火器', 1]], '#c8281c'), { px: 1200 });
  }

  const tape = mat(0xc8a878, { roughness: 0.2, metalness: 0.15 });
  function parcel(x, y, z, w, h, d, turn, i) {
    const g = group(props, x, y, z, turn);
    box(g, w, h, d, kraft, 0, h / 2, 0);
    box(g, 0.06, 0.004, d + 0.004, tape, 0, h + 0.001, 0);
    box(g, 0.06, h * 0.4, 0.004, tape, 0, h * 0.8, d / 2 + 0.001);
    const labels = [['ねこじゃら便', '時間指定 14-16'], ['こわれもの', '天地無用 ↑'], ['灯町運送', 'クール便']];
    const [a, b] = labels[i % 3];
    sign(g, `parcel${i % 3}`, Math.min(0.16, w * 0.55), 0.085, -w * 0.18, h * 0.45, d / 2 + 0.002, card('#f8f6ee', '#1a1a1a', [[a, 3, i % 3 === 1 ? '#c8281c' : '#14406a'], [b, 2]]), { px: 1300 });
  }
  function parcels(x, z) {
    parcel(x, 0, z, 0.46, 0.3, 0.34, 0.08, 0);
    parcel(x + 0.02, 0.3, z - 0.01, 0.34, 0.22, 0.28, -0.14, 1);
    parcel(x + 0.42, 0, z + 0.02, 0.3, 0.2, 0.26, -0.2, 2);
  }

  const brollyColors = [0xb02a2a, 0x22406a, 0xe0d8c0, 0x2a6a58, 0x202024, 0xd8a020];
  const clearVinyl = mat(0xdce8ee, { roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.45, side: T.DoubleSide });
  function closedUmbrella(parent, x, y, z, i, tiltX, tiltZ) {
    const g = group(parent, x, y, z, rnd() * TAU);
    g.rotation.x = tiltX; g.rotation.z = tiltZ;
    const clear = i % 4 === 2;
    const cloth = clear ? clearVinyl : mat(brollyColors[i % brollyColors.length], { roughness: 0.55 });
    lathe(g, 'brolly', [[0.004, 0], [0.018, 0.09], [0.036, 0.36], [0.042, 0.47], [0.012, 0.53], [0.007, 0.56]], cloth, 0, 0.05, 0, 9);
    rod(g, [0, 0, 0], [0, 0.76, 0], 0.0055, chrome, 5);
    torus(g, 0.03, 0.01, i % 2 ? darkWood : dark, 0.03, 0.76, 0, 10, 6, Math.PI);
    cyl(g, 0.011, 0.05, i % 2 ? darkWood : dark, 0, 0.74, 0, 8);
    torus(g, 0.03, 0.005, chrome, 0, 0.4, 0, 12, 4).rotation.x = Math.PI / 2;
  }
  function umbrellaStand(x, z) {
    const g = group(props, x, 0, z);
    box(g, 0.36, 0.03, 0.22, iron, 0, 0.015, 0);
    for (const y of [0.34]) {
      for (const s of [-1, 1]) { rod(g, [-0.18, y, s * 0.11], [0.18, y, s * 0.11], 0.008, iron); rod(g, [s * 0.18, y, -0.11], [s * 0.18, y, 0.11], 0.008, iron); }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) rod(g, [sx * 0.18, 0, sz * 0.11], [sx * 0.18, 0.34, sz * 0.11], 0.008, iron);
    for (let i = 0; i < 6; i++) closedUmbrella(g, -0.12 + (i % 3) * 0.12, 0.03, -0.045 + Math.floor(i / 3) * 0.09, i, (rnd() - 0.5) * 0.14, (rnd() - 0.5) * 0.16);
    sign(g, 'brollysign', 0.26, 0.055, 0, 0.31, 0.122, card('#f4ecd8', '#3a2a18', [['傘の貸出 ご自由に', 1]]), { px: 1100 });
  }

  /* =====================================================================
     Yatai carts
     ===================================================================== */
  const lanternMap = (bg, rib, ink, text) => tex(256, 256, (g) => {
    rect(g, 0, 0, 256, 256, bg);
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, 'rgba(80,10,0,.5)'); grad.addColorStop(0.5, 'rgba(255,230,160,.25)'); grad.addColorStop(1, 'rgba(80,10,0,.5)');
    rect(g, 0, 0, 256, 256, grad);
    for (let y = 10; y < 256; y += 17) rect(g, 0, y, 256, 2, rib);
    const chars = [...text];
    // lathe UV: u = 0 faces +Z and -Z is u = 0.5
    for (const x of [0, 128, 256]) chars.forEach((c, i) => words(g, c, x, 128 + (i - (chars.length - 1) / 2) * 58, 74, 56, ink));
  });
  const lanterns = {};
  const lanternMat = (kind) => {
    if (!lanterns[kind]) {
      lanterns[kind] = glow(0xffffff, 1.55, {
        map: kind === 'red' ? lanternMap('#e04a24', 'rgba(110,20,6,.55)', '#1c0804', 'おでん')
          : kind === 'white' ? lanternMap('#f8e4b4', 'rgba(130,90,40,.45)', '#3a1408', 'らーめん')
            : lanternMap('#e87028', 'rgba(110,40,6,.5)', '#2a0c02', 'やきとり'),
      });
      lanterns[kind].userData.late = 0.07; // the carts pack up at midnight (daytime.js)
    }
    return lanterns[kind];
  };
  function lantern(parent, x, y, z, kind, s = 1) {
    const g = group(parent, x, y, z);
    g.scale.setScalar(s);
    g.userData.drop = 0; // the pivot is at its middle
    (props.userData.lanterns ||= []).push(g);
    lathe(g, 'lantern', [[0.055, -0.15], [0.105, -0.12], [0.13, -0.06], [0.136, 0], [0.13, 0.06], [0.105, 0.12], [0.055, 0.15]], lanternMat(kind), 0, 0, 0, 24);
    for (const d of [-0.165, 0.165]) cyl(g, 0.062, 0.035, dark, 0, d, 0, 18);
    rod(g, [0, 0.18, 0], [0, 0.29, 0], 0.003, dark, 4);
    cyl(g, 0.008, 0.07, mat(0xd8a830), 0, -0.215, 0, 6);
  }

  function yatai(x, z, kind, title) {
    // front (customer side) is local +Z, turned to face the lane
    const g = group(props, x, 0, z, Math.PI);
    const id = `yatai${kind}`;
    box(g, 1.5, 0.52, 0.48, darkWood, 0, 0.6, -0.03);
    for (let i = 0; i < 11; i++) box(g, 0.022, 0.5, 0.012, wood, -0.7 + i * 0.14, 0.6, 0.215);
    box(g, 1.56, 0.035, 0.06, wood, 0, 0.35, 0.22);
    box(g, 1.68, 0.045, 0.62, wood, 0, 0.885, 0.01);
    for (const s of [-1, 1]) {
      torus(g, 0.24, 0.028, iron, s * 0.55, 0.268, 0.265, 32, 6);
      for (let i = 0; i < 10; i++) rod(g, [s * 0.55, 0.268, 0.265], [s * 0.55 + Math.cos(i * 0.628) * 0.23, 0.268 + Math.sin(i * 0.628) * 0.23, 0.265], 0.01, darkWood, 5);
      cyl(g, 0.045, 0.06, iron, s * 0.55, 0.268, 0.268, 12).rotation.x = Math.PI / 2;
      rod(g, [s * 0.68, 0, -0.18], [s * 0.68, 0.36, -0.18], 0.025, darkWood);
      for (const pz of [-0.24, 0.26]) box(g, 0.045, 1.02, 0.045, darkWood, s * 0.76, 1.4, pz);
      box(g, 0.035, 0.035, 0.54, darkWood, s * 0.76, 1.85, 0.01);
      rod(g, [s * 0.76, 0.72, -0.2], [s * 0.98, 0.78, -0.2], 0.018, darkWood); // push handles
    }
    // roof with two slopes
    for (const s of [-1, 1]) {
      const slope = box(g, 1.82, 0.03, 0.4, mat(0x3a2a24, { roughness: 0.8 }), 0, 1.99, s * 0.175 + 0.01);
      slope.rotation.x = s * 0.3;
      for (let i = 0; i < 9; i++) { const rib = box(g, 0.035, 0.018, 0.4, darkWood, -0.84 + i * 0.21, 2.008, s * 0.175 + 0.01); rib.rotation.x = s * 0.3; }
    }
    box(g, 1.86, 0.05, 0.07, darkWood, 0, 2.06, 0.01);
    box(g, 1.6, 0.14, 0.03, darkWood, 0, 1.84, 0.28);
    sign(g, `${id}title`, 0.95, 0.12, 0, 1.84, 0.297, card('#f4e4bc', '#3a1408', [[title, 1]], '#8a2a14'), { bright: true, px: 500 });
    // split noren curtain
    for (let i = 0; i < 5; i++) {
      const n = sign(g, `${id}noren${i}`, 0.27, 0.27, -0.56 + i * 0.28, 1.63, 0.285, (c, w, h) => {
        rect(c, 0, 0, w, h, kind === 'red' ? '#8a1e16' : '#1c2c54');
        rect(c, 0, 6, w, 5, '#f0e4c8');
        words(c, [...title][i] || '・', w / 2, h * 0.56, w * 0.8, Math.round(h * 0.56), '#f4ead0');
        for (let y = 24; y < h; y += 7) rect(c, 0, y, w, 1, 'rgba(0,0,0,.14)');
      }, { px: 600 });
      n.rotation.x = -0.04;
    }
    rod(g, [-0.76, 1.77, 0.275], [0.76, 1.77, 0.275], 0.01, wood);
    // warm back wall, shelf and bottles
    box(g, 1.52, 0.5, 0.02, darkWood, 0, 1.35, -0.25);
    noShadow(box(g, 1.4, 0.022, 0.03, glow(0xffc878, 2.4), 0, 1.76, -0.19)).material.userData.late = 0.06;
    box(g, 1.48, 0.022, 0.1, wood, 0, 1.3, -0.19);
    for (let i = 0; i < 12; i++) {
      const bx = -0.66 + i * 0.12;
      lathe(g, 'sake', [[0.0005, 0], [0.032, 0], [0.034, 0.13], [0.014, 0.17], [0.013, 0.215], [0.0005, 0.218]], i % 3 === 0 ? amber : i % 3 === 1 ? greenGlass : cream, bx, 1.312, -0.19, 10);
      sign(g, `sake${i % 3}`, 0.05, 0.065, bx, 1.375, -0.1545, card(['#f4ecd8', '#c8281c', '#1c2c54'][i % 3], ['#1a1a1a', '#fff', '#f4ecd8'][i % 3], [[['松', '月', '灯'][i % 3], 2], ['清酒', 1]]), { px: 1500 });
    }
    for (let i = 0; i < 4; i++) sign(g, `menu${i}`, 0.085, 0.24, -0.48 + i * 0.32, 1.56, -0.237, (c, w, h) => {
      rect(c, 0, 0, w, h, '#f2e6c4');
      const [name, price] = [['大根', '¥120'], ['玉子', '¥110'], ['つくね', '¥150'], ['熱燗', '¥400']][i];
      [...name].forEach((ch, k) => words(c, ch, w / 2, h * (0.14 + k * 0.2), w * 0.8, Math.round(w * 0.62), '#2a1408'));
      words(c, price, w / 2, h * 0.88, w * 0.94, Math.round(w * 0.3), '#b02018', MONO);
    }, { px: 1100 });
    // counter things
    box(g, 0.46, 0.1, 0.28, alu, -0.4, 0.958, -0.05);
    box(g, 0.42, 0.008, 0.24, mat(0x8a5a20, { roughness: 0.1, metalness: 0.3 }), -0.4, 1.008, -0.05);
    for (let i = 1; i < 4; i++) box(g, 0.006, 0.02, 0.24, chrome, -0.61 + i * 0.105, 1.013, -0.05);
    for (let i = 0; i < 8; i++) cyl(g, 0.028, 0.035, mat(i % 2 ? 0xe8d8a8 : 0xc89858), -0.56 + (i % 4) * 0.105, 1.02, -0.11 + Math.floor(i / 4) * 0.12, 10);
    for (let i = 0; i < 3; i++) {
      const bx = 0.12 + i * 0.22;
      lathe(g, 'bowl', [[0.0005, 0], [0.028, 0], [0.065, 0.05], [0.068, 0.054], [0.06, 0.052], [0.03, 0.015]], glaze[i], bx, 0.908, 0.17, 16);
      for (const s of [-1, 1]) rod(g, [bx - 0.09, 0.915, 0.255 + s * 0.008], [bx + 0.08, 0.915, 0.262 + s * 0.008], 0.0035, wood, 4);
    }
    cyl(g, 0.04, 0.12, terra, 0.66, 0.968, 0.1, 12);
    for (let i = 0; i < 9; i++) rod(g, [0.66, 0.99, 0.1], [0.66 + (rnd() - 0.5) * 0.08, 1.12, 0.1 + (rnd() - 0.5) * 0.06], 0.0028, wood, 3);
    lantern(g, -0.92, 1.6, 0.26, kind);
    lantern(g, 0.92, 1.6, 0.26, kind === 'red' ? 'orange' : 'red');
    lantern(g, 0.62, 1.53, 0.27, 'white', 0.72);
    for (const s of [-1, 1]) rod(g, [s * 0.76, 1.89, 0.26], [s * 0.93, 1.89, 0.26], 0.012, darkWood);
    // stools in front
    for (const sx of [-0.42, 0.34]) {
      cyl(g, 0.13, 0.04, wood, sx, 0.46, 0.32 - 0.03, 18);
      for (let i = 0; i < 3; i++) rod(g, [sx + Math.cos(i * 2.094) * 0.1, 0, 0.29 + Math.sin(i * 2.094) * 0.08], [sx + Math.cos(i * 2.094) * 0.05, 0.45, 0.29 + Math.sin(i * 2.094) * 0.05], 0.015, darkWood);
    }
    const floor = lightPool(g, 2.6, 1.5, 0xff9040, 0.42);
    floor.material.userData.late = 0;
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.018, 0.7);
    const back = lightPool(g, 1.5, 0.75, 0xffa050, 0.22);
    back.position.set(0, 1.45, -0.236);
    back.material.userData.late = 0.1;
  }

  /* =====================================================================
     Placement. Stall side: z -0.55..0.85. Railing side: z 2.65..3.35.
     The middle of the lane stays clear.
     ===================================================================== */

  // stall side, to the right
  recycleBins(2.34, -0.24);
  pot(2.72, -0.18, 1.05, 1, 0);
  pot(2.93, 0.02, 0.75, 0, 2);
  aFrame(3.28, 0.34, -0.35, 1);
  extinguisher(3.82, -0.42);
  crateStack(4.45, -0.34, 1);
  cat(props, 4.45 + 0.46, 0.335, -0.35, -0.3, 0x2a2624, 0xe8e4da);
  bicycle(6.15, 0.12, 0.04, 0, 0.08);
  bamboo(7.05, -0.4);
  publicPhone(9.75, -0.3);
  postBox(10.75, -0.18);
  aFrame(11.5, 0.3, -0.4, 3);
  parcels(12.3, -0.3);
  recycleBins(13.6, -0.32);
  bicycle(14.9, 0.0, -0.05, 2, 0.08);
  bench(17.3, -0.3);
  for (const [px, k] of [[8.05, 1], [8.3, 3], [16.1, 2], [18.4, 1]]) pot(px, -0.36 + rnd() * 0.08, 0.8 + rnd() * 0.3, k, k + 1);

  // stall side, to the left
  recycleBins(-2.34, -0.24);
  umbrellaStand(-2.85, -0.34);
  pot(-3.2, -0.1, 1.15, 2);
  pot(-3.42, 0.14, 0.72, 0, 4);
  aFrame(-3.8, 0.36, 0.4, 0);
  bench(-5.0, -0.22);
  cat(props, -4.72, 0.437, -0.18, 0.35, 0xd8903c, 0xf4ead8);
  crateStack(-6.6, -0.34, 0);
  parcels(-7.75, -0.28);
  bicycle(-9.1, 0.1, Math.PI - 0.05, 1, -0.08);
  aFrame(-10.2, 0.32, 0.3, 4);
  extinguisher(-11.1, -0.42);
  bamboo(-11.7, -0.38);
  postBox(-13.2, -0.2);
  crateStack(-14.6, -0.34, 2);
  bench(-16.5, -0.28);
  for (const [px, k] of [[-8.35, 0], [-12.4, 3], [-15.4, 1], [-18.2, 2]]) pot(px, -0.36 + rnd() * 0.08, 0.8 + rnd() * 0.3, k, k);

  // railing side, near the viewer: low things only
  planter(1.75, 3.16, 0.85, 0);
  planter(-1.75, 3.16, 0.85, 3);
  planter(2.8, 3.16, 0.9, 1);
  planter(-2.8, 3.16, 0.9, 2);
  pot(3.55, 3.05, 1.1, 1, 0);
  pot(-3.5, 3.08, 1.2, 0, 2);
  aFrame(-3.95, 2.86, Math.PI - 0.5, 2);
  aFrame(4.2, 2.86, Math.PI + 0.5, 5);
  // carts and further furniture
  yatai(-5.7, 3.03, 'red', 'おでん灯屋');
  yatai(6.3, 3.03, 'blue', 'やきとり鳥松');
  crateStack(-7.55, 3.12, 3);
  bicycle(-8.65, 3.05, Math.PI + 0.03, 3, -0.08);
  bicycle(7.9, 3.08, -0.04, 1, -0.08);
  recycleBins(-11.35, 3.1, Math.PI);
  recycleBins(10.3, 3.1, Math.PI);
  bench(-12.6, 3.06, Math.PI);
  cat(props, -12.35, 0.437, 3.02, Math.PI + 0.4, 0xb8b4ac, 0x4a4642);
  planter(11.3, 3.18, 1.0, 4);
  bench(12.6, 3.06, Math.PI);
  umbrellaStand(14.3, 3.16);
  bicycle(-14.6, 3.08, 0.05, 0, 0.08);
  parcels(16.3, 3.1);
  planter(-16.2, 3.18, 1.2, 1);
  planter(17.6, 3.18, 1.2, 2);
  bamboo(-17.8, 3.12);
  bamboo(13.6, 3.14);
  // a forgotten umbrella or two against the railing
  closedUmbrella(props, 4.9, 0, 3.28, 3, 0.14, 0.1);
  closedUmbrella(props, -9.6, 0, 3.26, 5, 0.16, -0.12);

  return props;
}
