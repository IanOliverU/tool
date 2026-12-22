// The station end of the lane (+X): the entrance of 夕凪坂駅, its ticket machines, gates and staff window,
// and the concourse with stairs to the platforms behind them. Built with real depth, x = X1 + d.
//
// The lit surfaces here are Phong, not Standard, on purpose: the season and rain shader patches only touch
// Standard materials, and this is indoors (or under its own roof), so no snow or puddles belong on it.
import { T, LAYOUT, JP, MONO, random, tex, fit, glow, lightPool, mesh, group } from './kit.js';

const { x1: X, stallZ: SZ, railZ: RZ } = LAYOUT;
const PI = Math.PI;
const Z0 = SZ - 0.03, Z1 = RZ + 0.05;   // inner faces of the side walls
const ZM = (Z0 + Z1) / 2, W = Z1 - Z0;
const DEEP = 3.7;                        // the back of the concourse, open onto the platform
const CEIL = 2.66;

/* ---------- one texture of colour swatches, so every plain piece shares a material ---------- */
const COLOURS = {
  cream: '#d8ccae', creamDark: '#a8987a', green: '#2a6b55', greenDark: '#1c4638', steel: '#aab2b6', steelDark: '#5d666c',
  dark: '#24292d', black: '#0e1012', white: '#eeeae0', yellow: '#e4b129', orange: '#e8642a', red: '#b83a2c',
  stone: '#8b857a', blue: '#24476b', wood: '#7a573a', ceiling: '#cfc6b0',
};
const NAMES = Object.keys(COLOURS);

function makeKit() {
  const swatches = tex(256, 256, (g) => {
    NAMES.forEach((n, i) => { g.fillStyle = COLOURS[n]; g.fillRect((i % 4) * 64, Math.floor(i / 4) * 64, 64, 64); });
  });
  const lit = (map, k, extra = {}) => new T.MeshPhongMaterial({
    map, emissiveMap: map, emissive: new T.Color(k, k * 0.92, k * 0.8), shininess: 8, specular: 0x111111, ...extra,
  });
  const outer = lit(swatches, 0.1);
  const inner = lit(swatches, 0.34);
  const metal = lit(swatches, 0.12, { shininess: 70, specular: 0x9a9a9a });
  const lamp = glow('#ffffff', 1.75, { map: swatches });

  const cache = new Map();
  /** A geometry whose every uv points at one swatch. */
  const tinted = (key, colour, make) => {
    const id = `${key}|${colour}`;
    let g = cache.get(id);
    if (!g) {
      g = make();
      const i = NAMES.indexOf(colour), u = ((i % 4) + 0.5) / 4, v = 1 - (Math.floor(i / 4) + 0.5) / 4;
      const uv = g.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, u, v);
      cache.set(id, g);
    }
    return g;
  };
  return { outer, inner, metal, lamp, tinted };
}

/* ---------- everything printed or lit from within, on one atlas ---------- */
const AW = 2048, AH = 1024;
const CELL = {
  name: [0, 0, 1024, 176], fare: [1024, 0, 768, 392], machine: [0, 176, 256, 384], screen: [256, 176, 256, 188],
  gates: [512, 176, 512, 80], board: [512, 256, 512, 192], go: [256, 376, 64, 64], stop: [320, 376, 64, 64], ic: [384, 376, 96, 96],
  transfer: [0, 576, 768, 176], booth: [768, 576, 352, 448], staff: [1024, 400, 448, 72],
  poster0: [1136, 576, 224, 320], poster1: [1376, 576, 224, 320], poster2: [1616, 576, 224, 320],
  lockers: [1856, 576, 192, 384], exit: [1800, 0, 240, 96],
};

