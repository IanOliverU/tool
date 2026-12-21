// The cabinet: enamel fascia with seams and wear, bezel around the screen, steel trim, roof, plinth and the two sides.
// Everything here is built from primitives and canvas textures. Positions are in the machine's own space:
// x runs left to right across the front, y is height from the ground, z comes out of the front face (ctx.F).
// Other modules draw at F + 0.003 and up, so everything on the front here stays below that except the bezel,
// which only frames the screen and leaves the window, deck and tray areas alone.
import * as T from '../../vendor/three.js';

const PX = 900;                                   // texture pixels per metre (front and sides)
const X0 = -0.736, Y1 = 2.236;                    // top-left of the front texture (the slab with its bevel)
const FWM = 1.472, FHM = 2.182;                   // front slab size in metres
const FW = Math.round(FWM * PX), FH = Math.round(FHM * PX);
const fx = (x) => (x - X0) * PX;
const fy = (y) => (Y1 - y) * PX;
const gray = (v) => `rgb(${v},${v},${v})`;

export function buildShell(ctx) {
  const { F, SCREEN, WINDOW, TRAY, enamel, dark, chrome, std, mesh, box, plane, cyl, rounded, slab, label, text, paint, tex, fit, tag, onUpdate, scene, JP, MONO } = ctx;

  /* ---------- small helpers ---------- */
  let seed = 1;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const mapOf = (c, srgb = false) => {
    const t = new T.CanvasTexture(c);
    t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  // small parts: they receive shadow but do not cast it
  const bit = (geo, mat, x, y, z) => {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = false; m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const bx = (w, h, d, mat, x, y, z) => bit(new T.BoxGeometry(w, h, d), mat, x, y, z);
  const dummy = new T.Object3D();
  function instanced(geo, mat, list) {
    const im = new T.InstancedMesh(geo, mat, list.length);
    list.forEach((it, i) => {
      dummy.position.set(...it.p); dummy.rotation.set(...(it.r || [0, 0, 0])); dummy.scale.set(...(it.s || [1, 1, 1]));
      dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = false; im.receiveShadow = true;
    scene.add(im);
    return im;
  }
  /** A flat frame: outer rounded rectangle with a hole, a thin bevel. */
  function ring(ox, oy, ow, oh, or, ix, iy, iw, ih, ir, mat, z, depth = 0.001, b = 0.003) {
    const s = rounded(ox, oy, ow, oh, or);
    s.holes.push(rounded(ix, iy, iw, ih, ir, new T.Path()));
    const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 1, curveSegments: 6 }), mat);
    m.position.z = z; m.castShadow = false; m.receiveShadow = true;
    scene.add(m);
    return m;
  }

  /* ---------- materials ---------- */
  const brushed = (() => {
    const c = canvas(256, 128), g = c.getContext('2d');
    g.fillStyle = gray(150); g.fillRect(0, 0, 256, 128);
    seed = 5;
    for (let i = 0; i < 700; i++) {
      const v = 90 + Math.floor(rnd() * 120);
      g.fillStyle = `rgba(${v},${v},${v},0.5)`;
      g.fillRect(rnd() * 256, rnd() * 128, 20 + rnd() * 120, 1);
    }
    const t = mapOf(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    return t;
  })();
  const steel = new T.MeshStandardMaterial({ color: 0xcfc9bd, metalness: 0.9, roughness: 1, roughnessMap: brushed });
  const darkSteel = new T.MeshStandardMaterial({ color: 0x35322e, metalness: 0.75, roughness: 0.5 });
  const rubber = std(0x0d0c0b, { roughness: 0.9 });
  const glassMat = new T.MeshStandardMaterial({ color: 0x0b0a09, roughness: 0.12, metalness: 0.25 });
  const brass = std(0xb59a5c, { metalness: 0.9, roughness: 0.35 });
  const roofMat = std(0x4a4640, { roughness: 0.7, metalness: 0.2 });

  /* ---------- the front: one set of canvas maps (colour, roughness, bump) ---------- */
  /**
   * Paints the front. k picks the map: 0 colour, 1 roughness, 2 bump. Each value is [colour, roughness, bump].
   * The random numbers are drawn in the same order for every map, so scratches line up in all three.
   */
  function paintFront(g, k) {
    seed = 90210;
    const S = (v) => (k === 0 ? v[0] : gray(v[k]));
    const R = (x0, y0, x1, y1, v, a = 1) => { g.globalAlpha = a; g.fillStyle = S(v); g.fillRect(fx(x0), fy(y1), (x1 - x0) * PX, (y1 - y0) * PX); g.globalAlpha = 1; };
    const H = (y, x0, x1, px, v) => { g.fillStyle = S(v); g.fillRect(fx(x0), fy(y) - px / 2, (x1 - x0) * PX, px); };
    const V = (x, y0, y1, px, v) => { g.fillStyle = S(v); g.fillRect(fx(x) - px / 2, fy(y1), px, (y1 - y0) * PX); };
    const seamH = (y, x0, x1) => { H(y, x0, x1, 2.6, ['#463f33', 215, 25]); H(y - 0.0035, x0, x1, 1.6, ['#fbf7ea', 70, 200]); };
    const seamV = (x, y0, y1) => { V(x, y0, y1, 2.6, ['#463f33', 215, 25]); V(x + 0.0035, y0, y1, 1.6, ['#fbf7ea', 70, 200]); };
    const LIGHT = ['#fbf6e8', 70, 200], SHADE = ['#9d9582', 120, 70];
    // a panel that looks raised: lit on top and left, shaded below and right
    const inset = (x0, y0, x1, y1, v) => {
      R(x0, y0, x1, y1, v);
      H(y1, x0, x1, 2, LIGHT); V(x0, y0, y1, 2, LIGHT);
      H(y0, x0, x1, 3, SHADE); V(x1, y0, y1, 3, SHADE);
      if (k === 0) {   // soft shadow inside the top edge and a faint glow along the bottom
        const top = g.createLinearGradient(0, fy(y1), 0, fy(y1) + 9);
        top.addColorStop(0, 'rgba(70,56,36,0.28)'); top.addColorStop(1, 'rgba(70,56,36,0)');
        g.fillStyle = top; g.fillRect(fx(x0), fy(y1), (x1 - x0) * PX, 9);
        const left = g.createLinearGradient(fx(x0), 0, fx(x0) + 7, 0);
        left.addColorStop(0, 'rgba(70,56,36,0.2)'); left.addColorStop(1, 'rgba(70,56,36,0)');
        g.fillStyle = left; g.fillRect(fx(x0), fy(y1), 7, (y1 - y0) * PX);
      }
    };
    const ENAM = ['#e4ddca', 92, 128], RIM = ['#d9d1bc', 100, 128];
    R(X0, 0.054, -X0, Y1, ENAM);
    // door margins either side, and the four sections
    R(X0, 0.054, -0.705, Y1, RIM); R(0.705, 0.054, -X0, Y1, RIM);
    R(-0.705, 1.887, 0.705, Y1, ['#e0d8c3', 92, 128]);       // header section
    R(-0.705, 1.065, 0.705, 1.887, ['#e9e2d0', 88, 128]);    // screen section
    R(-0.705, 0.075, 0.705, 0.56, ['#e2dac7', 94, 128]);     // tray section
    // lines between sections and around the door
    seamH(1.887, -0.705, 0.705); seamH(1.065, -0.705, 0.705); seamH(0.56, -0.705, 0.705); seamH(0.075, -0.705, 0.705);
    seamV(-0.705, 0.075, 1.887); seamV(0.705, 0.075, 1.887);
    seamV(-0.705, 1.887, Y1 - 0.01); seamV(0.705, 1.887, Y1 - 0.01);
    // raised panel fields in the deck and tray sections, a fine line in the screen section
    inset(-0.684, 0.575, 0.684, 1.05, ['#e0d8c4', 90, 128]);
    inset(-0.684, 0.09, 0.684, 0.546, ['#e3dbc8', 94, 128]);
    inset(-0.684, 1.075, 0.684, 1.874, ['#eae3d1', 86, 128]);
    // black glass behind the screen
    R(-0.665, 1.087, 0.665, 1.853, ['#080706', 40, 128]);
    // screw heads on the seams
    for (const x of [-0.69, 0.69]) for (const y of [0.09, 0.56, 1.065, 1.887, 2.2]) {
      g.fillStyle = k === 0 ? '#8e877a' : gray(k === 1 ? 110 : 90);
      g.beginPath(); g.arc(fx(x), fy(y), 3.1, 0, 7); g.fill();
    }
    // dust and dirt gather low on the panel
    if (k !== 2) {
      const dust = g.createLinearGradient(0, fy(0.054), 0, fy(0.95));
      dust.addColorStop(0, k === 0 ? 'rgba(86,68,42,0.4)' : 'rgba(205,205,205,0.85)');
      dust.addColorStop(0.35, k === 0 ? 'rgba(98,80,52,0.15)' : 'rgba(180,180,180,0.4)');
      dust.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = dust; g.fillRect(0, fy(0.95), FW, fy(0.054) - fy(0.95));
      // faint sun fade near the top
      const fade = g.createLinearGradient(0, fy(Y1), 0, fy(1.45));
      fade.addColorStop(0, k === 0 ? 'rgba(255,248,222,0.26)' : 'rgba(150,150,150,0.5)');
      fade.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fade; g.fillRect(0, fy(Y1), FW, fy(1.45) - fy(Y1));
    }
    // rain streaks run down from every ledge
    for (let i = 0; i < 46; i++) {
      const x = -0.7 + rnd() * 1.4, y = [1.887, 1.065, 0.56, 1.874][Math.floor(rnd() * 4)], len = 0.04 + rnd() * 0.22, a = 0.03 + rnd() * 0.06;
      if (k === 2) continue;
      const gr = g.createLinearGradient(0, fy(y), 0, fy(y - len));
      gr.addColorStop(0, k === 0 ? `rgba(80,66,44,${a})` : `rgba(190,190,190,${a * 6})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(fx(x), fy(y), 1.6 + rnd() * 2, fy(y - len) - fy(y));
    }
    // soft blotches of wear
    for (let i = 0; i < 40; i++) {
      const x = -0.7 + rnd() * 1.4, y = 0.08 + rnd() * rnd() * 2.1, r = 14 + rnd() * 50, a = 0.02 + rnd() * 0.04, dk = rnd() > 0.35;
      if (k === 2) continue;
      const gr = g.createRadialGradient(fx(x), fy(y), 0, fx(x), fy(y), r);
      const c = k === 0 ? (dk ? `rgba(70,58,40,${a})` : `rgba(255,250,235,${a})`) : `rgba(${dk ? 180 : 60},${dk ? 180 : 60},${dk ? 180 : 60},${a * 4})`;
      gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(fx(x) - r, fy(y) - r, r * 2, r * 2);
    }
    // fine scratches, mostly low and near the buttons
    for (let i = 0; i < 340; i++) {
      const x = -0.7 + rnd() * 1.4, y = 0.08 + rnd() * rnd() * 1.9, len = 6 + rnd() * 46, ang = (rnd() - 0.5) * 1.1 + (rnd() > 0.7 ? 1.57 : 0), light = rnd() > 0.45, a = 0.06 + rnd() * 0.12;
      g.lineWidth = 0.7 + rnd() * 0.6;
      g.strokeStyle = k === 0 ? (light ? `rgba(255,252,240,${a})` : `rgba(60,50,38,${a})`) : k === 1 ? `rgba(200,200,200,${a * 3})` : `rgba(${light ? 190 : 90},${light ? 190 : 90},${light ? 190 : 90},${a * 3})`;
      g.beginPath(); g.moveTo(fx(x), fy(y)); g.lineTo(fx(x) + Math.cos(ang) * len, fy(y) + Math.sin(ang) * len); g.stroke();
    }
    // wear on the door edges: small chips where hands and trolleys catch it
    for (let i = 0; i < 38; i++) {
      const x = [-0.7, 0.7][i % 2] + (rnd() - 0.5) * 0.012, y = 0.1 + rnd() * 1.75, len = 4 + rnd() * 16;
      g.fillStyle = k === 0 ? 'rgba(168,160,142,0.55)' : k === 1 ? gray(190) : gray(110);
      g.fillRect(fx(x), fy(y), 1.8, len);
    }
    // paint speckle (orange peel in the bump map)
    for (let i = 0; i < (k === 2 ? 5200 : 2600); i++) {
      const x = X0 + rnd() * FWM, y = 0.054 + rnd() * FHM, t = rnd(), s = 0.8 + rnd() * 1.4;
      g.fillStyle = k === 0 ? (t > 0.5 ? `rgba(255,252,240,0.05)` : `rgba(70,58,40,0.05)`) : `rgba(${t > 0.5 ? 150 : 100},${t > 0.5 ? 150 : 100},${t > 0.5 ? 150 : 100},0.4)`;
      g.fillRect(fx(x), fy(y), s, s);
    }
    // black rubber lines: a seal along the lower edge of the screen section
    H(1.068, -0.68, 0.68, 2, ['#1c1a17', 200, 90]);

    /* printed decals: serial plate, inspection stickers, maker plate, warning triangle */
    const dec = (cx, cy, w, h, v, draw) => {
      R(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, v);
      if (k === 2) { H(cy + h / 2, cx - w / 2, cx + w / 2, 1.2, ['#fff', 255, 190]); }
      if (k === 0 && draw) { g.save(); g.translate(fx(cx - w / 2), fy(cy + h / 2)); draw(g, w * PX, h * PX); g.restore(); }
    };
    const T_ = (g2, s, x, y, size, color, font = JP, align = 'left', wt = 700) => {
      g2.fillStyle = color; g2.textAlign = align; g2.textBaseline = 'middle'; g2.font = `${wt} ${size}px ${font}`; g2.fillText(s, x, y);
    };
    // serial plate on the deck, above the readout
    dec(-0.5, 0.95, 0.2, 0.021, ['#ece6d4', 150, 150], (g2, w, h) => {
      g2.strokeStyle = '#7d7666'; g2.lineWidth = 1; g2.strokeRect(0.5, 0.5, w - 1, h - 1);
      g2.fillStyle = '#1b1814';
      for (let i = 0; i < 26; i++) g2.fillRect(5 + i * 2.1 + (i % 3) * 0.4, 3, 1 + (i % 3 === 0 ? 0.8 : 0), h - 6);
      T_(g2, 'SN KB2200-0382', w * 0.38, h * 0.36, h * 0.34, '#1b1814', MONO);
      T_(g2, '製造番号  2026.03', w * 0.38, h * 0.74, h * 0.3, '#3a3328');
    });
    // inspection stickers
    const sticker = (cx, cy, w, h, bg, fg, a, b, rot = 0) => dec(cx, cy, w, h, ['#ece6d4', 135, 150], (g2, sw, sh) => {
      g2.fillStyle = bg; g2.fillRect(0, 0, sw, sh);
      g2.strokeStyle = fg; g2.lineWidth = 1; g2.strokeRect(1.5, 1.5, sw - 3, sh - 3);
      T_(g2, a, sw / 2, sh * 0.34, sh * 0.34, fg, JP, 'center');
      T_(g2, b, sw / 2, sh * 0.72, sh * 0.26, fg, MONO, 'center');
    });
    sticker(-0.345, 0.95, 0.034, 0.03, '#d9e6cf', '#24512e', '点検済', 'R8.03');
    sticker(0.312, 0.89, 0.034, 0.03, '#f0e0b8', '#7b3a1c', '安全', 'PSE');
    sticker(-0.635, 0.252, 0.05, 0.036, '#e9ecef', '#223a66', '保守点検', '2026-09');
    sticker(-0.575, 0.252, 0.044, 0.036, '#f3d9cf', '#8a2d1b', '要確認', 'CHECK');
    // warning triangle
    dec(-0.508, 0.252, 0.036, 0.034, ['#d9a81c', 120, 150], (g2, w, h) => {
      g2.fillStyle = '#e8b81e'; g2.fillRect(0, 0, w, h);
      g2.fillStyle = '#1b1814'; g2.beginPath(); g2.moveTo(w / 2, 2); g2.lineTo(w - 2, h - 3); g2.lineTo(2, h - 3); g2.closePath(); g2.fill();
      g2.fillStyle = '#e8b81e'; g2.beginPath(); g2.moveTo(w / 2, 6); g2.lineTo(w - 6, h - 5); g2.lineTo(6, h - 5); g2.closePath(); g2.fill();
      T_(g2, '!', w / 2, h * 0.62, h * 0.5, '#1b1814', MONO, 'center');
    });
    // maker data plate
    dec(0.6, 0.252, 0.14, 0.058, ['#cdc8bb', 70, 175], (g2, w, h) => {
      g2.strokeStyle = '#8a8478'; g2.lineWidth = 1.2; g2.strokeRect(1.5, 1.5, w - 3, h - 3);
      g2.fillStyle = '#8a8478';
      for (const [x, y] of [[5, 5], [w - 5, 5], [5, h - 5], [w - 5, h - 5]]) { g2.beginPath(); g2.arc(x, y, 1.6, 0, 7); g2.fill(); }
      T_(g2, '大和路機工株式会社', w * 0.07, h * 0.2, h * 0.19, '#1f1c17');
      T_(g2, 'YAMATOJI KIKO CO., LTD.', w * 0.07, h * 0.4, h * 0.13, '#3a362d', MONO, 'left', 600);
      T_(g2, '型式 KB-2200   定格 AC100V 50/60Hz', w * 0.07, h * 0.6, h * 0.13, '#1f1c17');
      T_(g2, '消費電力 380W   No.0382   2026-03', w * 0.07, h * 0.8, h * 0.13, '#1f1c17');
    });
  }

  function makeFrontMaps() {
    const col = canvas(FW, FH); paintFront(col.getContext('2d'), 0);
    const half = (k) => { const c = canvas(FW >> 1, FH >> 1), g = c.getContext('2d'); g.scale(0.5, 0.5); paintFront(g, k); return c; };
    return { map: mapOf(col, true), rough: mapOf(half(1)), bump: mapOf(half(2)) };
  }
  const fm = makeFrontMaps();
  const fascia = new T.MeshStandardMaterial({ map: fm.map, roughnessMap: fm.rough, bumpMap: fm.bump, bumpScale: 2.4, roughness: 1, metalness: 0.12 });

  /* ---------- the sides: printed advert, vents, plates ---------- */
  const SZ0 = -0.35, SZ1 = 0.262, SWM = SZ1 - SZ0;       // side wall, from the back to where the front slab starts
  const SW = Math.round(SWM * PX), SH = FH;
  function paintSide(g, k, s) {
    seed = s < 0 ? 777 : 4242;
    const S = (v) => (k === 0 ? v[0] : gray(v[k]));
    const uz = (z) => (s < 0 ? (z - SZ0) : (SZ1 - z)) * PX;       // viewer's right is +z on the left side, -z on the right
    const sy = (y) => (Y1 - y) * PX;
    const R = (z0, y0, z1, y1, v, a = 1) => {
      const ua = uz(z0), ub = uz(z1);
      g.globalAlpha = a; g.fillStyle = S(v); g.fillRect(Math.min(ua, ub), sy(y1), Math.abs(ub - ua), (y1 - y0) * PX); g.globalAlpha = 1;
    };
    const base = ['#dad2bd', 96, 128];
    R(SZ0, 0.054, SZ1, Y1, base);
    // panel lines: top band, bottom band, and a recessed field around the advert
    R(SZ0, 2.1, SZ1, Y1, ['#d5cdb7', 100, 128]);
    for (const y of [2.1, 0.1]) { R(SZ0, y - 0.0015, SZ1, y + 0.0015, ['#5c5648', 205, 40]); R(SZ0, y - 0.0045, SZ1, y - 0.0025, ['#fbf7ea', 70, 190]); }
    R(-0.287, 0.43, 0.2, 2.07, ['#d2c9b2', 110, 110]);
    // dark recess behind the vent slats
    R(-0.3, 0.1, 0.19, 0.36, ['#171513', 150, 60]);
    // dust low, fade high, streaks
    if (k !== 2) {
      const dust = g.createLinearGradient(0, sy(0.054), 0, sy(1.0));
      dust.addColorStop(0, k === 0 ? 'rgba(86,68,42,0.45)' : 'rgba(205,205,205,0.85)'); dust.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = dust; g.fillRect(0, sy(1.0), SW, sy(0.054) - sy(1.0));
      const fade = g.createLinearGradient(0, sy(Y1), 0, sy(1.5));
      fade.addColorStop(0, k === 0 ? 'rgba(255,248,222,0.3)' : 'rgba(150,150,150,0.5)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = fade; g.fillRect(0, sy(Y1), SW, sy(1.5) - sy(Y1));
    }
    for (let i = 0; i < 90; i++) {
      const x = rnd() * SW, y = 0.1 + rnd() * rnd() * 2.0, len = 8 + rnd() * 40, a = 0.07 + rnd() * 0.12, light = rnd() > 0.5;
      g.strokeStyle = k === 0 ? (light ? `rgba(255,252,240,${a})` : `rgba(60,50,38,${a})`) : `rgba(${light ? 200 : 100},${light ? 200 : 100},${light ? 200 : 100},${a * 3})`;
      g.lineWidth = 0.9; g.beginPath(); g.moveTo(x, sy(y)); g.lineTo(x + (rnd() - 0.5) * len, sy(y) + len * 0.4); g.stroke();
    }
    for (let i = 0; i < (k === 2 ? 3600 : 1800); i++) {
      const x = rnd() * SW, y = 0.06 + rnd() * 2.17, t = rnd();
      g.fillStyle = k === 0 ? (t > 0.5 ? 'rgba(255,252,240,0.05)' : 'rgba(70,58,40,0.05)') : `rgba(${t > 0.5 ? 150 : 100},${t > 0.5 ? 150 : 100},${t > 0.5 ? 150 : 100},0.4)`;
      g.fillRect(x, sy(y), 1.3, 1.3);
    }
    if (k !== 0) return;
    const T_ = (g2, str, x, y, size, color, font = JP, align = 'left', wt = 700) => {
      g2.fillStyle = color; g2.textAlign = align; g2.textBaseline = 'middle'; g2.font = `${wt} ${size}px ${font}`; g2.fillText(str, x, y);
    };
    const at = (z, y, w, h, bg, draw) => {
      const ua = Math.min(uz(z - w / 2), uz(z + w / 2));
      g.save(); g.translate(ua, sy(y + h / 2)); g.fillStyle = bg; g.fillRect(0, 0, w * PX, h * PX); draw(g, w * PX, h * PX); g.restore();
    };
    if (s < 0) {
      // maker plate near the rear, above the vents
      at(-0.12, 0.395, 0.17, 0.062, '#cdc8bb', (g2, w, h) => {
        g2.strokeStyle = '#8a8478'; g2.lineWidth = 1.2; g2.strokeRect(1.5, 1.5, w - 3, h - 3);
        T_(g2, '大和路機工株式会社', w * 0.06, h * 0.2, h * 0.19, '#1f1c17');
        T_(g2, 'YAMATOJI KIKO CO., LTD.  MADE IN JAPAN', w * 0.06, h * 0.4, h * 0.12, '#3a362d', MONO, 'left', 600);
        T_(g2, '自動販売機 型式 KB-2200   AC100V 380W', w * 0.06, h * 0.6, h * 0.13, '#1f1c17');
        T_(g2, '製造番号 0382   冷媒 R600a 38g', w * 0.06, h * 0.8, h * 0.13, '#1f1c17');
      });
      at(0.13, 0.395, 0.05, 0.042, '#e9ecef', (g2, w, h) => { T_(g2, '保守点検', w / 2, h * 0.33, h * 0.3, '#223a66', JP, 'center'); T_(g2, '2026-09', w / 2, h * 0.72, h * 0.24, '#223a66', MONO, 'center'); });
    } else {
      at(-0.06, 0.395, 0.1, 0.04, '#ece6d4', (g2, w, h) => {
        g2.fillStyle = '#1b1814'; for (let i = 0; i < 24; i++) g2.fillRect(5 + i * 2.2 + (i % 3) * 0.5, 3, 1.1 + (i % 3 === 0 ? 0.8 : 0), h - 6);
        T_(g2, 'KITBAG UNIT 0382', w * 0.1, h * 0.88, h * 0.15, '#3a3328', MONO);
      });
      at(0.1, 0.395, 0.05, 0.042, '#f0e0b8', (g2, w, h) => { T_(g2, '安全', w / 2, h * 0.33, h * 0.32, '#7b3a1c', JP, 'center'); T_(g2, 'PSE', w / 2, h * 0.72, h * 0.24, '#7b3a1c', MONO, 'center'); });
      at(-0.2, 0.395, 0.04, 0.04, '#e8b81e', (g2, w, h) => {
        g2.fillStyle = '#1b1814'; g2.beginPath(); g2.moveTo(w / 2, 2); g2.lineTo(w - 2, h - 2); g2.lineTo(2, h - 2); g2.closePath(); g2.fill();
        g2.fillStyle = '#e8b81e'; g2.beginPath(); g2.moveTo(w / 2, 6); g2.lineTo(w - 6, h - 4); g2.lineTo(6, h - 4); g2.closePath(); g2.fill();
        T_(g2, '!', w / 2, h * 0.64, h * 0.46, '#1b1814', MONO, 'center');
      });
    }
  }
  function sideMaterial(s) {
    const col = canvas(SW, SH); paintSide(col.getContext('2d'), 0, s);
    const half = (k) => { const c = canvas(SW >> 1, SH >> 1), g = c.getContext('2d'); g.scale(0.5, 0.5); paintSide(g, k, s); return c; };
    return new T.MeshStandardMaterial({ map: mapOf(col, true), roughnessMap: mapOf(half(1)), bumpMap: mapOf(half(2)), bumpScale: 1.4, roughness: 1, metalness: 0.1 });
  }

  /** The tall printed advert: cassette, instant photo and film strip, warm cream with vermilion. */
  function advertTexture() {
    const w = 440, h = 1590, c = canvas(w, h), g = c.getContext('2d');
    seed = 31;
    const T_ = (str, x, y, size, color, font = JP, align = 'left', wt = 700, max) => {
      g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle'; g.font = `${wt} ${size}px ${font}`; g.fillText(str, x, y, max);
    };
    g.fillStyle = '#f2e8cf'; g.fillRect(0, 0, w, h);
    // sun rays
    g.save(); g.translate(w * 0.5, 560);
    for (let i = 0; i < 18; i++) { g.rotate(Math.PI / 9); g.fillStyle = 'rgba(176,67,44,0.06)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(-60, -900); g.lineTo(60, -900); g.closePath(); g.fill(); }
    g.restore();
    // headline block
    g.fillStyle = '#b0432c'; g.fillRect(0, 0, w, 340);
    g.fillStyle = 'rgba(242,224,184,0.9)'; g.beginPath(); g.arc(372, 340, 84, Math.PI, 0); g.fill();
    T_('道具箱', 30, 64, 52, '#f6e9c8');
    T_('kitbag', 26, 190, 150, '#fff6df', JP, 'left', 800, 390);
    T_('ファイルの自動販売機', 30, 292, 34, '#f6e9c8', JP, 'left', 700, 300);
    g.fillStyle = '#f6e9c8'; g.fillRect(30, 238, 70, 4);
    g.fillStyle = '#2a2420'; g.fillRect(0, 340, w, 8);

    // cassette
    const cassette = (cx, cy, cw, ch, rot) => {
      g.save(); g.translate(cx, cy); g.rotate(rot);
      g.shadowColor = 'rgba(40,24,12,0.35)'; g.shadowBlur = 18; g.shadowOffsetY = 8;
      g.fillStyle = '#2a2420'; g.beginPath(); g.roundRect(-cw / 2 - 5, -ch / 2 - 5, cw + 10, ch + 10, 20); g.fill();
      g.shadowColor = 'transparent';
      g.fillStyle = '#eadcb6'; g.beginPath(); g.roundRect(-cw / 2, -ch / 2, cw, ch, 15); g.fill();
      g.fillStyle = '#fbf4de'; g.fillRect(-cw / 2 + 18, -ch / 2 + 16, cw - 36, ch * 0.4);
      g.fillStyle = '#b0432c'; g.fillRect(-cw / 2 + 18, -ch / 2 + 16, cw - 36, 20);
      g.fillStyle = '#2a2420'; g.fillRect(-cw / 2 + 18, -ch / 2 + 16 + ch * 0.4 - 4, cw - 36, 4);
      g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = '#2a2420';
      g.font = `700 22px ${MONO}`; g.fillText('FILE  C-90', -cw / 2 + 28, -ch / 2 + 62);
      g.font = `700 17px ${JP}`; g.fillText('ぜんぶ、ここに。', -cw / 2 + 28, -ch / 2 + 90);
      g.fillStyle = '#2a2420'; g.beginPath(); g.roundRect(-cw * 0.3, ch * 0.02, cw * 0.6, ch * 0.3, ch * 0.15); g.fill();
      for (const sx of [-1, 1]) {
        g.fillStyle = '#eadcb6'; g.beginPath(); g.arc(sx * cw * 0.15, ch * 0.17, ch * 0.1, 0, 7); g.fill();
        g.fillStyle = '#2a2420'; for (let i = 0; i < 6; i++) { g.save(); g.translate(sx * cw * 0.15, ch * 0.17); g.rotate(i * 1.047); g.fillRect(-2, -ch * 0.085, 4, ch * 0.05); g.restore(); }
      }
      g.fillStyle = '#c9b88c'; g.beginPath(); g.moveTo(-cw * 0.36, ch / 2); g.lineTo(-cw * 0.28, ch * 0.34); g.lineTo(cw * 0.28, ch * 0.34); g.lineTo(cw * 0.36, ch / 2); g.closePath(); g.fill();
      g.fillStyle = '#2a2420'; for (const sx of [-0.2, 0, 0.2]) { g.beginPath(); g.arc(sx * cw, ch * 0.43, 5, 0, 7); g.fill(); }
      g.restore();
    };
    cassette(w / 2, 520, 330, 210, -0.07);

    // instant photo
    const photo = (cx, cy, pw, ph, rot) => {
      g.save(); g.translate(cx, cy); g.rotate(rot);
      g.shadowColor = 'rgba(40,24,12,0.4)'; g.shadowBlur = 20; g.shadowOffsetY = 10;
      g.fillStyle = '#fbf7ec'; g.fillRect(-pw / 2, -ph / 2, pw, ph);
      g.shadowColor = 'transparent';
      const ix = -pw / 2 + 18, iy = -ph / 2 + 18, iw = pw - 36, ih = ph - 92;
      const sky = g.createLinearGradient(0, iy, 0, iy + ih); sky.addColorStop(0, '#efc29a'); sky.addColorStop(1, '#f6e4b8');
      g.fillStyle = sky; g.fillRect(ix, iy, iw, ih);
      g.fillStyle = '#b0432c'; g.beginPath(); g.arc(ix + iw * 0.72, iy + ih * 0.3, iw * 0.11, 0, 7); g.fill();
      g.fillStyle = '#4d5a68'; g.beginPath(); g.moveTo(ix - 4, iy + ih); g.lineTo(ix + iw * 0.38, iy + ih * 0.22); g.lineTo(ix + iw * 0.78, iy + ih); g.closePath(); g.fill();
      g.fillStyle = '#f3ead0'; g.beginPath(); g.moveTo(ix + iw * 0.38, iy + ih * 0.22); g.lineTo(ix + iw * 0.3, iy + ih * 0.4); g.lineTo(ix + iw * 0.34, iy + ih * 0.36); g.lineTo(ix + iw * 0.38, iy + ih * 0.42); g.lineTo(ix + iw * 0.43, iy + ih * 0.36); g.lineTo(ix + iw * 0.46, iy + ih * 0.4); g.closePath(); g.fill();
      g.fillStyle = '#7a8a5c'; g.beginPath(); g.moveTo(ix, iy + ih); g.lineTo(ix, iy + ih * 0.82); g.quadraticCurveTo(ix + iw * 0.4, iy + ih * 0.72, ix + iw, iy + ih * 0.86); g.lineTo(ix + iw, iy + ih); g.closePath(); g.fill();
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#3a3026';
      g.font = `700 28px ${JP}`; g.fillText('ふじさん  2026', 0, ph / 2 - 36);
      g.restore();
    };
    photo(w / 2 + 6, 900, 290, 360, 0.07);
    // price badge
    g.save(); g.translate(366, 740);
    g.fillStyle = '#b0432c'; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill();
    g.strokeStyle = '#f6e9c8'; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 52, 0, 7); g.stroke();
    T_('¥0', 0, -6, 46, '#fff6df', MONO, 'center', 700); T_('ぜんぶ無料', 0, 32, 17, '#f6e9c8', JP, 'center');
    g.restore();

    // film strip
    const fy0 = 1150, fh = 150;
    g.save(); g.translate(0, 0);
    g.fillStyle = '#1e1a17'; g.fillRect(0, fy0, w, fh);
    g.fillStyle = '#f2e8cf';
    for (let i = 0; i < 17; i++) { g.beginPath(); g.roundRect(8 + i * 26, fy0 + 9, 14, 18, 3); g.fill(); g.beginPath(); g.roundRect(8 + i * 26, fy0 + fh - 27, 14, 18, 3); g.fill(); }
    const tints = [['#f2c294', '#b0432c'], ['#cfd9d0', '#4d5a68'], ['#f2e0b8', '#7a8a5c'], ['#e8b08a', '#2a2420']];
    for (let i = 0; i < 4; i++) {
      const x = 12 + i * 106;
      const gr = g.createLinearGradient(0, fy0 + 36, 0, fy0 + fh - 36); gr.addColorStop(0, tints[i][0]); gr.addColorStop(1, '#f6ecd4');
      g.fillStyle = gr; g.fillRect(x, fy0 + 36, 94, fh - 72);
      g.fillStyle = tints[i][1]; g.beginPath(); g.moveTo(x, fy0 + fh - 36); g.lineTo(x + 44, fy0 + 60); g.lineTo(x + 94, fy0 + fh - 36); g.closePath(); g.fill();
    }
    g.restore();
    // copy
    T_('ファイルがコインです', w / 2, 1366, 40, '#2a2420', JP, 'center', 800, 400);
    T_('YOUR FILE IS THE COIN', w / 2, 1408, 22, '#b0432c', MONO, 'center', 700);
    T_('画像 · 動画 · 音声 · PDF — すべてブラウザの中で', w / 2, 1452, 20, '#4a4036', JP, 'center', 600, 400);
    g.fillStyle = '#b0432c'; g.fillRect(0, 1500, w, 90);
    T_('kitbag', w / 2, 1545, 46, '#fff6df', JP, 'center', 800);
    // paper grain and wear
    for (let i = 0; i < 2200; i++) { g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(80,60,30,0.05)'; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
    for (let i = 0; i < 14; i++) { g.strokeStyle = 'rgba(255,250,235,0.18)'; g.lineWidth = 1; const x = rnd() * w, y = 800 + rnd() * 700; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 60, y + rnd() * 30); g.stroke(); }
    const dirt = g.createLinearGradient(0, h - 320, 0, h); dirt.addColorStop(0, 'rgba(70,56,36,0)'); dirt.addColorStop(1, 'rgba(70,56,36,0.28)');
    g.fillStyle = dirt; g.fillRect(0, h - 320, w, 320);
    return mapOf(c, true);
  }

  /* ---------- cabinet body (hidden structure behind the fascia) ---------- */
  const front = rounded(-0.73, 0.06, 1.46, 2.17, 0.018);
  front.holes.push(rounded(-0.24, 0.6, 0.48, 0.44, 0.012, new T.Path()));
  front.holes.push(rounded(-0.44, 0.215, 0.88, 0.31, 0.012, new T.Path()));
  slab(front, 0.08, enamel, F - 0.088);
  box(1.44, 2.14, 0.3, enamel, 0, 1.15, -0.2);                                    // back
  for (const s of [-1, 1]) box(0.092, 2.18, 0.62, enamel, s * 0.691, 1.145, -0.04); // side walls, flat to x = 0.737
  box(1.46, 0.08, 0.62, enamel, 0, 2.19, -0.04);                                  // top

  // the front decal: the same outline as the slab, UVs mapped over the whole front
  {
    const sh = rounded(-0.736, 0.054, 1.472, 2.182, 0.024);
    sh.holes.push(rounded(-0.234, 0.606, 0.468, 0.428, 0.012, new T.Path()));
    sh.holes.push(rounded(-0.434, 0.221, 0.868, 0.298, 0.012, new T.Path()));
    const geo = new T.ShapeGeometry(sh, 8);
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - X0) / FWM, (p.getY(i) - 0.054) / FHM);
    const m = new T.Mesh(geo, fascia);
    m.position.z = F + 0.0008; m.castShadow = false; m.receiveShadow = true;
    scene.add(m);
  }

  /* ---------- screen bezel: steel rim, black glass, screws, grille, sensor, status LED ---------- */
  const cy = 1.47;                                                 // screen centre; the bezel is symmetric about it
  ring(-0.692, cy - 0.41, 1.384, 0.82, 0.016, -0.681, cy - 0.4, 1.362, 0.8, 0.01, steel, F + 0.007, 0.001, 0.0025);
  ring(-0.682, cy - 0.401, 1.364, 0.802, 0.012, -0.662, cy - 0.38, 1.324, 0.76, 0.006, glassMat, F + 0.004, 0.001, 0.0025);
  // a thin steel lip just inside the glass frame
  ring(-0.664, cy - 0.382, 1.328, 0.764, 0.007, -0.659, cy - 0.377, 1.318, 0.754, 0.005, darkSteel, F + 0.0055, 0.0005, 0.001);
  {
    const sg = new T.CylinderGeometry(0.0052, 0.0052, 0.003, 12);
    const list = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) list.push({ p: [sx * 0.672, cy + sy * 0.3905, F + 0.0105], r: [Math.PI / 2, 0, 0] });
    instanced(sg, steel, list);
    const slotG = new T.BoxGeometry(0.0072, 0.0011, 0.001);
    instanced(slotG, rubber, list.map((it, i) => ({ p: [it.p[0], it.p[1], F + 0.0123], r: [0, 0, 0.6 + i * 0.9] })));
  }
  // speaker grille: a small plate with rows of slots
  {
    const c = canvas(512, 52), g = c.getContext('2d');
    g.fillStyle = '#1a1816'; g.fillRect(0, 0, 512, 52);
    g.fillStyle = '#2f2c28'; g.beginPath(); g.roundRect(3, 3, 506, 46, 10); g.fill();
    for (let i = 0; i < 30; i++) { g.fillStyle = '#050403'; g.beginPath(); g.roundRect(22 + i * 15.8, 12, 7, 28, 3.5); g.fill(); g.fillStyle = 'rgba(255,240,210,0.16)'; g.fillRect(22 + i * 15.8, 40, 7, 1.5); }
    g.strokeStyle = 'rgba(255,240,210,0.22)'; g.lineWidth = 1.5; g.beginPath(); g.roundRect(3, 3, 506, 46, 10); g.stroke();
    plane(0.16, 0.0163, new T.MeshStandardMaterial({ map: mapOf(c, true), roughness: 0.4, metalness: 0.3 }), 0, cy + 0.3905, F + 0.0083).castShadow = false;
  }
  // light sensor dot (left) and status LED (right)
  bit(new T.CylinderGeometry(0.0062, 0.0062, 0.003, 16), steel, -0.58, cy + 0.3905, F + 0.0092).rotation.x = Math.PI / 2;
  bit(new T.SphereGeometry(0.0043, 12, 8), new T.MeshStandardMaterial({ color: 0x0a1018, roughness: 0.08, metalness: 0.6 }), -0.58, cy + 0.3905, F + 0.0098).scale.z = 0.5;
  bit(new T.CylinderGeometry(0.0072, 0.0072, 0.003, 16), darkSteel, 0.58, cy + 0.3905, F + 0.0092).rotation.x = Math.PI / 2;
  const ledBase = new T.Color(1.0, 0.5, 0.15);
  const ledMat = new T.MeshBasicMaterial({ color: ledBase.clone(), toneMapped: false });
  const ledDot = bit(new T.SphereGeometry(0.0048, 12, 8), ledMat, 0.58, cy + 0.3905, F + 0.0102); ledDot.scale.z = 0.5;
  const halo = (() => {
    const c = canvas(64, 64), g = c.getContext('2d');
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,170,90,1)'); r.addColorStop(0.35, 'rgba(255,130,50,0.35)'); r.addColorStop(1, 'rgba(255,100,30,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
    return new T.MeshBasicMaterial({ map: mapOf(c, true), transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0.4 });
  })();
  plane(0.06, 0.06, halo, 0.58, cy + 0.3905, F + 0.0125).castShadow = false;
  let phase = 0;
  onUpdate((t, busy, dt) => {
    phase += dt * (busy ? 5.2 : 1.7);
    const b = 0.5 + 0.5 * Math.sin(phase);
    ledMat.color.copy(ledBase).multiplyScalar(busy ? 1.7 + 1.4 * b : 0.8 + 1.5 * b);
    halo.opacity = busy ? 0.35 + 0.4 * b : 0.15 + 0.3 * b;
  });

  /* ---------- front trim: edges, header frame, corner caps, hinges, lock ---------- */
  for (const s of [-1, 1]) {
    cyl(0.0088, 2.16, steel, s * 0.7275, 1.145, F - 0.004, undefined, 12).castShadow = false;                     // rounded steel edge
    bx(0.04, 0.034, 0.045, darkSteel, s * 0.7185, 2.218, F - 0.0125);                                              // top corner caps
    bx(0.04, 0.034, 0.045, darkSteel, s * 0.7185, 0.077, F - 0.0125);                                              // bottom corner caps
    bx(0.014, 0.3, 0.012, steel, s * 0.697, 2.054, F + 0.002);                                                     // header frame, sides
  }
  bx(1.42, 0.014, 0.014, steel, 0, 2.208, F + 0.002);                                                              // header frame, top
  bx(1.4, 0.008, 0.006, steel, 0, 1.8895, F + 0.0015);                                                             // header frame, base
  // three hinges on the left edge of the door
  for (const y of [0.22, 0.85, 1.5]) {
    bx(0.032, 0.095, 0.0025, steel, -0.708, y, F + 0.0013);
    cyl(0.0068, 0.1, steel, -0.708, y, F + 0.003, undefined, 10).castShadow = false;
    const hs = instanced(new T.CylinderGeometry(0.0034, 0.0034, 0.002, 8), darkSteel, [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ p: [-0.708 + a * 0.011, y + b * 0.034, F + 0.0033], r: [Math.PI / 2, 0, 0] }))));
    hs.name = 'hinge screws';
  }
  // key lock beside the price strip: steel plate, brass cylinder, key slot
  ring(0.614, 0.6465, 0.056, 0.043, 0.008, 0.62, 0.652, 0.044, 0.031, 0.005, steel, F + 0.0012, 0.0008, 0.0014);
  bit(new T.CylinderGeometry(0.0125, 0.0125, 0.005, 20), darkSteel, 0.642, 0.668, F + 0.0035).rotation.x = Math.PI / 2;
  bit(new T.CylinderGeometry(0.0098, 0.0098, 0.005, 20), brass, 0.642, 0.668, F + 0.0052).rotation.x = Math.PI / 2;
  bx(0.0022, 0.0125, 0.002, rubber, 0.642, 0.668, F + 0.0082).rotation.z = 0.35;
  for (const dx of [-0.019, 0.019]) bit(new T.CylinderGeometry(0.0028, 0.0028, 0.002, 8), darkSteel, 0.642 + dx, 0.668, F + 0.0032).rotation.x = Math.PI / 2;

  /* ---------- roof with drip edge and vents ---------- */
  bx(1.49, 0.01, 0.69, darkSteel, 0, 2.237, 0.0);
  box(1.5, 0.022, 0.72, roofMat, 0, 2.253, 0.015);
  bx(1.5, 0.018, 0.01, steel, 0, 2.2395, 0.37);                                                                      // drip edge, front
  for (const s of [-1, 1]) bx(0.01, 0.018, 0.72, steel, s * 0.745, 2.2395, 0.015);                                   // drip edges, sides
  bx(1.5, 0.016, 0.012, darkSteel, 0, 2.2385, -0.345);                                                              // back
  instanced(new T.BoxGeometry(0.84, 0.006, 0.02), darkSteel, Array.from({ length: 10 }, (_, i) => ({ p: [0, 2.267, -0.2 + i * 0.03] })));
  bx(0.9, 0.003, 0.34, rubber, 0, 2.2645, -0.06);

  /* ---------- plinth and feet ---------- */
  box(1.42, 0.04, 0.62, dark, 0, 0.04, 0.01);
  bx(1.4, 0.007, 0.012, steel, 0, 0.0565, 0.323);                                                                  // kick trim
  const foots = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) foots.push({ p: [sx * 0.6, 0.01, sz * 0.22] });
  instanced(new T.CylinderGeometry(0.03, 0.034, 0.02, 14), rubber, foots);

  /* ---------- sides ---------- */
  const advert = new T.MeshStandardMaterial({ map: advertTexture(), roughness: 0.3, metalness: 0.0 });
  const slatGeo = new T.BoxGeometry(0.012, 0.015, 0.42);
  const slats = [];
  for (const s of [-1, 1]) {
    const side = new T.Mesh(new T.PlaneGeometry(SWM, FHM), sideMaterial(s));
    side.rotation.y = s * Math.PI / 2;
    side.position.set(s * 0.7372, 1.145, (SZ0 + SZ1) / 2);
    side.castShadow = false; side.receiveShadow = true;
    scene.add(side);
    // the advert in a steel frame
    const az = -0.043, ay = 1.25;
    const ad = plane(0.44, 1.59, advert, s * 0.7385, ay, az);
    ad.rotation.y = s * Math.PI / 2; ad.castShadow = false;
    for (const dz of [-0.2285, 0.2285]) bx(0.009, 1.62, 0.012, steel, s * 0.7395, ay, az + dz);
    for (const dy of [-0.805, 0.805]) bx(0.009, 0.012, 0.469, steel, s * 0.7395, ay + dy, az);
    // louvred vent low at the back
    for (let i = 0; i < 7; i++) slats.push({ p: [s * 0.7395, 0.12 + i * 0.035, -0.055], r: [0, 0, -s * 0.55] });
    // steel edge where the side meets the front
    bx(0.01, 2.14, 0.012, steel, s * 0.7385, 1.145, SZ1 - 0.004);
  }
  instanced(slatGeo, darkSteel, slats);
}
