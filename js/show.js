// The window in the middle of the machine. Each kind of file gets its own small mechanism while it is processed:
//   bgremove  a print under a lamp carriage that rides two brass rails and clears the background
//   image     a print that develops as the carriage comes down
//   doc       a typed sheet, copied the same way        table  a ruled sheet
//   mp3       a cassette on a deck, with a needle gauge for progress
//   flac      a turntable, with the arm working inwards
//   video     film running between two reels, past a lit gate
// The same objects, made smaller, are what comes out in the tray.
// Nothing here casts real shadows (the street redraws those rarely); soft painted shadows stand in.
import * as T from '../vendor/three.js';

const JP = '"Noto Sans JP", "Yu Gothic", sans-serif';
const MONO = '"Geist Mono", ui-monospace, monospace';

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw?.(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.5, ...o });
// printed things are unlit so they stay readable, dimmed a touch so bloom leaves them alone
const ink = (map, o = {}) => new T.MeshBasicMaterial({ map, color: 0xd6cfc2, toneMapped: false, ...o });

function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
const box = (p, w, h, d, mat, x, y, z) => mesh(p, new T.BoxGeometry(w, h, d), mat, x, y, z);
const plane = (p, w, h, mat, x, y, z) => mesh(p, new T.PlaneGeometry(w, h), mat, x, y, z);
/** A disc facing the viewer. */
function disc(p, r, d, mat, x, y, z, seg = 40) {
  const m = mesh(p, new T.CylinderGeometry(r, r, d, seg), mat, x, y, z);
  m.rotation.x = Math.PI / 2;
  return m;
}

/** Draws `picture` covering a rectangle. */
function cover(g, picture, x, y, w, h) {
  const k = Math.max(w / picture.width, h / picture.height);
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.drawImage(picture, x + (w - picture.width * k) / 2, y + (h - picture.height * k) / 2, picture.width * k, picture.height * k);
  g.restore();
}
function words(g, text, x, y, max, size, color = '#1d1712', font = MONO) {
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  do { g.font = `700 ${size}px ${font}`; size -= 2; } while (g.measureText(text).width > max && size > 10);
  g.fillText(text, x, y);
}

/* ---------- shared finishes; made fresh each time, so throwing an object away never touches another ---------- */
const brass = () => std(0xc0a263, { metalness: 0.9, roughness: 0.32 });
const steel = () => std(0xc9c4ba, { metalness: 0.9, roughness: 0.28 });
const enamel = () => std(0xe2d9c4, { metalness: 0.15, roughness: 0.36 });
const rubber = () => std(0x2b2521, { roughness: 0.75 });
const walnut = () => std(0x3b2517, { roughness: 0.55 });
const vermilion = (glow = 0.35) => std(0xc8472f, { roughness: 0.3, emissive: 0xc8472f, emissiveIntensity: glow });

function rounded(w, h, r, path = new T.Shape()) {
  const x = -w / 2, y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r); path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
  return path;
}
/** A rounded block with a small bevel; its front face is at z. */
function block(p, w, h, d, r, mat, x, y, z) {
  const b = Math.min(0.004, d / 3);
  const geo = new T.ExtrudeGeometry(rounded(w - b * 2, h - b * 2, r), { depth: d - b * 2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 8 });
  return mesh(p, geo, mat, x, y, z - d + b);
}
/** A rod lying left to right. */
function rod(p, r, len, mat, x, y, z) {
  const m = mesh(p, new T.CylinderGeometry(r, r, len, 24), mat, x, y, z);
  m.rotation.z = Math.PI / 2;
  return m;
}
/** A slotted screw head. */
function screw(p, x, y, z, turn = 0.6, r = 0.0055) {
  disc(p, r, 0.003, steel(), x, y, z, 16);
  box(p, r * 1.5, r * 0.28, 0.001, rubber(), x, y, z + 0.0018).rotation.z = turn;
}
/** A soft painted shadow for something w by h. */
function shadow(p, w, h, x, y, z, strength = 0.55, soft = 0.025) {
  const W = w + soft * 2, H = h + soft * 2, px = 500;
  const tex = canvas(Math.round(W * px), Math.round(H * px), (g, cw, ch) => {
    // drawn far off the canvas, so only its blurred shadow lands on it
    g.shadowColor = `rgba(8,4,1,${strength})`; g.shadowBlur = soft * px; g.shadowOffsetX = 2000;
    g.fillStyle = '#000';
    g.beginPath(); g.roundRect(soft * px - 2000, soft * px, cw - soft * px * 2, ch - soft * px * 2, 8); g.fill();
  });
  return plane(p, W, H, new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }), x, y, z);
}
/** A round pool of warm light, added onto whatever is behind it. */
function glow(p, w, h, x, y, z, strength = 0.5, color = '255,196,128') {
  const tex = canvas(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, `rgba(${color},1)`); r.addColorStop(0.45, `rgba(${color},.38)`); r.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  });
  return plane(p, w, h, new T.MeshBasicMaterial({ map: tex, transparent: true, opacity: strength, depthWrite: false, blending: T.AdditiveBlending }), x, y, z);
}
/** Seconds since the last frame, kept sane. */
function clock() {
  let last = 0;
  return (t) => { const dt = Math.max(0, Math.min(0.05, t - last)); last = t; return dt; };
}
/** Our own small copy: the caller closes its bitmap, and things are repainted later. */
function keep(p) {
  if (!p) return null;
  const c = document.createElement('canvas');
  const k = Math.min(1, 640 / Math.max(p.width, p.height));
  c.width = Math.max(1, Math.round(p.width * k)); c.height = Math.max(1, Math.round(p.height * k));
  c.getContext('2d').drawImage(p, 0, 0, c.width, c.height);
  return c;
}

/* ---------- the print: picture, document or table ---------- */

