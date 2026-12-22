// Walls and timber behind and between the shops: paint over their canvases (cracks, peeling plaster,
// crazed glaze, wood figure) and give them relief. Uses its own random numbers, so the goods in the
// shops stay where they were.
import { T, random, tex, normalFrom, mat } from './kit.js';

const PI = Math.PI;

/** A relief map from shapes drawn in grey, repeating like its colour map. */
function relief(w, h, draw, strength) {
  const t = normalFrom(w, h, draw, strength);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  return t;
}
const apply = (material, normal, k = 1) => { material.normalMap = normal; material.normalScale.set(k, k); };

function stain(g, x, y, rx, ry, rgb, a) {
  g.save(); g.translate(x, y); g.scale(rx, ry);
  const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
  f.addColorStop(0, `rgba(${rgb},${a * 0.5})`); f.addColorStop(0.8, `rgba(${rgb},${a})`); f.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = f; g.fillRect(-1, -1, 2, 2); g.restore();
}

/** Glazed wall tiles, 4 across and 8 down, brick bond. */
export function dressTiles(map, material) {
  const g = map.image.getContext('2d'), r = random(611);
  const each = (fn) => { for (let y = 0; y < 8; y++) for (let x = -1; x < 4; x++) fn(x * 64 + (y % 2) * 32 + 2, y * 32 + 2); };
  const special = new Map();
  each((x, y) => {
    const k = r();
    // uneven firing: each tile its own shade, darker toward one edge
    const f = g.createLinearGradient(x, y, x + 60 * (r() - 0.3), y + 28);
    f.addColorStop(0, `rgba(235,250,235,${r() * 0.16})`); f.addColorStop(1, `rgba(10,35,30,${0.08 + r() * 0.22})`);
    g.fillStyle = f; g.fillRect(x, y, 60, 28);
    if (k > 0.93) { g.fillStyle = 'rgba(150,120,70,.5)'; g.fillRect(x, y, 60, 28); } // a replaced tile
    else if (k < 0.1) { // crazed glaze
      g.strokeStyle = 'rgba(30,30,22,.5)'; g.lineWidth = 0.8;
      let cx = x + r() * 60, cy = y;
      g.beginPath(); g.moveTo(cx, cy);
      while (cy < y + 28) { cx += (r() - 0.5) * 14; cy += 4 + r() * 5; g.lineTo(cx, Math.min(cy, y + 28)); }
      g.stroke();
    }
    g.fillStyle = 'rgba(18,14,8,.45)'; g.fillRect(x, y + 27, 60, 1.5);
    if (r() < 0.12) special.set(`${x},${y}`, [r() < 0.5 ? 0 : 60, r() < 0.5 ? 0 : 28, 5 + r() * 8]);
  });
  for (const [key, [dx, dy, s]] of special) { // chipped corners, showing the biscuit
    const [x, y] = key.split(',').map(Number);
    g.fillStyle = '#9b8a70'; g.beginPath(); g.arc(x + dx, y + dy, s * 0.7, 0, PI * 2); g.fill();
  }
  map.needsUpdate = true;
  apply(material, relief(256, 256, (n) => {
    n.fillStyle = '#303030'; n.fillRect(0, 0, 256, 256);
    const q = random(612);
    each((x, y) => {
      const l = 150 + q() * 40;
      n.fillStyle = `rgb(${l - 50},${l - 50},${l - 50})`; n.fillRect(x, y, 60, 28);
      n.fillStyle = `rgb(${l - 15},${l - 15},${l - 15})`; n.fillRect(x + 1.5, y + 1.5, 57, 25);
      n.fillStyle = `rgb(${l},${l},${l})`; n.fillRect(x + 4, y + 4, 52, 20);
    });
  }, 2.4), 0.8);
}

/** Old plaster: hairline cracks, tide marks and a pitted skim. */
export function dressPlaster(map, material) {
  const g = map.image.getContext('2d'), r = random(711);
  for (let i = 0; i < 9; i++) stain(g, 30 + r() * 196, 30 + r() * 196, 14 + r() * 30, 10 + r() * 34, '105,72,35', 0.1 + r() * 0.2);
  g.strokeStyle = 'rgba(55,38,22,.45)';
  for (let i = 0; i < 4; i++) {
    let x = 30 + r() * 196, y = 30 + r() * 150, a = PI / 2 + (r() - 0.5) * 2;
    g.lineWidth = 0.7 + r() * 0.6; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 7; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 8; y += Math.sin(a) * 8; g.lineTo(x, y); }
    g.stroke();
  }
  map.needsUpdate = true;
  apply(material, relief(256, 256, (n) => {
    const q = random(712);
    n.fillStyle = '#909090'; n.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) { n.fillStyle = q() < 0.5 ? 'rgba(255,255,255,.16)' : 'rgba(0,0,0,.16)'; n.beginPath(); n.arc(q() * 256, q() * 256, 1 + q() * 3.5, 0, PI * 2); n.fill(); }
  }, 1.8));
}

