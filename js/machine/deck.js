// The control deck either side of the window: how-to card, file slot, card reader and price strip.
// Fixed by the code in street.js: the LCD readout at (-0.49, 0.855) 0.31 x 0.091, and the coin slot at (0.425, 0.82). Decorate around them, do not move them.
// Everything here is built from primitives and canvas textures. Positions are in the machine's own space:
// x runs left to right across the front, y is height from the ground, z comes out of the front face (ctx.F).
import * as T from '../../vendor/three.js';

export function buildDeck(ctx) {
  const { F, enamel, dark, chrome, std, box, plane, cyl, label, tex, JP, MONO, onUpdate } = ctx;
  const INK = '#2a2420', VERM = '#b0432c', IVORY = '#fbf4e2', AMBER = '#ffc878';

  // plain print on the enamel, drawn with its own helper so letter spacing is easy
  const put = (g, str, x, y, size, color, o = {}) => {
    g.font = `${o.weight || 700} ${size}px ${o.font || JP}`;
    g.letterSpacing = `${o.spacing || 0}px`;
    g.fillStyle = color; g.textAlign = o.align || 'center'; g.textBaseline = 'middle';
    g.fillText(str, x, y, o.max || 1e9);
    g.letterSpacing = '0px';
  };
  // a steel bezel behind a printed card (its front sits just below the card, at F + 0.006)
  const bezel = (w, h, x, y) => {
    box(w + 0.012, h + 0.012, 0.005, chrome, x, y, F + 0.0025);
    box(w + 0.004, h + 0.004, 0.005, dark, x, y, F + 0.003);
  };
  const lamp = (c, k) => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), toneMapped: false });
  const screw = (x, y) => {
    const s = cyl(0.0042, 0.004, chrome, x, y, F + 0.008, undefined, 8); s.rotation.x = Math.PI / 2;
  };
  const CARD = F + 0.0075;

  /* ---------- left of the window ---------- */
  // greeting plate above the readout, with a speaker grille at its right end
  bezel(0.25, 0.042, -0.535, 1.012);
  label(0.25, 0.042, -0.535, 1.012, (g, w, h) => {
    g.fillStyle = '#a93a24'; g.fillRect(0, 0, w, h);
    put(g, 'いらっしゃいませ', w * 0.5, h * 0.4, h * 0.46, IVORY, { max: w * 0.9, spacing: 2 });
    put(g, 'WELCOME  ·  PLEASE TOUCH THE SCREEN', w * 0.5, h * 0.8, h * 0.2, '#ffd9b6', { font: MONO, spacing: 1, max: w * 0.92 });
  }, { z: CARD });
  // speaker grille: a dark plate with rows of slits
  box(0.075, 0.042, 0.006, dark, -0.335, 1.012, F + 0.003);
  label(0.065, 0.032, -0.335, 1.012, (g, w, h) => {
    g.fillStyle = '#0d0b09'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a433a';
    for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) {
      g.beginPath(); g.arc(w * (0.15 + c * 0.235), h * (0.12 + r * 0.19), h * 0.055, 0, 7); g.fill();
    }
  }, { z: F + 0.0068 });

  // how-to card in a steel bezel
  bezel(0.34, 0.17, -0.49, 0.68);
  label(0.34, 0.17, -0.49, 0.68, (g, w, h) => {
    g.fillStyle = '#fbf6e8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#211b16'; g.fillRect(0, 0, w, h * 0.2);
    put(g, 'ご利用方法', w * 0.2, h * 0.1, h * 0.13, IVORY, { max: w * 0.3 });
    put(g, 'HOW TO USE', w * 0.7, h * 0.1, h * 0.095, '#e6cfa6', { font: MONO, spacing: 2, max: w * 0.4 });
    const steps = [['ファイルを入れる', 'Insert your file'], ['処理を待つ', 'Wait a moment'], ['受け取る', 'Take it below']];
    steps.forEach(([jp, en], i) => {
      const y = h * (0.37 + i * 0.245);
      g.fillStyle = VERM; g.beginPath(); g.arc(w * 0.095, y, h * 0.088, 0, 7); g.fill();
      put(g, String(i + 1), w * 0.095, y + 1, h * 0.12, '#fff', { weight: 800, font: MONO });
      put(g, jp, w * 0.19, y - h * 0.035, h * 0.115, INK, { align: 'left', max: w * 0.55 });
      put(g, en, w * 0.19, y + h * 0.075, h * 0.07, '#6a5e50', { align: 'left', font: MONO, max: w * 0.55 });
      // little pictograms on the right: arrow, dots, tray
      g.strokeStyle = VERM; g.fillStyle = VERM; g.lineWidth = h * 0.02; g.lineCap = 'round';
      const px = w * 0.86;
      if (i === 0) { g.beginPath(); g.moveTo(px, y - h * 0.06); g.lineTo(px, y + h * 0.06); g.moveTo(px - h * 0.04, y + h * 0.02); g.lineTo(px, y + h * 0.065); g.lineTo(px + h * 0.04, y + h * 0.02); g.stroke(); }
      if (i === 1) { for (let k = -1; k <= 1; k++) { g.beginPath(); g.arc(px + k * h * 0.05, y, h * 0.018, 0, 7); g.fill(); } }
      if (i === 2) { g.beginPath(); g.moveTo(px - h * 0.06, y - h * 0.02); g.lineTo(px - h * 0.05, y + h * 0.05); g.lineTo(px + h * 0.05, y + h * 0.05); g.lineTo(px + h * 0.06, y - h * 0.02); g.stroke(); }
      if (i < 2) { g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(w * 0.05, y + h * 0.12, w * 0.9, 1); }
    });
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 2; g.strokeRect(1, 1, w - 2, h - 2);
  }, { z: CARD, px: 1800 });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) screw(-0.49 + sx * 0.176, 0.68 + sy * 0.0915);

  /* ---------- right of the window ---------- */
  // file slot: bevelled steel lips round a deep black mouth with a lit arrow
  const SX = 0.425, SY = 1.0;
  box(0.25, 0.082, 0.01, chrome, SX, SY, F + 0.005);
  box(0.23, 0.062, 0.012, dark, SX, SY, F + 0.006);                 // recess
  box(0.205, 0.034, 0.014, std(0x050403, { roughness: 0.9 }), SX, SY, F + 0.007); // mouth
  box(0.205, 0.0035, 0.018, chrome, SX, SY + 0.019, F + 0.0085);    // top lip
  box(0.205, 0.0035, 0.018, chrome, SX, SY - 0.019, F + 0.0085);    // bottom lip
  const arrowMat = new T.MeshBasicMaterial({
    transparent: true, toneMapped: false, color: new T.Color(AMBER).multiplyScalar(1.5),
    map: tex(320, 64, (g, w, h) => {
      g.fillStyle = AMBER;
      for (let i = 0; i < 4; i++) {
        const x = w * (0.18 + i * 0.2);
        g.beginPath(); g.moveTo(x, h * 0.2); g.lineTo(x + w * 0.1, h * 0.5); g.lineTo(x, h * 0.8); g.lineTo(x + w * 0.03, h * 0.8); g.lineTo(x + w * 0.13, h * 0.5); g.lineTo(x + w * 0.03, h * 0.2); g.fill();
      }
    }),
  });
  plane(0.18, 0.026, arrowMat, SX, SY, F + 0.0145);
  label(0.25, 0.026, SX, 0.947, (g, w, h) => {
    put(g, 'ファイル投入口', w * 0.3, h * 0.5, h * 0.7, INK, { max: w * 0.5 });
    put(g, 'FILE SLOT  ▲', w * 0.77, h * 0.5, h * 0.5, '#5d5144', { font: MONO, max: w * 0.4, spacing: 1 });
  }, { z: CARD });

  // button cluster: three recessed round buttons in a small housing
  const BX = 0.612;
  box(0.1, 0.05, 0.006, dark, BX, 1.0, F + 0.003);
  box(0.108, 0.058, 0.004, chrome, BX, 1.0, F + 0.002);
  label(0.1, 0.012, BX, 0.968, (g, w, h) => {
    ['JP', 'EN', '?'].forEach((s, i) => put(g, s, w * (0.2 + i * 0.3), h * 0.5, h * 0.9, INK, { font: MONO, weight: 800 }));
  }, { z: CARD });
  [0.2, 0.5, 0.8].forEach((u, i) => {
    const bx = BX - 0.05 + u * 0.1;
    cyl(0.0125, 0.004, dark, bx, 1.004, F + 0.0065, undefined, 16).rotation.x = Math.PI / 2;
    const c = cyl(0.0095, 0.006, std(i === 0 ? 0xb0432c : 0xe9e1cf, { roughness: 0.4 }), bx, 1.004, F + 0.0085, undefined, 16);
    c.rotation.x = Math.PI / 2;
  });

  // IC card reader: blue panel with wave icon and a blinking status LED
  bezel(0.12, 0.16, 0.605, 0.795);
  label(0.12, 0.16, 0.605, 0.795, (g, w, h) => {
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#1b5aa6'); bg.addColorStop(1, '#0e3a78');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#bfe6ff'; g.lineWidth = w * 0.028; g.lineCap = 'round';
    for (let k = 1; k < 4; k++) { g.beginPath(); g.arc(w * 0.32, h * 0.36, k * w * 0.12, -0.85, 0.85); g.stroke(); }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(w * 0.32, h * 0.36, w * 0.03, 0, 7); g.fill();
    put(g, 'タッチ', w * 0.5, h * 0.7, h * 0.13, '#fff', { max: w * 0.8 });
    put(g, 'IC CARD', w * 0.5, h * 0.86, h * 0.075, '#bfe6ff', { font: MONO, spacing: 1, max: w * 0.8 });
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, 0, w, h * 0.06);
  }, { z: CARD, lit: true });
  const ledMat = lamp(0x40ff90, 1.8);
  cyl(0.0075, 0.002, dark, 0.646, 0.856, F + 0.0075, undefined, 16).rotation.x = Math.PI / 2;
  cyl(0.0048, 0.002, ledMat, 0.646, 0.856, F + 0.0085, undefined, 16).rotation.x = Math.PI / 2;

  /* ---------- lower right: return lever, price strip, stickers ---------- */
  // coin return: a steel ring with a vermilion push cap
  cyl(0.027, 0.008, chrome, 0.299, 0.668, F + 0.005, undefined, 24).rotation.x = Math.PI / 2;
  cyl(0.021, 0.01, dark, 0.299, 0.668, F + 0.007, undefined, 24).rotation.x = Math.PI / 2;
  cyl(0.016, 0.012, std(0xb0432c, { roughness: 0.35 }), 0.299, 0.668, F + 0.01, undefined, 20).rotation.x = Math.PI / 2;
  label(0.074, 0.018, 0.299, 0.628, (g, w, h) => put(g, '返却 RETURN', w / 2, h / 2, h * 0.72, INK, { max: w * 0.96 }), { z: CARD });

  // price strip: black glass with warm amber LED print
  const priceMat = new T.MeshBasicMaterial({
    transparent: true, toneMapped: false, color: new T.Color(1.35, 1.35, 1.35),
    map: tex(750, 150, (g, w, h) => {
      g.fillStyle = '#0d0a07'; g.fillRect(0, 0, w, h);
      g.shadowColor = AMBER; g.shadowBlur = 14;
      put(g, '無料', w * 0.15, h * 0.5, h * 0.5, AMBER, { weight: 900 });
      put(g, 'FREE', w * 0.425, h * 0.5, h * 0.42, AMBER, { weight: 800, font: MONO, spacing: 3, max: w * 0.23 });
      put(g, '¥0', w * 0.75, h * 0.5, h * 0.72, '#ffe0a8', { weight: 800, font: MONO });
      g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,200,120,0.35)'; g.fillRect(w * 0.285, h * 0.2, 2, h * 0.6); g.fillRect(w * 0.56, h * 0.2, 2, h * 0.6);
    }),
  });
  box(0.26, 0.056, 0.006, chrome, 0.47, 0.668, F + 0.002);
  box(0.252, 0.048, 0.007, dark, 0.47, 0.668, F + 0.003);
  plane(0.24, 0.05, priceMat, 0.47, 0.668, F + 0.0075).scale.y = 0.88;

  // hologram inspection sticker: iridescent disc
  const holo = new T.MeshBasicMaterial({
    transparent: true, toneMapped: false, color: new T.Color(1.0, 1.0, 1.0),
    map: tex(256, 256, (g, w, h) => {
      const r = w / 2;
      const base = g.createConicGradient(0, r, r);
      ['#7be0ff', '#b18bff', '#ff9bd4', '#ffe38a', '#8dffb8', '#7be0ff'].forEach((c, i, a) => base.addColorStop(i / (a.length - 1), c));
      g.fillStyle = base; g.beginPath(); g.arc(r, r, r - 3, 0, 7); g.fill();
      const sh = g.createLinearGradient(0, 0, w, h);
      sh.addColorStop(0, 'rgba(255,255,255,0.7)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(255,255,255,0.35)');
      g.fillStyle = sh; g.beginPath(); g.arc(r, r, r - 3, 0, 7); g.fill();
      g.strokeStyle = 'rgba(40,40,70,0.7)'; g.lineWidth = 6; g.beginPath(); g.arc(r, r, r - 4, 0, 7); g.stroke();
      g.beginPath(); g.arc(r, r, r * 0.62, 0, 7); g.lineWidth = 3; g.stroke();
      put(g, '検', r, r * 0.8, r * 0.42, '#1a2240', { weight: 900 });
      put(g, 'OK', r, r * 1.3, r * 0.3, '#1a2240', { weight: 800, font: MONO });
    }),
  });
  plane(0.05, 0.05, holo, 0.61, 0.921, F + 0.0075);
  // warning sticker: yellow triangle and a line of text
  label(0.095, 0.036, 0.47, 0.606, (g, w, h) => {
    g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#17120c'; g.fillRect(0, 0, w, h * 0.09); g.fillRect(0, h * 0.91, w, h * 0.09);
    g.beginPath(); g.moveTo(w * 0.13, h * 0.2); g.lineTo(w * 0.23, h * 0.78); g.lineTo(w * 0.03, h * 0.78); g.closePath(); g.fill();
    g.fillStyle = '#f2c230'; g.fillRect(w * 0.12, h * 0.4, w * 0.02, h * 0.2); g.fillRect(w * 0.12, h * 0.65, w * 0.02, h * 0.07);
    put(g, '大容量注意', w * 0.63, h * 0.38, h * 0.3, '#17120c', { max: w * 0.66 });
    put(g, 'BIG FILES: WAIT', w * 0.63, h * 0.7, h * 0.2, '#17120c', { font: MONO, max: w * 0.68 });
  }, { z: CARD });

  // gentle life: the arrow pulses, the reader LED blinks slowly, the sticker catches light
  onUpdate((t, busy) => {
    const p = 0.5 + 0.5 * Math.sin(t * (busy ? 7 : 2.4));
    arrowMat.color.setScalar(0.9 + 1.1 * p);
    ledMat.color.setRGB(0.3, 1.8, 0.7).multiplyScalar(Math.sin(t * 2.6) > 0.55 ? 1 : 0.18);
    holo.color.setScalar(0.85 + 0.25 * Math.sin(t * 0.8));
    priceMat.color.setScalar(1.3 + 0.08 * Math.sin(t * 1.1));
  });
}
