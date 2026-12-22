// A platform of 夕凪坂駅 on the 朝霧線, with its steel shelter: trussed roof, pipes, cable trays and strip lights,
// painted columns, hung signs and departure boards, benches, advert stands, tiled paving and half-height
// platform screen doors whose gates slide open.
//
// buildPlatform(parent, { length, depth, canopy, doorsAt }) -> { group, setGates(t) }
// Local space: x runs along the platform (centred on 0), y = 0 is the floor, the track edge is z = 0 and the
// platform extends toward -z. Nothing reaches past z = 0.
// The static parts are baked here; the sliding leaves and door lamps carry userData.dynamic. No real lights:
// lamps and signs are unlit HDR surfaces, and additive pools stand in for the light they throw.
import { T, JP, MONO, random, tex, fit, normalFrom, glow, lightPool, mesh, group, bake } from './kit.js';

const PI = Math.PI;

/* ================= swatches: every plain painted piece shares a few materials ================= */

const COLOURS = {
  cream: '#d9d4c3', creamDark: '#aaa391', green: '#5f8a80', greenDark: '#2f4a47', steel: '#8f969a', steelDark: '#4d5459',
  truss: '#555553', dark: '#25282b', black: '#0d0e10', white: '#eeebe2', yellow: '#e3ad23', orange: '#e0762f',
  red: '#b8402f', concrete: '#9a938a', roof: '#4a5055', ceiling: '#5b5a57',
};
const NAMES = Object.keys(COLOURS);

/* ================= everything printed, on one atlas ================= */

