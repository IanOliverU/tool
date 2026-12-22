// The pick-up tray: every finished file lies in the slot as a real little thing, dumped in a heap.
//   image  a photo print                  video  a film reel on its strip of frames
//   audio  a cassette, or a record in its sleeve for FLAC and WAV
//   pdf / text / table  a sheet of paper  other  a tied parcel
// The things lie on a bed that slopes towards the viewer. They can be picked up, shoved about and flung, and
// stay where they were left. A small 2.5D simulation moves them: position and turn on the bed, height above it
// (things that overlap rest on one another). Everything sleeps when still, so an idle tray costs nothing.
// Each thing is one mesh with one canvas, shadows are one instanced mesh, and shading is painted in: no lights.
import { TRAY } from '../machine/layout.js';
import { audioBus } from '../sounds.js';

const JP = '"Noto Sans JP", "Yu Gothic", sans-serif';
const MONO = '"Geist Mono", ui-monospace, monospace';
const POS_KEY = 'kitbag.shelf.pile';

const MOST = 20;                         // beyond this a count plate stands in for the rest
const TILT = 0.56;                       // slope of the bed, radians
const FRONT = { y: 0.27, z: 0.318 };     // its front edge: just above the sill (js/machine/tray.js)
const HALF = 0.405, DEEP = 0.285;        // half width (inside the walls) and length up the slope
const HIGHEST = 0.045;                 // where the count plate sits, above the heap
const G = 2.6, STEP = 1 / 240;

/* ---------- the canvas: 512 x 640, with a white corner that the plain coloured parts sample ---------- */
const CW = 512, CH = 640;
const WHITE = [(CW - 8) / CW, 8 / CH]; // uv of the white patch (bottom right)
/** uv rectangle for a canvas rectangle. */
const area = (x, y, w, h) => [x / CW, 1 - (y + h) / CH, (x + w) / CW, 1 - y / CH];

/** A file name cut to fit, keeping its end so the extension survives. */
function cut(g, name, max) {
  if (g.measureText(name).width <= max) return name;
  const tail = name.slice(-7);
  let head = name.slice(0, -7);
  while (head.length > 1 && g.measureText(`${head}…${tail}`).width > max) head = head.slice(0, -1);
  return `${head}…${tail}`;
}
/** Draws the picture covering a rectangle; without one, a small woodblock view. */
function picture(g, img, x, y, w, h) {
  g.save();
  g.beginPath(); g.rect(x, y, w, h); g.clip();
  if (img) {
    const k = Math.max(w / img.width, h / img.height);
    g.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k);
  } else {
    g.fillStyle = '#e8cfa4'; g.fillRect(x, y, w, h);
    g.fillStyle = '#c8472f'; g.beginPath(); g.arc(x + w * 0.7, y + h * 0.3, Math.min(w, h) * 0.13, 0, 7); g.fill();
    g.fillStyle = '#566079'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w * 0.4, y + h * 0.4); g.lineTo(x + w * 0.52, y + h * 0.4); g.lineTo(x + w, y + h); g.fill();
    g.fillStyle = '#3d4257'; g.fillRect(x, y + h * 0.84, w, h * 0.16);
  }
  g.restore();
}