function atlasTexture() {
  return tex(AW, AH, (g) => {
    const at = (name, draw) => {
      const [x, y, w, h] = CELL[name];
      g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
      g.textAlign = 'center'; g.textBaseline = 'middle';
      draw(w, h); g.restore();
    };
    const fill = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const text = (c, t, x, y, max, size, font = JP, weight = 800) => { g.fillStyle = c; fit(g, t, x, y, max, size, font, weight); };
    const dot = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill(); };

    at('name', (w, h) => {
      fill('#f7f4ea', 0, 0, w, h); fill('#2a7a5e', 0, h - 26, w, 26);
      text('#15191c', '夕凪坂駅', 390, 80, 560, 124);
      text('#15191c', 'YUNAGIZAKA', 838, 54, 300, 48, MONO);
      fill('#c4512c', 690, 84, 296, 5);
      text('#2a2f33', '朝霧電鉄', 838, 120, 290, 48);
    });

    at('fare', (w, h) => {
      fill('#fbf8ee', 0, 0, w, h); fill('#1f4d7a', 0, 0, w, 74);
      text('#fff', 'きっぷ運賃表　Fare Map', w / 2, 40, w - 40, 46);
      g.lineWidth = 18; g.lineCap = 'round';
      g.strokeStyle = '#c4512c'; g.beginPath(); g.moveTo(288, 228); g.quadraticCurveTo(340, 120, 520, 120); g.lineTo(720, 120); g.stroke();
      g.strokeStyle = '#2f8f6a'; g.beginPath(); g.moveTo(44, 228); g.lineTo(724, 228); g.stroke();
      const stops = ['灯台前', '白波港', '夕凪坂', '琴ノ浜', '朝霧台', '星見ヶ丘'];
      stops.forEach((s, i) => {
        const x = 62 + i * 128, here = i === 2;
        dot('#15191c', x, 228, here ? 24 : 18); dot(here ? '#e03520' : '#fff', x, 228, here ? 17 : 12);
        text(here ? '#c4301f' : '#15191c', s, x, 280, 120, 32);
        text('#15191c', here ? '当駅' : `¥${150 + Math.abs(i - 2) * 60}`, x, 332, 120, 34, here ? JP : MONO);
      });
      for (const [x, s, p] of [[455, '鈴掛', '¥210'], [600, '月見橋', '¥270'], [712, '海原', '¥330']]) {
        dot('#15191c', x, 120, 14); dot('#fff', x, 120, 8);
        text('#15191c', s, x, 93, 100, 24); text('#15191c', p, x, 152, 100, 24, MONO);
      }
      text('#55504a', '小児は半額です　ICカードもご利用いただけます', w / 2, 372, w - 60, 20, JP, 500);
    });

    at('machine', (w, h) => {
      const grad = g.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#b9c0c2'); grad.addColorStop(0.5, '#e3e6e4'); grad.addColorStop(1, '#a9b0b3');
      fill(grad, 0, 0, w, h);
      fill('#2a7a5e', 0, 0, w, 56); text('#fff', 'きっぷ / IC', w / 2, 30, w - 30, 34);
      fill('#14181b', 26, 72, w - 52, 156);
      fill('#2c3236', 20, 248, w - 40, 62);
      for (let k = 0; k < 4; k++) { fill(['#e7b23a', '#e8642a', '#2f8f6a', '#2f6fb0'][k], 30 + k * 51, 258, 40, 24); text('#fff', ['150', '210', '270', '330'][k], 50 + k * 51, 297, 40, 16, MONO); }
      fill('#6b7377', 30, 328, 84, 14); fill('#0e1012', 36, 333, 72, 4);
      fill('#6b7377', 142, 322, 84, 28); fill('#0e1012', 150, 334, 68, 5);
      text('#22262a', '硬貨', 72, 366, 80, 18); text('#22262a', '紙幣', 184, 366, 80, 18);
    });

    at('screen', (w, h) => {
      fill('#0e3f52', 0, 0, w, h); fill('#e9f6f4', 0, 0, w, 40);
      text('#0e3f52', 'きっぷを買う', w / 2, 21, w - 20, 27);
      for (let k = 0; k < 6; k++) {
        const x = 12 + (k % 3) * 80, y = 52 + Math.floor(k / 3) * 62;
        fill(k === 5 ? '#e8a22a' : '#8fe3d6', x, y, 72, 52);
        text('#0b2a36', k === 5 ? 'IC' : `${150 + k * 60}円`, x + 36, y + 27, 66, 24, MONO);
      }
    });

    at('gates', (w, h) => {
      fill('#f2c230', 0, 0, w, h); fill('#17140f', 0, h - 8, w, 8);
      text('#17140f', '改札口　Ticket Gates', w / 2, h / 2 - 3, w - 30, 46);
    });

    at('board', (w, h) => {
      fill('#06080a', 0, 0, w, h); fill('#1c2b36', 0, 0, w, 44);
      text('#fff', '発車案内　Departures', w / 2, 24, w - 20, 28);
      [['17:42', '各停', '琴ノ浜', '1'], ['17:49', '急行', '朝霧台', '2'], ['17:55', '各停', '星見ヶ丘', '1']].forEach(([t, k, d, n], i) => {
        const y = 76 + i * 44;
        text('#ffb43c', t, 66, y, 112, 34, MONO);
        text(k === '急行' ? '#ff6a50' : '#7ee07a', k, 172, y, 80, 32);
        text('#ffd27a', d, 320, y, 190, 36);
        text('#8fd4ff', n, 474, y, 40, 34, MONO);
      });
    });

    at('go', () => {
      fill('#06140c', 0, 0, 64, 64); g.fillStyle = '#4dff9c';
      g.beginPath(); g.moveTo(32, 6); g.lineTo(58, 34); g.lineTo(42, 34); g.lineTo(42, 58); g.lineTo(22, 58); g.lineTo(22, 34); g.lineTo(6, 34); g.fill();
    });
    at('stop', () => {
      fill('#160606', 0, 0, 64, 64); dot('#ff4a38', 32, 32, 28); fill('#fff', 12, 26, 40, 12);
    });
    at('ic', (w) => {
      fill('#0d3d8c', 0, 0, w, w); dot('#4fc3ff', 48, 48, 42); dot('#0d3d8c', 48, 48, 32);
      text('#eaf8ff', 'IC', 48, 50, 56, 36, MONO);
    });

    at('staff', (w, h) => {
      fill('#1f4d7a', 0, 0, w, h); text('#fff', '駅係員 ・ 精算　Staff', w / 2, h / 2, w - 24, 38);
    });

    at('booth', (w, h) => {
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#ffe6b4'); grad.addColorStop(1, '#a5774a');
      fill(grad, 0, 0, w, h);
      fill('#6e4a30', 24, 74, 130, 10); fill('#6e4a30', 24, 150, 130, 10);
      ['#2a6b55', '#b83a2c', '#24476b', '#e4b129', '#eeeae0'].forEach((c, i) => { fill(c, 30 + i * 24, 34, 18, 40); fill(c, 34 + i * 23, 112, 17, 38); });
      dot('#fff', 280, 88, 40); g.strokeStyle = '#222'; g.lineWidth = 6; g.beginPath(); g.moveTo(280, 62); g.lineTo(280, 88); g.lineTo(300, 100); g.stroke();
      // the attendant
      dot('#e8bd96', 210, 226, 44); fill('#1e2b46', 164, 174, 92, 30); fill('#e4b129', 164, 200, 92, 8);
      g.fillStyle = '#1e2b46'; g.beginPath(); g.moveTo(120, 448); g.lineTo(138, 312); g.quadraticCurveTo(210, 256, 282, 312); g.lineTo(300, 448); g.fill();
      g.fillStyle = '#eeeae0'; g.beginPath(); g.moveTo(186, 278); g.lineTo(234, 278); g.lineTo(210, 324); g.fill();
      dot('#2a1c14', 196, 228, 5); dot('#2a1c14', 224, 228, 5);
      fill('#2c2a28', 20, 300, 96, 70); fill('#9fe0d0', 28, 308, 80, 50);
    });

    at('transfer', (w, h) => {
      fill('#1f4d7a', 0, 0, w, h);
      text('#fff', '朝霧電鉄線 のりかえ ↑', w / 2, 66, w - 40, 72);
      text('#cfe4f5', 'Upper line / stairs', w / 2, 136, w - 40, 40, MONO);
    });

    const poster = (bg, fg, a, b, c, art) => (w, h) => {
      fill(bg, 0, 0, w, h); art(w, h);
      text(fg, a, w / 2, 44, w - 20, 46); text(fg, b, w / 2, h - 62, w - 20, 30); text(fg, c, w / 2, h - 26, w - 20, 22, JP, 500);
    };
    at('poster0', poster('#f3e6c8', '#7a2a1c', '秋の小旅', '朝霧高原へ', '朝霧電鉄', (w) => {
      dot('#e8642a', w / 2, 140, 46);
      g.fillStyle = '#2f6150'; g.beginPath(); g.moveTo(0, 224); g.lineTo(70, 132); g.lineTo(130, 196); g.lineTo(174, 150); g.lineTo(w, 224); g.fill();
    }));
    at('poster1', poster('#1f3550', '#f4e9c8', '琴ノ浜 花火', '臨時列車 運行', '夕凪坂駅', (w) => {
      const r = random(12);
      for (const [x, y, c] of [[70, 120, '#ff8a6a'], [160, 170, '#ffd27a'], [96, 206, '#8fd4ff']]) for (let k = 0; k < 22; k++) { const a = (k / 22) * PI * 2, l = 24 + r() * 20; dot(c, x + Math.cos(a) * l, y + Math.sin(a) * l, 4); }
      fill('#2a5a7a', 0, 232, w, 8);
    }));
    at('poster2', poster('#f6f4ee', '#1c5a48', '駆け込み乗車', 'おやめください', 'ご協力お願いします', (w) => {
      dot('#f2c230', w / 2, 160, 66); dot('#17140f', w / 2 + 8, 122, 14);
      g.strokeStyle = '#17140f'; g.lineWidth = 14; g.lineCap = 'round';
      g.beginPath(); g.moveTo(120, 144); g.lineTo(108, 176); g.lineTo(136, 204); g.moveTo(108, 176); g.lineTo(80, 196); g.moveTo(84, 150); g.lineTo(116, 150); g.lineTo(148, 166); g.stroke();
    }));

    at('lockers', (w, h) => {
      fill('#8b9296', 0, 0, w, h);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) {
        fill('#d8d6cc', i * 64 + 4, j * 70 + 26, 56, 64);
        fill((i + j) % 3 ? '#2a7a5e' : '#b83a2c', i * 64 + 44, j * 70 + 46, 9, 20);
        text('#333', String(i * 5 + j + 1), i * 64 + 24, j * 70 + 44, 30, 18, MONO);
      }
      fill('#1f4d7a', 0, 0, w, 22); text('#fff', 'コインロッカー', w / 2, 12, w - 8, 18);
    });

    at('exit', (w, h) => {
      fill('#f2c230', 0, 0, w, h); text('#17140f', '出口 Exit', w / 2, h / 2, w - 20, 46);
    });
  });
}