const AW = 2048, AH = 2048;
const CELL = {
  dirA: [0, 0, 1024, 308], dirB: [1024, 0, 1024, 308],
  nameA: [0, 308, 1024, 320], nameB: [1024, 308, 1024, 320],
  board: [0, 628, 1024, 300], board2: [1024, 628, 1024, 300],
  poster0: [0, 928, 400, 560], poster1: [400, 928, 400, 560], poster2: [800, 928, 400, 560],
  plate: [1200, 928, 128, 640], hazard: [1328, 928, 256, 96], clock: [1584, 928, 256, 256],
  vend: [1328, 1184, 256, 480], recycle: [1840, 928, 128, 192], stop: [1840, 1120, 192, 128],
  warn: [1584, 1248, 448, 96], door: [1584, 1344, 192, 96], car: [1776, 1344, 128, 96],
  queue: [0, 1488, 512, 512],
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
    const text = (c, t, x, y, max, size, font = JP, weight = 700) => { g.fillStyle = c; fit(g, t, x, y, max, size, font, weight); };
    const dot = (c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, PI * 2); g.fill(); };
    const poly = (c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
    /** The station code in its rounded square: two letters over the number. */
    const code = (x, y, s, number) => {
      fill('#fbfaf6', x, y, s, s);
      g.strokeStyle = '#e0762f'; g.lineWidth = s * 0.09; g.beginPath(); g.roundRect(x + s * 0.06, y + s * 0.06, s * 0.88, s * 0.88, s * 0.14); g.stroke();
      text('#15191c', 'AG', x + s / 2, y + s * 0.3, s * 0.6, Math.round(s * 0.28), MONO, 800);
      text('#15191c', number, x + s / 2, y + s * 0.66, s * 0.66, Math.round(s * 0.46), MONO, 800);
    };

    // hung line and direction signs: platform number, line, station code, destinations
    const direction = (number, jp, en) => (w, h) => {
      fill('#fbfaf6', 0, 0, w, h);
      fill('#1a2233', 0, 0, 236, h); fill('#e0762f', 236, 0, 40, h);
      text('#fff', number, 118, h / 2 + 4, 180, 250, MONO, 700);
      g.textAlign = 'left';
      text('#15191c', '朝霧線（各駅停車）', 312, 62, 520, 62);
      text('#3a4045', 'Asagiri Line (Local)', 314, 118, 520, 34, JP, 500);
      text('#15191c', jp, 312, 204, 682, 68);
      text('#3a4045', en, 314, 264, 682, 36, JP, 500);
      g.textAlign = 'center';
      fill('#c9c6bd', 308, 148, 690, 3);
      code(876, 20, 112, '07');
    };
    at('dirA', direction('2', '琴ノ浜・星見ヶ丘 方面', 'for Kotonohama & Hoshimigaoka'));
    at('dirB', direction('2', '白波港・灯台前 方面', 'for Shiranami-ko & Todaimae'));

    // station name boards
    const nameBoard = (left, leftEn, right, rightEn) => (w, h) => {
      fill('#fbfaf6', 0, 0, w, h);
      code(176, 38, 116, '07');
      text('#15191c', '夕凪坂', w / 2 + 40, 84, 400, 132, JP, 800);
      text('#3a4045', 'ゆうなぎざか', w / 2 + 40, 172, 400, 36, JP, 500);
      fill('#4e8c6e', 0, 198, w, 46); fill('#e0762f', w / 2 - 22, 198, 44, 46);
      text('#15191c', 'Yunagizaka', w / 2, 282, 300, 48, JP, 700);
      g.textAlign = 'left';
      text('#15191c', `← ${left}`, 30, 270, 300, 40); text('#3a4045', leftEn, 30, 303, 300, 24, JP, 500);
      g.textAlign = 'right';
      text('#15191c', `${right} →`, w - 30, 270, 300, 40); text('#3a4045', rightEn, w - 30, 303, 300, 24, JP, 500);
    };
    at('nameA', nameBoard('白波港', 'Shiranami-ko', '琴ノ浜', 'Kotonohama'));
    at('nameB', nameBoard('琴ノ浜', 'Kotonohama', '白波港', 'Shiranami-ko'));

    // amber departure boards
    const board = (platform, toward, rows) => (w, h) => {
      fill('#07090a', 0, 0, w, h); fill('#1b2226', 0, 0, w, 70);
      g.textAlign = 'left';
      text('#f4f1e8', `${platform}　朝霧線　${toward}`, 30, 38, 640, 40);
      g.textAlign = 'right'; text('#c9d2d6', '次の電車 NEXT TRAINS', w - 30, 38, 310, 30, JP, 500);
      g.textAlign = 'center';
      rows.forEach(([kind, time, dest, cars], i) => {
        const y = 112 + i * 70;
        fill(kind === '急行' ? '#d4462e' : '#e58a1f', 26, y - 28, 130, 56);
        text('#120c06', kind, 91, y + 2, 114, 42, JP, 800);
        text('#ffae33', time, 290, y + 2, 220, 60, MONO, 700);
        text('#ffc24d', dest, 610, y + 2, 360, 56);
        text('#66e07c', cars, 918, y + 2, 140, 50);
      });
    };
    at('board', board('2', '琴ノ浜方面', [['各停', '17:42', '琴ノ浜', '4両'], ['急行', '17:49', '星見ヶ丘', '6両'], ['各停', '17:55', '朝霧台', '4両']]));
    at('board2', board('2', '白波港方面', [['各停', '17:46', '白波港', '4両'], ['各停', '17:58', '灯台前', '4両'], ['急行', '18:07', '白波港', '6両']]));

    /* ----- invented adverts ----- */
    at('poster0', (w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, 360);
      sky.addColorStop(0, '#1d4f8c'); sky.addColorStop(1, '#f3c890');
      fill(sky, 0, 0, w, 360);
      dot('#ffe7b0', 300, 210, 34);
      fill('#2b6b86', 0, 252, w, 108);
      const r = random(5);
      for (let i = 0; i < 70; i++) fill('rgba(255,235,190,.45)', r() * w, 260 + r() * 92, 8 + r() * 26, 2);
      poly('#2a3b35', [[0, 300], [70, 236], [150, 286], [230, 360], [0, 360]]);
      poly('#f4efe4', [[62, 242], [90, 242], [84, 150], [68, 150]]); fill('#c4452f', 66, 186, 21, 20); fill('#22272b', 64, 136, 24, 14);
      fill('#fbf7ec', 0, 360, w, h - 360);
      text('#fff', '海へ、ひと駅。', w / 2, 62, w - 40, 58, JP, 700);
      text('#1c2f45', '白波港の夕陽さんぽ', w / 2, 414, w - 40, 36);
      fill('#c4452f', 40, 448, w - 80, 3);
      text('#2a2f33', '一日乗車券　大人 620円', w / 2, 482, w - 60, 28, JP, 500);
      text('#1f4d6e', '朝霧電鉄', w / 2, 528, w - 60, 30);
    });
    at('poster1', (w, h) => {
      fill('#14100f', 0, 0, w, h);
      text('#f6ead2', '湯気の向こうに。', w / 2, 58, w - 40, 48);
      dot('#e9e3d4', w / 2, 262, 158); dot('#8e2b1f', w / 2, 262, 142); dot('#c9772a', w / 2, 266, 126);
      g.strokeStyle = '#f1d9a0'; g.lineWidth = 5;
      for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(104, 242 + i * 9); g.bezierCurveTo(150, 214 + i * 9, 210, 290 + i * 7, 292, 244 + i * 8); g.stroke(); }
      dot('#b96b5c', 250, 222, 46); dot('#e7b8a6', 250, 222, 30); dot('#f4efe0', 148, 236, 36); dot('#f0a524', 148, 236, 19);
      poly('#1f3324', [[270, 300], [322, 250], [334, 300], [300, 340]]);
      fill('#b8301f', 334, 132, 48, 196);
      [...'醤油豚骨'].forEach((c, i) => text('#fff', c, 358, 158 + i * 46, 40, 34));
      text('#f6ead2', '麺処　灯り屋', w / 2, 476, w - 40, 48);
      text('#cdbf9f', '夕凪坂駅 南口から徒歩二分', w / 2, 524, w - 40, 24, JP, 500);
    });
    at('poster2', (w, h) => {
      const sky = g.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#0d1433'); sky.addColorStop(1, '#4a3f7a');
      fill(sky, 0, 0, w, h);
      const r = random(17);
      for (let i = 0; i < 150; i++) dot('#fff6dc', r() * w, 110 + r() * 240, r() * 2.4);
      poly('#10131f', [[0, 420], [110, 340], [220, 390], [330, 310], [w, 370], [w, h], [0, h]]);
      dot('#c7cbe0', 250, 322, 52); fill('#c7cbe0', 198, 322, 104, 56); poly('#2a3050', [[244, 270], [262, 268], [318, 216], [304, 206]]);
      text('#ffe9b0', '星空を、見に。', w / 2, 62, w - 40, 56);
      text('#fff', '星見ヶ丘天文台 夜間公開', w / 2, 462, w - 36, 34);
      text('#cfd3ee', '毎週土曜　19:00〜21:00', w / 2, 514, w - 50, 26, JP, 500);
    });

    // vertical name plate for a column
    at('plate', (w, h) => {
      fill('#fbfaf6', 0, 0, w, h); fill('#b8402f', 0, 0, w, 16); fill('#4e8c6e', 0, h - 92, w, 92);
      code(14, 28, 100, '07');
      [...'ゆうなぎざか'].forEach((c, i) => text('#15191c', c, w / 2, 178 + i * 66, 84, 60, JP, 800));
      text('#fff', '夕凪坂', w / 2, h - 46, w - 14, 34);
    });
    at('hazard', (w, h) => {
      fill('#eeeae0', 0, 0, w, h);
      for (let x = -h; x < w + h; x += 48) poly('#c03a2c', [[x, h], [x + 24, h], [x + 24 + h, 0], [x + h, 0]]);
    });
    at('clock', (w, h) => {
      fill('#cfd6c8', 0, 0, w, h); dot('#eaf3e2', 128, 128, 120);
      g.strokeStyle = '#15191c'; g.lineCap = 'round';
      for (let i = 0; i < 60; i++) {
        const a = (i / 60) * PI * 2, big = i % 5 === 0;
        g.lineWidth = big ? 8 : 2; g.beginPath();
        g.moveTo(128 + Math.sin(a) * (big ? 88 : 102), 128 - Math.cos(a) * (big ? 88 : 102));
        g.lineTo(128 + Math.sin(a) * 110, 128 - Math.cos(a) * 110); g.stroke();
      }
      const hand = (turn, len, width, c = '#15191c') => { g.strokeStyle = c; g.lineWidth = width; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.sin(turn * PI * 2) * len, 128 - Math.cos(turn * PI * 2) * len); g.stroke(); };
      hand((5 + 36 / 60) / 12, 60, 12); hand(36 / 60, 90, 8); hand(0.8, 94, 3, '#c03a2c'); dot('#15191c', 128, 128, 9);
    });
    at('vend', (w, h) => {
      fill('#e9e6dd', 0, 0, w, h); fill('#1f4d6e', 0, 0, w, 56); text('#fff', 'あさぎり飲料', w / 2, 30, w - 20, 30);
      const r = random(41), tins = ['#b8402f', '#2f6e72', '#e3ad23', '#24476b', '#6a8f3a', '#5a3a2a', '#d9d9d4'];
      for (let row = 0; row < 3; row++) {
        const y = 66 + row * 98;
        fill('#f8f7f0', 10, y, w - 20, 92);
        for (let i = 0; i < 6; i++) {
          const x = 16 + i * 38;
          fill(tins[Math.floor(r() * tins.length)], x, y + 8, 28, 52); fill('rgba(255,255,255,.7)', x + 3, y + 22, 22, 14); fill('#c8ccd0', x + 2, y + 4, 24, 5);
          text('#15191c', `${120 + row * 20}`, x + 14, y + 71, 32, 15, MONO);
          fill(row < 2 ? '#2f7fd0' : '#d0432f', x + 4, y + 81, 20, 7);
        }
      }
      fill('#c3c6c6', 10, 366, w - 20, 40); fill('#22262a', 176, 374, 52, 24); fill('#22262a', 40, 378, 80, 14);
      fill('#14171a', 28, 420, w - 56, 44);
    });
    at('recycle', (w, h) => {
      fill('#1f7a52', 0, 0, w, h); text('#fff', '♻', w / 2, 64, 90, 80); text('#fff', 'あきかん', w / 2, 132, w - 12, 28); text('#fff', 'ペットボトル', w / 2, 168, w - 12, 20);
    });
    at('stop', (w, h) => {
      fill('#c03a2c', 0, 0, w, h); text('#fff', '非常停止', w / 2, 40, w - 16, 40, JP, 800); text('#fff', 'ボタン', w / 2, 84, w - 16, 30); text('#ffe9b0', 'EMERGENCY', w / 2, 115, w - 16, 20, MONO);
    });
    at('warn', (w, h) => {
      fill('#e59a3a', 0, 0, w, h); poly('#15191c', [[18, 76], [52, 16], [86, 76]]); text('#ffd35a', '!', 52, 56, 20, 40, MONO, 800);
      text('#15191c', 'ホームドアにご注意ください', 268, 34, 336, 30, JP, 800);
      text('#15191c', 'ドアから離れてお待ちください', 268, 70, 336, 22, JP, 500);
    });
    at('door', (w, h) => {
      fill('#fbfaf6', 0, 0, w, h); g.strokeStyle = '#b8402f'; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
      text('#15191c', '2番線', w / 2, 32, w - 24, 30); text('#b8402f', 'ドア付近', w / 2, 68, w - 24, 26);
    });
    at('car', (w, h) => { fill('#22262a', 0, 0, w, h); text('#fff', '4両', w / 2, h / 2, w - 16, 52); });

    // painted on the floor; everything not painted stays transparent. Top of the cell faces the track.
    at('queue', (w) => {
      for (const x of [34, w - 46]) fill('rgba(238,236,228,.85)', x, 0, 12, 420);
      for (const y of [250, 330, 408]) { fill('rgba(238,236,228,.8)', 46, y, 130, 10); fill('rgba(238,236,228,.8)', w - 176, y, 130, 10); }
      fill('#b8402f', w / 2 - 130, 40, 260, 112);
      text('#fff', '乗車位置', w / 2, 76, 236, 46, JP, 800); text('#fff', '各停 4両　①', w / 2, 124, 236, 30);
      const up = (x, y) => poly('rgba(238,236,228,.9)', [[x, y], [x + 34, y + 44], [x + 12, y + 44], [x + 12, y + 110], [x - 12, y + 110], [x - 12, y + 44], [x - 34, y + 44]]);
      up(110, 90); up(w - 110, 90);
      text('rgba(238,236,228,.9)', '整列乗車', w / 2, 470, 300, 52, JP, 800);
    });
  });
}

