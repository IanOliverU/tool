// The row of open shops on the -Z side of the lane, their upper floors, and the wall behind the machines.
import { T, LAYOUT, JP, random, tex, fit, mat, glow, lightPool, mesh, box, plane, group, bake } from './kit.js';
import { weather } from './surfaces.js';
import { dressTiles, dressPlaster, peelMaterial, dressWood, dressCloth, agePrint } from './surfaces-walls.js';

export function buildStalls(root) {
  const R = random(4127);
  const pick = (a) => a[Math.floor(R() * a.length)];
  const between = (a, b) => a + R() * (b - a);
  const FRONT = LAYOUT.stallZ;
  const lanterns = [], norens = [], puffs = [];
  // at midnight materials dim to userData.late (see daytime.js); the one late shop gets its own copies
  let openShop = false;
  const openCopies = new Map();
  const forShop = (m) => {
    if (!openShop) return m;
    let c = openCopies.get(m);
    if (!c) { openCopies.set(m, (c = m.clone())); c.userData.late = m.userData.open ?? 1; }
    return c;
  };
  const late = (m, shut, open = 1) => { m.userData.late = shut; m.userData.open = open; return m; };

  /* ---------------- shared palette: every small coloured thing uses one material ---------------- */
  const palCanvas = [];
  const palTex = tex(128, 128, (g) => { palCanvas.push(g); g.fillStyle = '#888'; g.fillRect(0, 0, 128, 128); });
  const palette = (emissive, roughness, metalness = 0) => mat(0xffffff, { map: palTex, emissive: 0xffffff, emissiveMap: palTex, emissiveIntensity: emissive, roughness, metalness });
  const M = palette(0.2, 0.75);      // goods, wood, paper
  const SHINY = palette(0.16, 0.22, 0.2); // ceramics, enamel, tin
  const OUT = palette(0.03, 0.8);    // exterior, upstairs
  const swatch = new Map();
  function slot(color) {
    let i = swatch.get(color);
    if (i === undefined) {
      i = swatch.size;
      if (i >= 256) return 0;
      swatch.set(color, i);
      palCanvas[0].fillStyle = color;
      palCanvas[0].fillRect((i % 16) * 8, Math.floor(i / 16) * 8, 8, 8);
      palTex.needsUpdate = true;
    }
    return i;
  }
  const geos = new Map();
  function geo(key, make, color) {
    const k = `${key}|${color}`;
    let g = geos.get(k);
    if (!g) {
      const i = slot(color);
      g = make();
      const uv = g.attributes.uv;
      const u = ((i % 16) + 0.5) / 16, v = 1 - (Math.floor(i / 16) + 0.5) / 16;
      for (let n = 0; n < uv.count; n++) uv.setXY(n, u, v);
      geos.set(k, g);
    }
    return g;
  }
  const put = (p, g, m, x, y, z, small) => {
    const o = mesh(p, g, m, x, y, z);
    if (small) o.castShadow = false;
    return o;
  };
  /** box */
  const B = (p, w, h, d, c, x, y, z, m = M) => put(p, geo(`b${w},${h},${d}`, () => new T.BoxGeometry(w, h, d), c), m, x, y, z, Math.max(w, h, d) < 0.2);
  /** cylinder / cone / bowl */
  const C = (p, rt, rb, h, c, x, y, z, m = M, seg = 9, open = false) => put(p, geo(`c${rt},${rb},${h},${seg},${open}`, () => new T.CylinderGeometry(rt, rb, h, Math.max(rt, rb) < 0.032 ? 6 : seg, 1, open), c), m, x, y, z, Math.max(rt * 2, rb * 2, h) < 0.25);
  /** ball */
  const S = (p, r, c, x, y, z, m = M, seg = 6) => put(p, geo(`s${r},${seg}`, () => (r < 0.046 ? new T.SphereGeometry(r, 5, 3) : new T.SphereGeometry(r, seg, Math.max(4, seg - 3))), c), m, x, y, z, r < 0.1);
  /** ring */
  const O = (p, r, t, c, x, y, z, m = M) => put(p, geo(`t${r},${t}`, () => new T.TorusGeometry(r, t, 4, 10), c), m, x, y, z, true);

  /* ---------------- textures and atlases ---------------- */
  const grain = (g, w, h, n, a) => {
    for (let i = 0; i < n; i++) {
      g.fillStyle = R() < 0.5 ? `rgba(60,35,20,${R() * a})` : `rgba(255,240,215,${R() * a})`;
      g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 3);
    }
  };
  const lit = (map, k, o = {}) => mat(0xffffff, { map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: k, roughness: 0.8, ...o });
  const cellGeos = new Map();
  /** A plane showing one cell of an atlas with cols x rows cells. */
  function cell(p, w, h, material, cols, rows, i, x, y, z) {
    const key = `${w},${h},${cols},${rows},${i}`;
    let g = cellGeos.get(key);
    if (!g) {
      g = new T.PlaneGeometry(w, h);
      const uv = g.attributes.uv;
      const cx = i % cols, cy = Math.floor(i / cols) % rows;
      for (let n = 0; n < uv.count; n++) uv.setXY(n, (cx + 0.004 + uv.getX(n) * 0.992) / cols, 1 - (cy + 0.996 - uv.getY(n) * 0.992) / rows);
      cellGeos.set(key, g);
    }
    return put(p, g, forShop(material), x, y, z, true);
  }

  // Shop order: index 0..6 go right (+x) from the machine, 7..13 go left.
  const SHOPS = [
    ['麺処 ひなた堂', 'らーめん・つけ麺', '#7a1f18', '#fbe9c4', '#8e241c', '麺', 'ramen'],
    ['花の店 つゆくさ', '季節の花束 承ります', '#e9e0c8', '#2f4a32', '#355c45', '花', 'florist'],
    ['古書 月見文庫', '買取り いたします', '#2b231c', '#e8d5a5', '#3a3550', '本', 'books'],
    ['青果 まるはる', '朝どれ野菜と果物', '#2f5a2c', '#fff3c8', '#2e6a3a', '八', 'veg'],
    ['音盤 よいまち', 'レコード・カセット', '#1c2a44', '#f4c96a', '#22345a', '音', 'records'],
    ['灯影堂写真機店', 'フィルム現像 一時間', '#d8cdb4', '#3a241a', '#4a4038', '写', 'camera'],
    ['うつわ 土ノ音', '手しごとの器', '#6b4a32', '#f6e6c8', '#8a5a3a', '器', 'pottery'],
    ['和菓子 ほたる庵', '季節の上生菓子', '#f0e6d2', '#5a2a3a', '#6a3050', '菓', 'wagashi'],
    ['やきとり 炭丸', '備長炭 一串百二十円', '#1c1512', '#ff9a4a', '#1f1a18', '鳥', 'yakitori'],
    ['茶舗 みどり坂', 'お茶と手焼き煎餅', '#3f4f2a', '#f1e8c0', '#55602e', '茶', 'tea'],
    ['がちゃ処 星ころり', '一回 三百円', '#e8b02c', '#2a1c50', '#d8603a', '星', 'capsule'],
    ['傘と雑貨 あめつぶ屋', '修理もどうぞ', '#2c5a68', '#f4efe0', '#2f6478', '傘', 'umbrella'],
    ['喫茶 こはく', '自家焙煎珈琲', '#4a2414', '#f0c87a', '#5a2c18', '珈', 'kissa'],
    ['ぱん工房 こむぎ丘', '焼きたて 七時より', '#c98a3c', '#3a1e0c', '#b4702c', '麦', 'bakery'],
  ];

  const signTex = tex(1024, 1024, (g) => {
    SHOPS.forEach(([name, sub, bg, ink], i) => {
      const x = (i % 2) * 512, y = Math.floor(i / 2) * 146;
      g.fillStyle = bg; g.fillRect(x, y, 512, 146);
      g.strokeStyle = ink; g.lineWidth = 3; g.strokeRect(x + 10, y + 10, 492, 126);
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      fit(g, name, x + 256, y + 62, 450, 66, JP, 800);
      fit(g, sub, x + 256, y + 115, 400, 26, JP, 500);
    });
    grain(g, 1024, 1024, 5000, 0.14);
  });
  const signMat = late(lit(signTex, 0.5, { roughness: 0.55 }), 0.04, 2.2);

  const norenTex = tex(1024, 1024, (g) => {
    SHOPS.forEach(([name, , , , cloth, mark], i) => {
      const x = (i % 2) * 512, y = Math.floor(i / 2) * 146;
      g.fillStyle = cloth; g.fillRect(x, y, 512, 146);
      for (let k = 0; k < 512; k += 4) { g.fillStyle = `rgba(0,0,0,${R() * 0.14})`; g.fillRect(x + k, y, 2, 146); }
      g.strokeStyle = '#f4ead0'; g.fillStyle = '#f4ead0'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 4; g.beginPath(); g.arc(x + 192, y + 74, 44, 0, 7); g.stroke();
      fit(g, mark, x + 192, y + 76, 66, 58, JP, 800);
      const word = name.split(' ').pop().slice(0, 4);
      fit(g, word, x + 385, y + 74, 110, 40, JP, 700);
      fit(g, '商い中', x + 62, y + 74, 100, 34, JP, 700);
      g.fillRect(x, y + 132, 512, 3);
    });
  });
  const norenMat = lit(norenTex, 0.28, { side: T.DoubleSide, roughness: 0.95 });

  const MENUS = ['醤油らーめん 七百', '味噌らーめん 八百', '焼き餃子 三百八十', 'ねぎま 百二十', 'つくね 百四十', '本日のおすすめ', '抹茶ラテ 四百五十', 'ブレンド珈琲 四百', '手焼き煎餅 八十', '季節限定 栗蒸し', '全品百円より', 'お持ち帰りできます'];
  const menuTex = tex(1024, 512, (g) => {
    MENUS.forEach((t, i) => {
      const w = 1024 / 12, x = i * w;
      g.fillStyle = i % 5 === 4 ? '#f2d36a' : '#efe4c6'; g.fillRect(x, 0, w, 512);
      g.fillStyle = '#b02a20'; g.fillRect(x + 8, 10, w - 16, 6);
      g.fillStyle = '#20140c'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const chars = [...t.replace(' ', '　')];
      const step = Math.min(52, 468 / chars.length);
      chars.forEach((ch, k) => { g.font = `700 ${step * 0.95}px ${JP}`; g.fillText(ch, x + w / 2 + (R() - 0.5) * 3, 36 + step * (k + 0.5)); });
    });
    grain(g, 1024, 512, 2500, 0.15);
  });
  const menuMat = late(lit(menuTex, 0.35), 0.25);
  const menu = (p, i, x, y, z, h = 0.3) => cell(p, h / 5, h, menuMat, 12, 1, i % 12, x, y, z);

  const PRICES = ['百円', '150円', '三個300', '特価', '200円', 'おすすめ', '一束 450', '新入荷', '80円', '名物', '320円', '売切御免', '500円', '国産', '手作り', '¥1,200'];
  const cardTex = tex(1024, 512, (g) => {
    for (let i = 0; i < 32; i++) {
      const x = (i % 8) * 128, y = Math.floor(i / 8) * 128;
      g.fillStyle = ['#fff6de', '#f8e05a', '#fff6de', '#ffd8c8'][i % 4]; g.fillRect(x, y, 128, 128);
      g.strokeStyle = '#b8321f'; g.lineWidth = 6; g.strokeRect(x + 5, y + 5, 118, 118);
      g.fillStyle = i % 3 ? '#1c120a' : '#b8321f'; g.textAlign = 'center'; g.textBaseline = 'middle';
      fit(g, PRICES[i % 16], x + 64, y + 56, 108, 44, JP, 900);
      fit(g, ['税込', '本日', '一点限り', 'どうぞ'][(i >> 2) % 4], x + 64, y + 102, 100, 22, JP, 500);
    }
  });
  const cardMat = late(lit(cardTex, 0.35), 0.2);
  const card = (p, x, y, z, w = 0.11, h = 0.08) => cell(p, w, h, cardMat, 8, 4, Math.floor(R() * 32), x, y, z);

  const POSTERS = [['夏祭り', '八月三日 駅前広場'], ['秋の古本市', '月見通り'], ['落語の夕べ', 'こはく二階'], ['珈琲', '深煎り はじめました'], ['花火大会', '川べりにて'], ['写真展', '路地の光'], ['町内清掃', '第二日曜 朝八時'], ['音楽会', '入場無料'], ['氷', 'つめたい'], ['猫さがしています', 'しまもようのミケ'], ['星見の会', '屋上 十九時'], ['朝市', '毎週土曜']];
  const posterTex = tex(1024, 1024, (g) => {
    POSTERS.forEach(([a, b], i) => {
      const x = (i % 4) * 256, y = Math.floor(i / 4) * 341;
      const bg = ['#c8442e', '#e9dfc4', '#1f3a5a', '#e2a83a', '#2a1c34', '#d6d0c2'][i % 6];
      const ink = [1, 3, 5].includes(i % 6) ? '#20140c' : '#fbf0d0';
      g.fillStyle = bg; g.fillRect(x, y, 256, 341);
      g.fillStyle = ['#f4c24a', '#c8442e', '#e87a5a', '#2f5a4a', '#f4c24a', '#3a6a8a'][i % 6];
      g.beginPath(); g.arc(x + 128, y + 135, 70, 0, 7); g.fill();
      for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(x + 30 + R() * 196, y + 75 + R() * 130, 3 + R() * 12, 0, 7); g.fill(); }
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      fit(g, a, x + 128, y + 45, 228, 50, JP, 900);
      fit(g, b, x + 128, y + 255, 220, 26, JP, 700);
      for (let k = 0; k < 3; k++) g.fillRect(x + 40, y + 285 + k * 14, 176 - R() * 60, 4);
    });
    grain(g, 1024, 1024, 5000, 0.16);
  });
  const posterMat = late(lit(posterTex, 0.22), 0.25);
  const poster = (p, i, x, y, z, w = 0.3) => cell(p, w, w * 1.33, posterMat, 4, 3, i % 12, x, y, z);

  const VERT = ['らーめん', '生花', '古本買取', 'やおや', 'レコード', 'カメラ', '陶器', '甘味処', '焼鳥', '銘茶', 'がちゃ', '雑貨', '珈琲', 'パン'];
  const vertTex = tex(1024, 1024, (g) => {
    VERT.forEach((t, i) => {
      const x = (i % 7) * (1024 / 7), y = Math.floor(i / 7) * 512, w = 1024 / 7;
      const [, , bg, ink] = SHOPS[i];
      g.fillStyle = bg; g.fillRect(x, y, w, 512);
      g.strokeStyle = ink; g.lineWidth = 5; g.strokeRect(x + 9, y + 9, w - 18, 494);
      g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle';
      const chars = [...t], step = Math.min(110, 460 / chars.length);
      chars.forEach((ch, k) => { g.font = `800 ${step * 0.82}px ${JP}`; g.fillText(ch === 'ー' ? '｜' : ch, x + w / 2, y + 256 + (k - (chars.length - 1) / 2) * step); });
    });
  });
  const vertMat = late(lit(vertTex, 0.75), 0.04, 1.6);
  const vert = (p, i, w, h, x, y, z) => cell(p, w, h, vertMat, 7, 2, i % 14, x, y, z);

  const plasterTex = tex(256, 256, (g) => { g.fillStyle = '#e7d3ae'; g.fillRect(0, 0, 256, 256); grain(g, 256, 256, 4000, 0.16); });
  const plaster = mat(0xffe2b8, { map: plasterTex, emissive: 0xc88a50, emissiveMap: plasterTex, emissiveIntensity: 0.55, roughness: 0.95 });
  const woodTex = tex(256, 256, (g) => {
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = `rgb(${120 + R() * 40},${78 + R() * 25},${46 + R() * 16})`; g.fillRect(x, 0, 32, 256);
      g.fillStyle = 'rgba(30,14,6,.7)'; g.fillRect(x, 0, 2, 256);
      for (let k = 0; k < 26; k++) { g.fillStyle = `rgba(50,24,10,${R() * 0.35})`; g.fillRect(x + 3 + R() * 26, R() * 256, 1 + R(), 20 + R() * 80); }
    }
  });
  const wood = lit(woodTex, 0.14, { roughness: 0.6 });
  const darkWood = mat(0x8a6a54, { map: woodTex, emissive: 0x3a2418, emissiveMap: woodTex, emissiveIntensity: 0.25, roughness: 0.7 });
  const tileTex = tex(256, 256, (g) => {
    g.fillStyle = '#8a8274'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) {
      const v = R() * 26;
      g.fillStyle = `rgb(${100 + v},${128 + v},${116 + v})`; g.fillRect(x * 64 + (y % 2) * 32 + 2, y * 32 + 2, 60, 28);
      g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x * 64 + (y % 2) * 32 + 4, y * 32 + 4, 56, 4);
    }
    grain(g, 256, 256, 900, 0.2);
  });
  const tile = lit(tileTex, 0.06, { roughness: 0.3 });
  const oldPlasterTex = tex(256, 256, (g) => {
    g.fillStyle = '#b9a78c'; g.fillRect(0, 0, 256, 256); grain(g, 256, 256, 5000, 0.2);
    for (let i = 0; i < 20; i++) { const x = R() * 256, y = R() * 200; const gr = g.createLinearGradient(0, y, 0, y + 60); gr.addColorStop(0, 'rgba(70,45,25,.3)'); gr.addColorStop(1, 'rgba(70,45,25,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + R() * 6, 60); }
  });
  const oldPlaster = lit(oldPlasterTex, 0.06);
  dressTiles(tileTex, tile);
  dressPlaster(oldPlasterTex, oldPlaster);
  dressWood(woodTex, [wood, darkWood]);
  dressCloth(norenTex);
  agePrint(posterTex, 1011);
  agePrint(signTex, 1012, 0.7);
  for (const [kind, list] of [['goods', [M]], ['enamel', [SHINY]], ['exterior', [OUT]], ['plaster', [plaster, oldPlaster]], ['wood', [wood, darkWood]], ['tile', [tile]]]) {
    for (const m of list) weather(m, kind);
  }

  const winTex = tex(512, 256, (g) => {
    for (let i = 0; i < 8; i++) {
      const x = (i % 4) * 128, y = Math.floor(i / 4) * 128, on = i < 4;
      const gr = g.createLinearGradient(x, y, x, y + 128);
      gr.addColorStop(0, on ? '#ffe2a8' : '#5a5470'); gr.addColorStop(1, on ? '#e8963c' : '#b07a64');
      g.fillStyle = gr; g.fillRect(x, y, 128, 128);
      g.fillStyle = on ? 'rgba(150,80,30,.55)' : 'rgba(30,20,30,.5)';
      if (i % 4 === 0) { g.fillRect(x, y, 34, 128); g.fillRect(x + 94, y, 34, 128); }
      if (i % 4 === 1) for (let k = 0; k < 9; k++) g.fillRect(x, y + k * 9, 128, 4);
      if (i % 4 === 2) { g.fillRect(x + 20, y + 82, 40, 46); g.beginPath(); g.arc(x + 84, y + 92, 20, 0, 7); g.fill(); g.fillRect(x + 81, y + 108, 6, 20); }
      if (i % 4 === 3) { g.fillRect(x + 8, y + 18, 112, 3); for (let k = 0; k < 5; k++) g.fillRect(x + 14 + k * 22, y + 20, 14, 30 + R() * 36); }
      g.strokeStyle = '#4a382c'; g.lineWidth = 8; g.strokeRect(x + 4, y + 4, 120, 120); g.beginPath(); g.moveTo(x + 64, y); g.lineTo(x + 64, y + 128); g.stroke();
    }
  });
  const winLit = late(glow(0xffffff, 1.15, { map: winTex }), 0.3);
  const winDim = lit(winTex, 0.08, { roughness: 0.15 });

  const lanternTex = tex(512, 128, (g) => {
    ['#e2452a', '#f6e8c4', '#f0a23a', '#c92f34'].forEach((c, i) => {
      const x = i * 128;
      const gr = g.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, c); gr.addColorStop(0.5, '#ffd9a0'); gr.addColorStop(1, c);
      g.fillStyle = gr; g.fillRect(x, 0, 128, 128);
      g.globalAlpha = 0.72; g.fillStyle = c; g.fillRect(x, 0, 128, 128); g.globalAlpha = 1;
      g.fillStyle = 'rgba(60,20,10,.28)'; for (let y = 8; y < 128; y += 10) g.fillRect(x, y, 128, 1.5);
      g.fillStyle = i === 1 ? '#8a1c14' : '#2a0e08'; g.textAlign = 'center'; g.textBaseline = 'middle';
      const t = ['酒処', '商中', '味', '祭'][i];
      [...t].forEach((ch, k) => { g.font = `900 ${t.length > 1 ? 38 : 56}px ${JP}`; g.fillText(ch, x + 64, 64 + (k - (t.length - 1) / 2) * 42); });
    });
  });
  const lanternMat = late(glow(0xffffff, 1.2, { map: lanternTex }), 0.12, 1.6);
  const wallLanternMat = late(lanternMat.clone(), 0.6); // the pair beside the Gakon machine
  const lanternGeos = [0, 1, 2, 3].map((i) => {
    const pts = [[0.05, -0.135], [0.088, -0.11], [0.108, -0.055], [0.114, 0], [0.108, 0.055], [0.088, 0.11], [0.05, 0.135]].map(([x, y]) => new T.Vector2(x, y));
    const g = new T.LatheGeometry(pts, 14, Math.PI, Math.PI * 2);
    const uv = g.attributes.uv;
    for (let n = 0; n < uv.count; n++) uv.setXY(n, (i + uv.getX(n)) / 4, uv.getY(n));
    return g;
  });
  let fittings = null; // caps, hook and tassel merged once, shared by every lantern
  function lantern(p, style, x, y, z, s = 1, material = lanternMat) {
    if (!fittings) {
      const t = new T.Group();
      C(t, 0.055, 0.055, 0.025, '#1c120c', 0, -0.048, 0);
      C(t, 0.055, 0.055, 0.025, '#1c120c', 0, -0.332, 0);
      B(t, 0.006, 0.05, 0.006, '#1c120c', 0, -0.018, 0);
      B(t, 0.012, 0.06, 0.012, '#c8301c', 0, -0.37, 0);
      for (const o of t.children) o.castShadow = false;
      bake(t);
      fittings = t.children[0].geometry;
    }
    const g = group(p, x, y, z); // pivot at the hook
    g.scale.setScalar(s);
    g.userData.open = openShop || material === wallLanternMat;
    for (const o of [mesh(g, lanternGeos[style % 4], forShop(material), 0, -0.19, 0), mesh(g, fittings, M)]) { o.userData.dynamic = true; o.castShadow = false; }
    lanterns.push({ g, phase: R() * 7, amp: between(0.02, 0.05) });
  }

  const steamTex = tex(64, 64, (g) => {
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  });
  const steamMat = new T.SpriteMaterial({ map: steamTex, color: 0xfff0dc, transparent: true, opacity: 0.2, depthWrite: false });
  function steam(p, x, y, z, n = 4, rise = 0.4, size = 0.16) {
    for (let i = 0; i < n; i++) {
      const s = new T.Sprite(steamMat);
      s.position.set(x, y, z);
      s.scale.setScalar(0.001);
      p.add(s);
      puffs.push({ s, x, y, z, rise, size, t: i / n + R() * 0.1, sway: R() * 7 });
    }
  }

  const coal = new T.MeshBasicMaterial({ color: 0xff5a14 }); coal.color.multiplyScalar(2.4);
  const coalBase = coal.color.clone();
  const ash = mat(0x2a1a16);
  const lampMat = glow(0xffe0ac, 2.3);
  const bulbMat = late(glow(0xffc878, 2.8), 0.08);
  const wallBulbMat = late(bulbMat.clone(), 0.8);
  const glass = mat(0xcfe4e8, { transparent: true, opacity: 0.13, roughness: 0.05, metalness: 0.1, depthWrite: false });

  /* ---------------- small props ---------------- */
  const FLOWERS = ['#e8526a', '#f7c33c', '#f28a3a', '#fbeee0', '#b86ad0', '#e8332c', '#f59ab4', '#7a9ae8'];
  const LEAF = ['#3f7a34', '#558c3a', '#2f6238'];
  const BOOK = ['#7a2a22', '#2a4a6a', '#3a5a3a', '#c8a050', '#e0d4ba', '#4a2c4a', '#a8562c', '#1f1c22', '#8aa0a8', '#d8c090', '#5a3a24'];
  const POP = ['#e8483c', '#f4b62c', '#3a90c8', '#4aa860', '#e87ab0', '#8a5ac8', '#f4f0e4', '#f47a2a'];

  function pot(p, x, y, z, r = 0.07, plant = true) {
    C(p, r, r * 0.72, r * 1.5, pick(['#a8562c', '#c87a48', '#3a4a5a', '#e0d8c8']), x, y + r * 0.75, z);
    if (!plant) return;
    for (let k = 0; k < 5; k++) S(p, r * between(0.5, 0.8), pick(LEAF), x + between(-r, r) * 0.7, y + r * 1.7 + between(0, r), z + between(-r, r) * 0.5, M, 6);
  }
  function crate(p, x, y, z, w, d, fruit, r, tilt = 0.28) {
    const g = group(p, x, y, z); g.rotation.x = tilt;
    B(g, w, 0.02, d, '#8a5c34', 0, 0, 0);
    for (const s of [-1, 1]) {
      B(g, w, 0.07, 0.015, '#a87444', 0, 0.035, s * d / 2);
      B(g, 0.015, 0.07, d, '#946238', s * w / 2, 0.035, 0);
    }
    const nx = Math.floor((w - 0.03) / (r * 2)), nz = Math.floor((d - 0.02) / (r * 2));
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const fx = (i - (nx - 1) / 2) * r * 2 + between(-0.006, 0.006), fz = (k - (nz - 1) / 2) * r * 2;
      S(g, r * between(0.9, 1.05), pick(fruit), fx, r + 0.012, fz, SHINY, 6);
      if (i && k && R() < 0.5) S(g, r * 0.95, pick(fruit), fx - r, r * 2.4, fz - r, SHINY, 6);
    }
    card(p, x + between(-0.08, 0.08), y + 0.13, z + d / 2 - 0.02);
  }
  function jar(p, x, y, z, fill, r = 0.06, h = 0.15) {
    C(p, r, r, h, fill, x, y + h / 2, z, SHINY);
    C(p, r * 0.8, r * 0.8, 0.025, '#c8a050', x, y + h + 0.012, z, SHINY);
    B(p, r * 1.2, h * 0.35, 0.004, '#f4ead0', x, y + h * 0.5, z + r + 0.001);
  }
  function stool(p, x, z, c = '#b03a2a') {
    C(p, 0.13, 0.13, 0.05, c, x, 0.5, z, SHINY, 12);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B(p, 0.022, 0.48, 0.022, '#3a2a1c', x + a * 0.07, 0.24, z + b * 0.07);
    O(p, 0.085, 0.008, '#8a8480', x, 0.17, z, SHINY).rotation.x = Math.PI / 2;
  }
  function counter(p, x, w, h = 0.88, z = -0.3, d = 0.34) {
    box(p, w, h - 0.04, d, darkWood, x, (h - 0.04) / 2, z);
    box(p, w + 0.06, 0.045, d + 0.07, wood, x, h - 0.02, z + 0.01);
    for (let k = -w / 2 + 0.07; k < w / 2; k += 0.14) B(p, 0.025, h - 0.16, 0.012, '#5a3820', x + k, (h - 0.16) / 2 + 0.06, z + d / 2 + 0.006);
    return h;
  }
  function shelves(p, W, ys = [0.95, 1.38, 1.78], depth = 0.24) {
    for (const y of ys) box(p, W - 0.16, 0.03, depth, wood, 0, y, -1.19 + depth / 2);
    for (const x of [-W / 2 + 0.12, 0, W / 2 - 0.12]) B(p, 0.035, ys[ys.length - 1] + 0.1, 0.035, '#4a2c18', x, (ys[ys.length - 1] + 0.1) / 2, -1.19 + depth);
    return ys;
  }
  /** Calls f(x) along a shelf with random spacing. */
  const along = (W, step, f) => { for (let x = -W / 2 + 0.18; x < W / 2 - 0.18; x += step * between(0.9, 1.15)) f(x); };
  function books(p, x0, x1, y, z, max = 0.24) {
    for (let x = x0; x < x1 - 0.02;) {
      const w = between(0.018, 0.042), h = Math.round(between(0.62, 1) * max * 50) / 50, c = pick(BOOK);
      B(p, Math.round(w * 200) / 200, h, 0.15, c, x + w / 2, y + h / 2, z);
      if (R() < 0.6) B(p, Math.round(w * 160) / 200, 0.025, 0.004, pick(['#f0e4c0', '#d8b050', '#f4f0e8']), x + w / 2, y + h * 0.72, z + 0.077);
      x += w + 0.003;
      if (R() < 0.03) x += 0.04;
    }
  }
  function bouquet(p, x, y, z, color, s = 1) {
    C(p, 0.085 * s, 0.065 * s, 0.22 * s, '#8a98a0', x, y + 0.11 * s, z, SHINY);
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9, rr = k ? 0.075 * s : 0;
      const fx = x + Math.cos(a) * rr, fz = z + Math.sin(a) * rr, fy = y + s * between(0.34, 0.46);
      B(p, 0.008, 0.24, 0.008, '#3f7a34', (fx + x) / 2, fy - 0.11 * s, (fz + z) / 2);
      S(p, 0.036 * s, color, fx, fy, fz);
      S(p, 0.012 * s, '#f7d860', fx, fy + 0.02 * s, fz + 0.026 * s, M, 5);
      if (k % 2) S(p, 0.045 * s, pick(LEAF), fx, fy - 0.08 * s, fz, M, 5);
    }
  }
  function bowl(p, x, y, z, c = '#b8341f') {
    C(p, 0.085, 0.045, 0.065, c, x, y + 0.033, z, SHINY, 12);
    C(p, 0.074, 0.074, 0.006, '#d89a48', x, y + 0.067, z, SHINY, 12);
    S(p, 0.022, '#fbe8b0', x - 0.025, y + 0.07, z, M, 6);
    B(p, 0.05, 0.008, 0.04, '#2a3a20', x + 0.03, y + 0.073, z - 0.02);
    B(p, 0.2, 0.008, 0.008, '#5a3418', x, y + 0.078, z + 0.035);
  }
  function bulb(p, x, y, z) {
    B(p, 0.006, 2.3 - y, 0.006, '#1c120c', x, (2.3 + y) / 2, z);
    C(p, 0.02, 0.09, 0.06, '#3a5048', x, y + 0.03, z, SHINY);
    mesh(p, geo('bulb', () => new T.SphereGeometry(0.035, 8, 6), '#ffffff'), bulbMat, x, y - 0.015, z);
  }
  function caseGlass(p, x, y, w, h, z, d) {
    box(p, w, h, 0.005, glass, x, y + h / 2, z + d / 2);
    box(p, w, 0.005, d, glass, x, y + h, z);
    for (const s of [-1, 1]) B(p, 0.015, h, 0.015, '#c8b080', x + s * w / 2, y + h / 2, z + d / 2, SHINY);
    B(p, w, 0.015, 0.015, '#c8b080', x, y + h, z + d / 2, SHINY);
  }
  function chalkboard(p, x, z, i) {
    const g = group(p, x, 0, z); g.rotation.y = between(-0.25, 0.25);
    B(g, 0.3, 0.46, 0.025, '#7a5030', 0, 0.27, 0);
    B(g, 0.26, 0.4, 0.004, '#20302a', 0, 0.28, 0.015);
    for (let k = 0; k < 3; k++) menu(g, i + k, -0.075 + k * 0.075, 0.27, 0.019, 0.32);
    for (const s of [-1, 1]) B(g, 0.03, 0.08, 0.1, '#5a3820', s * 0.12, 0.04, -0.02);
  }

  /* ---------------- the fourteen shops ---------------- */
  const FILL = {
    ramen(g, W) {
      shelves(g, W, [1.3, 1.68]);
      const h = counter(g, 0, W - 0.3);
      for (let i = 0; i < 4; i++) { stool(g, -0.81 + i * 0.54, 0.0); if (i !== 2) bowl(g, -0.81 + i * 0.54, h, -0.25, pick(['#b8341f', '#efe6d0', '#1f2c4a'])); }
      for (let i = 0; i < 3; i++) { jar(g, -0.55 + i * 0.6, h, -0.36, '#3a1c10', 0.03, 0.11); C(g, 0.035, 0.03, 0.11, '#c8a060', -0.47 + i * 0.6, h + 0.055, -0.37); }
      box(g, W - 0.3, 0.86, 0.36, darkWood, 0, 0.43, -0.98);
      for (const x of [-0.55, 0.15]) {
        C(g, 0.17, 0.17, 0.28, '#6e757c', x, 1.01, -0.95, SHINY, 16);
        C(g, 0.173, 0.173, 0.022, '#3e444a', x, 0.95, -0.95, SHINY, 16);
        for (const h of [-1, 1]) B(g, 0.05, 0.025, 0.06, '#2a2a2c', x + h * 0.185, 1.09, -0.95);
        O(g, 0.17, 0.012, '#d8dce0', x, 1.15, -0.95, SHINY).rotation.x = Math.PI / 2;
        C(g, 0.16, 0.16, 0.01, '#e8d0a0', x, 1.14, -0.95, M, 16);
        steam(g, x, 1.2, -0.95, 6, 0.6, 0.28);
      }
      along(W, 0.13, (x) => { for (let k = 0; k < 3; k++) C(g, 0.06, 0.035, 0.03, pick(['#efe6d0', '#b8341f']), x, 1.33 + k * 0.028, -1.07, SHINY); });
      along(W, 0.14, (x) => jar(g, x, 1.695, -1.07, pick(['#5a2a10', '#c8842c', '#7a3a1a', '#d8c080']), 0.045, 0.18));
      for (let i = 0; i < 8; i++) menu(g, i % 4, -0.77 + i * 0.22, 2.02, -1.152, 0.36);
      card(g, 0.9, 1.05, -0.12, 0.2, 0.15);
      chalkboard(g, W / 2 - 0.22, 0.06, 0);
      C(g, 0.11, 0.09, 0.4, '#3a5a6a', -W / 2 + 0.16, 0.2, 0.02, SHINY);
      for (let i = 0; i < 4; i++) C(g, 0.008, 0.008, 0.62, pick(['#2a2a30', '#8a3a2a']), -W / 2 + 0.13 + i * 0.022, 0.5, 0.02);
    },
    florist(g, W) {
      shelves(g, W, [0.95, 1.42]);
      for (const y of [0.965, 1.435]) along(W, 0.24, (x) => bouquet(g, x, y, -1.04, pick(FLOWERS), 0.75));
      for (let i = 0; i < 9; i++) bouquet(g, -1.0 + i * 0.25, 0.3, -0.34, FLOWERS[(i * 3) % 8]);
      box(g, 2.3, 0.3, 0.32, wood, 0, 0.15, -0.34);
      for (let i = 0; i < 8; i++) bouquet(g, -0.95 + i * 0.27, 0, -0.02, FLOWERS[(i * 5 + 2) % 8], 0.82);
      for (let i = 0; i < 8; i++) card(g, -0.95 + i * 0.27, 0.2, 0.09, 0.09, 0.065);
      for (const x of [-0.8, -0.25, 0.35, 0.85]) {
        B(g, 0.005, 0.36, 0.005, '#3a2a1a', x, 2.12, -0.3);
        C(g, 0.1, 0.06, 0.1, '#a8562c', x, 1.9, -0.3);
        for (let k = 0; k < 9; k++) S(g, between(0.035, 0.06), pick(LEAF), x + between(-0.11, 0.11), 1.9 + between(-0.18, 0.05), -0.3 + between(-0.08, 0.08), M, 6);
      }
      for (let i = 0; i < 6; i++) pot(g, -0.85 + i * 0.34, 1.8, -1.06, 0.055);
      box(g, 1.6, 0.03, 0.22, wood, 0, 1.785, -1.07);
      poster(g, 4, W / 2 - 0.32, 2.1, -1.152, 0.26);
    },
    books(g, W) {
      const ys = [0.12, 0.45, 0.78, 1.11, 1.44, 1.77];
      shelves(g, W, ys, 0.2);
      for (const y of ys) books(g, -W / 2 + 0.14, W / 2 - 0.14, y + 0.015, -1.08, 0.27);
      for (const s of [-1, 1]) { // shelves on the side walls
        for (const y of [0.5, 0.9, 1.3]) {
          const side = group(g, s * (W / 2 - 0.16), 0, -0.6, -s * Math.PI / 2);
          B(side, 0.66, 0.025, 0.18, '#8a5c34', 0, y, 0);
          books(side, -0.32, 0.32, y + 0.012, 0, 0.25);
        }
      }
      for (const x of [-0.6, 0.45]) {
        box(g, 0.82, 0.5, 0.34, wood, x, 0.25, -0.12);
        for (let cx = x - 0.37; cx < x + 0.37; cx += 0.045) { const b = B(g, 0.034, 0.19, 0.14, pick(BOOK), cx, 0.55 + between(0, 0.03), -0.12); b.rotation.z = between(-0.12, 0.12); }
        for (let k = 0; k < 3; k++) card(g, x - 0.22 + k * 0.22, 0.42, 0.055);
      }
      for (let s = 0; s < 2; s++) { let y = 0; for (let k = 0; k < 9; k++) { const t = between(0.025, 0.045); const b = B(g, 0.2, 0.033, 0.15, pick(BOOK), -W / 2 + 0.16 + s * (W - 0.32), y + t / 2, 0.02); b.rotation.y = between(-0.3, 0.3); y += 0.034; } }
      for (let i = 0; i < 3; i++) poster(g, 1 + i * 2, -0.5 + i * 0.5, 2.13, -0.96, 0.24);
      bulb(g, 0.1, 1.98, -0.5);
    },
    veg(g, W) {
      shelves(g, W, [1.35, 1.75]);
      const kinds = [
        [['#e8382a', '#d82c20', '#f05038'], 0.05], [['#f79420', '#f8a830'], 0.047], [['#f7d63c', '#f2c82a'], 0.042], [['#5aa838', '#6cb844'], 0.055],
        [['#7a3a8a', '#5c2a6c'], 0.045], [['#c8d860', '#b0c848'], 0.06], [['#e85a70', '#f07888'], 0.04], [['#c89a60', '#b08048'], 0.05],
      ];
      for (let i = 0; i < 4; i++) crate(g, -0.87 + i * 0.58, 0.44, -0.02, 0.54, 0.3, ...kinds[i], 0.34);
      for (let i = 0; i < 4; i++) crate(g, -0.87 + i * 0.58, 0.72, -0.34, 0.54, 0.3, ...kinds[i + 4], 0.34);
      box(g, 2.3, 0.4, 0.3, wood, 0, 0.2, -0.02); box(g, 2.3, 0.66, 0.3, darkWood, 0, 0.33, -0.36);
      for (let i = 0; i < 5; i++) crate(g, -0.9 + i * 0.45, 1.365, -1.05, 0.4, 0.2, ...kinds[(i * 3) % 8], 0.15);
      along(W, 0.2, (x) => { S(g, 0.085, '#4a8a30', x, 1.85, -1.07); S(g, 0.06, '#b8d880', x, 1.87, -1.04); });
      for (let i = 0; i < 9; i++) { const c = B(g, 0.035, 0.2, 0.035, '#f0ead8', -0.8 + i * 0.045, 2.0, -1.1); c.rotation.z = between(-0.15, 0.15); B(g, 0.03, 0.14, 0.03, '#4a8a30', -0.8 + i * 0.045, 2.16, -1.1); }
      for (let i = 0; i < 7; i++) S(g, 0.04, '#f7d63c', 0.45 + (i % 3) * 0.07, 2.05 - Math.floor(i / 3) * 0.07, -0.25, SHINY);
      poster(g, 11, 0.45, 2.02, -1.152, 0.28);
      for (const s of [-1, 1]) { C(g, 0.12, 0.09, 0.28, '#b08850', s * (W / 2 - 0.16), 0.14, 0.02); for (let k = 0; k < 5; k++) S(g, 0.05, '#c89a60', s * (W / 2 - 0.16) + between(-0.06, 0.06), 0.3, 0.02 + between(-0.05, 0.05)); }
      bulb(g, -0.55, 1.95, -0.2); bulb(g, 0.6, 1.95, -0.2);
    },
    records(g, W) {
      for (let row = 0; row < 3; row++) for (let i = 0; i < 7; i++) {
        const x = -0.93 + i * 0.31, y = 1.14 + row * 0.33;
        const c = pick([...POP, ...BOOK]);
        B(g, 0.27, 0.27, 0.012, c, x, y, -1.148);
        if (R() < 0.7) { const d = C(g, 0.08, 0.08, 0.005, pick(POP), x + between(-0.03, 0.03), y, -1.138, SHINY, 16); d.rotation.x = Math.PI / 2; }
        else B(g, 0.2, 0.06, 0.004, pick(POP), x, y - 0.05, -1.14);
        B(g, 0.18, 0.018, 0.004, '#f4f0e4', x, y + 0.09, -1.14);
      }
      box(g, W - 0.2, 0.9, 0.3, darkWood, 0, 0.45, -1.02);
      for (let row = 0; row < 3; row++) for (let x = -1.05; x < 1.05; x += 0.028) B(g, 0.022, 0.07, 0.1, pick([...POP, ...BOOK]), x, 0.5 + row * 0.11, -0.84);
      for (const x of [-0.62, 0.3]) {
        box(g, 0.8, 0.62, 0.36, wood, x, 0.31, -0.22);
        for (let k = 0; k < 12; k++) { const s = B(g, 0.34, 0.32, 0.008, pick([...POP, ...BOOK]), x - 0.19 + (k % 2) * 0.38, 0.72 - (k % 2) * 0.002, -0.36 + Math.floor(k / 2) * 0.055); s.rotation.x = -0.28; }
        card(g, x, 0.5, -0.02, 0.18, 0.11);
      }
      B(g, 0.34, 0.07, 0.3, '#8a5c34', 0.95, 0.93, -0.3); box(g, 0.36, 0.9, 0.32, darkWood, 0.95, 0.45, -0.3);
      C(g, 0.125, 0.125, 0.012, '#141014', 0.92, 0.975, -0.3, SHINY, 20); C(g, 0.035, 0.035, 0.015, '#f4b62c', 0.92, 0.976, -0.3);
      B(g, 0.012, 0.012, 0.18, '#d8dce0', 1.08, 1.0, -0.3, SHINY).rotation.y = 0.35;
      for (let i = 0; i < 5; i++) { B(g, 0.2, 0.13, 0.05, pick(['#2a2a30', '#8a3a2a', '#d8d0bc']), -0.95 + i * 0.22, 2.08, -0.98); for (const s of [-1, 1]) O(g, 0.028, 0.006, '#c8c4bc', -0.95 + i * 0.22 + s * 0.05, 2.07, -0.95, SHINY); }
      box(g, 1.2, 0.025, 0.2, wood, -0.5, 2.0, -1.0);
      poster(g, 7, 0.75, 2.02, -1.152, 0.27);
      chalkboard(g, -W / 2 + 0.2, 0.06, 5);
    },
    camera(g, W) {
      const ys = shelves(g, W, [1.02, 1.42, 1.8], 0.22);
      for (const y of ys) along(W, 0.21, (x) => {
        const c = pick(['#1c1a1c', '#2a2624', '#b8b4ac', '#5a3a24']);
        B(g, 0.14, 0.09, 0.07, c, x, y + 0.06, -1.06, SHINY);
        B(g, 0.14, 0.022, 0.072, '#c8c4bc', x, y + 0.115, -1.06, SHINY);
        const l = C(g, 0.035, 0.035, 0.05, '#141418', x, y + 0.058, -1.0, SHINY, 12); l.rotation.x = Math.PI / 2;
        O(g, 0.028, 0.005, '#d8d4cc', x, y + 0.058, -0.974, SHINY);
        card(g, x, y - 0.035, -0.955, 0.08, 0.05);
      });
      box(g, 1.9, 0.6, 0.34, darkWood, -0.2, 0.3, -0.26);
      B(g, 1.86, 0.01, 0.3, '#8a1c2a', -0.2, 0.61, -0.26);
      for (let i = 0; i < 8; i++) {
        const x = -1.0 + i * 0.23;
        if (i % 3 === 0) { C(g, 0.045, 0.045, 0.14, '#1c1a1c', x, 0.69, -0.27, SHINY, 12); O(g, 0.046, 0.006, '#c8c4bc', x, 0.72, -0.27, SHINY).rotation.x = Math.PI / 2; }
        else { B(g, 0.15, 0.1, 0.08, pick(['#1c1a1c', '#b8b4ac']), x, 0.67, -0.27, SHINY); const l = C(g, 0.038, 0.038, 0.06, '#141418', x, 0.665, -0.2, SHINY, 12); l.rotation.x = Math.PI / 2; }
        card(g, x, 0.63, -0.12, 0.07, 0.045);
      }
      caseGlass(g, -0.2, 0.615, 1.9, 0.24, -0.26, 0.34);
      for (let i = 0; i < 24; i++) B(g, 0.07, 0.085, 0.05, ['#f4b62c', '#4aa860', '#e8483c'][i % 3], 0.88 + (i % 4) * 0.078 - 0.02, 0.05 + Math.floor(i / 4) * 0.09, -0.12);
      for (const s of [-0.09, 0, 0.09]) { const leg = B(g, 0.02, 0.85, 0.02, '#8a8480', -W / 2 + 0.2 + s, 0.42, 0.02, SHINY); leg.rotation.z = s * 1.6; }
      B(g, 0.14, 0.1, 0.09, '#2a2624', -W / 2 + 0.2, 0.9, 0.02, SHINY);
      for (let i = 0; i < 12; i++) B(g, 0.11, 0.08, 0.004, pick(['#e8d8b0', '#b8c8d0', '#d8a878', '#8a9a78']), -0.95 + i * 0.17, 2.06 - Math.sin(i / 11 * Math.PI) * 0.06, -0.9);
      poster(g, 5, 0.97, 0.98, -0.95, 0.26);
    },
    pottery(g, W) {
      const ys = shelves(g, W, [0.7, 1.08, 1.46, 1.84], 0.26);
      const glaze = ['#e8e0cc', '#3a5a6a', '#8a5a3a', '#2a3a4a', '#a8c0b0', '#c87a48', '#1f1a1c', '#6a8a9a'];
      const ware = (p, x, y, z) => {
        const c = pick(glaze), k = Math.floor(R() * 4);
        if (k === 0) { C(p, 0.045, 0.07, 0.1, c, x, y + 0.05, z, SHINY); C(p, 0.03, 0.045, 0.05, c, x, y + 0.125, z, SHINY); }
        else if (k === 1) for (let i = 0; i < 4; i++) C(p, 0.075, 0.042, 0.03, c, x, y + 0.016 + i * 0.022, z, SHINY, 12);
        else if (k === 2) { C(p, 0.038, 0.032, 0.075, c, x, y + 0.038, z, SHINY); O(p, 0.022, 0.006, c, x + 0.045, y + 0.04, z, SHINY); }
        else { S(p, 0.065, c, x, y + 0.062, z, SHINY, 10); C(p, 0.025, 0.025, 0.04, c, x, y + 0.135, z, SHINY); }
      };
      for (const y of ys) along(W, 0.16, (x) => ware(g, x, y + 0.015, -1.05));
      box(g, 2.2, 0.5, 0.42, wood, 0, 0.25, -0.2);
      B(g, 1.9, 0.01, 0.36, '#2a3a5a', 0, 0.506, -0.2);
      for (let i = 0; i < 12; i++) ware(g, -0.99 + i * 0.18, 0.51, -0.14 - (i % 2) * 0.14);
      for (let i = 0; i < 6; i++) card(g, -0.9 + i * 0.36, 0.43, 0.02, 0.09, 0.06);
      for (const s of [-1, 1]) { C(g, 0.1, 0.13, 0.3, '#5a3a2a', s * (W / 2 - 0.17), 0.15, 0.01, SHINY, 14); C(g, 0.07, 0.1, 0.1, '#3a2418', s * (W / 2 - 0.17), 0.35, 0.01, SHINY, 14); }
      for (let i = 0; i < 4; i++) { const d = C(g, 0.11, 0.09, 0.02, pick(glaze), -0.65 + i * 0.43, 2.07, -1.14, SHINY, 18); d.rotation.x = Math.PI / 2; }
      bulb(g, -0.4, 1.95, -0.45); bulb(g, 0.45, 1.95, -0.45);
    },
    wagashi(g, W) {
      shelves(g, W, [1.3, 1.7]);
      box(g, 2.1, 0.62, 0.42, wood, 0, 0.31, -0.24);
      const sweets = ['#f8b8c4', '#a8c870', '#f8f0dc', '#c87850', '#8a3a48', '#f7d060', '#d8a8d8'];
      for (const [y, z] of [[0.625, -0.14], [0.79, -0.3]]) {
        B(g, 2.04, 0.012, 0.17, '#3a1c22', 0, y, z);
        for (let i = 0; i < 14; i++) {
          const x = -0.94 + i * 0.145, c = sweets[(i + Math.round(y * 7)) % 7];
          B(g, 0.12, 0.012, 0.13, '#e8d8b0', x, y + 0.012, z);
          for (let k = 0; k < 4; k++) {
            const sx = x + ((k % 2) - 0.5) * 0.055, sz = z + (Math.floor(k / 2) - 0.5) * 0.055;
            if (i % 3 === 0) B(g, 0.042, 0.035, 0.042, c, sx, y + 0.035, sz, SHINY);
            else { const s = S(g, 0.025, c, sx, y + 0.036, sz, M, 7); s.scale.y = 0.75; }
          }
          card(g, x, y + 0.035, z + 0.09, 0.08, 0.042);
        }
      }
      caseGlass(g, 0, 0.62, 2.1, 0.34, -0.23, 0.42);
      along(W, 0.3, (x) => { B(g, 0.24, 0.1, 0.18, pick(['#8a2a3a', '#e8d8b0', '#4a5a30']), x, 1.37, -1.07); B(g, 0.245, 0.025, 0.185, '#d8b050', x, 1.385, -1.07); B(g, 0.2, 0.08, 0.16, pick(['#f0e4c8', '#c85a68']), x + 0.02, 1.47, -1.07); });
      along(W, 0.2, (x) => jar(g, x, 1.715, -1.07, pick(sweets), 0.055, 0.14));
      for (let i = 0; i < 5; i++) menu(g, 9, -0.5 + i * 0.25, 2.04, -1.152, 0.32);
      B(g, 0.9, 0.04, 0.3, '#b0302a', -W / 2 + 0.6, 0.38, 0.0); // red bench
      for (const s of [-1, 1]) B(g, 0.04, 0.37, 0.26, '#3a1c14', -W / 2 + 0.6 + s * 0.38, 0.185, 0.0);
      C(g, 0.03, 0.026, 0.06, '#5a7a68', -W / 2 + 0.55, 0.43, 0.0, SHINY);
      pot(g, W / 2 - 0.18, 0, 0.02, 0.1);
      steam(g, -W / 2 + 0.55, 0.5, 0.0, 3, 0.2, 0.08);
    },
    yakitori(g, W) {
      shelves(g, W, [1.3, 1.7]);
      box(g, 2.0, 0.82, 0.34, darkWood, 0, 0.41, -0.24);
      B(g, 1.5, 0.11, 0.26, '#3a3638', 0, 0.875, -0.22, SHINY);
      for (let i = 0; i < 60; i++) {
        const c = mesh(g, geo('coal', () => new T.BoxGeometry(0.045, 0.022, 0.04), '#ffffff'), i % 3 ? coal : ash, -0.69 + (i % 20) * 0.072 + between(-0.01, 0.01), 0.935, -0.3 + Math.floor(i / 20) * 0.075);
        c.rotation.y = R() * 3; c.castShadow = false;
      }
      for (const z of [-0.33, -0.11]) B(g, 1.5, 0.012, 0.012, '#8a8480', 0, 0.99, z, SHINY);
      for (let i = 0; i < 19; i++) {
        const x = -0.66 + i * 0.073;
        B(g, 0.008, 0.008, 0.34, '#d8b880', x, 1.0, -0.19);
        for (let k = 0; k < 4; k++) B(g, 0.036, 0.028, 0.034, i % 4 === 1 && k % 2 ? '#8aa838' : pick(['#a85820', '#c8782c', '#8a4018']), x, 1.008, -0.3 + k * 0.05, SHINY);
      }
      for (const x of [-0.45, 0, 0.45]) steam(g, x, 1.08, -0.22, 5, 0.7, 0.3);
      for (const s of [-1, 1]) { C(g, 0.05, 0.045, 0.12, '#6a3418', s * 0.88, 0.89, -0.22, SHINY); for (let k = 0; k < 6; k++) B(g, 0.007, 0.16, 0.007, '#d8b880', s * 0.88 + between(-0.02, 0.02), 1.0, -0.22 + between(-0.02, 0.02)); }
      along(W, 0.12, (x) => { const c = pick(['#2a4a2a', '#5a2a10', '#d8e0e8', '#7a1c1c']); C(g, 0.038, 0.038, 0.19, c, x, 1.41, -1.07, SHINY); C(g, 0.014, 0.022, 0.08, c, x, 1.545, -1.07, SHINY); B(g, 0.05, 0.08, 0.004, '#f4ead0', x, 1.41, -1.03); });
      along(W, 0.13, (x) => C(g, 0.045, 0.035, 0.1, pick(['#efe6d0', '#3a5a6a']), x, 1.765, -1.07, SHINY));
      for (let i = 0; i < 9; i++) menu(g, 3 + (i % 3), -0.92 + i * 0.23, 2.03, -1.152, 0.34);
      for (const x of [-0.95, 0.95]) {
        C(g, 0.17, 0.19, 0.5, '#e8b02c', x, 0.25, -0.05, M, 8);
        B(g, 0.36, 0.035, 0.3, '#8a5c34', x, 0.52, -0.05);
        for (let k = 0; k < 2; k++) { C(g, 0.035, 0.03, 0.1, '#e8a830', x - 0.06 + k * 0.12, 0.59, -0.02, SHINY); C(g, 0.037, 0.037, 0.02, '#fbf6e8', x - 0.06 + k * 0.12, 0.65, -0.02); }
      }
      stool(g, -0.35, 0.0, '#8a2a1c'); stool(g, 0.25, 0.01, '#8a2a1c');
      const glowPatch = lightPool(g, 1.7, 0.8, 0xff5a18, 0.55); glowPatch.position.set(0, 1.15, -0.4);
    },
    tea(g, W) {
      const ys = shelves(g, W, [0.98, 1.36, 1.74], 0.24);
      for (const y of ys) along(W, 0.17, (x) => {
        const c = pick(['#2f5a38', '#8a2a22', '#c8a050', '#2a3a5a', '#4a6a30']);
        C(g, 0.065, 0.065, 0.17, c, x, y + 0.1, -1.06, SHINY, 12);
        C(g, 0.067, 0.067, 0.03, '#d8dce0', x, y + 0.2, -1.06, SHINY, 12);
        B(g, 0.075, 0.09, 0.004, '#f4ead0', x, y + 0.1, -0.993);
        B(g, 0.012, 0.065, 0.003, '#20140c', x, y + 0.1, -0.989);
      });
      box(g, 2.1, 0.72, 0.36, darkWood, 0, 0.36, -0.26);
      for (let i = 0; i < 6; i++) { // glass jars of rice crackers
        const x = -0.95 + i * 0.3;
        for (let k = 0; k < 9; k++) { const s = C(g, 0.06, 0.06, 0.016, pick(['#d89a48', '#c8802c', '#e8b868']), x + between(-0.025, 0.025), 0.74 + k * 0.022, -0.24 + between(-0.02, 0.02), M, 12); s.rotation.set(between(-0.3, 0.3), 0, between(-0.3, 0.3)); }
        for (let k = 0; k < 3; k++) B(g, 0.02, 0.008, 0.06, '#1f2a18', x + between(-0.04, 0.04), 0.94, -0.24);
        const j = C(g, 0.1, 0.1, 0.28, '#ffffff', x, 0.86, -0.24, M, 14, true); j.material = glass; j.castShadow = false;
        C(g, 0.075, 0.075, 0.03, '#c8352a', x, 1.015, -0.24, SHINY, 14);
        card(g, x, 0.77, -0.135, 0.09, 0.065);
      }
      S(g, 0.09, '#2a2a30', 0.92, 0.82, -0.26, SHINY, 12); C(g, 0.012, 0.022, 0.1, '#2a2a30', 1.03, 0.85, -0.26, SHINY).rotation.z = -0.9; O(g, 0.06, 0.008, '#2a2a30', 0.92, 0.91, -0.26, SHINY);
      steam(g, 1.06, 0.93, -0.26, 4, 0.35, 0.12);
      for (let i = 0; i < 28; i++) B(g, 0.1, 0.13, 0.05, pick(['#4a6a30', '#d8c890', '#8a2a22']), -0.85 + (i % 7) * 0.12, 0.08 + Math.floor(i / 7) * 0.135, -0.05);
      chalkboard(g, 0.55, 0.06, 6);
      pot(g, W / 2 - 0.18, 0, 0.02, 0.1);
      poster(g, 6, -0.75, 2.06, -1.152, 0.24); for (let i = 0; i < 4; i++) menu(g, 8, 0.1 + i * 0.24, 2.05, -1.152, 0.3);
    },
    capsule(g, W) {
      const machine = (x, y, z, c) => {
        B(g, 0.3, 0.36, 0.28, c, x, y + 0.18, z, SHINY);
        B(g, 0.25, 0.19, 0.008, '#f8f4ec', x, y + 0.25, z + 0.142);
        for (let k = 0; k < 14; k++) S(g, 0.028, pick(POP), x - 0.09 + (k % 5) * 0.045 + between(-0.008, 0.008), y + 0.185 + Math.floor(k / 5) * 0.045, z + 0.147, SHINY, 6);
        box(g, 0.25, 0.19, 0.005, glass, x, y + 0.25, z + 0.182);
        const knob = C(g, 0.04, 0.04, 0.03, '#d8dce0', x - 0.05, y + 0.085, z + 0.15, SHINY, 12); knob.rotation.x = Math.PI / 2;
        B(g, 0.015, 0.065, 0.015, '#8a8884', x - 0.05, y + 0.085, z + 0.172, SHINY);
        B(g, 0.07, 0.075, 0.008, '#1c1a20', x + 0.07, y + 0.065, z + 0.142);
        card(g, x + 0.07, y + 0.13, z + 0.145, 0.085, 0.05);
      };
      for (let i = 0; i < 7; i++) for (let k = 0; k < 2; k++) machine(-0.96 + i * 0.32, k * 0.38, -0.2, POP[(i + k * 3) % 8]);
      box(g, 2.3, 0.5, 0.3, darkWood, 0, 0.25, -0.98);
      for (let i = 0; i < 7; i++) for (let k = 0; k < 3; k++) machine(-0.96 + i * 0.32, 0.5 + k * 0.38, -0.99, POP[(i * 3 + k) % 8]);
      for (let i = 0; i < 20; i++) S(g, 0.035, POP[i % 8], -W / 2 + 0.17 + between(-0.08, 0.08), 0.31 + between(0, 0.07), 0.02 + between(-0.06, 0.06), SHINY);
      C(g, 0.12, 0.09, 0.3, '#f4f0e4', -W / 2 + 0.17, 0.15, 0.02);
      for (let i = 0; i < 16; i++) S(g, 0.05, pick(POP), -0.95 + i * 0.127, 2.08 - (i % 2) * 0.07, -0.45, SHINY);
    },
    umbrella(g, W) {
      shelves(g, W, [1.2, 1.6], 0.22);
      for (const [bx, z] of [[-0.85, -0.06], [-0.45, -0.25], [0.85, -0.08]]) {
        C(g, 0.15, 0.12, 0.42, '#5a6a78', bx, 0.21, z, SHINY, 14);
        for (let k = 0; k < 11; k++) {
          const u = group(g, bx + between(-0.08, 0.08), 0.1, z + between(-0.07, 0.04));
          u.rotation.set(between(-0.06, 0.06), R() * 3, between(-0.14, 0.14));
          const c = pick(POP);
          C(u, 0.035, 0.006, 0.55, c, 0, 0.42, 0, SHINY, 8);
          C(u, 0.007, 0.007, 0.22, '#c8c4bc', 0, 0.78, 0, SHINY, 6);
          O(u, 0.028, 0.008, '#6a4428', 0.028, 0.9, 0);
        }
        card(g, bx, 0.3, z + 0.16, 0.13, 0.09);
      }
      for (let i = 0; i < 4; i++) { // open parasols hanging high
        const x = -0.8 + i * 0.54;
        const c = C(g, 0.02, 0.3, 0.1, POP[(i * 3) % 8], x, 2.1 - (i % 2) * 0.08, -0.62, M, 10, false);
        c.rotation.x = 0.55;
        B(g, 0.008, 0.24, 0.008, '#c8c4bc', x, 2.0 - (i % 2) * 0.08, -0.62);
      }
      along(W, 0.17, (x) => { const k = R(); if (k < 0.34) { B(g, 0.12, 0.16, 0.09, pick(POP), x, 1.295, -1.07); B(g, 0.08, 0.05, 0.004, '#f4ead0', x, 1.3, -1.02); } else if (k < 0.67) for (let i = 0; i < 4; i++) B(g, 0.14, 0.028, 0.14, pick(POP), x, 1.23 + i * 0.03, -1.07); else { C(g, 0.05, 0.05, 0.13, pick(POP), x, 1.28, -1.07, SHINY); C(g, 0.025, 0.025, 0.03, '#d8dce0', x, 1.36, -1.07, SHINY); } });
      along(W, 0.2, (x) => { C(g, 0.035, 0.07, 0.11, pick(POP), x, 1.675, -1.07); B(g, 0.1, 0.012, 0.012, '#c8c4bc', x, 1.74, -1.07); });
      box(g, 0.9, 0.62, 0.34, wood, 0.15, 0.31, -0.28);
      for (let i = 0; i < 30; i++) S(g, 0.032, pick(POP), -0.2 + (i % 8) * 0.1, 0.66 + Math.floor(i / 8) * 0.04, -0.36 + Math.floor(i / 8) * 0.07, SHINY, 6);
      for (let i = 0; i < 7; i++) { B(g, 0.14, 0.26, 0.02, pick(POP), -0.2 + i * 0.16, 0.88, -1.14); }
      chalkboard(g, 0.3, 0.06, 10);
      poster(g, 8, W / 2 - 0.3, 0.98, -0.93, 0.26);
    },
    kissa(g, W) {
      // cafe front: tiled base, a big window into the room, and a door
      box(g, 1.6, 0.8, 0.14, tile, -0.38, 0.4, -0.22);
      box(g, 1.66, 0.045, 0.22, wood, -0.38, 0.82, -0.2);
      for (const x of [-1.18, -0.645, -0.11, 0.42]) box(g, 0.045, 1.38, 0.06, darkWood, x, 1.53, -0.22);
      for (const y of [1.78, 2.22]) box(g, 1.62, 0.04, 0.06, darkWood, -0.38, y, -0.22);
      box(g, 1.6, 1.38, 0.006, glass, -0.38, 1.53, -0.22);
      for (let i = 0; i < 12; i++) B(g, 0.11, 0.11, 0.006, pick(['#d8702c', '#c8a030', '#5a7a4a', '#a8402c']), -1.11 + i * 0.133, 1.99, -0.225, SHINY);
      for (let i = 0; i < 3; i++) { // cakes and coffee in the window
        const x = -0.9 + i * 0.53;
        C(g, 0.08, 0.08, 0.008, '#f4f0e4', x, 0.85, -0.17, SHINY, 16);
        if (i === 1) { C(g, 0.028, 0.038, 0.14, '#7a3a14', x, 0.92, -0.17, SHINY); S(g, 0.035, '#f8f0dc', x, 1.0, -0.17); S(g, 0.014, '#d81c2c', x, 1.04, -0.17, SHINY); }
        else { C(g, 0.035, 0.026, 0.05, '#f4f0e4', x, 0.88, -0.17, SHINY, 12); O(g, 0.018, 0.005, '#f4f0e4', x + 0.042, 0.88, -0.17, SHINY); steam(g, x, 0.94, -0.17, 3, 0.2, 0.08); }
        card(g, x + 0.14, 0.89, -0.13, 0.09, 0.06);
      }
      // inside
      const ys = [1.25, 1.62];
      for (const y of ys) { box(g, 2.0, 0.025, 0.2, wood, -0.1, y, -1.08); along(2.1, 0.14, (x) => { if (R() < 0.5) C(g, 0.035, 0.028, 0.065, pick(['#f4f0e4', '#2a4a6a', '#8a2a22']), x, y + 0.045, -1.07, SHINY); else jar(g, x, y + 0.012, -1.07, '#3a1c10', 0.045, 0.13); }); }
      box(g, 1.8, 0.95, 0.26, darkWood, -0.3, 0.475, -0.82);
      for (const x of [-0.85, -0.35]) { S(g, 0.065, '#8a5030', x, 1.02, -0.82, SHINY, 10); C(g, 0.02, 0.05, 0.14, '#b8d0d8', x, 1.14, -0.82, SHINY); steam(g, x, 1.24, -0.82, 2, 0.2, 0.08); }
      bulb(g, -0.8, 1.72, -0.55); bulb(g, -0.1, 1.72, -0.55);
      // door
      box(g, 0.7, 2.12, 0.05, darkWood, 0.83, 1.06, -0.24);
      box(g, 0.44, 0.9, 0.01, mat(0xffd090, { emissive: 0xe89838, emissiveIntensity: 0.8 }), 0.83, 1.42, -0.21);
      for (const x of [-0.11, 0.11]) B(g, 0.015, 0.9, 0.012, '#3a2014', 0.83 + x * 0.33 * 2, 1.42, -0.2);
      S(g, 0.025, '#e0b050', 0.58, 1.0, -0.19, SHINY);
      poster(g, 3, 0.83, 0.62, -0.21, 0.3);
      pot(g, 0.42, 0, 0.0, 0.11); pot(g, -W / 2 + 0.17, 0, 0.0, 0.1); pot(g, W / 2 - 0.14, 0, 0.0, 0.07);
      chalkboard(g, -0.55, 0.05, 6);
    },
    bakery(g, W) {
      shelves(g, W, [0.95, 1.36, 1.76], 0.28);
      const crust = ['#c8842c', '#b06a20', '#d89c48', '#e0ae60'];
      const loaf = (x, y, z) => {
        const k = Math.floor(R() * 3);
        if (k === 0) { const s = S(g, 0.06, pick(crust), x, y + 0.04, z, SHINY, 8); s.scale.set(1.35, 0.7, 1); }
        else if (k === 1) { B(g, 0.14, 0.09, 0.1, pick(crust), x, y + 0.045, z); for (const s of [-0.035, 0.035]) { const t = S(g, 0.04, '#d89c48', x + s, y + 0.09, z, SHINY, 7); t.scale.y = 0.6; } }
        else { O(g, 0.035, 0.022, pick(crust), x, y + 0.025, z, SHINY).rotation.x = Math.PI / 2; }
      };
      for (const y of [0.965, 1.375]) along(W, 0.17, (x) => { loaf(x, y, -1.03); card(g, x, y - 0.035, -0.895, 0.09, 0.05); });
      along(W, 0.34, (x) => { C(g, 0.13, 0.1, 0.12, '#b08850', x, 1.84, -1.05); for (let k = 0; k < 5; k++) { const b = C(g, 0.022, 0.022, 0.36, pick(crust), x + between(-0.07, 0.07), 1.98, -1.05 + between(-0.04, 0.04)); b.rotation.z = between(-0.25, 0.25); } });
      box(g, 2.1, 0.55, 0.42, wood, 0, 0.275, -0.24);
      for (const [y, z] of [[0.56, -0.13], [0.73, -0.31]]) {
        B(g, 2.04, 0.012, 0.18, '#e8d8b0', 0, y, z);
        for (let i = 0; i < 13; i++) { const x = -0.93 + i * 0.155; loaf(x, y, z); card(g, x, y + 0.025, z + 0.095, 0.085, 0.045); }
      }
      caseGlass(g, 0, 0.55, 2.1, 0.36, -0.22, 0.42);
      C(g, 0.12, 0.1, 0.34, '#b08850', W / 2 - 0.16, 0.17, 0.02);
      for (let k = 0; k < 6; k++) { const b = C(g, 0.028, 0.028, 0.5, pick(crust), W / 2 - 0.16 + between(-0.06, 0.06), 0.46, 0.02 + between(-0.04, 0.04)); b.rotation.z = between(-0.18, 0.18); }
      chalkboard(g, -W / 2 + 0.2, 0.06, 9);
      poster(g, 11, 0.8, 2.08, -1.152, 0.24);
    },
  };

  /* ---------------- what spills out onto the pavement (local z up to 0.75) ---------------- */
  function bench(p, x, z, cloth = '#b0302a', w = 0.8) {
    B(p, w, 0.04, 0.26, cloth, x, 0.4, z);
    for (const s of [-1, 1]) B(p, 0.04, 0.39, 0.22, '#3a1c14', x + s * (w / 2 - 0.06), 0.195, z);
  }
  function stack(p, x, z, fill) { // two produce boxes, the upper one full
    B(p, 0.4, 0.24, 0.3, '#a87444', x, 0.12, z);
    for (const y of [0.07, 0.17]) B(p, 0.41, 0.012, 0.31, '#6a4428', x, y, z);
    crate(p, x, 0.27, z, 0.4, 0.28, fill, 0.042, 0.2);
  }
  function board(p, x, z, i) { // tall free-standing sign with a weighted foot, printed both sides
    B(p, 0.3, 0.05, 0.2, '#2a2420', x, 0.025, z);
    B(p, 0.025, 0.2, 0.025, '#5a5450', x, 0.14, z);
    B(p, 0.24, 0.66, 0.035, '#2a1a10', x, 0.56, z);
    vert(p, i, 0.2, 0.62, x, 0.56, z + 0.019);
    vert(p, i, 0.2, 0.62, x, 0.56, z - 0.019).rotation.y = Math.PI;
  }
  // Low things at the two ends only, so the counter and goods read. The few tall signs stand on a dividing
  // post: e + 0.3 is the line between two shops.
  const SPILL = {
    ramen(p, e) { board(p, e + 0.3, 0.22, 0); for (let k = 0; k < 2; k++) { C(p, 0.13, 0.13, 0.18, '#8a5c34', -e, 0.09 + k * 0.19, 0.34, M, 10); O(p, 0.132, 0.008, '#3a2a1c', -e, 0.09 + k * 0.19, 0.34).rotation.x = Math.PI / 2; } },
    florist(p, e) { for (const s of [-1, 1]) for (let k = 0; k < 2; k++) bouquet(p, s * (e + 0.04 - k * 0.19), 0, 0.32 + k * 0.08, FLOWERS[(k * 3 + s + 2) % 8], 0.7); },
    books(p, e) { const x = -e + 0.14; bench(p, x, 0.34, '#5a3820', 0.46); books(p, x - 0.2, x + 0.2, 0.42, 0.34, 0.18); card(p, x, 0.36, 0.48, 0.16, 0.1); for (let k = 0; k < 5; k++) B(p, 0.22, 0.05, 0.16, pick(BOOK), e + between(-0.03, 0.03), 0.025 + k * 0.052, 0.34); },
    veg(p, e) { stack(p, -e + 0.17, 0.32, ['#e8382a', '#f05038']); stack(p, e - 0.17, 0.32, ['#5aa838', '#6cb844']); },
    records(p, e) { B(p, 0.4, 0.3, 0.36, '#8a5c34', -e, 0.15, 0.36); for (let k = 0; k < 11; k++) B(p, 0.34, 0.32, 0.008, pick([...POP, ...BOOK]), -e, 0.3, 0.22 + k * 0.028).rotation.x = -0.18; card(p, -e, 0.2, 0.545, 0.18, 0.11); },
    camera(p, e) { pot(p, e, 0, 0.34, 0.09); },
    pottery(p, e) { C(p, 0.11, 0.14, 0.34, '#5a3a2a', -e, 0.17, 0.36, SHINY, 12); pot(p, e, 0, 0.36, 0.08); },
    wagashi(p, e) { pot(p, e, 0, 0.34, 0.09); },
    yakitori(p, e) { stool(p, -e + 0.2, 0.36, '#8a2a1c'); board(p, -e - 0.3, 0.22, 8); },
    tea(p, e) { bench(p, e - 0.1, 0.34, '#b0302a', 0.46); for (const x of [-0.08, 0.08]) C(p, 0.03, 0.026, 0.06, '#5a7a68', e - 0.1 + x, 0.45, 0.34, SHINY); },
    capsule(p, e) { for (const s of [-1, 1]) { const x = s * (e - 0.14); B(p, 0.28, 0.36, 0.26, POP[(s + 3) % 8], x, 0.18, 0.3, SHINY); B(p, 0.23, 0.19, 0.008, '#f8f4ec', x, 0.25, 0.434); for (let j = 0; j < 8; j++) S(p, 0.026, pick(POP), x - 0.072 + (j % 4) * 0.048, 0.2 + Math.floor(j / 4) * 0.05, 0.442, SHINY); card(p, x + 0.055, 0.09, 0.437, 0.09, 0.05); C(p, 0.032, 0.032, 0.03, '#d8dce0', x - 0.055, 0.09, 0.44, SHINY).rotation.x = Math.PI / 2; } },
    umbrella(p, e) { pot(p, e, 0, 0.34, 0.09); },
    kissa(p, e) { board(p, -e - 0.17, 0.24, 12); const x = -e + 0.2; C(p, 0.17, 0.17, 0.025, '#5a2c18', x, 0.62, 0.38, SHINY, 14); C(p, 0.022, 0.022, 0.6, '#2a2420', x, 0.31, 0.38); C(p, 0.12, 0.14, 0.025, '#2a2420', x, 0.013, 0.38); C(p, 0.035, 0.026, 0.05, '#f4f0e4', x - 0.05, 0.66, 0.38, SHINY); },
    bakery(p, e) { bench(p, -e + 0.08, 0.34, '#e8d8b0', 0.4); for (let k = 0; k < 2; k++) { const x = -e + k * 0.18; C(p, 0.085, 0.066, 0.07, '#b08850', x, 0.455, 0.34); for (let j = 0; j < 3; j++) S(p, 0.038, pick(['#c8842c', '#b06a20', '#e0ae60']), x - 0.035 + j * 0.035, 0.5, 0.34 + between(-0.02, 0.02), SHINY); } },
  };

  /* ---------------- the shell every shop shares ---------------- */
  function noren(p, i, W, top, z) {
    const w = W - 0.2, strips = 6, h = 0.28;
    const cx = i % 2, cy = Math.floor(i / 2);
    const pos = [], uv = [], idx = [], depth = [];
    let base = 0;
    for (let s = 0; s < strips; s++) {
      const a = s / strips + 0.004, b = (s + 1) / strips - 0.004;
      const hem = h * (s % 2 ? 0.98 : 1);
      for (let row = 0; row <= 4; row++) {
        const d = row / 4;
        for (const f of [a, b]) {
          pos.push((f - 0.5) * w, -d * hem, 0);
          uv.push((cx + f) * 0.5, 1 - (cy * 146 + d * 146) / 1024);
          depth.push(d);
        }
      }
      for (let row = 0; row < 4; row++) { const k = base + row * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
      base += 10;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = mesh(p, g, norenMat, 0, top, z);
    m.userData.dynamic = true;
    m.castShadow = false;
    norens.push({ m, depth, phase: R() * 7 });
    B(p, w + 0.08, 0.022, 0.022, '#3a2414', 0, top + 0.01, z);
  }

  const paperLit = mat(0xf6dcae, { emissive: 0xd89a58, emissiveIntensity: 0.5, roughness: 0.95 });
  /** Joinery on a stall's back wall, so no shop shows a bare board between its goods. All of it sits within 4 cm of the wall. */
  function backWall(g, W, i) {
    const w = W - 0.16, z = -1.186, style = i % 4;
    const wood = '#4e3422', trim = '#8a6844';
    for (let k = 0, n = Math.round(w / 0.13); k < n; k++) B(g, w / n - 0.018, 0.82, 0.016, k % 2 ? '#6e4c32' : '#62422c', (k - (n - 1) / 2) * (w / n), 0.45, z - 0.004);
    B(g, w, 0.05, 0.04, trim, 0, 0.885, z + 0.006);
    B(g, w, 0.07, 0.035, wood, 0, 2.06, z + 0.004);
    for (const s of [-1, 0, 1]) B(g, 0.05, 1.14, 0.025, wood, s * (w / 2 - 0.025), 1.47, z);
    // a lit lattice window on one side or both, the other side shelved or curtained off
    const half = w / 2 - 0.06, bay = half / 2 + 0.02;
    const lattice = (cx) => {
      const lw = half - 0.16, lh = 0.74, y = 1.48;
      plane(g, lw, lh, paperLit, cx, y, -1.192);
      for (let k = 0; k <= 6; k++) B(g, 0.016, lh, 0.018, wood, cx - lw / 2 + (k * lw) / 6, y, z);
      for (let k = 0; k <= 3; k++) B(g, lw, 0.016, 0.022, wood, cx, y - lh / 2 + (k * lh) / 3, z);
      B(g, lw + 0.08, 0.04, 0.045, trim, cx, y - lh / 2 - 0.025, z + 0.008);
    };
    const shelves = (cx) => {
      const sw = half - 0.14, goods = ['#c8503a', '#e8d8b0', '#4a7a62', '#d0a040', '#5a6a8a'];
      for (let row = 0; row < 3; row++) {
        const y = 1.1 + row * 0.31;
        B(g, sw, 0.022, 0.042, trim, cx, y, z + 0.008);
        for (let k = 0; k < 6; k++) {
          const h = 0.09 + ((i + row * 3 + k * 5) % 4) * 0.028;
          B(g, sw / 6 - 0.035, h, 0.028, goods[(i + row + k * 2) % goods.length], cx - sw / 2 + ((k + 0.5) * sw) / 6, y + 0.011 + h / 2, z + 0.008);
        }
      }
    };
    const curtain = (cx) => {
      const dw = half - 0.2;
      B(g, dw, 1.08, 0.008, '#1e140e', cx, 1.46, z - 0.008);
      for (let k = 0; k < 3; k++) B(g, dw / 3 - 0.014, 0.5, 0.012, ['#2e4a6a', '#7a2e24', '#2f5a48', '#8a6a30'][i % 4], cx + (k - 1) * (dw / 3), 1.73, z + 0.006);
      B(g, dw + 0.06, 0.03, 0.03, wood, cx, 2.0, z + 0.008);
    };
    const tags = (cx) => {
      for (let k = 0; k < 5; k++) {
        const x = cx + (k - 2) * (half / 5.6);
        B(g, half / 8, 0.42, 0.012, '#e8d4a4', x, 1.74, z);
        for (let j = 0; j < 4; j++) B(g, half / 18, 0.042, 0.006, '#3a2a20', x, 1.88 - j * 0.085, z + 0.008);
      }
      B(g, half - 0.1, 0.026, 0.042, trim, cx, 1.22, z + 0.008);
      for (let k = 0; k < 4; k++) B(g, 0.1, 0.12, 0.03, '#b8b0a0', cx + (k - 1.5) * 0.19, 1.29, z + 0.008);
    };
    const sides = [[lattice, shelves], [shelves, curtain], [tags, lattice], [curtain, tags]][style];
    sides[0](-bay); sides[1](bay);
  }

  /** Planking, rails and a few prints on the inner face of each side wall, 2 cm deep at most. */
  function sideWalls(g, W, i) {
    for (const s of [-1, 1]) {
      const face = s * (W / 2 - 0.061), at = (d) => face - s * d, turn = -s * Math.PI / 2;
      for (let k = 0; k < 8; k++) B(g, 0.014, 0.82, 0.12, k % 2 ? '#8a6444' : '#7a563a', at(0.007), 0.45, -1.105 + k * 0.137);
      B(g, 0.02, 0.045, 1.1, '#a8845a', at(0.01), 0.885, -0.62);
      B(g, 0.02, 0.05, 1.1, '#6a4a30', at(0.01), 2.06, -0.62);
      poster(g, i * 2 + s + 3, at(0.004), 1.5, -0.36, 0.3).rotation.y = turn;
      for (let k = 0; k < 3; k++) menu(g, i + k * 2 + s + 2, at(0.004), 1.56, -0.68 - k * 0.12, 0.46).rotation.y = turn;
    }
  }

  function shell(x, W, i) {
    const g = group(root, x, 0, FRONT);
    const side = ['#7a5436', '#5a3c28', '#8a6a48', '#4a3a30'][i % 4];
    for (const s of [-1, 1]) {
      B(g, 0.06, 2.34, 1.2, side, s * (W / 2 - 0.031), 1.17, -0.6);
      box(g, 0.085, 2.34, 0.085, darkWood, s * (W / 2 - 0.043), 1.17, -0.02);
    }
    plane(g, W - 0.08, 2.34, plaster, 0, 1.17, -1.2);
    backWall(g, W, i);
    sideWalls(g, W, i);
    const ceil = plane(g, W - 0.08, 1.2, darkWood, 0, 2.32, -0.6); ceil.rotation.x = Math.PI / 2;
    B(g, W - 0.04, 0.05, 1.28, '#5a5048', 0, 0.015, -0.6);
    // light fittings and the warm patches they throw
    for (const [lw, z] of [[1.2, -0.32], [0.8, -0.95]]) {
      B(g, lw + 0.06, 0.03, 0.08, '#d8d0c0', 0, 2.29, z);
      mesh(g, geo(`tube${lw}`, () => new T.BoxGeometry(lw, 0.025, 0.045), '#ffffff'), lampMat, 0, 2.265, z);
    }
    const floor = lightPool(g, W * 1.15, 1.5, 0xffaa55, 0.3); floor.material = forShop(late(floor.material, 0, 1.4)); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0.045, 0.05);
    const wall = lightPool(g, W * 1.1, 1.7, 0xffb468, 0.2); wall.position.set(0, 1.75, -1.185);
    // signboard, its hood and lamps
    const sy = 2.56;
    B(g, W - 0.02, 0.52, 0.07, '#2a1a10', 0, sy, -0.04);
    cell(g, 1.72, 0.49, signMat, 2, 1024 / 146, i, 0, sy, -0.001); // one 512 x 146 slot of the atlas
    for (const s of [-1, 1]) poster(g, i * 3 + s + 1, s * (W / 2 - 0.2), sy, -0.001, 0.29);
    const hood = B(g, W, 0.025, 0.2, ['#3a5048', '#6a2a20', '#3a3a48', '#7a5a2c'][i % 4], 0, 2.845, 0.01); hood.rotation.x = 0.22;
    for (const s of [-0.6, 0.6]) {
      B(g, 0.012, 0.012, 0.12, '#1c1a18', s, 2.81, 0.04);
      C(g, 0.018, 0.045, 0.045, '#1c1a18', s, 2.8, 0.1, SHINY);
      mesh(g, geo('spot', () => new T.BoxGeometry(0.04, 0.008, 0.04), '#ffffff'), forShop(bulbMat), s, 2.776, 0.1);
    }
    noren(g, i, W, 2.27, -0.09);
    // lanterns at the ends, sometimes a row
    const style = i % 4;
    if (i === 8 || i === 0) for (let k = 0; k < 5; k++) lantern(g, i === 8 ? 3 : 0, -0.88 + k * 0.44, 2.31, 0.04, 0.78);
    else for (const s of [-1, 1]) lantern(g, style, s * (W / 2 - 0.17), 2.3, 0.035, s > 0 || i % 3 ? 1 : 0.85);
    // blade sign on a bracket, readable when looking down the lane
    const s = i < 7 ? 1 : -1;
    const bx = s * (W / 2 - 0.04);
    B(g, 0.05, 0.64, 0.135, '#2a1a10', bx, 1.53, 0.075);
    for (const f of [-1, 1]) { const v = vert(g, i, 0.12, 0.6, bx + f * 0.027, 1.53, 0.075); v.rotation.y = f * Math.PI / 2; }
    B(g, 0.02, 0.02, 0.08, '#1c1a18', bx, 1.87, 0.02);
    // a poster and price cards on the posts
    poster(g, i * 5 + 2, -s * (W / 2 - 0.045), 1.3, 0.028, 0.075);
    card(g, -s * (W / 2 - 0.045), 1.1, 0.028, 0.08, 0.06);
    return g;
  }

  const n = 7;
  const W = (LAYOUT.x1 - LAYOUT.stallStartX) / n;
  for (let k = 0; k < n; k++) {
    for (const side of [1, -1]) {
      const i = side > 0 ? k : n + k;
      const x = side * (LAYOUT.stallStartX + W * (k + 0.5));
      openShop = SHOPS[i][6] === 'ramen';
      const g = shell(x, W, i);
      FILL[SHOPS[i][6]](g, W, i);
      SPILL[SHOPS[i][6]](g, W / 2 - 0.3);
      openShop = false;
    }
  }

  /* ---------------- upstairs ---------------- */
  const WALLS = ['#b89a78', '#8a7a72', '#c8b496', '#7a6458', '#9a9a8a', '#a87a60'];
  function upstairs(x, w, i) {
    const g = group(root, x, 0, FRONT - 0.1);
    B(g, w - 0.02, 1.92, 0.08, WALLS[i % WALLS.length], 0, 3.78, -0.08, OUT);
    B(g, w, 0.07, 0.16, '#4a3a30', 0, 2.86, -0.02, OUT);
    B(g, w, 0.1, 0.2, '#3a302a', 0, 4.76, -0.02, OUT);
    const cols = w > 2 ? 3 : 2;
    for (const [y, hh] of [[3.32, 0.56], [4.2, 0.56]]) for (let c = 0; c < cols; c++) {
      const wx = (c - (cols - 1) / 2) * (w / cols), on = R() < 0.55;
      const kind = Math.floor(R() * 4);
      cell(g, w / cols - 0.2, hh, on ? winLit : winDim, 4, 2, (on ? 0 : 4) + kind, wx, y, -0.035);
      B(g, w / cols - 0.14, 0.035, 0.08, '#d8ccb8', wx, y - hh / 2 - 0.018, -0.02, OUT);
      if (R() < 0.22) for (let k = 0; k < 4; k++) pot(g, wx - 0.18 + k * 0.12, y - hh / 2, 0.0, 0.035);
    }
    const acx = between(-w / 3, w / 3), acy = R() < 0.5 ? 2.98 : 3.73;
    B(g, 0.46, 0.27, 0.19, '#c8c4b8', acx, acy, 0.04, OUT);
    O(g, 0.095, 0.009, '#6a6862', acx - 0.08, acy, 0.14, OUT);
    O(g, 0.05, 0.008, '#6a6862', acx - 0.08, acy, 0.14, OUT);
    for (let k = 0; k < 4; k++) B(g, 0.11, 0.008, 0.006, '#8a887e', acx + 0.14, acy - 0.07 + k * 0.045, 0.137, OUT);
    const px = (i % 2 ? 1 : -1) * (w / 2 - 0.09);
    C(g, 0.028, 0.028, 1.95, '#6a6a68', px, 3.8, 0.0, OUT, 8);
    B(g, 0.08, 0.05, 0.08, '#4a4a48', px, 3.6, 0.0, OUT);
    if (i % 2 === 0) {
      const sx = -px * 0.92;
      B(g, 0.07, 1.1, 0.3, '#2a2018', sx, 3.72, 0.14, OUT);
      for (const f of [-1, 1]) vert(g, i + 3, 0.27, 1.04, sx + f * 0.037, 3.72, 0.14).rotation.y = f * Math.PI / 2;
    }
    if (i % 3 === 1) {
      const a = B(g, w * 0.7, 0.025, 0.3, pick(['#8a3a2c', '#2f5a50', '#c8a050']), 0, 3.66, 0.08, OUT); a.rotation.x = 0.4;
    }
  }
  for (let k = 0; k < n; k++) for (const side of [1, -1]) upstairs(side * (LAYOUT.stallStartX + W * (k + 0.5)), W, side > 0 ? k : n + k);

  /* ---------------- the wall behind the machines ---------------- */
  const E = LAYOUT.stallStartX;
  const back = group(root, 0, 0, FRONT - 0.04); // wall face at z = -0.66
  const uvBox = (w, h, rx, ry) => {
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * rx, uv.getY(k) * ry);
    return g;
  };
  for (const t of [tileTex, oldPlasterTex]) t.wrapS = t.wrapT = T.RepeatWrapping;
  mesh(back, uvBox(E * 2, 1.0, 8, 1.7), tile, 0, 0.5, 0.001);
  mesh(back, uvBox(E * 2, 1.86, 4, 1.5), oldPlaster, 0, 1.93, 0);
  B(back, E * 2, 0.045, 0.05, '#4a3626', 0, 1.02, 0.015);
  B(back, E * 2, 0.07, 0.1, '#3a2a1e', 0, 2.86, 0.03);
  const peel = weather(peelMaterial(), 'plaster');
  for (const [x, y, w, h, turn] of [[-1.95, 1.3, 0.5, 0.34, 0.1], [2.02, 1.82, 0.34, 0.4, 1.7], [-1.3, 2.2, 0.3, 0.2, 3.3]]) {
    const o = plane(back, w, h, peel, x, y, 0.003);
    o.rotation.z = turn; o.castShadow = false;
  }
  // posters: some hidden behind the machines, many around their edges and above
  for (let i = 0; i < 12; i++) {
    const s = i % 2 ? 1 : -1, k = i >> 1;
    const o = poster(back, i, s * [0.96, 2.2, 0.97, 2.19, 1.75, 1.35][k], [1.52, 1.55, 1.12, 1.1, 2.17, 2.19][k], 0.008 + k * 0.0005, k < 4 ? 0.22 : 0.3);
    o.rotation.z = between(-0.04, 0.04);
  }
  for (const [s, y] of [[-1, 0.55], [1, 0.62]]) { // meter boxes with dials
    for (let k = 0; k < 2; k++) {
      const x = s * (0.98 + k * 1.17);
      B(back, 0.2, 0.3, 0.09, '#b8b4a4', x, y + k * 0.08, 0.05);
      const d = C(back, 0.06, 0.06, 0.02, '#e8ecec', x, y + 0.05 + k * 0.08, 0.1, SHINY, 16); d.rotation.x = Math.PI / 2;
      O(back, 0.062, 0.008, '#4a4a48', x, y + 0.05 + k * 0.08, 0.108, SHINY);
      B(back, 0.004, 0.045, 0.004, '#b0302a', x, y + 0.06 + k * 0.08, 0.114);
      card(back, x, y - 0.08 + k * 0.08, 0.097, 0.11, 0.06);
      C(back, 0.018, 0.018, 2.0, '#6a6a66', x + 0.05, y + 1.15, 0.03, SHINY, 8);
    }
  }
  for (const [y, c] of [[2.42, '#6a6a66'], [2.32, '#8a5a3a'], [2.74, '#4a4a48']]) {
    const p = C(back, 0.022, 0.022, E * 2 - 0.1, c, 0, y, 0.035, SHINY, 8); p.rotation.z = Math.PI / 2;
    for (let x = -2.1; x <= 2.2; x += 0.7) B(back, 0.035, 0.07, 0.05, '#3a3a38', x, y, 0.025);
  }
  // the lane's name board above the Gakon machine
  const laneTex = tex(512, 128, (g) => {
    g.fillStyle = '#1f3a34'; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#e8d8a8'; g.lineWidth = 4; g.strokeRect(9, 9, 494, 110);
    g.fillStyle = '#f4e6bc'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, 'こもれび横丁', 256, 54, 440, 60, JP, 800);
    fit(g, '一番通り ・ 駅まで二分', 256, 101, 380, 22, JP, 500);
  });
  B(back, 1.4, 0.38, 0.05, '#3a2416', 0, 2.58, 0.075);
  plane(back, 1.32, 0.33, lit(laneTex, 0.6), 0, 2.58, 0.102);
  for (const s of [-1, 1]) {
    // wall lamps, hanging planters and a notice board either side
    B(back, 0.04, 0.04, 0.16, '#2a2420', s * 1.6, 2.64, 0.08);
    C(back, 0.035, 0.1, 0.08, '#3a5048', s * 1.6, 2.62, 0.17, SHINY);
    mesh(back, geo('bulb', () => new T.SphereGeometry(0.035, 8, 6), '#ffffff'), wallBulbMat, s * 1.6, 2.57, 0.17);
    const spill = lightPool(back, 1.3, 1.3, 0xffa858, 0.28); spill.position.set(s * 1.6, 2.25, 0.02);
    B(back, 0.42, 0.025, 0.16, '#7a5030', s * 2.08, 2.0, 0.08);
    for (let k = 0; k < 3; k++) pot(back, s * (1.95 + k * 0.13), 2.012, 0.08, 0.045);
    lantern(back, s < 0 ? 0 : 1, s * 0.98, 2.74, 0.14, 1, wallLanternMat);
  }
  B(back, 0.3, 0.4, 0.02, '#7a5030', -2.2, 1.95, 0.012);
  for (let k = 0; k < 6; k++) card(back, -2.27 + (k % 2) * 0.13, 1.83 + Math.floor(k / 2) * 0.12, 0.025, 0.11, 0.1);
  // upstairs over the machines
  upstairs(0, E * 2, 2);

  /* ---------------- motion ---------------- */
  function update(seconds) {
    for (const l of lanterns) {
      l.g.rotation.z = Math.sin(seconds * 1.3 + l.phase) * l.amp;
      l.g.rotation.x = Math.sin(seconds * 0.9 + l.phase * 2) * l.amp * 0.6;
    }
    for (const c of norens) {
      const p = c.m.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const x = p.getX(k);
        p.setZ(k, c.depth[k] ** 1.5 * (Math.sin(seconds * 1.7 + x * 2.6 + c.phase) * 0.022 + Math.sin(seconds * 0.7 + x * 1.1) * 0.012));
      }
      p.needsUpdate = true;
    }
    for (const f of puffs) {
      const t = (f.t + seconds * 0.22) % 1;
      f.s.position.set(f.x + Math.sin(f.sway + t * 4) * 0.05 * t, f.y + t * f.rise, f.z);
      f.s.scale.setScalar(Math.max(0.001, f.size * (0.35 + t) * Math.min(1, (1 - t) * 2.2) * Math.min(1, t * 6)));
    }
    coal.color.copy(coalBase).multiplyScalar(0.85 + Math.sin(seconds * 7) * 0.09 + Math.sin(seconds * 17.3) * 0.06);
  }
  update(0);
  return { update, lanterns: lanterns.map((l) => l.g) };
}