export function createPickup({ T, scene, F, tex, fit, tween, tray = TRAY } = {}) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = new T.Group();
  root.name = 'pickup-shelf';
  scene.add(root);
  // everything lies in the bed's own space: x across, y up off the bed, -z towards the back
  const bed = new T.Group();
  bed.position.set(0, FRONT.y, FRONT.z);
  bed.rotation.x = TILT;
  root.add(bed);

  function words(g, text, x, y, max, size, color, font = MONO) { // the count plate
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, text, x, y, max, size, font);
  }
  /** A canvas texture drawn in 512 x 640 units, kept small in memory, with the white patch plain parts sample. */
  const K = 1;
  const patch = (g) => { g.fillStyle = '#fff'; g.fillRect(CW - 24, CH - 24, 24, 24); };
  const surface = (draw) => tex(CW * K, CH * K, (g) => { g.scale(K, K); draw(g); patch(g); });

  /* ---------- geometry: built facing +z (thickness), then laid flat ---------- */
  const SUN = new T.Vector3(-0.25, 0.45, 0.86).normalize();
  function bench() {
    const pos = [], uv = [], col = [];
    const v = new T.Vector3(), n = new T.Vector3(), c = new T.Color(), m3 = new T.Matrix3();
    /** Adds a geometry. `art` is a uv rectangle from area(); only faces looking up take it. */
    function add(geo, color, { x = 0, y = 0, z = 0, rz = 0, rx = 0, art = null } = {}) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, 0, rz)), new T.Vector3(1, 1, 1));
      m3.getNormalMatrix(m);
      g.computeBoundingBox();
      const bb = g.boundingBox, P = g.attributes.position, N = g.attributes.normal;
      const w = bb.max.x - bb.min.x || 1, h = bb.max.y - bb.min.y || 1;
      for (let i = 0; i < P.count; i++) {
        const front = art && N.getZ(i) > 0.9;
        if (front) uv.push(art[0] + ((P.getX(i) - bb.min.x) / w) * (art[2] - art[0]), art[1] + ((P.getY(i) - bb.min.y) / h) * (art[3] - art[1]));
        else uv.push(...WHITE);
        v.fromBufferAttribute(P, i).applyMatrix4(m);
        n.fromBufferAttribute(N, i).applyMatrix3(m3).normalize();
        pos.push(v.x, v.y, v.z);
        c.set(front ? 0xffffff : color).multiplyScalar(front ? 1 : 0.45 + 0.6 * Math.max(0, n.dot(SUN)));
        col.push(c.r, c.g, c.b);
      }
      if (g !== geo) g.dispose();
      geo.dispose();
    }
    return {
      add,
      /** A slab w by h, lying from height z0 to z0 + d. */
      box: (w, h, d, color, { x = 0, y = 0, z0 = 0, rz = 0 } = {}) => add(new T.BoxGeometry(w, h, d), color, { x, y, z: z0 + d / 2, rz }),
      card: (w, h, art, o) => add(new T.PlaneGeometry(w, h), 0xffffff, { ...o, art }),
      disc: (r, d, color, { x = 0, y = 0, z0 = 0 } = {}) => add(new T.CylinderGeometry(r, r, d, 28), color, { x, y, z: z0 + d / 2, rx: Math.PI / 2 }),
      done() {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        g.rotateX(-Math.PI / 2); // thickness becomes height, the top of the print points to the back
        g.computeBoundingSphere();
        return g;
      },
    };
  }

  /* ---------- one builder per kind: size [w, d, thickness], paint(g, img), shape(b) centred on 0, 0 ----------
     Each is a little modelled thing: bevelled bodies, its own outline, and painted faces on a 512 x 640 canvas
     (the bottom right corner stays white for the plain parts). The file name is written once, the type is a
     small mark, and the one bright colour is vermilion. */
  const extOf = (r) => (r.name.includes('.') ? r.name.split('.').pop() : r.kind || 'file').toUpperCase().slice(0, 5);
  const baseOf = (r) => r.name;
  const VERM = '#c0432b', INK = '#2b231c';
  const HAND = '"Segoe Print", "Bradley Hand", "Klee One", "Yu Gothic", cursive';
  const SERIF = 'Georgia, "Yu Mincho", serif';

  function outline(w, h, r, cx = 0, cy = 0) {
    const s = new T.Shape(), x = cx - w / 2, y = cy - h / 2;
    s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }
  const poly = (...pts) => { const s = new T.Shape(); pts.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y)); s.closePath(); return s; };
  /** A shape given thickness, its edges bevelled by `e`. */
  const solid = (b, shape, z0, depth, color, e = 0.0015) => b.add(new T.ExtrudeGeometry(shape, {
    depth: Math.max(0.0004, depth - e * 2), bevelEnabled: e > 0, bevelThickness: e, bevelSize: e, bevelOffset: -e, bevelSegments: 2, curveSegments: 6,
  }), color, { z: z0 + e });
  /** A painted face cut to any outline. */
  const face = (b, shape, z, art) => b.add(new T.ShapeGeometry(shape, 6), 0xffffff, { z, art });
  const screwHead = (b, x, y, z0, turn) => { b.disc(0.0042, 0.0016, 0xb9b3a8, { x, y, z0 }); b.box(0.006, 0.0012, 0.0006, 0x3a332c, { x, y, z0: z0 + 0.0016, rz: turn }); };

  /* paint helpers */
  function paper(g, x, y, w, h, color) {
    g.fillStyle = color; g.fillRect(x, y, w, h);
    for (let i = 0; i < (w * h) / 90; i++) { g.fillStyle = i % 2 ? 'rgba(120,90,50,.07)' : 'rgba(255,255,255,.14)'; g.fillRect(x + ((i * 97.3) % (w - 2)), y + ((i * 57.7 + i / 7) % (h - 2)), 2, 2); }
  }
  function shade(g, x, y, w, h, from = 'rgba(255,255,255,.16)', to = 'rgba(40,20,5,.14)') {
    const l = g.createLinearGradient(x, y, x + w, y + h);
    l.addColorStop(0, from); l.addColorStop(0.5, 'rgba(255,255,255,0)'); l.addColorStop(1, to);
    g.fillStyle = l; g.fillRect(x, y, w, h);
  }
  function write(g, text, x, y, max, size, color = INK, font = HAND, align = 'center', least = 0.64) {
    g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
    let s = size;
    do { g.font = `700 ${s}px ${font}`; s -= 2; } while (g.measureText(text).width > max && s > size * least);
    g.fillText(cut(g, text, max), x, y);
  }
  /** The small type mark: a pressed seal. */
  function mark(g, text, x, y, size = 26) {
    g.font = `700 ${size}px ${MONO}`;
    const w = g.measureText(text).width + size * 0.7, h = size * 1.45;
    g.strokeStyle = VERM; g.lineWidth = 3; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 6); g.stroke();
    g.fillStyle = VERM; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y + 1);
  }
  /** A toothed tape hub. */
  function hub(g, x, y, r) {
    g.fillStyle = '#efe8d6'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    g.fillStyle = '#1c1612'; g.beginPath(); g.arc(x, y, r * 0.6, 0, 7); g.fill();
    g.fillStyle = '#efe8d6';
    for (let i = 0; i < 6; i++) { g.save(); g.translate(x, y); g.rotate(i * 1.047 + 0.3); g.fillRect(r * 0.3, -r * 0.11, r * 0.34, r * 0.22); g.restore(); }
  }

  /* image: an instant photo */
  const print = (r) => ({
    size: [0.128, 0.152, 0.006],
    paint(g, img) {
      paper(g, 0, 0, 512, 608, '#f6f0e0');
      picture(g, img, 30, 30, 452, 452);
      shade(g, 30, 30, 452, 452, 'rgba(255,250,235,.22)', 'rgba(30,15,0,.16)');
      g.strokeStyle = 'rgba(60,40,20,.35)'; g.lineWidth = 3; g.strokeRect(30, 30, 452, 452);
      write(g, baseOf(r), 246, 533, 430, 44);
      mark(g, extOf(r), 440, 578, 22);
    },
    shape(b) {
      solid(b, outline(0.128, 0.152, 0.005), 0, 0.0055, 0xece4d0, 0.0012);
      face(b, outline(0.126, 0.15, 0.0045), 0.0057, area(0, 0, 512, 608));
    },
  });

  /* video: a tape cassette with the thumbnail on its label */
  const videotape = (r) => ({
    size: [0.172, 0.098, 0.028],
    paint(g, img) {
      g.fillStyle = '#2d2926'; g.fillRect(0, 0, 512, 276);
      for (let x = 8; x < 40; x += 8) { g.fillStyle = 'rgba(255,255,255,.11)'; g.fillRect(x, 40, 3, 196); g.fillRect(512 - x, 40, 3, 196); }
      // two windows on the spools
      for (const [x, pack] of [[46, 46], [368, 30]]) {
        g.save(); g.beginPath(); g.roundRect(x, 62, 98, 152, 16); g.clip();
        g.fillStyle = '#120f0d'; g.fillRect(x, 62, 98, 152);
        g.fillStyle = '#4a2c18'; g.beginPath(); g.arc(x + 49, 138, pack + 12, 0, 7); g.fill();
        hub(g, x + 49, 138, 27);
        g.fillStyle = 'rgba(255,255,255,.13)'; g.beginPath(); g.moveTo(x, 62); g.lineTo(x + 60, 62); g.lineTo(x, 160); g.fill();
        g.restore();
        g.strokeStyle = '#6d645a'; g.lineWidth = 4; g.beginPath(); g.roundRect(x, 62, 98, 152, 16); g.stroke();
      }
      paper(g, 154, 22, 204, 232, '#f1e9d4');
      picture(g, img, 162, 30, 188, 160);
      g.fillStyle = VERM; g.fillRect(154, 196, 204, 7);
      write(g, baseOf(r), 256, 227, 192, 30);
      shade(g, 0, 0, 512, 276, 'rgba(255,235,200,.1)', 'rgba(0,0,0,.2)');
      g.fillStyle = 'rgba(241,233,212,.6)'; g.font = `700 18px ${MONO}`; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.fillText(extOf(r), 48, 242); g.fillText('T-120', 388, 242);
    },
    shape(b) {
      solid(b, outline(0.172, 0.098, 0.006), 0, 0.024, 0x35302c, 0.0025);
      face(b, outline(0.162, 0.0874, 0.004), 0.0243, area(0, 0, 512, 276));
      solid(b, outline(0.168, 0.012, 0.003, 0, 0.0455), 0.006, 0.022, 0x1d1a18, 0.002); // the flap over the tape
      for (const [x, y] of [[-0.079, -0.042], [0.079, -0.042]]) screwHead(b, x, y, 0.0238, 0.7);
    },
  });

  /* mp3 and other audio: a compact cassette */
  const cassette = (r) => ({
    size: [0.166, 0.106, 0.022],
    paint(g, img) {
      paper(g, 0, 0, 512, 248, '#f0e6cb');
      g.fillStyle = VERM; g.fillRect(0, 76, 512, 16);
      g.fillStyle = '#d09a48'; g.fillRect(0, 96, 512, 10);
      g.fillStyle = '#7c8468'; g.fillRect(0, 210, 512, 38);
      g.strokeStyle = 'rgba(90,70,40,.45)'; g.lineWidth = 2; g.beginPath(); g.moveTo(img ? 98 : 62, 62); g.lineTo(486, 62); g.stroke();
      if (img) { picture(g, img, 14, 8, 66, 66); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(14, 8, 66, 66); }
      else write(g, 'A', 36, 42, 50, 48, VERM, SERIF);
      write(g, baseOf(r), img ? 292 : 274, 40, img ? 380 : 420, 40);
      // the window: hubs, tape wound on each, the tape across
      g.fillStyle = '#3a312a'; g.beginPath(); g.roundRect(92, 108, 328, 98, 49); g.fill();
      g.fillStyle = '#17120e'; g.beginPath(); g.roundRect(190, 122, 132, 70, 8); g.fill();
      g.fillStyle = '#5b3820'; g.beginPath(); g.arc(143, 157, 46, 0, 7); g.fill(); g.beginPath(); g.arc(369, 157, 36, 0, 7); g.fill();
      g.fillStyle = '#5b3820'; g.fillRect(196, 178, 120, 7);
      for (const x of [143, 369]) hub(g, x, 157, 29);
      g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(200, 122); g.lineTo(250, 122); g.lineTo(214, 192); g.lineTo(190, 192); g.fill();
      for (let i = 0; i <= 8; i++) { g.fillStyle = '#cfc6b0'; g.fillRect(216 + i * 10, 124, 2, i % 4 ? 7 : 12); }
      g.fillStyle = '#f0e6cb'; g.font = `700 24px ${MONO}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(`${extOf(r)}  C-60`, 24, 230);
      shade(g, 0, 0, 512, 248);
    },
    shape(b) {
      solid(b, outline(0.166, 0.106, 0.007), 0, 0.018, 0x57493e, 0.0025);
      face(b, outline(0.15, 0.0727, 0.004, 0, 0.0095), 0.0184, area(0, 0, 512, 248));
      // the thick trapezium where the heads reach in, with its holes
      solid(b, poly([-0.058, -0.052], [0.058, -0.052], [0.046, -0.029], [-0.046, -0.029]), 0.014, 0.008, 0x66584c, 0.0012);
      for (const [x, y, s] of [[-0.034, -0.043, 0.0048], [0.034, -0.043, 0.0048], [-0.014, -0.039, 0.0032], [0.014, -0.039, 0.0032]]) b.disc(s, 0.0006, 0x16110d, { x, y, z0: 0.022 });
      for (const [x, y, t] of [[-0.076, 0.046, 0.4], [0.076, 0.046, 1.9], [-0.076, -0.046, 1.1], [0.076, -0.046, 2.6]]) screwHead(b, x, y, 0.0176, t);
      screwHead(b, 0, -0.033, 0.0218, 0.9);
    },
  });

  /* flac and wav: a record half out of its sleeve */
  const vinyl = (r) => ({
    size: [0.192, 0.142, 0.01],
    // the sleeve, and the round of the record standing out of it
    poly: [[-0.096, -0.07], [0.044, -0.07], [0.066, -0.0558], [0.085, -0.0368], [0.096, -0.001], [0.085, 0.036], [0.066, 0.0558], [0.044, 0.07], [-0.096, 0.07]],
    paint(g, img) {
      paper(g, 0, 0, 448, 448, '#e4d3b0');
      if (img) picture(g, img, 18, 18, 412, 350);
      else {
        g.fillStyle = '#33475a'; g.fillRect(18, 18, 412, 350);
        g.fillStyle = VERM; g.beginPath(); g.arc(224, 190, 92, 0, 7); g.fill();
        g.strokeStyle = '#e4d3b0'; g.lineWidth = 9;
        for (let i = 0; i < 6; i++) { g.beginPath(); for (let x = 18; x <= 430; x += 8) g.lineTo(x, 218 + i * 26 + Math.sin(x / 38 + i) * 10); g.stroke(); }
      }
      write(g, baseOf(r), 24, 409, 320, 38, INK, SERIF, 'left');
      mark(g, extOf(r), 392, 409, 24);
      // the ring a record wears into its sleeve
      g.strokeStyle = 'rgba(255,246,225,.22)'; g.lineWidth = 5; g.beginPath(); g.arc(228, 224, 196, 0, 7); g.stroke();
      shade(g, 0, 0, 448, 448);
      // the record
      const x = 95, y = 543;
      g.fillStyle = '#17130f'; g.beginPath(); g.arc(x, y, 94, 0, 7); g.fill();
      for (let k = 42; k < 90; k += 4) { g.strokeStyle = k % 12 < 4 ? '#453b33' : '#29231e'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, k, 0, 7); g.stroke(); }
      const sheen = g.createConicGradient(0.6, x, y);
      for (const [at, a] of [[0, 0], [0.08, 0.3], [0.17, 0], [0.5, 0], [0.58, 0.22], [0.68, 0], [1, 0]]) sheen.addColorStop(at, `rgba(255,226,180,${a})`);
      g.fillStyle = sheen; g.beginPath(); g.arc(x, y, 92, 0, 7); g.fill();
      g.fillStyle = VERM; g.beginPath(); g.arc(x, y, 34, 0, 7); g.fill();
      g.strokeStyle = '#e4d3b0'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 27, 0, 7); g.stroke();
      g.fillStyle = '#e4d3b0'; g.fillRect(x - 16, y + 9, 32, 4); g.fillRect(x - 10, y + 17, 20, 3);
      g.fillStyle = '#17130f'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    },
    shape(b) {
      b.disc(0.067, 0.0026, 0x1b1612, { x: 0.029, z0: 0.0012 });
      b.add(new T.CircleGeometry(0.0665, 48), 0xffffff, { x: 0.029, z: 0.0041, art: area(1, 449, 188, 188) });
      solid(b, outline(0.14, 0.14, 0.003, -0.026), 0.0046, 0.0052, 0xc9b48e, 0.001);
      face(b, outline(0.138, 0.138, 0.0025, -0.026), 0.01, area(0, 0, 448, 448));
    },
  });

  /* pdf: a stapled stack with its corner turned */
  const PW = 0.118, PH = 0.158, FOLD = 0.026;
  const page = (dx = 0, dy = 0) => poly([dx - PW / 2, dy - PH / 2], [dx + PW / 2, dy - PH / 2], [dx + PW / 2, dy + PH / 2 - FOLD], [dx + PW / 2 - FOLD, dy + PH / 2], [dx - PW / 2, dy + PH / 2]);
  const pdf = (r) => ({
    size: [0.126, 0.164, 0.01],
    poly: [[-0.063, -0.082], [0.063, -0.082], [0.063, 0.056], [0.037, 0.082], [-0.063, 0.082]],
    paint(g, img) {
      paper(g, 0, 0, 420, 562, '#f7f2e3');
      write(g, baseOf(r), 38, 114, 344, 34, INK, SERIF, 'left');
      g.fillStyle = INK; g.fillRect(38, 140, 344, 4);
      let y = 164;
      const lines = (n, narrow = 344) => { g.fillStyle = '#847867'; for (let i = 0; i < n; i++, y += 21) g.fillRect(38, y, i === n - 1 ? narrow * 0.55 : narrow - ((i * 41) % 37), 8); y += 14; };
      lines(4);
      if (img) { picture(g, img, 38, y, 344, 170); y += 186; lines(3); }
      else {
        g.strokeStyle = '#847867'; g.lineWidth = 2; g.strokeRect(38, y, 160, 118);
        [46, 78, 60, 96].forEach((h, i) => { g.fillStyle = i === 3 ? VERM : '#8c93a3'; g.fillRect(56 + i * 34, y + 110 - h, 22, h); });
        g.fillStyle = '#847867'; for (let i = 0; i < 6; i++) g.fillRect(216, y + 6 + i * 20, 166 - ((i * 23) % 40), 8);
        y += 140; lines(5);
      }
      mark(g, extOf(r), 344, 528, 26);
      shade(g, 0, 0, 420, 562, 'rgba(255,255,255,.1)', 'rgba(60,40,15,.14)');
    },
    shape(b) {
      // loose edges of the pages beneath
      solid(b, page(0.003, -0.002), 0, 0.003, 0xcfc6ae, 0.0004);
      solid(b, page(-0.0025, -0.001), 0.003, 0.003, 0xddd5bd, 0.0004);
      solid(b, page(), 0.006, 0.003, 0xe6dec8, 0.0004);
      face(b, page(), 0.0093, area(0, 0, 420, 562));
      b.add(new T.ShapeGeometry(poly([PW / 2 - FOLD, PH / 2], [PW / 2 - FOLD, PH / 2 - FOLD], [PW / 2, PH / 2 - FOLD])), 0xc9bea2, { z: 0.0112 });
      b.box(0.024, 0.0032, 0.0022, 0x8d877d, { x: -PW / 2 + 0.017, y: PH / 2 - 0.013, z0: 0.0093, rz: 0.7 });
    },
  });

  /* text: a leaf of ruled note paper, torn off its pad */
  const tornPage = () => {
    const pts = [[-0.057, -0.076], [0.057, -0.076], [0.057, 0.07]];
    for (let i = 0; i <= 16; i++) pts.push([0.057 - (i * 0.114) / 16, i % 2 ? 0.078 : 0.072]);
    return poly(...pts);
  };
  const note = (r) => ({
    size: [0.114, 0.154, 0.006],
    paint(g) {
      paper(g, 0, 0, 400, 540, '#f5edd3');
      g.strokeStyle = 'rgba(70,100,150,.45)'; g.lineWidth = 2;
      for (let y = 104; y < 520; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(400, y); g.stroke(); }
      g.strokeStyle = 'rgba(192,67,43,.7)'; g.beginPath(); g.moveTo(58, 0); g.lineTo(58, 540); g.stroke();
      for (const y of [110, 270, 430]) { g.fillStyle = '#4a3b2c'; g.beginPath(); g.arc(28, y, 12, 0, 7); g.fill(); }
      write(g, baseOf(r), 70, 80, 316, 34, '#23304d', HAND, 'left');
      g.strokeStyle = '#3d4a6b'; g.lineWidth = 3;
      for (let row = 0, y = 134; y < 450; row++, y += 40) {
        let x = 70;
        const end = row % 4 === 3 ? 210 : 372 - ((row * 29) % 50);
        for (let n = 0; x < end; n++) {
          const len = 22 + ((row * 7 + n * 13) % 5) * 11;
          g.beginPath();
          for (let i = 0; i <= len && x + i < end; i += 4) g.lineTo(x + i, y - 8 + Math.sin((x + i) * 0.55) * 4 + Math.sin((x + i) * 0.21 + row) * 3);
          g.stroke(); x += len + 13;
        }
      }
      mark(g, extOf(r), 336, 500, 24);
      shade(g, 0, 0, 400, 540, 'rgba(255,255,255,.1)', 'rgba(60,40,15,.14)');
    },
    shape(b) {
      solid(b, tornPage(), 0, 0.0045, 0xe2d8ba, 0.0004);
      face(b, tornPage(), 0.0048, area(0, 0, 400, 540));
    },
  });

  /* table: a ledger sheet bound down one side */
  const ledger = (r) => ({
    size: [0.15, 0.14, 0.012],
    paint(g) {
      paper(g, 0, 0, 468, 500, '#eef0d8');
      write(g, baseOf(r), 24, 40, 420, 34, INK, SERIF, 'left');
      g.fillStyle = 'rgba(96,130,96,.22)'; g.fillRect(16, 72, 436, 40);
      for (let row = 2; row < 10; row += 2) g.fillRect(16, 72 + row * 40, 436, 40);
      g.strokeStyle = '#5f8063'; g.lineWidth = 2;
      for (let row = 0; row <= 10; row++) { g.beginPath(); g.moveTo(16, 72 + row * 40); g.lineTo(452, 72 + row * 40); g.stroke(); }
      for (const x of [16, 190, 278, 366, 452]) { g.beginPath(); g.moveTo(x, 72); g.lineTo(x, 472); g.stroke(); }
      g.strokeStyle = VERM; g.beginPath(); g.moveTo(372, 72); g.lineTo(372, 472); g.stroke();
      g.textBaseline = 'middle'; g.font = `700 24px ${MONO}`;
      for (let row = 1; row < 10; row++) {
        g.fillStyle = '#4b4235'; g.fillRect(28, 72 + row * 40 + 15, 70 + ((row * 37) % 80), 9);
        g.textAlign = 'right';
        for (let c = 0; c < 3; c++) g.fillText(String(((row * 131 + c * 57) % 900) + 12), 266 + c * 88, 72 + row * 40 + 21);
      }
      g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(286, 470); g.lineTo(444, 470); g.moveTo(286, 478); g.lineTo(444, 478); g.stroke();
      mark(g, extOf(r), 52, 487, 18);
      shade(g, 0, 0, 468, 500, 'rgba(255,255,255,.1)', 'rgba(50,50,15,.14)');
    },
    shape(b) {
      solid(b, outline(0.13, 0.14, 0.002, 0.01), 0, 0.0055, 0xd8dabf, 0.0006);
      face(b, outline(0.129, 0.139, 0.002, 0.01), 0.0058, area(0, 0, 468, 500));
      solid(b, outline(0.022, 0.144, 0.005, -0.064), 0, 0.011, 0x3f5a47, 0.0025); // cloth spine
      for (const y of [-0.05, 0, 0.05]) b.disc(0.0045, 0.0018, 0xc2a262, { x: -0.064, y, z0: 0.011 });
    },
  });

  /* zip and the rest: a kraft parcel tied with string, with its tag */
  const parcel = (r) => ({
    size: [0.15, 0.124, 0.036],
    paint(g) {
      paper(g, 0, 0, 512, 400, '#b98d58');
      // the paper folded in at the ends
      g.fillStyle = 'rgba(255,230,190,.2)'; g.beginPath(); g.moveTo(0, 0); g.lineTo(74, 200); g.lineTo(0, 400); g.fill();
      g.fillStyle = 'rgba(60,30,5,.2)'; g.beginPath(); g.moveTo(512, 0); g.lineTo(438, 200); g.lineTo(512, 400); g.fill();
      g.strokeStyle = 'rgba(80,45,15,.4)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 0); g.lineTo(74, 200); g.lineTo(0, 400); g.moveTo(512, 0); g.lineTo(438, 200); g.lineTo(512, 400); g.moveTo(74, 200); g.lineTo(438, 200); g.stroke();
      // a stamp and its postmark
      g.fillStyle = '#f3ead2'; g.fillRect(348, 34, 74, 86); g.fillStyle = VERM; g.fillRect(356, 42, 58, 70);
      g.strokeStyle = '#f3ead2'; g.lineWidth = 4; g.beginPath(); g.arc(385, 77, 18, 0, 7); g.stroke();
      g.strokeStyle = 'rgba(40,25,10,.55)'; g.lineWidth = 3; g.beginPath(); g.arc(338, 112, 30, 0, 7); g.stroke();
      shade(g, 0, 0, 512, 400);
      // the tag (its own corner of the canvas)
      paper(g, 0, 420, 420, 200, '#eee2c2');
      g.fillStyle = '#7a5a34'; g.beginPath(); g.arc(34, 520, 15, 0, 7); g.fill();
      write(g, baseOf(r), 234, 500, 340, 48);
      mark(g, extOf(r), 232, 575, 32);
    },
    shape(b) {
      solid(b, outline(0.142, 0.112, 0.006), 0, 0.03, 0xb48752, 0.004);
      face(b, outline(0.132, 0.102, 0.003), 0.0303, area(0, 0, 512, 400));
      const twine = 0xe6d3a8;
      b.box(0.145, 0.0036, 0.0022, twine, { y: 0.018, z0: 0.0304 });
      b.box(0.0036, 0.115, 0.0022, twine, { x: -0.03, z0: 0.0304 });
      for (const [rz, x, y] of [[0.5, -0.043, 0.027], [-0.5, -0.017, 0.027]]) b.add(new T.TorusGeometry(0.0105, 0.0017, 6, 20), twine, { x, y, z: 0.0335, rz });
      b.disc(0.0045, 0.003, twine, { x: -0.03, y: 0.018, z0: 0.0318 });
      // the tag, lying across the front
      const tag = poly([-0.034, -0.035], [-0.022, -0.052], [0.062, -0.052], [0.062, -0.012], [-0.022, -0.012], [-0.034, -0.025]);
      solid(b, tag, 0.0326, 0.0026, 0xd9ca9f, 0.0005);
      face(b, tag, 0.0354, area(0, 420, 420, 200));
      b.box(0.0014, 0.05, 0.0012, twine, { x: -0.0295, y: -0.006, z0: 0.033 });
    },
  });

  const builderFor = (r) => {
    if (r.kind === 'image') return print(r);
    if (r.kind === 'video') return videotape(r);
    if (r.kind === 'audio') return /\.(flac|wav|aiff?)$/i.test(r.name) ? vinyl(r) : cassette(r);
    if (r.kind === 'pdf') return pdf(r);
    if (r.kind === 'text') return note(r);
    if (r.kind === 'table') return ledger(r);
    return parcel(r);
  };

  function object(map, shape) {
    const b = bench();
    shape(b);
    const m = new T.Mesh(b.done(), new T.MeshBasicMaterial({ map, color: 0xe4dccd, vertexColors: true, toneMapped: false }));
    m.castShadow = m.receiveShadow = false;
    bed.add(m);
    return m;
  }
  function destroy(m) {
    m.removeFromParent();
    m.geometry.dispose(); m.material.map.dispose(); m.material.dispose();
  }

  /* ---------- the bed itself: a felt-lined board with a brass lip ---------- */
  const felt = tex(1024, 384, (g, w, h) => {
    g.fillStyle = '#4e3b2c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { g.fillStyle = i % 2 ? 'rgba(255,225,180,.07)' : 'rgba(0,0,0,.12)'; g.fillRect((i * 193) % w, (i * 107 + (i >> 3)) % h, 3, 2); }
    const light = g.createRadialGradient(w / 2, h * 0.75, 30, w / 2, h * 0.75, w * 0.55);
    light.addColorStop(0, 'rgba(255,196,124,.3)'); light.addColorStop(1, 'rgba(255,196,124,0)');
    g.fillStyle = light; g.fillRect(0, 0, w, h);
    const back = g.createLinearGradient(0, 0, 0, h * 0.4);
    back.addColorStop(0, 'rgba(0,0,0,.55)'); back.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = back; g.fillRect(0, 0, w, h * 0.4);
    g.strokeStyle = 'rgba(208,176,112,.5)'; g.lineWidth = 4; g.strokeRect(16, 16, w - 32, h - 32);
  });
  const liner = new T.Mesh(new T.PlaneGeometry(HALF * 2 + 0.008, DEEP + 0.008).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: felt, toneMapped: false }));
  liner.position.set(0, -0.001, -DEEP / 2);
  const lip = new T.Mesh(new T.BoxGeometry(HALF * 2 + 0.01, 0.016, 0.006), new T.MeshBasicMaterial({ color: 0x8d7444, toneMapped: false }));
  lip.position.set(0, -0.007, 0.004);
  bed.add(liner, lip);

  /* ---------- soft shadows, all in one draw ---------- */
  const shadowMap = tex(128, 128, (g) => {
    g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 14; g.shadowOffsetX = 500;
    g.fillStyle = '#000'; g.beginPath(); g.roundRect(20 - 500, 20, 88, 88, 8); g.fill();
  });
  const shadows = new T.InstancedMesh(
    new T.PlaneGeometry(1.42, 1.42).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }),
    MOST,
  );
  shadows.count = 0;
  shadows.frustumCulled = false;
  bed.add(shadows);
  const dummy = new T.Object3D();

  /* ---------- the things ---------- */
  let records = [];
  const bodies = new Map();   // id -> body
  let heap = [];              // bodies, bottom of the heap first
  let pending = null;         // the thing that just fell in, before its file has been kept
  let hovered = null, held = null, awake = false, since = 0, last = 0, spare = 0, loaded = false, plate = null, plateText = '';

  // sized so the things together take up about two thirds of the bed: room to lie flat and be pushed about
  const scaleFor = () => Math.max(0.66, Math.min(1.2, Math.sqrt(0.155 / (0.0198 * Math.max(1, records.length)))));
  const saved = () => { try { return JSON.parse(localStorage.getItem(POS_KEY)) || {}; } catch { return {}; } };
  function remember() {
    if (!heap.length) return;
    const out = {};
    [...heap].sort((p, q) => p.h - q.h).forEach((b, i) => { if (b.record.id) out[b.record.id] = [+b.u.toFixed(3), +b.v.toFixed(3), +b.a.toFixed(2), i]; });
    try { localStorage.setItem(POS_KEY, JSON.stringify(out)); } catch { /* private mode */ }
  }
  const wake = (b) => { b.still = 0; b.asleep = false; awake = true; };
  /** Something new happened: the heap has a few seconds to come to rest before it is simply put to sleep. */
  const stir = () => { since = 0; };
  const wakeAll = () => heap.forEach(wake);

  function dress(body, record, img) {
    const spec = builderFor(record);
    const map = surface((g) => spec.paint(g, img || null));
    body.record = record;
    body.size = spec.size;
    body.poly = spec.poly || RECT(spec.size[0], spec.size[1]);
    body.mesh = object(map, spec.shape);
    body.map = map;
    if (!record.thumb) return;
    createImageBitmap(record.thumb, { resizeWidth: 420, resizeQuality: 'medium' }).then((bitmap) => {
      if (body.map === map && !body.gone) {
        const g = map.image.getContext('2d');
        g.save(); g.scale(K, K); spec.paint(g, bitmap); patch(g); g.restore();
        map.needsUpdate = true;
        awake = true;
      }
      bitmap.close();
    }).catch(() => {}); // an unreadable picture keeps the painted stand-in
  }
  /** Repaints (or rebuilds) a body for a record, leaving it where it is. */
  function redress(body, record, img) {
    destroy(body.mesh);
    dress(body, record, img);
    weigh(body); world(body);
    wake(body);
  }
  function discard(body) {
    body.gone = true;
    destroy(body.mesh);
    if (held?.body === body) held = null;
  }

  function spawn(record, img) {
    const b = { u: 0, v: DEEP / 2, a: 0, du: 0, dv: 0, da: 0, h: 0, vh: 0, rest: 0, floor: 0, on: new Set(), strain: new Map(), tu: 0, tv: 0, lu: 0, lv: 0, wu: 0, wv: 0, air: 0, pu: 0, pv: 0, pa: 0, ph: 0, give: 0, pts: [], s: scaleFor(), lift: 0, still: 0, asleep: false, gone: false, onHit: null, settled: null };
    dress(b, record, img);
    weigh(b); world(b);
    heap.push(b);
    return b;
  }

  /* ---------- physics: flat rigid bodies on the sloping bed ----------
     In the plane of the bed every thing is a convex outline with mass and inertia; contacts are solved with
     impulses (with friction) and then pushed apart. In height, a thing either lies beside another (they collide)
     or rests on it (they don't): b.on holds what it rests on. It lies flat while its middle is over the support,
     and tips down off the edge once it is not. */
  const RECT = (w, d) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
  const SLOP = 0.0006, TALLEST = 0.062, PACE = 6, GIVE = 0.028;
  const thin = () => (heap.length > 12 ? 0.6 : 1);
  const squeeze = (h) => (h < 0.04 ? h : 0.04 + (TALLEST - 0.04) * (1 - Math.exp((0.04 - h) / (TALLEST - 0.04))));
  const thick = (b) => b.size[2] * b.s * thin();

  /** The outline in bed coordinates, and the mass that goes with it. */
  function world(b) {
    const c = Math.cos(b.a), s = Math.sin(b.a);
    b.pts = b.poly.map(([x, y]) => [b.u + (x * c - y * s) * b.s, b.v + (x * s + y * c) * b.s]);
  }
  function weigh(b) {
    const w = b.size[0] * b.s, d = b.size[1] * b.s;
    b.rad = Math.max(...b.poly.map(([x, y]) => Math.hypot(x, y))) * b.s;
    b.m = w * d * (0.6 + b.size[2] * 40);
    b.I = (b.m * (w * w + d * d)) / 12;
  }
  const inside = (pts, x, y) => pts.every(([ax, ay], i) => {
    const [bx, by] = pts[(i + 1) % pts.length];
    return (bx - ax) * (y - ay) - (by - ay) * (x - ax) >= 0;
  });
  /** The edge of P that Q is least far behind. */
  function separation(P, Q) {
    let best = -Infinity, at = 0, nx = 0, ny = 0;
    for (let i = 0; i < P.length; i++) {
      const [ax, ay] = P[i], [bx, by] = P[(i + 1) % P.length];
      const l = Math.hypot(bx - ax, by - ay), x = (by - ay) / l, y = (ax - bx) / l;
      let low = Infinity;
      for (const [qx, qy] of Q) low = Math.min(low, (qx - ax) * x + (qy - ay) * y);
      if (low > best) { best = low; at = i; nx = x; ny = y; if (best > 0) break; }
    }
    return { sep: best, at, nx, ny };
  }
  /** Contact between two outlines: normal from p to q, depth, and up to two points. Null when apart. */
  function collide(p, q) {
    const one = separation(p.pts, q.pts);
    if (one.sep > 0) return null;
    const two = separation(q.pts, p.pts);
    if (two.sep > 0) return null;
    const flip = two.sep > one.sep + 0.0005;
    const ref = flip ? two : one, R = flip ? q.pts : p.pts, I = flip ? p.pts : q.pts;
    const { nx, ny } = ref;
    let edge = 0, low = Infinity;
    for (let i = 0; i < I.length; i++) {
      const [ax, ay] = I[i], [bx, by] = I[(i + 1) % I.length];
      const d = ((by - ay) * nx + (ax - bx) * ny) / Math.hypot(bx - ax, by - ay);
      if (d < low) { low = d; edge = i; }
    }
    let seg = [I[edge], I[(edge + 1) % I.length]];
    const [r1x, r1y] = R[ref.at], [r2x, r2y] = R[(ref.at + 1) % R.length];
    const tl = Math.hypot(r2x - r1x, r2y - r1y), tx = (r2x - r1x) / tl, ty = (r2y - r1y) / tl;
    // keep the part of the facing edge that lies alongside the reference edge
    for (const [x, y, limit] of [[tx, ty, r2x * tx + r2y * ty], [-tx, -ty, -(r1x * tx + r1y * ty)]]) {
      const [a, b] = seg, da = a[0] * x + a[1] * y - limit, db = b[0] * x + b[1] * y - limit;
      if (da > 0 && db > 0) return null;
      if (da > 0 || db > 0) {
        const k = da / (da - db), cutAt = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
        seg = da > 0 ? [cutAt, b] : [a, cutAt];
      }
    }
    const points = [];
    let depth = 0;
    for (const [x, y] of seg) {
      const d = -((x - r1x) * nx + (y - r1y) * ny);
      if (d >= 0) { points.push([x, y]); depth = Math.max(depth, d); }
    }
    return points.length ? { nx: flip ? -nx : nx, ny: flip ? -ny : ny, depth, points } : null;
  }

  /** Does p already rest, directly or through others, on q? */
  const restsOn = (p, q, seen = new Set()) => p === q || [...p.on].some((o) => !seen.has(o) && (seen.add(o), restsOn(o, q, seen)));
  function climb(top, under) {
    if (top.on.has(under) || restsOn(under, top)) return;
    top.on.add(under);
    wake(top);
  }
  const apart = (p, q) => { p.on.delete(q); q.on.delete(p); };

  const inverse = (b) => (b.asleep ? [0, 0] : held?.body === b ? [1 / (b.m * 25), 1 / (b.I * 8)] : [1 / b.m, 1 / b.I]);
  const speedOf = (b) => Math.hypot(b.du, b.dv) + Math.abs(b.da) * b.rad * 0.5;

  /** Where each thing lies in height, worked out from the bottom of the heap upwards. */
  function level(b, done) {
    if (done.has(b)) return;
    done.add(b);
    let rest = 0, floor = 0, lu = 0, lv = 0, dropped = false;
    for (const o of b.on) {
      if (o.gone || !heap.includes(o)) { b.on.delete(o); dropped = true; continue; }
      level(o, done);
      const top = squeeze(o.h + thick(o));
      let h = top, f = top, tu = 0, tv = 0;
      if (!inside(o.pts, b.u, b.v)) {
        // the nearest point of the support's edge: the thing leans on it and reaches down to the bed
        let d = Infinity, cx = 0, cy = 0;
        o.pts.forEach(([ax, ay], i) => {
          const [bx, by] = o.pts[(i + 1) % o.pts.length], ex = bx - ax, ey = by - ay;
          const k = Math.max(0, Math.min(1, ((b.u - ax) * ex + (b.v - ay) * ey) / (ex * ex + ey * ey)));
          const x = ax + ex * k, y = ay + ey * k, dist = Math.hypot(b.u - x, b.v - y);
          if (dist < d) { d = dist; cx = x; cy = y; }
        });
        const nx = (b.u - cx) / (d || 1), ny = (b.v - cy) / (d || 1);
        const r = Math.max(0.01, ...b.pts.map(([x, y]) => (x - b.u) * nx + (y - b.v) * ny));
        const angle = Math.atan(top / (d + r));
        h = (top * r) / (d + r); f = 0; tu = nx * angle; tv = ny * angle;
      }
      if (h > rest) { rest = h; floor = f; lu = tu; lv = tv; }
    }
    if (b.asleep && (dropped || Math.abs(rest - b.h) > 0.0008)) wake(b);
    b.rest = rest; b.floor = floor; b.lu = lu; b.lv = lv;
  }

  /** The hand: keeps the point it took hold of on the pointer, so the rest swings round behind it. */
  function carry(b, dt) {
    const c = Math.cos(b.a), s = Math.sin(b.a), [gx, gy] = held.grip;
    const rx = (gx * c - gy * s) * b.s, ry = (gx * s + gy * c) * b.s;
    // the pointer's own movement, plus whatever is still to be made up
    let wantX = held.vu + (held.x - (b.u + rx)) * 45, wantY = held.vv + (held.y - (b.v + ry)) * 45;
    const fast = Math.hypot(wantX, wantY);
    if (fast > PACE) { wantX *= PACE / fast; wantY *= PACE / fast; }
    b.dv -= 1.4 * dt; // its own weight on the slope: the far side hangs towards the front
    const im = 1 / b.m, ii = 1 / b.I;
    const k11 = im + ry * ry * ii, k22 = im + rx * rx * ii, k12 = -rx * ry * ii, det = k11 * k22 - k12 * k12;
    const dx = wantX - (b.du - b.da * ry), dy = wantY - (b.dv + b.da * rx), q = Math.min(1, dt * 72);
    const jx = ((k22 * dx - k12 * dy) / det) * q, jy = ((k11 * dy - k12 * dx) / det) * q;
    b.du += jx * im; b.dv += jy * im; b.da += (rx * jy - ry * jx) * ii;
    b.da = Math.max(-9, Math.min(9, b.da * Math.exp(-5 * dt)));
  }

  /** Impulses and push-out against the four walls. */
  function walls(b, bounce = 0.42) {
    const W = HALF + b.give, front = -b.give, back = DEEP + b.give;
    for (const [nx, ny, limit] of [[1, 0, -W], [-1, 0, -W], [0, 1, front], [0, -1, -back]]) {
      world(b);
      let worst = 0, px = 0, py = 0;
      for (const [x, y] of b.pts) { const d = limit - (x * nx + y * ny); if (d > worst) { worst = d; px = x; py = y; } }
      if (!worst) continue;
      const rx = px - b.u, ry = py - b.v, rn = rx * ny - ry * nx, k = 1 / b.m + (rn * rn) / b.I;
      const vn = (b.du - b.da * ry) * nx + (b.dv + b.da * rx) * ny;
      if (vn < -0.12) knock(-vn * 0.8);
      if (vn < 0) { const j = (-(1 + bounce) * vn) / k; b.du += (j * nx) / b.m; b.dv += (j * ny) / b.m; b.da += (j * rn) / b.I; }
      const push = worst / k;
      b.u += (push * nx) / b.m; b.v += (push * ny) / b.m; b.a += (push * rn) / b.I;
    }
    // whatever the turning left over: nothing ever goes through a wall
    world(b);
    const us = b.pts.map((p) => p[0]), vs = b.pts.map((p) => p[1]);
    const mu = Math.max(0, -W - Math.min(...us)) - Math.max(0, Math.max(...us) - W);
    const mv = Math.max(0, front - Math.min(...vs)) - Math.max(0, Math.max(...vs) - back);
    if (mu || mv) { b.u += mu; b.v += mv; world(b); }
  }

  /** How much of p is hidden under things lying higher than it, 0..1. */
  function covered(p) {
    const over = heap.filter((o) => o !== p && o.h > p.h + 0.001 && Math.hypot(o.u - p.u, o.v - p.v) < o.rad + p.rad);
    if (!over.length) return { part: 0, over };
    const c = Math.cos(p.a), s = Math.sin(p.a), w = p.size[0] * p.s, d = p.size[1] * p.s;
    let hid = 0;
    for (let i = 0; i < 25; i++) {
      const x = ((i % 5) / 5 - 0.4) * w, y = (((i / 5) | 0) / 5 - 0.4) * d;
      const u = p.u + x * c - y * s, v = p.v + x * s + y * c;
      if (over.some((o) => inside(o.pts, u, v))) hid++;
    }
    return { part: hid / 25, over };
  }
  /** Left alone, the pile opens out: whatever hides too much of something else slides off it, while there is room. */
  function spread(dt) {
    let busy = false;
    for (const b of heap) world(b);
    for (const p of heap) {
      const { part, over } = covered(p);
      if (part <= 0.32) continue;
      for (const o of over) {
        let x = o.u - p.u, y = (o.v - p.v) * 1.3;
        // the way out is along the bed when the wall is in the way
        if (Math.abs(o.u) > HALF - 0.09 && x * o.u > 0) x = -x * 0.3;
        if ((o.v < 0.08 && y < 0) || (o.v > DEEP - 0.08 && y > 0)) y = -y * 0.3;
        if (Math.hypot(x, y) < 0.004) x = p.u > 0 ? -1 : 1;
        const l = Math.hypot(x, y), go = 0.2 * dt;
        o.u += (x / l) * go; o.v += (y / l) * go;
        p.u -= (x / l) * go * 0.35; p.v -= (y / l) * go * 0.35;
        wake(o); wake(p); walls(o); walls(p);
        busy = true;
      }
    }
    return busy;
  }

  function step(dt) {
    since += dt;
    const late = since > 5 && !held; // whatever is still fidgeting after this is put to sleep
    for (const b of heap) { if (b !== held?.body && b.give) { b.give = b.give < 0.0004 ? 0 : b.give * Math.exp(-14 * dt); wake(b); } weigh(b); world(b); b.pu = b.u; b.pv = b.v; b.pa = b.a; b.ph = b.h; }
    const hand = held?.body;
    const tidying = !held && since < 2.4 && heap.length > 1 && spread(dt);

    // who touches whom: side by side (a contact) or one on the other
    const contacts = [];
    for (let i = 0; i < heap.length; i++) {
      for (let j = i + 1; j < heap.length; j++) {
        const p = heap[i], q = heap[j];
        if (p.asleep && q.asleep) continue;
        const m = Math.hypot(p.u - q.u, p.v - q.v) < p.rad + q.rad && collide(p, q);
        if (!m) { apart(p, q); hand?.strain.delete(p === hand ? q : p); continue; }
        if (restsOn(p, q) || restsOn(q, p)) continue; // the same stack: one carries the other
        // nothing sliding sideways gets this deep in one step: one of them has come down onto the other
        if (m.depth > (p === hand || q === hand ? 0.018 : 0.012)) {
          const upper = p === hand || (q !== hand && p.h >= q.h) ? p : q;
          climb(upper, upper === p ? q : p);
          continue;
        }
        if (p !== hand && q !== hand) {
          if (p.h > q.h + thick(q) * 0.6) { climb(p, q); continue; }
          if (q.h > p.h + thick(p) * 0.6) { climb(q, p); continue; }
        } else {
          const other = p === hand ? q : p;
          if (hand.h > other.h + thick(other) * 0.6) { climb(hand, other); continue; }
        }
        if (m.depth > SLOP + 0.0004 || speedOf(p) > 0.012 || speedOf(q) > 0.012) {
          if (p.asleep && speedOf(q) + m.depth * 8 > 0.02) wake(p);
          if (q.asleep && speedOf(p) + m.depth * 8 > 0.02) wake(q);
        }
        contacts.push({ p, q, m, jn: m.points.map(() => 0), jt: m.points.map(() => 0) });
      }
    }

    // forces
    for (const b of heap) {
      if (b === hand) { carry(b, dt); continue; }
      if (b.asleep || b.h > b.rest + 0.002) continue; // no friction in the air
      const drag = Math.exp(-0.8 * dt);
      b.du *= drag; b.dv *= drag; b.da *= drag;
      const v = Math.hypot(b.du, b.dv), left = Math.max(0, v - 0.55 * dt);
      if (v) { b.du *= left / v; b.dv *= left / v; }
      b.da = Math.sign(b.da) * Math.max(0, Math.abs(b.da) - 5 * dt);
    }

    // velocities
    for (let n = 0; n < 8; n++) {
      for (const c of contacts) {
        const { p, q, m } = c, [ip, iip] = inverse(p), [iq, iiq] = inverse(q);
        if (!ip && !iq) continue;
        m.points.forEach(([x, y], k) => {
          const ax = x - p.u, ay = y - p.v, bx = x - q.u, by = y - q.v;
          const vx = q.du - q.da * by - p.du + p.da * ay, vy = q.dv + q.da * bx - p.dv - p.da * ax;
          const apply = (jx, jy) => {
            p.du -= jx * ip; p.dv -= jy * ip; p.da -= (ax * jy - ay * jx) * iip;
            q.du += jx * iq; q.dv += jy * iq; q.da += (bx * jy - by * jx) * iiq;
          };
          const vn = vx * m.nx + vy * m.ny, an = ax * m.ny - ay * m.nx, bn = bx * m.ny - by * m.nx;
          if (n === 0) c.closing = Math.max(c.closing || 0, -vn);
          const kn = ip + iq + an * an * iip + bn * bn * iiq;
          const jn = Math.max(0, c.jn[k] - vn / kn / m.points.length);
          const dn = jn - c.jn[k]; c.jn[k] = jn;
          apply(dn * m.nx, dn * m.ny);
          const tx = -m.ny, ty = m.nx, at = ax * ty - ay * tx, bt = bx * ty - by * tx;
          const vt = (q.du - q.da * by - p.du + p.da * ay) * tx + (q.dv + q.da * bx - p.dv - p.da * ax) * ty;
          const jt = Math.max(-0.3 * jn, Math.min(0.3 * jn, c.jt[k] - vt / (ip + iq + at * at * iip + bt * bt * iiq) / m.points.length));
          const dj = jt - c.jt[k]; c.jt[k] = jt;
          apply(dj * tx, dj * ty);
        });
      }
    }

    // positions, then push apart what still overlaps
    for (const b of heap) if (!b.asleep) { b.u += b.du * dt; b.v += b.dv * dt; b.a += b.da * dt; }
    for (let n = 0; n < 6; n++) {
      for (const { p, q } of contacts) {
        if (restsOn(p, q) || restsOn(q, p)) continue;
        world(p); world(q);
        const m = collide(p, q);
        if (!m || m.depth <= SLOP) continue;
        const [ip, iip] = inverse(p), [iq, iiq] = inverse(q);
        if (!ip && !iq) continue;
        const x = m.points.reduce((s, o) => s + o[0], 0) / m.points.length, y = m.points.reduce((s, o) => s + o[1], 0) / m.points.length;
        const an = (x - p.u) * m.ny - (y - p.v) * m.nx, bn = (x - q.u) * m.ny - (y - q.v) * m.nx;
        const push = ((m.depth - SLOP) * 0.8) / (ip + iq + an * an * iip + bn * bn * iiq);
        p.u -= m.nx * push * ip; p.v -= m.ny * push * ip; p.a -= an * push * iip;
        q.u += m.nx * push * iq; q.v += m.ny * push * iq; q.a += bn * push * iiq;
      }
      for (const b of heap) if (!b.asleep) walls(b);
    }

    // what cannot be pushed aside is ridden over
    for (const b of heap) world(b);
    for (const { p, q, closing } of contacts) {
      if (restsOn(p, q) || restsOn(q, p)) continue;
      const m = collide(p, q);
      if (closing > 0.1) knock(closing);
      if (p === hand || q === hand) {
        // it shoves whatever will move; only what is jammed (still overlapping after the push) gets ridden over
        const other = p === hand ? q : p, deep = m ? m.depth : 0;
        const strain = Math.max(0, (hand.strain.get(other) || 0) + (deep > 0.0045 ? dt : -dt * 0.5));
        hand.strain.set(other, strain);
        if (strain > 0.08 || deep > 0.012) climb(hand, other);
      } else {
        const fast = speedOf(p) > speedOf(q) ? p : q, slow = fast === p ? q : p;
        if (closing > 1.15 && speedOf(fast) > 0.8) { climb(fast, slow); fast.vh = 0.16; }
        else if (m && m.depth > 0.007) climb(heap.indexOf(p) > heap.indexOf(q) ? p : q, heap.indexOf(p) > heap.indexOf(q) ? q : p);
      }
    }

    // height: what each rests on, gravity, riding up, leaning
    const done = new Set();
    for (const b of heap) level(b, done);
    let moving = false;
    for (const b of heap) {
      if (b.asleep) continue;
      for (const o of b.on) {
        // carried along by whatever it lies on
        if (b !== hand && !o.asleep && b.h <= b.rest + 0.002) {
          const q = Math.min(1, dt * (o === hand ? 1.5 : 5)); // pulled out from under, it mostly stays behind
          b.du += (o.du - b.du) * q; b.dv += (o.dv - b.dv) * q; b.da += (o.da - b.da) * q * 0.5;
        }
      }
      if (b.h < b.rest) { b.h = Math.min(b.rest, b.h + dt * Math.max(0.05, (b.rest - b.h) * 16)); b.vh = Math.max(0, b.vh); }
      else if (b.h > b.rest || b.vh) {
        b.vh -= G * dt;
        b.h += b.vh * dt;
        if (b.h <= b.rest) {
          const power = -b.vh;
          b.h = b.rest;
          if (power > 0.14) {
            knock(power * 0.7);
            b.vh = power * 0.28;
            b.onHit?.(Math.min(1, power / 0.7));
            b.du += (Math.random() - 0.5) * power * 0.25; b.da += (Math.random() - 0.5) * power * 4;
            b.wu *= -0.4; b.wv *= -0.4;
          } else b.vh = 0;
        }
      }
      if (b !== hand) {
        if (b.h > b.rest + 0.012) { b.tu += b.wu * dt; b.tv += b.wv * dt; }
        else {
          const q = Math.min(1, dt * 14);
          b.tu += (b.lu - b.tu) * q; b.tv += (b.lv - b.tv) * q; b.wu *= 0.9; b.wv *= 0.9;
        }
      }
      if (b === hand) { moving = true; continue; }
      const quiet = Math.hypot(b.du, b.dv) < 0.008 && Math.abs(b.da) < 0.07 && Math.abs(b.h - b.rest) < 0.0006 && Math.abs(b.vh) < 0.02 && Math.abs(b.tu - b.lu) + Math.abs(b.tv - b.lv) < 0.015;
      b.still = quiet ? b.still + dt : 0;
      if ((b.still > 0.3 && !tidying) || late) {
        b.asleep = true; b.du = b.dv = b.da = b.vh = 0; b.tu = b.lu; b.tv = b.lv; b.h = b.rest; b.onHit = null;
        b.settled?.(); b.settled = null;
      } else moving = true;
    }
    return moving;
  }

  /** Runs the heap to rest at once: on reload, and when motion is reduced. */
  function settle() {
    for (let i = 0; i < 1800; i++) if (!step(STEP)) break;
  }

  const spinQ = new T.Quaternion(), tipQ = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), axis = new T.Vector3();
  /** How high the thing is drawn. In the hand it floats just clear, and does not jump when it mounts something low. */
  const height = (b, h = b.h) => (held?.body === b ? Math.max(h + b.air * 0.3, b.air) : h + b.air);
  function pose(dt) {
    const t = awake ? Math.max(0, Math.min(1, spare / STEP)) : 1;
    let count = 0, easing = false;
    const k = dt ? Math.min(1, dt * 14) : 1;
    heap.forEach((b, i) => {
      const hand = held?.body === b, pressed = hand || held?.take === b;
      const want = hovered === b && !held?.body ? 1 : hand ? 0.6 : 0, size = scaleFor();
      b.lift += (want - b.lift) * k;
      b.s += (size - b.s) * k;
      if (Math.abs(size - b.s) > 0.003) wake(b); // the others arrived or left: it grows or shrinks
      b.air += ((pressed ? 0.022 : 0) - b.air) * (dt ? Math.min(1, dt * 26) : 1);
      if (hand) {
        // hangs from the grip, and leans into the way it is being moved
        const c = Math.cos(b.a), s = Math.sin(b.a), [gx, gy] = held.grip;
        const tu = Math.max(-0.2, Math.min(0.2, -(gx * c - gy * s) * b.s * 2.4 - b.du * 0.12));
        const tv = Math.max(-0.2, Math.min(0.2, -(gx * s + gy * c) * b.s * 2.4 - b.dv * 0.12));
        b.tu += (tu - b.tu) * k * 0.6; b.tv += (tv - b.tv) * k * 0.6;
      }
      if (Math.abs(want - b.lift) > 0.01 || Math.abs(size - b.s) > 0.003 || (!pressed && b.air > 0.0008) || (pressed && b.air < 0.021)) easing = true;
      const angle = Math.min(0.7, Math.hypot(b.tu, b.tv));
      // drawn between the last two steps, so motion is even at any refresh rate
      const mix = b.asleep ? 1 : t, u = b.pu + (b.u - b.pu) * mix, v = b.pv + (b.v - b.pv) * mix;
      const a = b.pa + (b.a - b.pa) * mix, h = b.ph + (b.h - b.ph) * mix;
      b.mesh.material.color.setHex(0xe4dccd).multiplyScalar(1 + Math.max(0, b.lift) * 0.2);
      spinQ.setFromAxisAngle(UP, a);
      if (angle > 1e-4) {
        axis.set(-b.tv, 0, -b.tu).normalize(); // tips so that the (tu, tv) side goes down
        b.mesh.quaternion.copy(tipQ.setFromAxisAngle(axis, angle)).multiply(spinQ);
      } else b.mesh.quaternion.copy(spinQ);
      // off its support a tipped thing must not dig into the bed
      const dig = b.h <= b.rest + 0.001 && !hand ? 0 : Math.sin(angle) * b.size[0] * b.s * 0.3;
      b.mesh.position.set(u, height(b, h) + dig + i * 0.0002 + (hand ? 0 : b.lift * 0.012), -v);
      b.mesh.scale.set(b.s, b.s * thin(), b.s);
      const high = Math.min(1, Math.max(0, height(b, h) - b.floor + b.lift * 0.012) / 0.06);
      dummy.position.set(u + 0.004 + high * 0.022, b.floor + i * 0.0002 + 0.0004, -v + 0.006 + high * 0.016);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(b.size[0] * b.s * (1 - high * 0.08), 1, b.size[1] * b.s * (1 - high * 0.08));
      dummy.updateMatrix();
      shadows.setMatrixAt(count++, dummy.matrix);
    });
    shadows.count = count;
    shadows.instanceMatrix.needsUpdate = true;
    return easing;
  }

  /* ---------- the count plate ---------- */
  function setPlate(hidden, total) {
    const text = hidden ? `${hidden}/${total}` : '';
    if (text === plateText) return;
    plateText = text;
    if (plate) { destroy(plate); plate = null; }
    if (!hidden) return;
    const map = surface((g) => {
      g.fillStyle = '#d9c088'; g.fillRect(0, 0, 440, 440);
      g.strokeStyle = '#5a4424'; g.lineWidth = 10; g.strokeRect(20, 20, 400, 400);
      words(g, `+${hidden}`, 220, 180, 370, 210, '#8d2c1a');
      words(g, `全部 ALL ${total}`, 220, 350, 370, 66, '#2b231c', JP);
    });
    plate = object(map, (b) => { b.box(0.094, 0.082, 0.01, brass); b.card(0.088, 0.076, area(0, 0, 440, 440), { z: 0.0106 }); });
    plate.position.set(HALF - 0.052, HIGHEST + 0.014, -0.046);
  }

  /* ---------- keeping the heap in step with the files ---------- */
  /** A spot away from the others, favouring the front; one thing alone lands in the middle. */
  function scatter(b) {
    b.a = (Math.random() - 0.5) * 1.2;
    let best = -1;
    for (let i = 0; i < 40; i++) {
      const u = (Math.random() - 0.5) * HALF * 1.8, v = 0.035 + Math.random() * 0.175;
      let gap = 1;
      for (const o of heap) if (o !== b) gap = Math.min(gap, Math.hypot(u - o.u, (v - o.v) * 1.4));
      const score = gap - Math.abs(u) * 0.04 - v * 0.12;
      if (score > best) { best = score; b.u = u; b.v = v; }
    }
    if (heap.length === 1) { b.u = 0.01; b.v = DEEP * 0.48; b.a = -0.14; }
  }
  /** Lets a body tumble out of the chute at the back. */
  function throwIn(b, wait = 0) {
    stir();
    scatter(b); // towards the emptiest part of the bed
    b.v = Math.min(DEEP * 0.75, b.v + 0.05);
    b.a *= 0.8;
    b.du = (Math.random() - 0.5) * 0.25; b.dv = -0.25 - Math.random() * 0.2; b.da = (Math.random() - 0.5) * 3;
    b.h = 0.07 + Math.min(0.02, wait * 0.1); b.vh = -wait * 0.2;
    b.on.clear();
    b.tu = (Math.random() - 0.5) * 0.4; b.tv = -0.45; b.wu = (Math.random() - 0.5) * 4; b.wv = 2.6;
    b.pu = b.u; b.pv = b.v; b.pa = b.a; b.ph = b.h;
    wake(b);
  }

  function sync() {
    stir();
    records.sort((a, b) => b.at - a.at);
    const shown = records.slice(0, records.length > MOST ? MOST - 1 : MOST);
    const keep = new Set(shown.map((r) => r.id));
    for (const [id, b] of bodies) if (!keep.has(id)) { bodies.delete(id); heap.splice(heap.indexOf(b), 1); discard(b); wakeAll(); }
    // the thing that just fell takes on the file it stands for (the first one kept, so never a second copy)
    if (pending) {
      const mine = shown.filter((r) => !bodies.has(r.id) && r.at >= pending.born).pop();
      if (mine) { const b = pending; pending = null; bodies.set(mine.id, b); redress(b, mine); }
    }
    const at = saved(), fresh = [];
    for (const r of [...shown].reverse()) {
      let b = bodies.get(r.id);
      if (b) {
        // the thumbnail by size: each listing hands out a new Blob
        if (b.record.name !== r.name || b.record.kind !== r.kind || b.record.thumb?.size !== r.thumb?.size) redress(b, r);
        b.record = r;
        continue;
      }
      b = spawn(r);
      bodies.set(r.id, b);
      fresh.push(b);
    }
    if (!loaded) {
      // on arrival the heap is simply there, as it was left
      const order = (b) => at[b.record.id]?.[3] ?? 1000;
      heap.sort((a, b) => order(a) - order(b));
      for (const b of heap) {
        const p = at[b.record.id];
        if (p) [b.u, b.v, b.a] = p; else scatter(b);
        weigh(b); walls(b);
      }
      // the saved order is the order of the heap: whatever overlaps something earlier lies on it
      heap.forEach((b, i) => { for (let j = 0; j < i; j++) if (collide(b, heap[j])) b.on.add(heap[j]); });
      const done = new Set();
      for (const b of heap) level(b, done);
      for (const b of heap) { b.h = b.ph = b.rest; b.pu = b.u; b.pv = b.v; b.pa = b.a; b.tu = b.lu; b.tv = b.lv; }
      wakeAll();
      // saved things stay exactly put; only unplaced ones need to shuffle
      if (fresh.every((b) => at[b.record.id])) for (const b of heap) b.still = 0.25;
      since = 3; // as it was left: no opening out on the way in
      settle();
    } else {
      fresh.forEach((b, i) => throwIn(b, i * 0.03));
      if (reduce) settle();
    }
    setPlate(records.length - shown.length, records.length);
    awake = true;
    remember();
  }

  /* ---------- what it sounds like ---------- */
  let lastKnock = 0, noise = null, slide = null;
  function hush(ctx) {
    if (noise?.sampleRate === ctx.sampleRate) return noise;
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return noise;
  }
  /** One soft knock of card on felt; `power` is roughly the closing speed. */
  function knock(power) {
    const now = performance.now();
    if (!loaded || power < 0.1 || now - lastKnock < 70) return;
    const bus = audioBus();
    if (!bus) return;
    lastKnock = now;
    const { ctx, master } = bus, t = ctx.currentTime;
    const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = hush(ctx);
    band.type = 'lowpass'; band.frequency.value = 500 + Math.min(1, power) * 1400;
    g.gain.setValueAtTime(Math.min(0.22, 0.04 + power * 0.14), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    src.connect(band).connect(g).connect(master);
    src.start(t, Math.random() * 0.8, 0.09);
  }
  /** The rustle of a thing being slid along; its loudness follows how fast it goes. */
  function hiss(on) {
    if (!on) {
      if (!slide) return;
      const { src, g, ctx } = slide;
      slide = null;
      g.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
      src.stop(ctx.currentTime + 0.2);
      return;
    }
    if (!slide) {
      const bus = audioBus();
      if (!bus) return;
      const { ctx, master } = bus;
      const src = ctx.createBufferSource(), band = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = hush(ctx); src.loop = true;
      band.type = 'bandpass'; band.frequency.value = 2400; band.Q.value = 0.6;
      g.gain.value = 0;
      src.connect(band).connect(g).connect(master);
      src.start();
      slide = { src, g, ctx };
    }
    const b = held?.body, v = b ? Math.hypot(b.du, b.dv) : 0;
    slide.g.gain.setTargetAtTime(Math.min(0.05, v * 0.06), slide.ctx.currentTime, 0.04);
  }

  /* ---------- picking ---------- */
  const opening = new T.Mesh(new T.PlaneGeometry(tray.w, tray.h), new T.MeshBasicMaterial());
  opening.position.set(tray.x + tray.w / 2, tray.y + tray.h / 2, F);
  opening.updateMatrixWorld();

  /** What is under the ray: a body, 'plate', 'empty' (bare tray) or null. */
  function under(raycaster) {
    if (!heap.length || !raycaster.intersectObject(opening, false).length) return null;
    root.updateMatrixWorld();
    const meshes = heap.map((b) => b.mesh);
    if (plate) meshes.push(plate);
    const first = raycaster.intersectObjects(meshes, false)[0];
    return !first ? 'empty' : heap.find((b) => b.mesh === first.object) || 'plate';
  }
  const idOf = (u) => (typeof u === 'object' && u.record.id) || 'all';
  function point(b) { if (hovered !== b) { hovered = b; awake = true; } }

  /** The id under the ray, 'all' for the plate or the bare tray, or null. Also sets the hover lift. */
  function hit(raycaster) {
    const u = under(raycaster);
    point(u && typeof u === 'object' ? u : null);
    return u ? idOf(u) : null;
  }

  const slope = new T.Plane(), up3 = new T.Vector3(), at3 = new T.Vector3();
  /** The pointer on a plane parallel to the bed, at height h, in bed terms. */
  function onBed(raycaster, h) {
    bed.updateWorldMatrix(true, false);
    slope.setFromNormalAndCoplanarPoint(up3.set(0, 1, 0).applyQuaternion(bed.quaternion), bed.localToWorld(at3.set(0, h, 0)));
    if (!raycaster.ray.intersectPlane(slope, at3)) return null;
    bed.worldToLocal(at3);
    return { u: at3.x, v: -at3.z };
  }

  /** A finger is wider than a cursor: the nearest thing within reach of it. */
  function near(raycaster, reach) {
    let best = null;
    for (const b of heap) {
      const p = onBed(raycaster, b.h + thick(b));
      if (!p) continue;
      world(b);
      let d = inside(b.pts, p.u, p.v) ? 0 : Infinity;
      for (let i = 0; d && i < b.pts.length; i++) {
        const [ax, ay] = b.pts[i], [bx, by] = b.pts[(i + 1) % b.pts.length], ex = bx - ax, ey = by - ay;
        const k = Math.max(0, Math.min(1, ((p.u - ax) * ex + (p.v - ay) * ey) / (ex * ex + ey * ey)));
        d = Math.min(d, Math.hypot(p.u - ax - ex * k, p.v - ay - ey * k));
      }
      if (d <= reach) { reach = d; best = b; }
    }
    return best;
  }

  /** Pointer pressed. True when it landed on a thing: it is then ours, and the view should not turn. */
  function down(raycaster, { touch = false } = {}) {
    if (held) release(false);
    let b = under(raycaster);
    if (b === 'empty') b = near(raycaster, touch ? 0.035 : 0.012) || b;
    if (!b) return false;
    // bare felt still belongs to the tray: the street does not swing round from inside the slot
    if (b === 'empty') { held = { body: null, id: 'all', moved: false }; return true; }
    held = { body: null, id: idOf(b), moved: false, trail: [], vu: 0, vv: 0 };
    const h = b !== 'plate' && b.h + b.air + thick(b);
    const p = b !== 'plate' && onBed(raycaster, h);
    if (p) {
      // the point of the thing that was taken hold of, in its own terms
      const c = Math.cos(b.a), s = Math.sin(b.a), x = p.u - b.u, y = p.v - b.v;
      Object.assign(held, { take: b, grip: [(x * c + y * s) / b.s, (y * c - x * s) / b.s], u: p.u, v: p.v, x: p.u, y: p.v, ray: raycaster.ray.clone() });
      stir();
      wake(b);
    }
    return true;
  }
  const aim = { ray: null }; // onBed() wants something shaped like a raycaster
  /** Where the pointer is now, on the level the held thing is drawn at, so it stays under the finger as it rises. */
  function track() {
    const b = held.take;
    aim.ray = held.ray;
    const p = onBed(aim, height(b) + thick(b));
    if (!p) return;
    // past the edge it still gives a little, less and less
    const band = (x, lo, hi) => (x < lo ? lo - GIVE * (1 - Math.exp((x - lo) / 0.08)) : x > hi ? hi + GIVE * (1 - Math.exp((hi - x) / 0.08)) : x);
    held.u = band(p.u, -HALF, HALF); held.v = band(p.v, 0, DEEP);
    b.give = Math.max(Math.abs(held.u) - HALF, -held.v, held.v - DEEP, 0);
  }
  /** Pointer moved far enough to count as a drag. */
  function drag(raycaster) {
    if (!held) return;
    held.moved = true;
    stir();
    const b = held.take;
    if (!b || b.gone) return;
    held.ray.copy(raycaster.ray);
    if (!held.body) {
      held.body = b;
      // what lies under or over it stays so until they part: it slides out, and nothing bursts apart
      b.strain.clear();
      heap.push(...heap.splice(heap.indexOf(b), 1));
      wakeAll();
      hiss(true);
    }
    track();
    const now = performance.now();
    held.trail.push([now, held.u, held.v]);
    while (held.trail.length > 2 && now - held.trail[0][0] > 90) held.trail.shift();
    awake = true;
  }
  function release(fling) {
    const b = held?.body, trail = held?.trail;
    held = null;
    hiss(false);
    if (!b) return;
    stir();
    // thrown with the speed of the hand over its last moments; a hand that had stopped just puts it down
    let du = 0, dv = 0;
    const end = trail[trail.length - 1];
    if (fling && end && performance.now() - end[0] < 70) {
      const from = trail[0], span = Math.max(0.03, (end[0] - from[0]) / 1000);
      du = ((end[1] - from[1]) / span) * 1.15; dv = ((end[2] - from[2]) / span) * 1.15;
      const v = Math.hypot(du, dv);
      if (v > 2) { du *= 2 / v; dv *= 2 / v; }
    }
    b.du = du; b.dv = dv; b.da = fling ? Math.max(-7, Math.min(7, b.da)) : 0;
    b.strain.clear();
    wake(b);
    if (reduce) { b.du = b.dv = b.da = 0; settle(); awake = true; remember(); }
  }
  /** Pointer released. Returns the id (or 'all') to open if it was a click rather than a drag, else null. */
  function up() {
    if (!held) return null;
    const { id, moved } = held;
    release(true);
    return moved ? null : id;
  }
  const cancel = () => release(false);

  /** Drops the thing for a file that has just been made. Resolves when it has come to rest. */
  function incoming(tool, ext, img, { onHit } = {}) {
    clearPending();
    const e = String(ext || 'file').toUpperCase();
    const kind = tool === 'bgremove' || tool === 'image' || e === 'GIF' ? 'image' : tool === 'mp3' || tool === 'flac' || e === 'MP3' ? 'audio'
      : tool === 'video' ? 'video' : tool === 'table' ? 'table' : e === 'PDF' ? 'pdf' : 'text';
    const b = spawn({ id: '', name: `new.${e.toLowerCase()}`, kind, at: 0 }, img);
    b.born = Date.now() - 50;
    pending = b;
    throwIn(b);
    if (reduce) { settle(); awake = true; onHit?.(0.5); return Promise.resolve(); }
    b.onHit = onHit;
    return new Promise((done) => {
      const timer = setTimeout(done, 1800); // never hang the machine, even in a hidden tab
      b.settled = () => { clearTimeout(timer); done(); };
    });
  }
  /** Takes away a fallen thing whose file was never kept. */
  function clearPending() {
    if (!pending) return;
    heap.splice(heap.indexOf(pending), 1);
    discard(pending);
    pending = null;
    stir();
    wakeAll();
  }

  return {
    /** Replaces the list of kept files; things already lying there stay where they are. */
    set(list) {
      records = [...(list || [])];
      sync();
      loaded = true;
    },
    add(record) {
      records = records.filter((r) => r.id !== record.id);
      records.push(record);
      sync();
      return Promise.resolve();
    },
    remove(id) {
      records = records.filter((r) => r.id !== id);
      sync();
    },
    incoming,
    clearPending,
    hit,
    down,
    drag,
    up,
    cancel,
    hover(id) { point(bodies.get(id) || null); },
    get dragging() { return !!held?.body; },
    get count() { return records.length; },
    get resting() { return !awake; },
    /** Where everything is, for tests. */
    get state() { return heap.map((b) => ({ id: b.record.id, u: b.u, v: b.v, a: b.a, h: b.h, t: thick(b), asleep: b.asleep, pts: (world(b), b.pts), on: [...b.on].map((o) => o.record.id) })); },
    update() {
      const now = performance.now();
      const dt = last ? Math.min(0.05, (now - last) / 1000) : STEP;
      last = now;
      if (!awake) return;
      // fixed steps: the same behaviour at any frame rate
      spare = Math.min(spare + dt, STEP * 12);
      let moving = !!held?.body;
      const steps = Math.floor(spare / STEP);
      let su = 0, sv = 0;
      if (held?.body && steps) {
        track();
        // the hand travels to the newest pointer position across the steps, not in one jerk at the first
        su = (held.u - held.x) / steps; sv = (held.v - held.y) / steps;
        const pace = Math.min(1, PACE / (Math.hypot(su, sv) / STEP || 1));
        held.vu = (su / STEP) * pace; held.vv = (sv / STEP) * pace;
      }
      for (; spare >= STEP; spare -= STEP) {
        const fine = held?.body ? Math.min(6, Math.max(1, Math.ceil(Math.hypot(su, sv) / 0.007))) : 1;
        for (let i = 0; i < fine; i++) {
          if (held?.body) { held.x += su / fine; held.y += sv / fine; }
          moving = step(STEP / fine) || moving;
        }
      }
      hiss(!!held?.body);
      const easing = pose(dt);
      if (!moving && !easing) { awake = false; remember(); }
    },
    dispose() {
      hiss(false);
      heap.forEach(discard);
      heap = []; bodies.clear(); pending = null; records = [];
      setPlate(0, 0);
      shadows.geometry.dispose(); shadows.material.dispose(); shadowMap.dispose();
      liner.geometry.dispose(); liner.material.dispose(); felt.dispose();
      lip.geometry.dispose(); lip.material.dispose();
      opening.geometry.dispose(); opening.material.dispose();
      root.removeFromParent();
    },
  };
}