/* ================= paving ================= */

/** 0.3 m paving stones, eight to a side (the texture covers 2.4 m). */
function paving(g, w, h, height) {
  const r = random(61), s = w / 8;
  g.fillStyle = height ? '#404040' : '#5c554e'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const l = 138 + r() * 24;
    g.fillStyle = height ? '#b0b0b0' : `rgb(${l + 8},${l},${l - 9})`;
    g.fillRect(i * s + 1.5, j * s + 1.5, s - 3, s - 3);
  }
  if (height) return;
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.55 ? 'rgba(45,35,28,.22)' : 'rgba(255,244,225,.2)'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(40,32,26,.14)'; g.beginPath(); g.arc(r() * w, r() * h, 2 + r() * 7, 0, PI * 2); g.fill(); }
}

/** One 0.3 m square of warning tactile paving: 5 x 5 domes. */
function tactile(g, w, height) {
  g.fillStyle = height ? '#404040' : '#d69c18'; g.fillRect(0, 0, w, w);
  if (!height) { g.fillStyle = '#8c6710'; g.fillRect(0, 0, 2, w); }
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
    const x = (i + 0.5) * w / 5, y = (j + 0.5) * w / 5, grad = g.createRadialGradient(x - 2, y - 2, 1, x, y, w / 14);
    grad.addColorStop(0, height ? '#fff' : '#ffd766'); grad.addColorStop(1, height ? '#999' : '#c28c12');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, w / 14, 0, PI * 2); g.fill();
  }
}

/* ================= materials, built once and shared by every platform ================= */