/** What goes on a print when there is no picture: a little woodblock view. */
function view(g, x, y, w, h) {
  const sky = g.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, '#d9a676'); sky.addColorStop(0.7, '#efdcb6');
  g.fillStyle = sky; g.fillRect(x, y, w, h);
  g.fillStyle = '#c8472f'; g.beginPath(); g.arc(x + w * 0.7, y + h * 0.27, Math.min(w, h) * 0.12, 0, 7); g.fill();
  const hill = (color, pts) => { g.fillStyle = color; g.beginPath(); pts.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](x + w * a, y + h * b)); g.fill(); };
  hill('#566079', [[-0.05, 0.82], [0.4, 0.36], [0.52, 0.36], [1.02, 0.82]]);
  hill('#f4ecdc', [[0.3, 0.465], [0.4, 0.36], [0.52, 0.36], [0.63, 0.465], [0.55, 0.45], [0.5, 0.5], [0.43, 0.445], [0.37, 0.48]]);
  hill('#3d4257', [[0, 0.8], [0.3, 0.68], [0.62, 0.82], [1, 0.7], [1, 1], [0, 1]]);
  g.strokeStyle = 'rgba(244,236,220,.5)'; g.lineWidth = Math.max(2, h * 0.008);
  for (let i = 0; i < 6; i++) { const yy = y + h * (0.85 + i * 0.025), xx = x + w * ((i * 0.37) % 0.7); g.beginPath(); g.moveTo(xx, yy); g.lineTo(xx + w * 0.25, yy); g.stroke(); }
}
/** Rows of type that are only strokes: a page, not something to read. */
function typed(g, x, y, w, h) {
  g.fillStyle = '#2b231c'; g.fillRect(x, y + h * 0.04, w * 0.58, h * 0.055);
  g.fillStyle = '#c8472f'; g.fillRect(x, y + h * 0.125, w * 0.16, h * 0.014);
  g.fillStyle = '#6d6357';
  for (let i = 0, yy = y + h * 0.2; yy < y + h - 8; i++, yy += h * 0.052) {
    if (i % 5 === 4) continue;
    for (let xx = x, n = 0; xx < x + w * (i % 5 === 3 ? 0.55 : 0.97); n++) {
      const len = w * (0.05 + ((i * 7 + n * 13) % 9) * 0.012);
      g.fillRect(xx, yy, Math.min(len, x + w - xx), h * 0.02); xx += len + w * 0.022;
    }
  }
}
function ruled(g, x, y, w, h) {
  const rows = 9, cols = [0, 0.34, 0.56, 0.78, 1], rh = h / rows;
  g.fillStyle = '#d9c9a2'; g.fillRect(x, y, w, rh);
  g.fillStyle = 'rgba(176,160,128,.18)';
  for (let r = 2; r < rows; r += 2) g.fillRect(x, y + r * rh, w, rh);
  for (let r = 0; r < rows; r++) for (let c = 0; c < 4; c++) {
    const cw = (cols[c + 1] - cols[c]) * w, len = cw * (0.35 + ((r * 5 + c * 3) % 5) * 0.1);
    g.fillStyle = r ? '#6d6357' : '#2b231c';
    g.fillRect(x + cols[c] * w + (c ? cw - len - 10 : 10), y + r * rh + rh * 0.4, len, rh * 0.22);
  }
  g.fillStyle = '#8f8270';
  for (let r = 0; r <= rows; r++) g.fillRect(x, y + r * rh - 1, w, r === 1 ? 4 : 2);
  for (const c of cols) g.fillRect(x + c * w - 1, y, 2, h);
}