function floorTexture() {
  return tex(512, 512, (g) => {
    const r = random(83);
    g.fillStyle = '#6f6a62'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
      const l = 168 + r() * 26;
      g.fillStyle = `rgb(${l + 6},${l},${l - 12})`; g.fillRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61);
    }
    for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? 'rgba(60,50,40,.25)' : 'rgba(255,250,235,.25)'; g.fillRect(r() * 512, r() * 512, 2, 2); }
  }, { repeat: [1, 1] });
}

function tileTexture() {
  return tex(256, 256, (g) => {
    const r = random(29);
    g.fillStyle = '#8d8270'; g.fillRect(0, 0, 256, 256);
    for (let j = 0; j < 8; j++) for (let i = -1; i < 4; i++) {
      const x = i * 64 + (j % 2) * 32, l = 212 + r() * 20;
      g.fillStyle = `rgb(${l + 6},${l - 2},${l - 24})`; g.fillRect(x + 1.5, j * 32 + 1.5, 61, 29);
      g.fillStyle = 'rgba(255,255,255,.3)'; g.fillRect(x + 1.5, j * 32 + 1.5, 61, 2);
    }
  }, { repeat: [1, 1] });
}

export function stationEnd(p, M) {
  const K = makeKit();
  const root = group(p);
  root.name = 'station-end';

  /* ---------- helpers: positions are given as depth d past the end of the lane, height y, and z ---------- */
  const box = (m, colour, dd, h, w, d, y, z) =>
    mesh(root, K.tinted(`b${dd},${h},${w}`, colour, () => new T.BoxGeometry(dd, h, w)), m, X + d, y, z);
  const rod = (m, colour, r, len, d, y, z, seg = 12) =>
    mesh(root, K.tinted(`c${r},${len},${seg}`, colour, () => new T.CylinderGeometry(r, r, len, seg)), m, X + d, y, z);
  /** A lit lamp strip or bead. */
  const lamp = (colour, dd, h, w, d, y, z) => box(K.lamp, colour, dd, h, w, d, y, z);

  const atlas = atlasTexture();
  const art = glow('#ffffff', 1.04, { map: atlas });
  /** A printed face looking back down the lane (turn = -PI/2), or any other way. */
  const print = (name, w, h, d, y, z, turn = -PI / 2, material = art) => {
    const [cx, cy, cw, ch] = CELL[name];
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + 1 + uv.getX(i) * (cw - 2)) / AW, 1 - (cy + 1 + (1 - uv.getY(i)) * (ch - 2)) / AH);
    const o = mesh(root, g, material, X + d, y, z);
    o.rotation.y = turn;
    return o;
  };

  const litMap = (map, k, extra = {}) => new T.MeshPhongMaterial({ map, emissiveMap: map, emissive: new T.Color(k, k * 0.92, k * 0.8), shininess: 30, specular: 0x222222, ...extra });
  const floorMat = litMap(floorTexture(), 0.26, { shininess: 55, specular: 0x555555 });
  const tileMat = litMap(tileTexture(), 0.3);
  /** A box faced with wall tiles of a steady size, whatever the box's. */
  const tiled = (dd, h, w, d, y, z) => {
    const g = new T.BoxGeometry(dd, h, w), uv = g.attributes.uv;
    const size = [[w, h], [w, h], [dd, w], [dd, w], [dd, h], [dd, h]];
    for (let f = 0; f < 6; f++) for (let k = f * 4; k < f * 4 + 4; k++) uv.setXY(k, uv.getX(k) * size[f][0] / 0.96, uv.getY(k) * size[f][1] / 0.96);
    return mesh(root, g, tileMat, X + d, y, z);
  };

  // soft dark patches where things meet the floor
  const soft = tex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grad.addColorStop(0, 'rgba(0,0,0,.75)'); grad.addColorStop(0.6, 'rgba(0,0,0,.45)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  });
  const shade = new T.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 });
  const blob = (dd, w, d, z) => {
    const o = mesh(root, new T.PlaneGeometry(dd, w), shade, X + d, 0.0045, z);
    o.rotation.x = -PI / 2;
  };

  /* ---------- floor, walls, ceiling ---------- */
  {
    const g = new T.PlaneGeometry(DEEP, W), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * DEEP / 1.6, uv.getY(i) * W / 1.6);
    const o = mesh(root, g, floorMat, X + DEEP / 2, 0.001, ZM);
    o.rotation.x = -PI / 2;
    o.castShadow = false;
  }
  box(K.outer, 'stone', DEEP, 0.3, W + 0.28, DEEP / 2, -0.152, ZM);
  for (const [z, s] of [[Z0 - 0.07, 1], [Z1 + 0.07, -1]]) {
    tiled(DEEP + 0.1, 3.1, 0.14, DEEP / 2, 1.55, z);
    box(K.inner, 'green', DEEP - 0.1, 0.09, 0.012, DEEP / 2, 1.02, z + s * 0.072);
    box(K.inner, 'greenDark', DEEP - 0.1, 0.16, 0.014, DEEP / 2, 0.08, z + s * 0.072);
  }
  // the back wall only closes the two sides: the way between them leads on to the platform
  const GAP0 = 0.6, GAP1 = 3.0;
  tiled(0.12, 3.1, GAP0 - Z0, DEEP + 0.06, 1.55, (Z0 + GAP0) / 2);
  tiled(0.12, 3.1, Z1 - GAP1, DEEP + 0.06, 1.55, (GAP1 + Z1) / 2);
  box(K.inner, 'green', 0.14, 0.62, GAP1 - GAP0, DEEP + 0.06, 2.79, (GAP0 + GAP1) / 2);
  box(K.metal, 'steel', 0.16, 0.035, GAP1 - GAP0, DEEP + 0.06, 2.46, (GAP0 + GAP1) / 2);
  box(K.inner, 'ceiling', DEEP - 0.12, 0.42, W, DEEP / 2 + 0.06, CEIL + 0.21, ZM);
  for (let d = 0.8; d < DEEP - 0.3; d += 1.05) {
    box(K.metal, 'steelDark', 0.2, 0.04, W - 0.5, d, CEIL - 0.015, ZM);
    lamp('white', 0.11, 0.03, W - 0.6, d, CEIL - 0.035, ZM);
  }

  /* ---------- the entrance: tiled piers, header with the station's name, a shallow eave ---------- */
  for (const [z, s] of [[Z0 + 0.13, 1], [Z1 - 0.13, -1]]) {
    tiled(0.26, 2.42, 0.26, 0.02, 1.21, z);
    box(K.outer, 'greenDark', 0.3, 0.24, 0.3, 0.02, 0.12, z);
    box(K.metal, 'steel', 0.29, 0.035, 0.29, 0.02, 0.255, z);
    box(K.metal, 'steel', 0.012, 1.7, 0.03, -0.114, 1.15, z + s * 0.115); // corner guard
    lamp('yellow', 0.016, 0.3, 0.05, -0.118, 2.12, z);
  }
  print('exit', 0.23, 0.092, -0.115, 1.72, Z0 + 0.13);
  print('poster2', 0.22, 0.31, -0.115, 1.38, Z1 - 0.13);
  box(K.outer, 'green', 0.24, 0.62, W, 0.02, 2.73, ZM);
  box(K.metal, 'steel', 0.3, 0.035, W, 0, 2.437, ZM);
  box(K.metal, 'steelDark', 0.04, 0.53, 2.96, -0.11, 2.725, ZM);
  print('name', 2.9, 0.5, -0.134, 2.725, ZM, -PI / 2, glow('#ffffff', 1.18, { map: atlas }));
  for (const z of [ZM - 1.68, ZM + 1.68]) box(K.outer, 'cream', 0.05, 0.44, 0.22, -0.11, 2.73, z);
  for (let z = Z0 + 0.35; z < Z1 - 0.2; z += 0.55) lamp('white', 0.07, 0.012, 0.22, -0.06, 2.416, z); // downlights

  /* ---------- ticket machines and the fare map, left of the gates ---------- */
  const A0 = Z0 + 0.26, A1 = 0.94, az = (A0 + A1) / 2, aw = A1 - A0;
  const face = 0.46; // depth of the machines' faces, set back inside the surround
  box(K.inner, 'creamDark', 0.5, 2.42, aw, face + 0.27, 1.21, az);
  box(K.outer, 'greenDark', 0.3, 0.6, aw, face - 0.13, 0.3, az);                    // plinth under the machines
  box(K.metal, 'steel', 0.32, 0.03, aw, face - 0.14, 0.615, az);
  box(K.inner, 'cream', 0.3, 0.95, aw, face - 0.13, 1.945, az);                     // wall above them
  const mw = (aw - 0.03) / 2;
  for (const s of [-1, 0, 1]) box(K.metal, 'steelDark', 0.3, 0.84, 0.03, face - 0.13, 1.05, az + s * (aw / 2 - 0.015));
  for (const s of [-1, 1]) {
    const z = az + s * (mw / 2 + 0.001), w = mw - 0.04;
    print('machine', w, 0.84, face, 1.05, z);
    // screen in its bezel, proud of the face
    box(K.metal, 'dark', 0.05, 0.33, w - 0.1, face - 0.028, 1.155, z);
    print('screen', w - 0.14, 0.29, face - 0.056, 1.155, z);
    // keypad shelf, buttons, slots and tray
    box(K.metal, 'steel', 0.13, 0.04, w - 0.04, face - 0.065, 0.93, z);
    for (let k = 0; k < 4; k++) lamp(['yellow', 'orange', 'green', 'blue'][k], 0.022, 0.016, 0.06, face - 0.11, 0.956, z - 0.15 + k * 0.1);
    box(K.metal, 'steelDark', 0.05, 0.1, 0.13, face - 0.025, 0.81, z - w * 0.22);
    box(K.metal, 'black', 0.012, 0.05, 0.016, face - 0.054, 0.815, z - w * 0.22);
    box(K.metal, 'steelDark', 0.05, 0.075, 0.18, face - 0.025, 0.81, z + w * 0.2);
    box(K.metal, 'black', 0.012, 0.012, 0.15, face - 0.054, 0.815, z + w * 0.2);
    box(K.metal, 'black', 0.02, 0.085, 0.26, face - 0.01, 0.695, z);
    box(K.metal, 'steel', 0.08, 0.018, 0.29, face - 0.05, 0.655, z);
    lamp('white', 0.07, 0.022, w - 0.06, face - 0.2, 1.46, z);
  }
  box(K.metal, 'dark', 0.06, 0.72, aw - 0.02, face - 0.3, 1.93, az);                 // the map's frame
  print('fare', aw - 0.08, (aw - 0.08) * 392 / 768, face - 0.334, 1.93, az);
  lamp('white', 0.05, 0.022, aw - 0.1, face - 0.36, 2.31, az);
  blob(0.7, aw + 0.1, face - 0.25, az);

  /* ---------- ticket gates ---------- */
  const profile = new T.Shape();
  profile.moveTo(0, 0.05);
  profile.lineTo(1.2, 0.05);
  profile.lineTo(1.2, 0.86);
  profile.quadraticCurveTo(1.2, 0.97, 1.08, 0.97);
  profile.lineTo(0.24, 0.97);
  profile.lineTo(0.02, 0.83);
  profile.quadraticCurveTo(0, 0.81, 0, 0.77);
  profile.closePath();
  const housing = K.tinted('gate', 'steel', () => new T.ExtrudeGeometry(profile, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, -0.07));
  const leaf = new T.Shape(); // a flap: rounded at its free edge, which points along +x
  leaf.moveTo(0, 0); leaf.lineTo(0.1, 0); leaf.quadraticCurveTo(0.19, 0.01, 0.19, 0.13); leaf.quadraticCurveTo(0.19, 0.26, 0.09, 0.27); leaf.lineTo(0, 0.27); leaf.closePath();
  const flap = K.tinted('flap', 'orange', () => new T.ExtrudeGeometry(leaf, { depth: 0.028, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.014).rotateY(-PI / 2));

  const G = 0.3; // the gates start this deep
  const GATES = [1.0, 1.7, 2.42];
  const slope = Math.atan2(0.14, 0.22);
  GATES.forEach((z, i) => {
    mesh(root, housing, K.metal, X + G, 0, z);
    box(K.outer, 'black', 1.16, 0.06, 0.13, G + 0.6, 0.03, z);
    box(K.inner, 'green', 0.98, 0.15, 0.172, G + 0.66, 0.62, z);
    box(K.metal, 'dark', 0.84, 0.022, 0.12, G + 0.66, 0.987, z);
    // card reader on the sloping nose
    const nose = (colour, mat_, len, thick, wide, lift) => {
      const o = box(mat_, colour, len, thick, wide, G + 0.13 - Math.sin(slope) * lift, 0.912 + Math.cos(slope) * lift, z);
      o.rotation.z = slope;
      return o;
    };
    nose('black', K.metal, 0.19, 0.03, 0.15, 0.012);
    nose('blue', K.lamp, 0.12, 0.008, 0.11, 0.03);
    const ic = print('ic', 0.085, 0.085, G + 0.13 - Math.sin(slope) * 0.036, 0.912 + Math.cos(slope) * 0.036, z);
    ic.rotation.set(-PI / 2, -PI / 2, slope, 'ZYX'); // face up, turn to the lane, then tip with the nose
    // direction lamp on the end that faces the lane: the last cabinet guards the staff side
    box(K.metal, 'black', 0.02, 0.15, 0.13, G - 0.012, 0.64, z);
    print(i === 2 ? 'stop' : 'go', 0.1, 0.1, G - 0.0235, 0.64, z);
    lamp(i === 2 ? 'red' : 'green', 0.012, 0.022, 0.11, G - 0.012, 0.76, z);
    lamp(i === 2 ? 'red' : 'green', 0.2, 0.016, 0.03, G + 0.95, 1.004, z);
    blob(1.5, 0.34, G + 0.6, z);
  });
  for (let i = 0; i < GATES.length - 1; i++) {
    for (const [z, s] of [[GATES[i] + 0.08, 1], [GATES[i + 1] - 0.08, -1]]) {
      const o = mesh(root, flap, K.inner, X + G + 0.52, 0.55, z);
      o.rotation.y = s > 0 ? 0 : PI;
      for (const dd of [0.22, 0.9]) box(K.metal, 'black', 0.05, 0.07, 0.012, G + dd, 0.76, z - s * 0.004); // sensors
    }
  }
  // the sign over the gates
  box(K.metal, 'steelDark', 0.05, 0.22, 1.36, 0.28, 2.3, 1.71);
  print('gates', 1.32, 0.2, 0.253, 2.3, 1.71);
  for (const z of [1.15, 2.27]) box(K.metal, 'steel', 0.02, 0.06, 0.02, 0.28, 2.43, z);

  /* ---------- staff window, right of the gates ---------- */
  const B0 = 2.55, B1 = Z1 - 0.2, bz = (B0 + B1) / 2, bw = B1 - B0, bd = 0.5;
  box(K.inner, 'cream', 0.7, 0.92, bw, bd + 0.35, 0.46, bz);
  box(K.inner, 'green', 0.012, 0.15, bw, bd - 0.005, 0.62, bz);
  box(K.metal, 'steel', 0.2, 0.045, bw, bd - 0.05, 0.94, bz);
  print('booth', bw - 0.08, 0.92, bd + 0.16, 1.42, bz);
  for (const z of [B0 + 0.025, B1 - 0.025]) box(K.metal, 'steelDark', 0.22, 0.96, 0.05, bd + 0.06, 1.44, z);
  box(K.metal, 'steelDark', 0.04, 0.9, 0.022, bd, 1.42, bz + 0.17);
  box(K.inner, 'cream', 0.54, 0.96, 0.03, bd + 0.43, 1.44, B0 + 0.015);         // the booth's side wall
  box(K.inner, 'cream', 0.7, 0.54, bw, bd + 0.35, 2.19, bz);
  print('staff', bw - 0.06, (bw - 0.06) * 72 / 448, bd - 0.006, 2.06, bz);
  {
    const glass = new T.MeshPhongMaterial({ color: 0xbfd8dc, transparent: true, opacity: 0.14, shininess: 120, specular: 0xffffff, depthWrite: false });
    mesh(root, new T.PlaneGeometry(bw - 0.1, 0.9), glass, X + bd - 0.012, 1.42, bz).rotation.y = -PI / 2;
  }
  blob(0.6, bw + 0.2, bd, bz);

  /* ---------- tactile paving, carried on from the lane through the first gate to the stairs ---------- */
  const TZ = 1.35, STAIR = DEEP + 0.05;
  for (let d = 0.15; d < STAIR - 0.3; d += 0.3) {
    box(K.inner, 'yellow', 0.294, 0.008, 0.3, d, 0.004, TZ);
    for (let k = 0; k < 4; k++) box(K.inner, 'yellow', 0.25, 0.008, 0.026, d, 0.012, TZ - 0.11 + k * 0.073);
  }
  for (let z = 0.75; z < 2.3; z += 0.3) {
    box(K.inner, 'yellow', 0.3, 0.008, 0.294, STAIR - 0.17, 0.004, z);
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) box(K.inner, 'yellow', 0.035, 0.008, 0.035, STAIR - 0.275 + a * 0.07, 0.012, z - 0.105 + b * 0.07);
  }

  /* ---------- beyond the gates: pillars, departure board, stairs up to the platforms, lockers ---------- */
  for (const z of [0.42, 2.72]) {
    rod(K.inner, 'cream', 0.14, CEIL, 2.5, CEIL / 2, z, 18);
    rod(K.inner, 'green', 0.147, 0.18, 2.5, 1.45, z, 18);
    rod(K.metal, 'steel', 0.16, 0.14, 2.5, 0.07, z, 18);
    rod(K.metal, 'steel', 0.17, 0.05, 2.5, CEIL - 0.025, z, 18);
    blob(0.55, 0.55, 2.5, z);
  }
  box(K.metal, 'dark', 0.11, 0.44, 1.12, 3.0, 2.0, 2.02);
  print('board', 1.06, 0.3975, 2.94, 2.0, 2.02);
  for (const z of [1.6, 2.44]) box(K.metal, 'steel', 0.025, CEIL - 2.22, 0.025, 3.0, (CEIL + 2.22) / 2, z);

  // a narrow flight up the left wall, to the high line
  const SZ0 = Z0 + 0.02, SZ1 = 0.24, steps = 9, rise = 0.19, FOOT = 1.2, run = (DEEP - 0.05 - FOOT) / steps;
  for (let i = 0; i < steps; i++) {
    const d = FOOT + run * i, h = rise * (i + 1);
    box(K.inner, 'stone', run, h, SZ1 - SZ0, d + run / 2, h / 2, (SZ0 + SZ1) / 2);
    box(K.inner, 'yellow', 0.04, 0.02, SZ1 - SZ0 - 0.04, d + 0.016, h - 0.007, (SZ0 + SZ1) / 2);
  }
  const top = steps * rise, tilt = Math.atan2(rise, run), len = Math.hypot(steps * run, top);
  box(K.metal, 'steel', len, 0.045, 0.045, FOOT + (steps * run) / 2, top / 2 + 0.82, SZ1 - 0.04).rotation.z = tilt;
  for (const i of [0, 4, 8]) box(K.metal, 'steel', 0.03, 0.82, 0.03, FOOT + run * (i + 0.5), rise * (i + 1) + 0.39, SZ1 - 0.04);
  box(K.metal, 'dark', 0.03, 0.22, 0.9, FOOT - 0.03, 2.3, -0.18);
  print('transfer', 0.86, 0.197, FOOT - 0.047, 2.3, -0.18);
  box(K.metal, 'steel', 0.02, CEIL - 2.41, 0.02, FOOT - 0.03, (CEIL + 2.41) / 2, -0.18);

  for (const [name, d] of [['poster1', 0.9]]) {
    for (const [z, turn, s] of [[Z0, 0, 1], [Z1, PI, -1]]) {
      box(K.metal, 'steelDark', 0.66, 0.9, 0.035, d, 1.6, z + s * 0.015);
      print(s > 0 ? name : (name === 'poster1' ? 'poster2' : 'poster1'), 0.6, 0.84, d, 1.6, z + s * 0.035, turn);
    }
  }
  // a bench and a bin against the right wall
  box(K.inner, 'wood', 1.1, 0.05, 0.34, 2.2, 0.44, Z1 - 0.2);
  box(K.inner, 'wood', 1.1, 0.26, 0.04, 2.2, 0.7, Z1 - 0.05);
  for (const d of [1.75, 2.65]) box(K.metal, 'steelDark', 0.04, 0.43, 0.3, d, 0.215, Z1 - 0.2);
  box(K.metal, 'steel', 0.3, 0.7, 0.3, 3.3, 0.35, Z1 - 0.2);
  box(K.metal, 'black', 0.012, 0.07, 0.18, 3.145, 0.58, Z1 - 0.2);

  /* ---------- warm light on the floor and the walls ---------- */
  const pool = (w, h, strength, d, y, z) => {
    const o = lightPool(root, w, h, 0xffc47a, strength);
    o.position.set(X + d, y, z);
    return o;
  };
  for (const [d, z, s] of [[-0.3, 1.5, 0.2], [1.2, 1.35, 0.22], [2.6, 1.9, 0.2]]) pool(2.2, 2.4, s, d, 0.017, z).rotation.x = -PI / 2;
  pool(1.6, 1.2, 0.16, face - 0.37, 1.5, az).rotation.y = -PI / 2;
}