let kit = null;
function materials() {
  if (kit) return kit;
  const swatches = tex(256, 256, (g) => {
    NAMES.forEach((n, i) => { g.fillStyle = COLOURS[n]; g.fillRect((i % 4) * 64, Math.floor(i / 4) * 64, 64, 64); });
  });
  const lit = (map, k, extra = {}) => new T.MeshPhongMaterial({
    map, emissiveMap: map, emissive: new T.Color(k, k * 0.93, k * 0.82), shininess: 10, specular: 0x161616, ...extra,
  });
  const atlas = atlasTexture();
  const tiles = tex(1024, 1024, (g, w, h) => paving(g, w, h, false), { repeat: [1, 1] });
  const tileN = normalFrom(512, 512, (g, w, h) => paving(g, w, h, true), 2.2, { repeat: [1, 1] });
  const dots = tex(128, 128, (g, w) => tactile(g, w, false), { repeat: [1, 1] });
  const dotsN = normalFrom(128, 128, (g, w) => tactile(g, w, true), 4, { repeat: [1, 1] });
  return (kit = {
    paint: lit(swatches, 0.11),                                                  // painted work under the roof
    under: lit(swatches, 0.3),                                                   // what the strip lights face
    metal: lit(swatches, 0.09, { shininess: 60, specular: 0x777777 }),
    // Standard, so the season patch can lay snow and rain on whatever is out in the weather
    open: new T.MeshStandardMaterial({ map: swatches, roughness: 0.6, metalness: 0.15 }),
    floor: lit(tiles, 0.13, { normalMap: tileN, shininess: 24, specular: 0x333333 }),
    floorOpen: new T.MeshStandardMaterial({ map: tiles, normalMap: tileN, roughness: 0.82 }),
    tactile: lit(dots, 0.24, { normalMap: dotsN, shininess: 30, specular: 0x333333 }),
    glass: new T.MeshPhongMaterial({ color: 0x9fc4c8, transparent: true, opacity: 0.2, shininess: 140, specular: 0xffffff, depthWrite: false }),
    lamp: glow('#fff6e4', 2.7),
    bead: glow('#ffffff', 1.9, { map: swatches }),
    sign: glow('#ffffff', 1.08, { map: atlas }),
    screen: glow('#ffffff', 1.5, { map: atlas }),
    print: new T.MeshPhongMaterial({ map: atlas, emissiveMap: atlas, emissive: new T.Color(0.34, 0.32, 0.29), shininess: 25, specular: 0x222222 }),
    decal: new T.MeshPhongMaterial({ map: atlas, emissiveMap: atlas, emissive: new T.Color(0.14, 0.13, 0.12), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }),
  });
}

const cache = new Map();
/** A geometry whose every uv points at one swatch. */
function tinted(key, colour, make) {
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
}