const PRINT_VERT = `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// undeveloped below the lamp, developed above it; the lamp lights the paper around itself and its bar shades it
const PRINT_FRAG = `
  uniform sampler2D uBase, uDone;
  uniform vec4 uArea;            // the picture inside the paper: x0, y0, x1, y1
  uniform vec2 uSize;            // the sheet, in metres
  uniform float uFront, uLamp, uOn, uMix, uCut;
  uniform vec3 uPaper, uSepia;
  varying vec2 vUv;
  void main() {
    vec3 col = texture2D(uBase, vUv).rgb;
    vec2 q = (vUv - uArea.xy) / (uArea.zw - uArea.xy);
    float inside = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
    float ahead = 1.0 - smoothstep(uFront - 0.025, uFront + 0.025, vUv.y);   // below the lamp
    if (uCut < 0.5) {
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 latent = mix(uPaper, uSepia, clamp((1.0 - lum) * 0.42 + 0.04, 0.0, 1.0));
      col = mix(col, latent, ahead * inside);
      float wet = exp(-pow((vUv.y - uFront) / 0.06, 2.0)) * inside * uOn;    // the band still coming up
      col = mix(col, col * vec3(1.12, 0.86, 0.6), wet * 0.6);
    } else {
      vec2 c = floor(q * (uArea.zw - uArea.xy) * uSize / 0.016);
      vec3 check = mix(vec3(0.76, 0.72, 0.64), vec3(0.55, 0.51, 0.44), mod(c.x + c.y, 2.0));
      float outside = smoothstep(0.85, 1.15, length((q - vec2(0.5, 0.42)) / vec2(0.4, 0.55)));
      col = mix(col, check, outside * (1.0 - ahead) * inside * uOn);
    }
    col = mix(col, texture2D(uDone, vUv).rgb, uMix);
    // light and shade
    float d = (vUv.y - uLamp) * uSize.y;
    float light = exp(-pow(d / 0.045, 2.0)) * uOn;
    float shade = exp(-pow((d + 0.024) / 0.009, 2.0)) * uOn;
    vec2 e = min(vUv, 1.0 - vUv) * uSize;
    float edge = smoothstep(0.0, 0.012, min(e.x, e.y));
    col *= mix(0.8, 1.0, edge) * (0.62 + 0.1 * vUv.y - 0.12 * uOn) * (1.0 - shade * 0.35);
    col += col * vec3(1.0, 0.82, 0.55) * light * 0.75 + vec3(0.09, 0.055, 0.022) * light;
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }`;

/** A print standing in the machine. mode: 'develop' and 'sheet' bring the page up; 'cut' clears the background. */
function print(picture, ext, mode, draw = view) {
  const source = keep(picture);
  const sheet = mode === 'sheet';
  const aspect = sheet ? 0.72 : source ? Math.max(0.68, Math.min(1.4, source.width / source.height)) : 0.8;
  const m = 0.013, foot = 0.043;
  const ih = Math.min(0.34 - m - foot, (0.34 - m * 2) / aspect), iw = ih * aspect;
  const w = iw + m * 2, h = ih + m + foot, px = 1400;
  const W = Math.round(w * px), H = Math.round(h * px);
  const area = [m * px, m * px, iw * px, ih * px];

  function face(pic, cleared) {
    return canvas(W, H, (g) => {
      g.fillStyle = '#f6efdf'; g.fillRect(0, 0, W, H);
      const [x, y, aw, ah] = area;
      if (cleared) {
        for (let j = 0; j * 22 < ah; j++) for (let i = 0; i * 22 < aw; i++) { g.fillStyle = (i + j) % 2 ? '#c4bdae' : '#e4ded0'; g.fillRect(x + i * 22, y + j * 22, Math.min(22, aw - i * 22), Math.min(22, ah - j * 22)); }
      }
      if (sheet) draw(g, x + 22, y + 10, aw - 44, ah - 24);
      else if (pic) cover(g, pic, x, y, aw, ah);
      else view(g, x, y, aw, ah);
      if (!sheet) { g.strokeStyle = 'rgba(40,28,16,.35)'; g.lineWidth = 2; g.strokeRect(x, y, aw, ah); }
      words(g, ext, W / 2, H - foot * px * 0.54, iw * px, 30, '#3a2e22');
    });
  }
  const base = face(source, false);
  let done = base;
  const u = {
    uBase: { value: base }, uDone: { value: base },
    uArea: { value: new T.Vector4(m / w, foot / h, 1 - m / w, 1 - m / h) },
    uSize: { value: new T.Vector2(w, h) },
    uFront: { value: -0.2 }, uLamp: { value: 1 }, uOn: { value: 0 }, uMix: { value: 0 }, uCut: { value: mode === 'cut' ? 1 : 0 },
    uPaper: { value: new T.Color(0xf1e7d0) }, uSepia: { value: new T.Color(0x7a5836) },
  };
  const group = new T.Group();
  const card = std(0xded5c0, { roughness: 0.8 });
  box(group, w, h, 0.004, card, 0, 0, -0.0026);
  const mat = new T.ShaderMaterial({ uniforms: u, vertexShader: PRINT_VERT, fragmentShader: PRINT_FRAG, toneMapped: false });
  mat.userData.textures = () => [u.uBase.value, u.uDone.value];
  plane(group, w, h, mat, 0, 0, 0);

  /* the mechanism: rails, rollers and the lamp carriage. It stays behind when the print is dropped. */
  const rig = new T.Group();
  const RX = 0.217;
  shadow(rig, w, h, 0.014, -0.018, -0.05, 0.6);
  for (const s of [-1, 1]) {
    mesh(rig, new T.CylinderGeometry(0.0065, 0.0065, 0.43, 16), brass(), s * RX, 0, 0.022);
    for (const e of [-1, 1]) {
      block(rig, 0.034, 0.024, 0.02, 0.006, enamel(), s * RX, e * 0.198, 0.036);
      screw(rig, s * RX, e * 0.198, 0.037, s * e * 0.7);
    }
  }
  const rollers = [-1, 1].map((e) => {
    const y = e * (h / 2 + 0.004);
    for (const s of [-1, 1]) block(rig, 0.018, 0.034, 0.03, 0.005, brass(), s * (w / 2 + 0.016), y, 0.018);
    const r = new T.Group();
    r.position.set(0, y, 0.008);
    rig.add(r);
    rod(r, 0.0105, w + 0.014, rubber(), 0, 0, 0);
    rod(r, 0.0035, w + 0.052, steel(), 0, 0, 0);
    // marks that show it turning
    for (const s of [-1, 1]) box(r, 0.006, 0.019, 0.019, brass(), s * (w / 2 + 0.004), 0, 0);
    return r;
  });
  const carriage = new T.Group();
  carriage.position.z = 0.028;
  rig.add(carriage);
  glow(carriage, 0.52, 0.17, 0, -0.012, -0.09, 0.3);
  block(carriage, 0.4, 0.021, 0.022, 0.009, enamel(), 0, 0.006, 0.014);
  box(carriage, 0.37, 0.0025, 0.002, brass(), 0, 0.011, 0.0145);
  const tube = new T.MeshBasicMaterial({ color: 0xffe3b8, toneMapped: false });
  rod(carriage, 0.0032, Math.min(0.37, w + 0.05), tube, 0, -0.0065, 0.006);
  const spill = glow(carriage, Math.min(0.44, w + 0.14), 0.05, 0, -0.009, 0.016, 0.22);
  for (const s of [-1, 1]) {
    block(carriage, 0.035, 0.044, 0.034, 0.008, brass(), s * RX, 0.002, 0.021);
    for (const e of [-1, 1]) screw(carriage, s * RX, 0.002 + e * 0.013, 0.022, e * 0.5, 0.004);
  }
  const pilot = vermilion(0.15);
  mesh(carriage, new T.SphereGeometry(0.0055, 16, 10), pilot, 0.179, 0.006, 0.015);

  const top = h / 2 + 0.03;
  let y = top, shownMix = 0, revealedAt = 0, turn = 0;
  const step = clock();
  const act = {
    group, rig, half: h / 2, lamp: null,
    reveal(p, now) {
      const copy = keep(p);
      if (copy) done = face(copy, mode === 'cut');
      if (u.uDone.value !== base && u.uDone.value !== done) u.uDone.value.dispose();
      u.uDone.value = done;
      revealedAt = now ? -1e9 : performance.now();
      if (now) shownMix = u.uMix.value = 1;
    },
    update(t, progress, working) {
      const dt = step(t);
      const going = (working || progress > 0) && !revealedAt;
      if (revealedAt) shownMix = u.uMix.value = Math.min(1, (performance.now() - revealedAt) / 380);
      // the carriage comes down with the work and wavers a little, so a slow job still moves
      const want = going ? h / 2 - 0.012 - progress * (h - 0.05) + (working ? Math.sin(t * 2.1) * 0.012 : 0) : top;
      const before = y;
      y += (want - y) * Math.min(1, dt * 7 || 1);
      carriage.position.y = y;
      turn += working ? dt * 1.6 : 0;
      rollers[0].rotation.x = turn; rollers[1].rotation.x = -turn + (before - y) * 4;
      const on = going ? 1 : 0;
      u.uOn.value += (on - u.uOn.value) * Math.min(1, dt * 6 || 1);
      // without a lamp over it the whole page is up
      u.uFront.value = going ? (progress >= 0.995 ? -0.2 : Math.min(1.02, (y - 0.01) / h + 0.5)) : -0.2;
      u.uLamp.value = (y - 0.008) / h + 0.5;
      spill.material.opacity = 0.08 + 0.18 * u.uOn.value;
      tube.color.setHex(0x8a7458).lerp(WARM, u.uOn.value).multiplyScalar(1 + 0.25 * u.uOn.value);
      pilot.emissiveIntensity = working ? 0.9 + Math.sin(t * 2.4) * 0.25 : 0.12;
      act.lamp = y;
    },
  };
  return act;
}
const WARM = new T.Color(0xffe3b8);

/* ---------- MP3: a cassette on its deck ---------- */
function cassette(picture, ext) {
  const art = keep(picture);
  const group = new T.Group(), rig = new T.Group();
  const shell = rounded(0.34, 0.214, 0.012);
  shell.holes.push(rounded(0.214, 0.078, 0.038, new T.Path()));
  mesh(group, new T.ExtrudeGeometry(shell, { depth: 0.022, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2 }), std(0x39322b, { roughness: 0.34, metalness: 0.25 }), 0, 0, -0.022);
  box(group, 0.24, 0.1, 0.004, std(0x140f0b), 0, 0, -0.024);
  const label = canvas(704, 432, (g) => {
    g.fillStyle = '#efe5ca'; g.beginPath(); g.roundRect(0, 0, 704, 432, 20); g.fill();
    g.fillStyle = '#c8472f'; g.fillRect(0, 100, 704, 22); g.fillStyle = '#c0a263'; g.fillRect(0, 128, 704, 8);
    if (art) {
      cover(g, art, 24, 14, 108, 108);
      g.strokeStyle = '#2b231c'; g.lineWidth = 3; g.strokeRect(24, 14, 108, 108);
    }
    words(g, ext, 352, 52, 300, 60);
    g.strokeStyle = '#a89a7c'; g.lineWidth = 2;
    for (const y of [380, 410]) { g.beginPath(); g.moveTo(130, y); g.lineTo(574, y); g.stroke(); }
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.roundRect(134, 140, 436, 180, 88); g.fill();
  });
  plane(group, 0.31, 0.19, ink(label, { transparent: true }), 0, 0, 0.0046);
  const tape = std(0x4a2a16, { roughness: 0.35, metalness: 0.3 }), hub = enamel(), dark = rubber();
  const reels = [-1, 1].map((s) => {
    const x = s * 0.062;
    const wound = disc(group, 0.036, 0.004, tape, x, -0.003, -0.012);
    const spool = new T.Group();
    spool.position.set(x, -0.003, -0.004);
    group.add(spool);
    mesh(spool, new T.TorusGeometry(0.0155, 0.005, 10, 32), hub);
    for (let i = 0; i < 6; i++) box(spool, 0.0045, 0.009, 0.006, hub, Math.cos(i * 1.047) * 0.0095, Math.sin(i * 1.047) * 0.0095, 0).rotation.z = i * 1.047 + Math.PI / 2;
    disc(spool, 0.003, 0.008, brass(), 0, 0, 0);
    return { wound, spool };
  });
  for (const x of [-0.156, 0.156]) for (const y of [-0.093, 0.093]) screw(group, x, y, 0.005, x * y * 90);
  block(group, 0.19, 0.03, 0.012, 0.004, std(0x2a241e, { roughness: 0.5 }), 0, -0.089, 0.01);
  for (const x of [-0.06, -0.022, 0.022, 0.06]) disc(group, 0.0055, 0.002, dark, x, -0.089, 0.011, 16);

  // the deck it sits on: shelf, head and two pinch rollers
  shadow(rig, 0.34, 0.214, 0.014, -0.016, -0.055, 0.65);
  block(rig, 0.44, 0.026, 0.09, 0.006, brass(), 0, -0.124, 0.035);
  for (const x of [-0.195, 0.195]) screw(rig, x, -0.124, 0.036);
  block(rig, 0.07, 0.022, 0.03, 0.005, steel(), 0, -0.109, 0.022);
  const wheels = [-1, 1].map((s) => {
    const r = new T.Group();
    r.position.set(s * 0.093, -0.106, 0.014);
    rig.add(r);
    disc(r, 0.015, 0.016, dark, 0, 0, 0);
    disc(r, 0.005, 0.02, brass(), 0, 0, 0);
    box(r, 0.018, 0.0025, 0.002, steel(), 0, 0, 0.009);
    return r;
  });

  // a needle gauge above: how far along the tape has got
  const dial = canvas(384, 180, (g) => {
    g.fillStyle = '#f2e8cd'; g.fillRect(0, 0, 384, 180);
    g.strokeStyle = '#3a2e22'; g.lineWidth = 3;
    for (let i = 0; i <= 20; i++) {
      const a = Math.PI * (1.2 + (i / 20) * 0.6), r = i % 5 ? 138 : 128;
      g.beginPath(); g.moveTo(192 + Math.cos(a) * r, 186 + Math.sin(a) * r); g.lineTo(192 + Math.cos(a) * 154, 186 + Math.sin(a) * 154); g.stroke();
    }
    g.strokeStyle = '#c8472f'; g.lineWidth = 9; g.beginPath(); g.arc(192, 186, 160, Math.PI * 1.68, Math.PI * 1.8); g.stroke();
  });
  block(rig, 0.166, 0.078, 0.028, 0.012, brass(), 0, 0.165, 0.008);
  plane(rig, 0.144, 0.059, ink(dial), 0, 0.165, 0.009);
  const needle = new T.Group();
  needle.position.set(0, 0.137, 0.013);
  rig.add(needle);
  box(needle, 0.0022, 0.047, 0.001, vermilion(), 0, 0.0235, 0);
  disc(rig, 0.007, 0.006, brass(), 0, 0.137, 0.015);
  for (const s of [-1, 1]) screw(rig, s * 0.11, 0.165, 0.001);

  let angle = 0, swing = 0.62;
  const step = clock();
  return {
    group, rig, half: 0.111, lift: -0.022,
    reveal() {},
    update(t, progress, working) {
      angle += step(t) * (working ? 3.6 : 0);
      reels.forEach((r, i) => {
        r.spool.rotation.z = -angle;
        const full = i ? progress : 1 - progress;
        r.wound.scale.set(0.56 + full * 0.5, 1, 0.56 + full * 0.5);
      });
      for (const w of wheels) w.rotation.z = -angle * 1.7;
      const want = 0.62 - progress * 1.24 + (working ? Math.sin(t * 5.3) * 0.025 : 0);
      swing += (want - swing) * 0.15;
      needle.rotation.z = swing;
    },
  };
}

/* ---------- FLAC: a turntable ---------- */
function record(picture, ext) {
  const art = keep(picture);
  const group = new T.Group(), rig = new T.Group();
  const deck = new T.Group();
  deck.rotation.x = -0.2; // leant back, so the platter and arm show their height
  group.add(deck);
  block(deck, 0.39, 0.315, 0.036, 0.022, walnut(), 0, 0, -0.012);
  block(deck, 0.364, 0.29, 0.008, 0.016, std(0x2e2721, { roughness: 0.4, metalness: 0.5 }), 0, 0, -0.009);
  for (const x of [-0.166, 0.166]) for (const y of [-0.13, 0.13]) screw(deck, x, y, -0.007, x * y * 60);
  const spin = new T.Group();
  spin.position.set(-0.035, 0, 0);
  deck.add(spin);
  disc(deck, 0.142, 0.012, steel(), -0.035, 0, -0.004, 64);
  // dots round the platter's rim
  const dot = brass();
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; disc(spin, 0.0028, 0.002, dot, Math.cos(a) * 0.1365, Math.sin(a) * 0.1365, 0.003, 8); }
  const grooves = canvas(512, 512, (g) => {
    g.fillStyle = '#100d0c'; g.beginPath(); g.arc(256, 256, 254, 0, 7); g.fill();
    for (let r = 104; r < 248; r += 4) { g.strokeStyle = r % 28 < 4 ? '#3a322c' : r % 8 ? '#1c1816' : '#241f1c'; g.lineWidth = 1.6; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); }
    g.save();
    g.beginPath(); g.arc(256, 256, 92, 0, 7); g.clip();
    g.fillStyle = '#c8472f'; g.fillRect(164, 164, 184, 184);
    if (art) cover(g, art, 164, 164, 184, 184);
    g.restore();
    if (!art) { words(g, ext, 256, 214, 130, 38, '#f6efdf'); words(g, 'KITBAG', 256, 302, 110, 22, '#f6efdf'); }
    else { g.fillStyle = '#f2e8cd'; g.fillRect(196, 300, 120, 30); words(g, ext, 256, 316, 110, 24); }
    g.strokeStyle = '#c0a263'; g.lineWidth = 4; g.beginPath(); g.arc(256, 256, 93, 0, 7); g.stroke();
    g.fillStyle = '#100d0c'; g.beginPath(); g.arc(256, 256, 8, 0, 7); g.fill();
  });
  mesh(spin, new T.CircleGeometry(0.129, 72), ink(grooves, { transparent: true }), 0, 0, 0.005);
  disc(spin, 0.0045, 0.02, steel(), 0, 0, 0.01, 16);
  // the light on the vinyl stays put while the record turns under it
  const sheen = canvas(256, 256, (g) => {
    const c = g.createConicGradient(0.5, 128, 128);
    for (const [at, a] of [[0, 0], [0.09, 0.2], [0.2, 0], [0.5, 0], [0.59, 0.14], [0.7, 0], [1, 0]]) c.addColorStop(at, `rgba(255,226,180,${a})`);
    g.fillStyle = c; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.arc(128, 128, 46, 0, 7, true); g.fill();
  });
  mesh(deck, new T.CircleGeometry(0.129, 72), new T.MeshBasicMaterial({ map: sheen, transparent: true, depthWrite: false, blending: T.AdditiveBlending }), -0.035, 0, 0.0065);

  const metal = steel();
  disc(deck, 0.028, 0.012, brass(), 0.142, 0.098, -0.002);
  disc(deck, 0.014, 0.036, metal, 0.142, 0.098, 0.01);
  const arm = new T.Group();
  arm.position.set(0.142, 0.098, 0.03);
  deck.add(arm);
  mesh(arm, new T.CylinderGeometry(0.0042, 0.0042, 0.19, 12), metal, 0, -0.07, 0);
  mesh(arm, new T.CylinderGeometry(0.014, 0.014, 0.03, 20), brass(), 0, 0.038, 0);
  block(arm, 0.022, 0.038, 0.014, 0.004, rubber(), 0, -0.175, 0.006);
  box(arm, 0.016, 0.004, 0.002, vermilion(), 0, -0.187, 0.0075);
  const pilot = vermilion(0.15);
  mesh(deck, new T.SphereGeometry(0.0065, 16, 10), pilot, 0.152, -0.113, -0.005);
  disc(deck, 0.015, 0.012, brass(), 0.152, -0.072, -0.004);
  box(deck, 0.003, 0.012, 0.002, rubber(), 0.152, -0.066, 0.003);

  shadow(rig, 0.39, 0.31, 0.012, -0.018, -0.075, 0.65);
  block(rig, 0.45, 0.022, 0.1, 0.005, brass(), 0, -0.18, 0.03);
  for (const x of [-0.205, 0.205]) screw(rig, x, -0.18, 0.031);
  for (const x of [-0.14, 0.14]) block(rig, 0.05, 0.016, 0.05, 0.004, rubber(), x, -0.163, 0.005);

  let angle = 0;
  const step = clock();
  return {
    group, rig, half: 0.158,
    reveal() {},
    update(t, progress, working) {
      angle += step(t) * (working ? 3.6 : 0);
      spin.rotation.z = -angle;
      const want = working || progress > 0 ? -0.5 - progress * 0.36 : 0.02;
      arm.rotation.z += (want - arm.rotation.z) * 0.07;
      pilot.emissiveIntensity = working ? 1 : 0.12;
    },
  };
}

/* ---------- video: film between two reels, past a lit gate ---------- */
function film(picture, ext) {
  const still = keep(picture);
  const group = new T.Group(), rig = new T.Group();
  const metal = steel(), stock = std(0x2a1b10, { roughness: 0.3, metalness: 0.35 });
  // a reel flange with three windows cut through it
  const flange = new T.Shape();
  flange.absarc(0, 0, 0.084, 0, Math.PI * 2);
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3 + 0.22, b = a + 1.65, hole = new T.Path();
    hole.absarc(0, 0, 0.069, a, b, false);
    hole.absarc(0, 0, 0.029, b - 0.2, a + 0.2, true);
    flange.holes.push(hole);
  }
  const flangeGeo = () => new T.ExtrudeGeometry(flange, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 24 });
  const reels = [-1, 1].map((s) => {
    const x = s * 0.102, y = 0.076;
    const pack = disc(group, 0.066, 0.012, stock, x, y, -0.012);
    const reel = new T.Group();
    reel.position.set(x, y, 0);
    group.add(reel);
    mesh(reel, flangeGeo(), metal, 0, 0, -0.004);
    disc(reel, 0.022, 0.012, brass(), 0, 0, 0.003);
    disc(reel, 0.006, 0.018, rubber(), 0, 0, 0.005);
    for (let i = 0; i < 3; i++) screw(reel, Math.cos(i * 2.094 + 1.4) * 0.014, Math.sin(i * 2.094 + 1.4) * 0.014, 0.01, i, 0.0032);
    return { reel, pack };
  });
  const strip = canvas(768, 192, (g) => {
    g.fillStyle = '#1b120b'; g.fillRect(0, 0, 768, 192);
    g.fillStyle = '#e8d9b4';
    for (let x = 14; x < 768; x += 48) { g.beginPath(); g.roundRect(x, 10, 22, 18, 4); g.roundRect(x, 164, 22, 18, 4); g.fill(); }
    for (let i = 0; i < 3; i++) {
      const x = i * 256 + 14;
      if (still) cover(g, still, x, 38, 228, 116);
      else {
        g.save(); g.beginPath(); g.rect(x, 38, 228, 116); g.clip(); view(g, x - i * 20, 38, 290, 130); g.restore();
      }
    }
  });
  strip.wrapS = T.RepeatWrapping;
  strip.repeat.set(1.5, 1);
  // film from each reel down to its guide roller
  const run = (x0, y0, x1, y1) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    box(group, len, 0.012, 0.003, stock, (x0 + x1) / 2, (y0 + y1) / 2, -0.006).rotation.z = Math.atan2(y1 - y0, x1 - x0);
  };
  const rollers = [-1, 1].map((s) => {
    run(s * 0.168, 0.066, s * 0.205, -0.062);
    const r = new T.Group();
    r.position.set(s * 0.187, -0.072, 0);
    group.add(r);
    disc(r, 0.018, 0.022, brass(), 0, 0, -0.004);
    disc(r, 0.006, 0.03, metal, 0, 0, 0);
    box(r, 0.026, 0.003, 0.002, rubber(), 0, 0, 0.016);
    return r;
  });
  plane(group, 0.372, 0.094, ink(strip), 0, -0.076, 0.009);

  // the gate: a brass frame round the middle picture, lit from the lamp house
  const gate = rounded(0.15, 0.12, 0.012);
  gate.holes.push(rounded(0.11, 0.062, 0.006, new T.Path()));
  mesh(group, new T.ExtrudeGeometry(gate, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 }), brass(), 0, -0.076, 0.012);
  for (const x of [-0.062, 0.062]) screw(group, x, -0.076, 0.026, x * 20);
  const beam = glow(group, 0.16, 0.1, 0, -0.076, 0.03, 0);
  const pilot = vermilion(0.15);
  mesh(group, new T.SphereGeometry(0.0055, 16, 10), pilot, 0, -0.027, 0.024);

  shadow(rig, 0.38, 0.27, 0.012, -0.018, -0.07, 0.55);
  block(rig, 0.032, 0.24, 0.02, 0.008, walnut(), 0, -0.02, -0.03);
  block(rig, 0.24, 0.026, 0.018, 0.008, walnut(), 0, 0.076, -0.032);
  for (const x of [-0.008, 0.008]) box(rig, 0.003, 0.2, 0.002, brass(), x, -0.02, -0.029);
  // spindles and the gate's bed, so the mechanism still reads as one once the film has dropped
  for (const x of [-0.102, 0.102]) {
    disc(rig, 0.024, 0.012, brass(), x, 0.076, -0.028);
    disc(rig, 0.007, 0.03, steel(), x, 0.076, -0.018, 16);
  }
  block(rig, 0.4, 0.018, 0.014, 0.006, walnut(), 0, -0.076, -0.03);
  for (const x of [-0.187, 0.187]) disc(rig, 0.007, 0.026, steel(), x, -0.072, -0.02, 16);
  block(rig, 0.45, 0.022, 0.1, 0.005, brass(), 0, -0.158, 0.03);
  for (const x of [-0.205, 0.205]) screw(rig, x, -0.158, 0.031);

  let angle = 0;
  const step = clock();
  return {
    group, rig, half: 0.148, lift: -0.012,
    reveal() {},
    update(t, progress, working) {
      const dt = step(t);
      angle += dt * (working ? 2.6 : 0);
      reels.forEach(({ reel, pack }, i) => {
        reel.rotation.z = -angle;
        const k = 0.5 + 0.5 * (i ? progress : 1 - progress);
        pack.scale.set(k, 1, k);
      });
      for (const r of rollers) r.rotation.z = -angle * 3;
      strip.offset.x = (strip.offset.x + dt * (working ? 0.22 : 0)) % 1;
      beam.material.opacity += ((working ? 0.3 : 0.08) - beam.material.opacity) * 0.08;
      pilot.emissiveIntensity = working ? 1 : 0.12;
    },
  };
}

const MAKE = {
  bgremove: (p, ext) => print(p, ext, 'cut'),
  image: (p, ext) => print(p, ext, 'develop'),
  doc: (p, ext) => print(null, ext, 'sheet', typed),
  table: (p, ext) => print(null, ext, 'sheet', ruled),
  mp3: cassette,
  flac: record,
  video: film,
};

function dispose(group) {
  if (!group) return;
  group.removeFromParent();
  group.traverse((o) => {
    o.geometry?.dispose();
    o.material?.userData.textures?.().forEach((t) => t.dispose());
    o.material?.map?.dispose(); o.material?.dispose();
  });
}

/** What comes out: a video turned into sound is a cassette, into a GIF a print. */
const outKind = (kind, ext) => (kind === 'video' && ext === 'MP3' ? 'mp3' : kind === 'video' && ext === 'GIF' ? 'image' : kind);

export function buildShow(scene, { F, kit, tween }) {
  const root = new T.Group();
  scene.add(root);
  const W = 0.48, Y0 = 0.6, H = 0.44, IN = 0.426, D = 0.17;

  /* the frame round the window: steel outside, a thin brass lip inside */
  {
    // with its 6 mm bevel the rim spans y 0.580 to 1.046: inside the deck panel, clear of the screen bezel
    const rim = kit.rounded(-0.262, 0.586, 0.524, 0.454, 0.014);
    rim.holes.push(kit.rounded(-0.24, 0.6, 0.48, IN, 0.012, new T.Path()));
    kit.slab(rim, 0.012, kit.chrome, F - 0.004);
    const lip = kit.rounded(-0.243, 0.597, 0.486, IN + 0.006, 0.014);
    lip.holes.push(kit.rounded(-0.234, 0.606, 0.468, IN - 0.012, 0.01, new T.Path()));
    mesh(scene, new T.ExtrudeGeometry(lip, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2 }), brass(), 0, 0, F + 0.005);
  }
  const home = new T.Vector3(0, Y0 + H / 2 - 0.007, F - 0.085);

  /* the little room behind the window: fluted back wall, walnut sides, a bed and a hood */
  const back = canvas(512, 480, (g) => {
    g.fillStyle = '#2a1d13'; g.fillRect(0, 0, 512, 480);
    for (let x = 0; x < 512; x += 32) {
      const f = g.createLinearGradient(x, 0, x + 32, 0);
      f.addColorStop(0, 'rgba(0,0,0,.5)'); f.addColorStop(0.45, 'rgba(255,214,150,.12)'); f.addColorStop(1, 'rgba(0,0,0,.35)');
      g.fillStyle = f; g.fillRect(x, 0, 32, 480);
    }
    const r = g.createRadialGradient(256, 130, 30, 256, 220, 340);
    r.addColorStop(0, 'rgba(120,82,46,.35)'); r.addColorStop(1, 'rgba(6,3,1,.78)');
    g.fillStyle = r; g.fillRect(0, 0, 512, 480);
  });
  plane(root, W + 0.06, H + 0.06, new T.MeshBasicMaterial({ map: back }), 0, Y0 + IN / 2, F - D);
  // walls darken towards the back
  const shade = (near, far) => canvas(64, 64, (g) => {
    const l = g.createLinearGradient(0, 0, 64, 0);
    l.addColorStop(0, far); l.addColorStop(1, near);
    g.fillStyle = l; g.fillRect(0, 0, 64, 64);
  });
  const wall = shade('#6b4a2e', '#160e08');
  for (const s of [-1, 1]) {
    const m = plane(root, D, IN, new T.MeshBasicMaterial({ map: wall }), s * (W / 2 - 0.002), Y0 + IN / 2, F - D / 2);
    m.rotation.y = -s * Math.PI / 2;
    if (s > 0) m.scale.x = -1, m.material.side = T.DoubleSide; // so both sides darken towards the back
  }
  const hood = plane(root, W, D, new T.MeshBasicMaterial({ color: 0x1a110a }), 0, Y0 + IN - 0.001, F - D / 2);
  hood.rotation.x = Math.PI / 2;
  block(root, W - 0.004, 0.018, D, 0.003, std(0x8f8068, { metalness: 0.85, roughness: 0.4 }), 0, Y0 + 0.004, F - 0.012);
  // the lamp in the hood and the pool it throws
  block(root, 0.13, 0.012, 0.035, 0.004, brass(), 0, Y0 + IN - 0.006, F - 0.04);
  glow(root, 0.4, 0.3, 0, Y0 + IN - 0.03, F - D + 0.006, 0.22);
  // shade gathering in the corners, just inside the opening
  const corners = canvas(256, 230, (g) => {
    g.shadowColor = 'rgba(8,4,1,.85)'; g.shadowBlur = 26; g.fillStyle = '#000';
    g.beginPath(); g.rect(-60, -60, 376, 350); g.roundRect(4, 4, 248, 222, 14); g.fill('evenodd');
  });
  plane(root, W, IN, new T.MeshBasicMaterial({ map: corners, transparent: true, depthWrite: false }), 0, Y0 + IN / 2, F - 0.02).renderOrder = 3;

  const lamp = new T.PointLight(0xffdcae, 0.3, 0.8, 1.4);
  lamp.position.set(0.05, Y0 + H - 0.04, F + 0.02);
  root.add(lamp);
  const sheen = canvas(256, 256, (g) => {
    const l = g.createLinearGradient(20, 10, 210, 230);
    l.addColorStop(0, 'rgba(255,255,255,.09)'); l.addColorStop(0.28, 'rgba(255,255,255,.005)');
    l.addColorStop(0.75, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,220,170,.06)');
    g.fillStyle = l; g.fillRect(0, 0, 256, 256);
  });
  plane(root, W, IN, new T.MeshBasicMaterial({ map: sheen, transparent: true, depthWrite: false }), 0, Y0 + IN / 2, F - 0.015).renderOrder = 4;

  let kind = null, act = null, cooking = false, level = 0, shown = 0;

  /** Before a tool is picked: a ticket waiting on its stand. */
  function blank(ext) {
    const group = new T.Group(), rig = new T.Group();
    const tex = canvas(384, 440, (g) => {
      g.fillStyle = '#f3ead3'; g.beginPath(); g.roundRect(0, 0, 384, 440, 18); g.fill();
      g.strokeStyle = '#c0a263'; g.lineWidth = 5; g.strokeRect(22, 22, 340, 396);
      g.lineWidth = 2; g.strokeRect(32, 32, 320, 376);
      g.strokeStyle = '#c8472f'; g.lineWidth = 9; g.beginPath(); g.arc(192, 220, 112, 0, 7); g.stroke();
      words(g, ext, 192, 224, 180, 92, '#2b231c', JP);
    });
    block(group, 0.22, 0.252, 0.008, 0.008, std(0xded5c0, { roughness: 0.8 }), 0, 0, -0.001);
    plane(group, 0.212, 0.243, ink(tex, { transparent: true }), 0, 0, 0.0005);
    shadow(rig, 0.22, 0.252, 0.016, -0.018, -0.05, 0.6);
    block(rig, 0.3, 0.024, 0.075, 0.006, brass(), 0, -0.14, 0.032);
    for (const x of [-0.13, 0.13]) screw(rig, x, -0.14, 0.033);
    return { group, rig, half: 0.126, reveal() {}, update() {} };
  }

  function place() {
    act.group.position.set(home.x, home.y + (act.lift || 0), home.z);
    if (act.rig) act.rig.position.copy(act.group.position);
  }

  /** Puts a new file in the window. */
  function load(picture, ext) {
    if (act) { dispose(act.group); dispose(act.rig); }
    act = kind && MAKE[kind] ? MAKE[kind](picture, ext) : blank(ext);
    place();
    root.add(act.group, act.rig);
    level = shown = 0;
    act.update(0, 0, cooking);
  }
  load(null, '投入');

  /** Shows the finished result for a moment, then lets it fall towards the tray. */
  async function drop(picture) {
    cooking = false;
    level = shown = 1;
    const it = act;
    it.reveal(picture);
    await tween(450, () => {});
    await tween(260, (k) => { it.group.position.y = home.y + (it.lift || 0) - 0.5 * k * k; it.group.scale.setScalar(1 - k * 0.3); });
    it.group.visible = false;
  }

  /** The object for the tray, standing on its bottom edge. The mechanism stays in the window. */
  function serve(tool, ext, picture) {
    const made = (MAKE[outKind(tool, ext)] || MAKE.image)(picture, ext);
    made.reveal(picture, true);
    made.update(0, 1, false);
    dispose(made.rig);
    const holder = new T.Group();
    made.group.scale.setScalar(0.68);
    made.group.position.y = made.half * 0.68;
    holder.add(made.group);
    return holder;
  }

  return {
    load,
    drop,
    serve,
    use(id) { kind = id; },
    cook(v) { cooking = v; },
    progress(v) { level = Math.max(0, Math.min(1, v)); },
    update(t, dt) {
      shown += (level - shown) * Math.min(1, dt * 5);
      act.update(t, shown, cooking);
      // the machine hums: the object stirs a hair, the mechanism stays solid
      if (cooking) act.group.position.y = home.y + (act.lift || 0) + Math.sin(t * 7) * 0.0006;
      // the window's light rides with the carriage where there is one
      const riding = act.lamp != null && cooking;
      lamp.position.set(riding ? 0 : 0.05, riding ? home.y + act.lamp - 0.02 : Y0 + H - 0.04, riding ? F - 0.04 : F + 0.02);
      lamp.intensity = riding ? 0.22 : cooking ? 0.55 : 0.3;
    },
    /** The hole the front panel needs. */
    hole: { x: -W / 2, y: Y0, w: W, h: H, r: 0.05 },
  };
}