/** A patch where the plaster has come away to the brick: a cut-out to lay on a wall here and there. */
export function peelMaterial() {
  const W = 256, H = 192, r = random(714);
  const lumps = Array.from({ length: 22 }, () => 0.66 + r() * 0.34);
  const outline = (c, k) => {
    c.beginPath();
    lumps.forEach((l, i) => { const a = i / lumps.length * PI * 2; c.lineTo(W / 2 + Math.cos(a) * l * k * (W / 2 - 4), H / 2 + Math.sin(a) * l * k * (H / 2 - 4)); });
    c.closePath();
  };
  const map = tex(W, H, (g) => {
    outline(g, 1); g.fillStyle = '#c9b797'; g.fill(); // the lip of the old coat
    outline(g, 0.88); g.save(); g.clip();
    g.fillStyle = '#7f7264'; g.fillRect(0, 0, W, H);
    for (let row = 0; row < H / 22; row++) for (let x = -48; x < W; x += 52) {
      g.fillStyle = `rgb(${112 + r() * 40},${62 + r() * 20},${46 + r() * 14})`;
      g.fillRect(x + (row % 2) * 26 + r() * 3, row * 22 + r() * 2, 47, 18);
    }
    for (let i = 0; i < 500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(30,18,10,.35)' : 'rgba(225,200,170,.3)'; g.fillRect(r() * W, r() * H, 2, 2); }
    g.shadowColor = 'rgba(15,8,3,.8)'; g.shadowBlur = 14; g.shadowOffsetY = 7;
    g.lineWidth = 12; g.strokeStyle = '#4a3a28';
    outline(g, 0.93); g.stroke(); // the shadow of the lip
    g.restore();
  });
  return mat(0xffffff, { map, alphaTest: 0.5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.05, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1 });
}

/** Upright boards, eight to the sheet: figure, knots, nail heads and grooves. */
export function dressWood(map, materials) {
  const g = map.image.getContext('2d'), r = random(811);
  for (let x = 0; x < 256; x += 32) {
    for (let k = 0; k < 7; k++) { // long figure
      let px = x + 4 + r() * 24;
      g.strokeStyle = r() < 0.7 ? `rgba(45,20,8,${0.15 + r() * 0.3})` : `rgba(225,180,125,${0.1 + r() * 0.2})`;
      g.lineWidth = 0.6 + r() * 1.2; g.beginPath(); g.moveTo(px, 0);
      for (let y = 16; y <= 256; y += 16) { px = Math.max(x + 3, Math.min(x + 30, px + (r() - 0.5) * 3.5)); g.lineTo(px, y); }
      g.stroke();
    }
    if (r() < 0.6) { // a knot
      const kx = x + 8 + r() * 16, ky = 20 + r() * 210;
      for (let i = 4; i > 0; i--) { g.strokeStyle = `rgba(40,18,6,${0.7 - i * 0.12})`; g.lineWidth = 1.3; g.beginPath(); g.ellipse(kx, ky, i * 1.5, i * 3.4, 0, 0, PI * 2); g.stroke(); }
    }
    for (const y of [12, 244]) { g.fillStyle = 'rgba(25,18,12,.8)'; g.beginPath(); g.arc(x + 16, y, 2.2, 0, PI * 2); g.fill(); g.fillStyle = 'rgba(120,55,18,.35)'; g.fillRect(x + 15, y + 2, 2, 14); }
    g.fillStyle = 'rgba(255,225,180,.16)'; g.fillRect(x + 2, 0, 1.5, 256);
  }
  map.needsUpdate = true;
  const normal = relief(256, 256, (n) => {
    n.filter = 'grayscale(1)';
    n.drawImage(map.image, 0, 0);
    n.filter = 'none';
    for (let x = 0; x < 256; x += 32) { n.fillStyle = '#000'; n.fillRect(x, 0, 2.5, 256); n.fillStyle = '#383838'; n.fillRect(x + 2.5, 0, 1.5, 256); }
  }, 1.6);
  for (const m of materials) apply(m, normal, 0.8);
}

/** Cloth: the weave of the shop curtains, and grime along their hems (the atlas is eight rows of 146). */
export function dressCloth(map) {
  const g = map.image.getContext('2d'), r = random(911);
  g.fillStyle = 'rgba(0,0,0,.09)';
  for (let y = 0; y < 1024; y += 4) g.fillRect(0, y, 1024, 1.5);
  for (let row = 0; row < 7; row++) {
    const y = row * 146;
    const f = g.createLinearGradient(0, y + 90, 0, y + 146);
    f.addColorStop(0, 'rgba(30,18,8,0)'); f.addColorStop(1, 'rgba(30,18,8,.42)');
    g.fillStyle = f; g.fillRect(0, y + 90, 1024, 56);
    for (let i = 0; i < 26; i++) stain(g, r() * 1024, y + 40 + r() * 100, 6 + r() * 26, 5 + r() * 18, '40,22,8', 0.1 + r() * 0.2);
  }
  map.needsUpdate = true;
}

/** Sun-faded, rain-run paper and painted boards, for the poster and signboard atlases. */
export function agePrint(map, seed, strength = 1) {
  const g = map.image.getContext('2d'), r = random(seed), W = map.image.width, H = map.image.height;
  for (let i = 0; i < 170; i++) stain(g, r() * W, r() * H, 6 + r() * 40, 6 + r() * 30, r() < 0.5 ? '80,52,24' : '240,228,200', (0.08 + r() * 0.14) * strength);
  for (let i = 0; i < 130; i++) {
    const y = r() * H, len = 20 + r() * 90, x = r() * W;
    const f = g.createLinearGradient(0, y, 0, y + len);
    f.addColorStop(0, `rgba(55,35,18,${0.22 * strength})`); f.addColorStop(1, 'rgba(55,35,18,0)');
    g.fillStyle = f; g.fillRect(x, y, 1 + r() * 3, len);
  }
  map.needsUpdate = true;
}