/** Joins geometries (already placed) into one, keeping uvs. */
function join(list) {
  const pos = [], nor = [], uv = [], index = [];
  let base = 0;
  for (const g of list) {
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
    for (const i of g.index.array) index.push(base + i);
    base += g.attributes.position.count;
    g.dispose();
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  out.setIndex(index);
  return out;
}

/* ================= the platform ================= */

export function buildPlatform(parent, { length = 24, depth = 4, canopy = true, doorsAt = [] } = {}) {
  const M = materials();
  const L = length, H = L / 2, BACK = -depth;
  const top = new T.Group();
  top.name = 'platform';
  const still = group(top); // everything that never moves; baked below

  const PAINT = canopy ? M.paint : M.open, METAL = canopy ? M.metal : M.open, UNDER = canopy ? M.under : M.open;

  /* ---------- helpers ---------- */
  const put = (m, x, y, z, shadow) => {
    const o = mesh(still, m[0], m[1], x, y, z);
    if (shadow === false) o.castShadow = false;
    return o;
  };
  const boxGeo = (colour, w, h, d) => tinted(`b${w},${h},${d}`, colour, () => new T.BoxGeometry(w, h, d));
  const box = (mat, colour, w, h, d, x, y, z, shadow) => put([boxGeo(colour, w, h, d), mat], x, y, z, shadow);
  const rod = (mat, colour, r, len, x, y, z, seg = 8, shadow) =>
    put([tinted(`c${r},${len},${seg}`, colour, () => new T.CylinderGeometry(r, r, len, seg)), mat], x, y, z, shadow);
  /** A pipe lying along the platform. */
  const pipe = (colour, r, y, z, len = L - 0.1, x = 0) => { rod(METAL, colour, r, len, x, y, z, 8, false).rotation.z = PI / 2; };
  const lamp = (colour, w, h, d, x, y, z) => box(M.bead, colour, w, h, d, x, y, z, false);
  /** A printed face of the atlas, heading `turn` (0 faces +z). */
  const print = (name, w, h, x, y, z, turn = 0, material = M.sign) => {
    const [cx, cy, cw, ch] = CELL[name];
    const g = new T.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + 1.5 + uv.getX(i) * (cw - 3)) / AW, 1 - (cy + 1.5 + (1 - uv.getY(i)) * (ch - 3)) / AH);
    const o = mesh(still, g, material, x, y, z);
    o.rotation.y = turn;
    o.castShadow = false;
    return o;
  };
  /** A sheet of paving (or anything tiled) lying flat, with uvs in metres / `span`. */
  const sheet = (material, w, d, y, z, span) => {
    const g = new T.PlaneGeometry(w, d), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / span, (uv.getY(i) * d) / span);
    g.rotateX(-PI / 2);
    const o = mesh(still, g, material, 0, y, z);
    o.castShadow = false;
    return o;
  };
  const pool = (w, h, strength, x, y, z, face = -PI / 2) => {
    const o = lightPool(still, w, h, 0xffd9a0, strength);
    o.position.set(x, y, z);
    o.rotation.x = face;
  };

  /* ---------- doors: which openings fit, how wide, and the cabinets that take the leaves ---------- */
  const doors = [...doorsAt].sort((a, b) => a - b).filter((x, i, a) => Math.abs(x) < H - 1.2 && (!i || x - a[i - 1] > 1.9));
  let OPEN = 1.8; // opening width: narrowed when doors are close together or near an end
  doors.forEach((x, i) => { if (i) OPEN = Math.min(OPEN, (x - doors[i - 1] - 0.1) / 2); OPEN = Math.min(OPEN, H - Math.abs(x) - 0.08); });
  const LEAF = OPEN / 2;
  const CAB = LEAF + 0.04;

  /* ---------- deck, coping and paving ---------- */
  box(M.open, 'concrete', L, 0.3, depth - 0.01, 0, -0.156, BACK / 2 - 0.005);
  sheet(canopy ? M.floor : M.floorOpen, L, depth - 0.16, 0, (BACK - 0.16) / 2, 2.4);
  box(M.open, 'creamDark', L, 0.04, 0.16, 0, -0.02, -0.08);                  // coping stones
  box(M.open, 'white', L, 0.006, 0.07, 0, 0.0035, -0.045, false);            // edge line
  box(M.open, 'dark', L, 0.008, 0.025, 0, 0.003, -0.44, false);              // drain slot
  const TAC = -0.72;
  sheet(M.tactile, L, 0.3, 0.008, TAC, 0.3);
  box(M.tactile, 'yellow', L, 0.012, 0.035, 0, 0.011, TAC - 0.2, false);     // the inner guide line

  for (const x of doors) {
    print('queue', Math.min(OPEN + 0.9, 2.4), 1.35, x, 0.004, -1.62, 0, M.decal).rotation.set(-PI / 2, 0, PI); // read from the platform, facing the track
    for (const s of [-1, 1]) print('door', 0.2, 0.1, x + s * (OPEN / 2 - 0.11), 0.005, -0.5, 0, M.decal).rotation.set(-PI / 2, 0, PI);
  }

  /* ---------- platform screen doors: cabinets, fixed glazed runs, and the sliding leaves ---------- */
  const PZ = -0.24; // the line of the doors
  const taken = [];
  const beads = [];
  for (const x of doors) {
    for (const s of [-1, 1]) {
      const x0 = x + s * (OPEN / 2), x1 = Math.max(-H + 0.02, Math.min(H - 0.02, x0 + s * CAB));
      const w = Math.abs(x1 - x0), c = (x0 + x1) / 2;
      taken.push([Math.min(x0, x1), Math.max(x0, x1)]);
      box(UNDER, 'cream', w, 1.18, 0.22, c, 0.65, PZ);
      box(UNDER, 'dark', w - 0.04, 0.07, 0.2, c, 0.035, PZ);
      box(UNDER, 'steel', w + 0.012, 0.06, 0.232, c, 1.27, PZ);
      for (const f of [-1, 1]) box(UNDER, 'red', w - 0.01, 0.13, 0.008, c, 1.02, PZ + f * 0.112, false);
      box(UNDER, 'dark', 0.035, 1.14, 0.19, x0 + s * 0.006, 0.66, PZ + 0.022, false); // rubber at the jamb
      // service hatch, vents and notices
      for (const f of [-1, 1]) {
        box(UNDER, 'creamDark', w - 0.18, 0.62, 0.006, c, 0.5, PZ + f * 0.112, false);
        box(UNDER, 'cream', w - 0.205, 0.595, 0.006, c, 0.5, PZ + f * 0.115, false);
        box(UNDER, 'dark', 0.022, 0.1, 0.008, c + s * (w / 2 - 0.17), 0.55, PZ + f * 0.12, false);
      }
      print('warn', Math.min(0.62, w - 0.1), Math.min(0.62, w - 0.1) * 96 / 448, c, 0.87, PZ + 0.119);
      print('door', 0.22, 0.11, c, 1.02, PZ - 0.119, PI);
      // the green lamp on the cabinet, and a small one facing the platform
      beads.push([0.14, 0.035, 0.07, x0 + s * 0.14, 1.315, PZ], [0.07, 0.025, 0.01, x0 + s * 0.14, 1.16, PZ - 0.114]);
    }
  }
  // everything between the cabinets is a glazed fence
  taken.sort((a, b) => a[0] - b[0]);
  let from = -H + 0.02;
  for (const [a, b] of [...taken, [H - 0.02, H - 0.02]]) {
    const w = a - from;
    if (w > 0.12) {
      const n = Math.max(1, Math.round(w / 1.5)), each = w / n;
      for (let i = 0; i <= n; i++) box(UNDER, 'cream', 0.07, 1.22, 0.11, from + 0.035 + i * (w - 0.07) / n, 0.61, PZ);
      for (let i = 0; i < n; i++) {
        const c = from + each * (i + 0.5);
        box(UNDER, 'cream', each, 0.34, 0.07, c, 0.24, PZ);
        box(UNDER, 'red', each, 0.12, 0.09, c, 1.03, PZ);
        box(UNDER, 'steel', each, 0.05, 0.1, c, 1.21, PZ);
        const pane = mesh(still, boxGeo('white', each - 0.06, 0.56, 0.015), M.glass, c, 0.69, PZ);
        pane.castShadow = false;
      }
    }
    from = Math.max(from, b);
  }

  // one leaf, centred on its own middle
  const place = (colour, w, h, d, x, y, z) => boxGeo(colour, w, h, d).clone().translate(x, y, z);
  const leafGeo = join([
    place('cream', LEAF, 0.44, 0.055, 0, 0.3, 0),
    place('red', LEAF, 0.12, 0.062, 0, 0.99, 0),
    place('steel', LEAF, 0.05, 0.062, 0, 1.19, 0),
    place('cream', 0.055, 0.66, 0.055, -LEAF / 2 + 0.028, 0.85, 0),
    place('cream', 0.055, 0.66, 0.055, LEAF / 2 - 0.028, 0.85, 0),
    place('yellow', LEAF, 0.045, 0.064, 0, 0.5, 0),
  ]);
  const leaves = [];
  for (const x of doors) for (const s of [-1, 1]) leaves.push([x + s * (LEAF / 2 + 0.002), s]);
  const count = leaves.length;
  const dynamic = (geometry, material, n) => {
    const o = new T.InstancedMesh(geometry, material, n);
    o.userData.dynamic = true;
    o.castShadow = false;
    o.receiveShadow = material !== M.glass;
    top.add(o);
    return o;
  };
  let slabs = null, panes = null, lampMat = null;
  if (count) {
    slabs = dynamic(leafGeo, UNDER, count);
    panes = dynamic(new T.BoxGeometry(LEAF - 0.1, 0.42, 0.014).translate(0, 0.73, 0), M.glass, count);
    lampMat = new T.MeshBasicMaterial({ color: 0x35ff86 });
    const lamps = new T.Mesh(join(beads.map(([w, h, d, x, y, z]) => new T.BoxGeometry(w, h, d).translate(x, y, z))), lampMat);
    lamps.userData.dynamic = true;
    top.add(lamps);
  }
  const at = new T.Matrix4();
  function setGates(t) {
    if (!count) return;
    const k = Math.max(0, Math.min(1, t)), slide = (k * k * (3 - 2 * k)) * (LEAF - 0.035);
    leaves.forEach(([x, s], i) => {
      at.makeTranslation(x + s * slide, 0, PZ);
      slabs.setMatrixAt(i, at); panes.setMatrixAt(i, at);
    });
    slabs.instanceMatrix.needsUpdate = panes.instanceMatrix.needsUpdate = true;
    lampMat.color.set(0x35ff86).multiplyScalar(1.3 + 2 * k);
  }
  setGates(0);
  if (count) {
    for (const o of [slabs, panes]) { o.computeBoundingSphere(); o.boundingSphere.radius += LEAF; }
  }

  /* ---------- the shelter ---------- */
  const columns = [];
  const bays = Math.max(1, Math.round(L / 8));
  for (let i = 0; i < bays; i++) columns.push(-H + (L / bays) * (i + 0.5));
  const CZ = Math.max(BACK + 0.6, -2.3);

  if (canopy) {
    const Y0 = 3.16, Y1 = 3.62, ROOF = 3.78; // bottom chord, top chord, underside of the sheeting
    box(M.open, 'roof', L + 0.3, 0.09, depth - 0.02, 0, ROOF + 0.09, BACK / 2 - 0.01);
    box(M.under, 'ceiling', L + 0.2, 0.02, depth - 0.08, 0, ROOF + 0.03, BACK / 2 - 0.02, false);
    for (let z = -0.22; z > BACK + 0.1; z -= 0.34) box(M.paint, 'roof', L + 0.2, 0.028, 0.07, 0, ROOF + 0.008, z, false); // corrugation
    // fascia and gutter at both edges
    for (const [z, s] of [[-0.045, -1], [BACK + 0.045, 1]]) {
      box(M.open, 'green', L + 0.3, 0.3, 0.06, 0, ROOF - 0.03, z);
      box(M.open, 'cream', L + 0.3, 0.045, 0.075, 0, ROOF + 0.14, z);
      pipe('steelDark', 0.04, ROOF - 0.21, z + s * 0.07);
    }
    // purlins and the long girders
    for (const z of [-0.5, -1.25, CZ + 0.6, CZ - 0.6, BACK + 0.5]) box(M.paint, 'truss', L, 0.11, 0.09, 0, ROOF - 0.055, z, false);
    box(M.metal, 'greenDark', L, 0.2, 0.14, 0, Y1 - 0.02, CZ);
    for (const s of [-1, 1]) box(M.metal, 'green', L, 0.025, 0.2, 0, Y1 - 0.02 + s * 0.105, CZ, false);
    // trusses across the platform
    const trusses = [];
    const spans = Math.max(1, Math.round(L / 4));
    for (let i = 0; i <= spans; i++) trusses.push(Math.max(-H + 0.08, Math.min(H - 0.08, -H + (L / spans) * i)));
    for (const x of new Set([...trusses, ...columns])) {
      const za = -0.12, zb = BACK + 0.12, run = za - zb;
      box(M.metal, 'truss', 0.09, 0.09, run, x, Y0 + 0.045, (za + zb) / 2);
      box(M.metal, 'truss', 0.09, 0.09, run, x, Y1 + 0.04, (za + zb) / 2);
      const n = Math.round(run / 0.55), step = run / n;
      for (let i = 0; i <= n; i++) box(M.metal, 'truss', 0.05, Y1 - Y0, 0.05, x, (Y0 + Y1) / 2 + 0.04, za - i * step, false);
      const slope = Math.atan2(Y1 - Y0 - 0.06, step), len = +Math.hypot(Y1 - Y0 - 0.06, step).toFixed(3);
      for (let i = 0; i < n; i++) box(M.metal, 'truss', 0.04, 0.04, len, x, (Y0 + Y1) / 2 + 0.04, za - (i + 0.5) * step, false).rotation.x = i % 2 ? slope : -slope;
      for (const z of [za, CZ, zb]) box(M.metal, 'steelDark', 0.12, 0.2, 0.2, x, Y0 + 0.11, z, false); // gusset plates
    }
    // services: pipes with their clamps, and ladder trays with cables in them
    for (const [z, r, c, y] of [[-1.5, 0.05, 'cream', 3.52], [-1.63, 0.028, 'steel', 3.5], [CZ - 0.25, 0.065, 'creamDark', 3.34], [CZ - 0.42, 0.022, 'red', 3.3], [BACK + 0.3, 0.045, 'steel', 3.5]]) {
      pipe(c, r, y, z);
      for (let x = -H + 0.9; x < H; x += 2) box(M.metal, 'dark', 0.04, ROOF - y + r, r * 2 + 0.02, x, (ROOF + y - r) / 2, z, false);
    }
    for (const [z, w, y] of [[-1.02, 0.36, 3.4], [CZ + 0.34, 0.26, 3.27]]) {
      for (const s of [-1, 1]) box(M.metal, 'steelDark', L - 0.2, 0.055, 0.025, 0, y, z + s * w / 2, false);
      for (let x = -H + 0.2; x < H - 0.15; x += 0.28) box(M.metal, 'steel', 0.035, 0.014, w, x, y - 0.02, z, false);
      pipe('black', 0.02, y + 0.005, z - w * 0.2, L - 0.3);
      pipe('black', 0.014, y, z + w * 0.05, L - 0.3);
      pipe('steelDark', 0.017, y, z + w * 0.28, L - 0.3);
    }
    // strip lights: twin tubes in long fittings, one row at the edge and one over the benches
    for (const [z, y] of [[-0.34, 3.2], [Math.max(BACK + 0.55, -2.95), 3.2]]) {
      for (let x = -H + 0.85; x < H - 0.6; x += 1.75) {
        box(M.open, 'white', 1.34, 0.06, 0.2, x, y + 0.05, z, false);
        for (const s of [-1, 1]) box(M.lamp, 'white', 1.26, 0.035, 0.045, x, y + 0.002, z + s * 0.052, false);
        for (const s of [-0.5, 0.5]) box(M.metal, 'steelDark', 0.02, ROOF - y - 0.08, 0.02, x + s, (ROOF + y + 0.08) / 2, z, false);
        pool(1.9, 0.9, 0.16, x, ROOF - 0.02, Math.min(z, -0.46), PI / 2); // light thrown back on the sheeting
      }
    }
    for (let x = -H + 1.3; x < H - 1; x += 2.6) {
      pool(3, 1.9, 0.12, x, 0.016, -1.02);
      pool(3, 1.9, 0.1, x, 0.02, Math.max(BACK + 0.97, -2.9));
    }

    // columns: plinth, bolted base, two-tone paint, hazard band and name plates
    columns.forEach((x, i) => {
      box(M.paint, 'concrete', 0.56, 0.09, 0.56, x, 0.045, CZ);
      box(M.metal, 'steelDark', 0.42, 0.035, 0.42, x, 0.105, CZ);
      for (const a of [-1, 1]) for (const b of [-1, 1]) rod(M.metal, 'steel', 0.022, 0.05, x + a * 0.17, 0.14, CZ + b * 0.17, 6, false);
      box(M.paint, 'creamDark', 0.32, 0.4, 0.32, x, 0.32, CZ);
      box(M.paint, 'cream', 0.25, Y1 - 0.5, 0.25, x, 0.5 + (Y1 - 0.5) / 2, CZ);
      box(M.paint, 'green', 0.262, 0.18, 0.262, x, 0.94, CZ);
      box(M.paint, 'green', 0.262, 0.2, 0.262, x, 2.46, CZ);
      box(M.metal, 'truss', 0.34, 0.09, 0.34, x, Y0 - 0.01, CZ);
      for (const [dx, dz, turn] of [[0, 0.127, 0], [0.127, 0, PI / 2], [0, -0.127, PI], [-0.127, 0, -PI / 2]]) print('hazard', 0.254, 0.24, x + dx, 2.74, CZ + dz, turn, M.print);
      for (const [dx, dz, turn] of [[0, 0.134, 0], [0.134, 0, PI / 2], [-0.134, 0, -PI / 2]]) print('plate', 0.21, 1.05, x + dx, 1.74, CZ + dz, turn, M.print);
      rod(M.metal, 'steel', 0.022, 2.7, x - 0.09, 1.55, CZ - 0.155, 6);       // conduit
      if (i % 2 === 0) {
        box(M.paint, 'cream', 0.3, 0.46, 0.13, x, 0.85, CZ - 0.19);             // switch box
        box(M.metal, 'steelDark', 0.02, 0.1, 0.02, x + 0.09, 0.86, CZ - 0.262, false);
      } else {
        box(M.paint, 'red', 0.2, 0.3, 0.09, x + 0.17, 1.02, CZ, false);         // emergency stop
        print('stop', 0.17, 0.113, x + 0.268, 1.08, CZ, PI / 2);
        rod(M.metal, 'white', 0.035, 0.02, x + 0.275, 0.945, CZ, 10, false).rotation.z = PI / 2;
      }
    });
  }

  /* ---------- hung signs, boards and clock ---------- */
  /** Hanger rods up to the roof, or posts to the floor where there is none. `along` is the sign's long axis. */
  const hang = (along, x, z, halfW, yTop, yMid) => {
    for (const s of [-1, 1]) {
      const [px, pz] = along === 'x' ? [x + s * (canopy ? halfW * 0.7 : halfW + 0.04), z] : [x, z + s * (canopy ? halfW * 0.7 : halfW + 0.04)];
      if (canopy) box(METAL, 'steelDark', 0.035, 3.78 - yTop, 0.035, px, (3.78 + yTop) / 2, pz, false);
      else box(METAL, 'steelDark', 0.07, yTop, 0.07, px, yTop / 2, Math.min(pz, along === 'z' ? -0.98 : -0.06)); // clear of the tactile strip
    }
  };
  /** A two-faced box sign. Lies along x (faces ±z) or along z (faces ±x). */
  const sign = (along, x, y, z, w, h, front, back, material = M.sign) => {
    const d = 0.13;
    if (along === 'x') {
      box(METAL, 'dark', w + 0.07, h + 0.07, d, x, y, z);
      print(front, w, h, x, y, z + d / 2 + 0.002, 0, material);
      print(back, w, h, x, y, z - d / 2 - 0.002, PI, material);
    } else {
      box(METAL, 'dark', d, h + 0.07, w + 0.07, x, y, z);
      print(front, w, h, x + d / 2 + 0.002, y, z, PI / 2, material);
      print(back, w, h, x - d / 2 - 0.002, y, z, -PI / 2, material);
    }
    hang(along, x, z, w / 2, y + h / 2 + 0.035, y);
  };
  const long = L >= 16;
  const DZ = -1.5, DW = Math.min(2.2, depth - 1.2);
  sign('z', long ? -0.19 * L : -0.2 * L, 2.68, DZ, DW, DW * 308 / 1024, 'dirA', 'dirB');
  if (long) sign('z', 0.415 * L, 2.68, DZ, DW, DW * 308 / 1024, 'dirB', 'dirA');
  sign('x', long ? -0.4 * L : 0.24 * L, 2.66, -1.3, 1.85, 1.85 * 320 / 1024, 'nameA', 'nameB');
  if (long) {
    sign('x', 0.17 * L, 2.66, -1.3, 1.85, 1.85 * 320 / 1024, 'nameA', 'nameB');
    sign('x', -0.065 * L, 2.68, -1.3, 1.8, 1.8 * 300 / 1024, 'board', 'board2', M.screen);
    sign('z', 0.29 * L, 2.66, DZ, 1.8, 1.8 * 300 / 1024, 'board', 'board2', M.screen);
  }
  // the clock: a square case with a face on every side
  {
    const x = long ? 0.045 * L : 0.02 * L, y = 2.7, z = -1.3;
    box(METAL, 'steelDark', 0.46, 0.46, 0.46, x, y, z);
    for (const [dx, dz, turn] of [[0, 0.232, 0], [0.232, 0, PI / 2], [0, -0.232, PI], [-0.232, 0, -PI / 2]]) {
      const o = mesh(still, new T.CircleGeometry(0.19, 24), M.sign, x + dx, y, z + dz);
      const [cx, cy, cw, ch] = CELL.clock, uv = o.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + 6 + uv.getX(i) * (cw - 12)) / AW, 1 - (cy + 6 + (1 - uv.getY(i)) * (ch - 12)) / AH);
      o.rotation.y = turn;
    }
    if (canopy) rod(METAL, 'steelDark', 0.025, 3.78 - y - 0.23, x, (3.78 + y + 0.23) / 2, z, 8, false);
    else rod(METAL, 'steelDark', 0.045, y - 0.23, x, (y - 0.23) / 2, z, 8);
  }
  if (!canopy) {
    // lamp posts stand in for the strip lights
    for (let x = -H + 2; x < H - 1; x += 6) {
      rod(M.open, 'greenDark', 0.045, 3.3, x, 1.65, BACK + 0.2, 8);
      box(M.open, 'greenDark', 0.06, 0.06, 0.7, x, 3.3, BACK + 0.5);
      box(M.open, 'dark', 0.42, 0.09, 0.2, x, 3.28, BACK + 0.9);
      box(M.lamp, 'white', 0.36, 0.02, 0.15, x, 3.23, BACK + 0.9, false);
      pool(3.2, Math.min(depth - 0.2, 3), 0.2, x, 0.016, BACK + 0.1 + Math.min(depth - 0.2, 3) / 2);
    }
  }

  /* ---------- benches: linked moulded seats on one steel beam ---------- */
  const shell = new T.Shape(); // side view: x is toward the track, y up
  shell.moveTo(0.23, 0.43);
  shell.quadraticCurveTo(0.26, 0.405, 0.22, 0.385);
  shell.lineTo(-0.1, 0.385);
  shell.quadraticCurveTo(-0.19, 0.39, -0.215, 0.47);
  shell.lineTo(-0.29, 0.83);
  shell.quadraticCurveTo(-0.3, 0.875, -0.255, 0.87);
  shell.quadraticCurveTo(-0.225, 0.866, -0.215, 0.825);
  shell.lineTo(-0.15, 0.5);
  shell.quadraticCurveTo(-0.13, 0.43, -0.06, 0.43);
  shell.closePath();
  const seatGeo = tinted('seat', 'orange', () => new T.ExtrudeGeometry(shell, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -0.21).rotateY(-PI / 2));
  const seatZ = Math.max(BACK + 0.85, -3.05);
  const bench = (x, n) => {
    const w = n * 0.52;
    for (let i = 0; i < n; i++) put([seatGeo, PAINT], x - w / 2 + 0.26 + i * 0.52, 0, seatZ);
    for (let i = 0; i <= n; i++) {
      const ax = x - w / 2 + i * 0.52;
      box(METAL, 'steel', 0.045, 0.04, 0.34, ax, 0.6, seatZ);                  // armrests
      box(METAL, 'steelDark', 0.03, 0.24, 0.04, ax, 0.48, seatZ - 0.08, false);
    }
    box(METAL, 'steelDark', w + 0.04, 0.07, 0.09, x, 0.34, seatZ - 0.03);
    for (const s of [-1, 1]) {
      const lx = x + s * (w / 2 - 0.28);
      box(METAL, 'steelDark', 0.07, 0.32, 0.07, lx, 0.17, seatZ - 0.03);
      box(METAL, 'steel', 0.09, 0.035, 0.46, lx, 0.018, seatZ - 0.01);
    }
  };
  const bx = Math.max(1.5, L / 6);
  if (L >= 12) { bench(-bx - 0.1, 4); bench(bx - 0.1, 4); if (long) bench(bx + 2.3, 3); }
  else bench(0, 4);

  /* ---------- back railing, advert stands, a drinks machine and its bin ---------- */
  const RZ = BACK + 0.05;
  for (let x = -H + 0.04; x <= H; x += (L - 0.08) / Math.round(L / 1.5)) box(M.open, 'steelDark', 0.05, 1.1, 0.05, x, 0.55, RZ);
  for (const [y, c] of [[1.12, 'cream'], [0.78, 'steel'], [0.45, 'steel']]) box(M.open, c, L, 0.05, 0.06, 0, y, RZ);

  const AZ = BACK + 0.2;
  const stand = (x, names) => {
    const pw = 0.92, ph = pw * 560 / 400, w = names.length * (pw + 0.08) + 0.06;
    box(METAL, 'steelDark', w, ph + 0.14, 0.09, x, 0.62 + ph / 2, AZ);
    box(METAL, 'steel', w + 0.04, 0.05, 0.13, x, 0.71 + ph, AZ);
    for (const s of [-1, 1]) {
      box(METAL, 'cream', 0.09, 0.6, 0.09, x + s * (w / 2 - 0.22), 0.3, AZ);
      box(METAL, 'steelDark', 0.18, 0.025, 0.2, x + s * (w / 2 - 0.22), 0.012, AZ, false);
    }
    names.forEach((n, i) => print(n, pw, ph, x + (i - (names.length - 1) / 2) * (pw + 0.08), 0.62 + ph / 2, AZ + 0.048, 0, M.print));
    lamp('white', w - 0.2, 0.015, 0.02, x, 0.69 + ph, AZ + 0.07);
  };
  if (long) {
    stand(-0.385 * L, ['poster0', 'poster1']);
    stand(-bx - 0.1, ['poster2']);
    stand(0.07 * L, ['poster1', 'poster0']);
    stand(0.4 * L, ['poster2', 'poster0']);
  } else if (L >= 8) stand(-0.22 * L, ['poster0', 'poster1']);
  else stand(0, ['poster2']);

  if (L >= 16) {
    const x = -0.27 * L, z = BACK + 0.42;
    box(PAINT, 'white', 1.02, 1.85, 0.62, x, 0.925, z);
    box(PAINT, 'dark', 1.04, 0.09, 0.64, x, 0.045, z);
    print('vend', 0.92, 0.92 * 480 / 256, x, 0.965, z + 0.312, 0, M.sign);
    box(PAINT, 'creamDark', 0.42, 0.98, 0.42, x + 0.82, 0.49, z);
    box(PAINT, 'steelDark', 0.44, 0.06, 0.44, x + 0.82, 1.0, z);
    print('recycle', 0.26, 0.39, x + 0.82, 0.6, z + 0.213, 0, M.print);
    for (const s of [-0.09, 0.09]) rod(PAINT, 'black', 0.055, 0.012, x + 0.82 + s, 0.9, z + 0.212, 10, false).rotation.x = PI / 2;
    pool(1.6, 1.2, 0.2, x, 0.024, z + 0.9);
  }
  // car-stop markers on short posts at both ends
  for (const s of [-1, 1]) {
    const x = s * (H - 0.45);
    rod(M.open, 'steel', 0.025, 1.0, x, 0.5, -1.45, 6);
    box(M.open, 'dark', 0.06, 0.24, 0.3, x, 1.1, -1.45);
    for (const f of [-1, 1]) print('car', 0.26, 0.195, x + f * 0.032, 1.1, -1.45, (f * PI) / 2);
  }

  bake(still);
  parent.add(top);
  return { group: top, setGates };
}
