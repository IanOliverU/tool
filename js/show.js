// The window in the middle of the machine. Each kind of file gets its own show while it is processed:
//   bgremove  an A4 photo under a scan bar that clears the background
//   image     an A4 print that develops
//   mp3       a cassette winding from one reel to the other
//   flac      a record, with the needle moving in
//   video     film running between two reels
// The same objects, made smaller, are what comes out in the tray.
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

/* ---------- the four objects; each is about 0.38 tall and centred on its middle ---------- */

/** An A4 sheet with the photo on it. mode: 'cut' clears the background, 'develop' fades the picture in. */
function photo(picture, ext, mode) {
  const group = new T.Group();
  const W = 384, H = 544, M = 26;
  const tex = canvas(W, H);
  const g = tex.image.getContext('2d');
  // keep our own copy: the caller closes its bitmap, and the sheet is repainted as it goes
  const keep = (p) => {
    if (!p) return null;
    const c = document.createElement('canvas');
    const k = Math.min(1, 640 / Math.max(p.width, p.height));
    c.width = Math.max(1, Math.round(p.width * k)); c.height = Math.max(1, Math.round(p.height * k));
    c.getContext('2d').drawImage(p, 0, 0, c.width, c.height);
    return c;
  };
  let source = keep(picture), result = null, drawn = -1;
  function paint(p) {
    g.fillStyle = '#fbf7ee'; g.fillRect(0, 0, W, H);
    const x = M, y = M, w = W - M * 2, h = H - M * 2 - 46;
    const scene = () => {
      if (source) return cover(g, source, x, y, w, h);
      // nothing to show yet: a little landscape
      const sky = g.createLinearGradient(0, y, 0, y + h);
      sky.addColorStop(0, '#e9b27a'); sky.addColorStop(1, '#f3dcae');
      g.fillStyle = sky; g.fillRect(x, y, w, h);
      g.fillStyle = '#f8ecc6'; g.beginPath(); g.arc(x + w * 0.68, y + h * 0.3, 44, 0, 7); g.fill();
      g.fillStyle = '#5a5570'; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w * 0.4, y + h * 0.45); g.lineTo(x + w * 0.85, y + h); g.fill();
      g.fillStyle = '#3f3a52'; g.beginPath(); g.moveTo(x + w * 0.3, y + h); g.lineTo(x + w * 0.75, y + h * 0.6); g.lineTo(x + w, y + h); g.fill();
    };
    const checker = () => {
      for (let j = 0; j * 24 < h; j++) for (let i = 0; i * 24 < w; i++) { g.fillStyle = (i + j) % 2 ? '#c9c3b6' : '#e8e3d8'; g.fillRect(x + i * 24, y + j * 24, Math.min(24, w - i * 24), Math.min(24, h - j * 24)); }
    };
    if (result) { checker(); cover(g, result, x, y, w, h); }
    else {
      scene();
      if (mode === 'develop' && p < 1) { g.fillStyle = `rgba(251,247,238,${0.92 * (1 - p)})`; g.fillRect(x, y, w, h); }
      if (mode === 'cut' && p > 0 && p < 1) {
        // above the scan line, everything outside a soft oval is cleared away (the real cut replaces this)
        g.save();
        g.beginPath(); g.rect(x, y, w, h * p); g.ellipse(x + w / 2, y + h * 0.58, w * 0.34, h * 0.42, 0, 0, Math.PI * 2); g.clip('evenodd');
        checker();
        g.restore();
      }
    }
    words(g, ext, W / 2, H - M - 12, w, 34);
    tex.needsUpdate = true;
  }
  box(group, 0.27, 0.382, 0.006, std(0xece7da), 0, 0, -0.004);
  plane(group, 0.27, 0.382, ink(tex), 0, 0, 0);
  const bar = new T.Group();
  group.add(bar);
  plane(bar, 0.31, 0.007, new T.MeshBasicMaterial({ color: new T.Color(0xbfeaff).multiplyScalar(2.4), toneMapped: false }), 0, 0, 0.012);
  plane(bar, 0.31, 0.05, new T.MeshBasicMaterial({ color: 0x8fd8ff, transparent: true, opacity: 0.2, depthWrite: false }), 0, 0, 0.01);
  bar.visible = false;
  paint(0);
  return {
    group,
    reveal(p) {
      const copy = keep(p);
      if (mode === 'cut') result = copy; else if (copy) source = copy;
      paint(1);
      bar.visible = false;
    },
    update(t, progress, working) {
      bar.visible = working && !result;
      bar.position.y = 0.165 - (mode === 'cut' ? progress : (t * 0.5) % 1) * 0.31;
      if (!result && Math.abs(progress - drawn) > 0.01) { drawn = progress; paint(progress); }
    },
  };
}

function cassette(picture, ext) {
  const group = new T.Group();
  box(group, 0.38, 0.245, 0.04, std(0x35302a, { roughness: 0.35, metalness: 0.2 }), 0, 0, -0.022);
  const label = canvas(768, 480, (g) => {
    g.fillStyle = '#efe6ce'; g.beginPath(); g.roundRect(0, 0, 768, 480, 24); g.fill();
    g.fillStyle = '#c8553a'; g.fillRect(0, 96, 768, 34); g.fillStyle = '#e8b84a'; g.fillRect(0, 130, 768, 20);
    words(g, ext, 384, 52, 600, 70);
    words(g, 'KITBAG  C-60', 384, 440, 600, 34, '#6a6155');
    g.fillStyle = '#17120d'; g.beginPath(); g.roundRect(120, 178, 528, 208, 104); g.fill();
  });
  plane(group, 0.34, 0.2125, ink(label, { transparent: true }), 0, 0.004, 0.001);
  const tape = std(0x4a2f1c, { roughness: 0.4 }), hub = std(0xece5d4), dark = std(0x17120d);
  const reels = [-1, 1].map((s) => {
    const x = s * 0.072, y = -0.02;
    const wound = disc(group, 0.043, 0.004, tape, x, y, 0.005);
    const spool = new T.Group();
    spool.position.set(x, y, 0.01);
    group.add(spool);
    disc(spool, 0.022, 0.006, hub, 0, 0, 0);
    disc(spool, 0.009, 0.008, dark, 0, 0, 0);
    for (let i = 0; i < 6; i++) box(spool, 0.006, 0.012, 0.008, dark, Math.cos(i * 1.047) * 0.014, Math.sin(i * 1.047) * 0.014, 0).rotation.z = i * 1.047 + Math.PI / 2;
    return { wound, spool };
  });
  box(group, 0.2, 0.03, 0.012, std(0x221e19), 0, -0.106, 0);
  let angle = 0, last = 0;
  return {
    group,
    reveal() {},
    update(t, progress, working) {
      angle += Math.max(0, Math.min(0.05, t - last)) * (working ? 5 : 0.4); last = t;
      reels.forEach((r, i) => {
        r.spool.rotation.z = -angle;
        const full = i ? progress : 1 - progress;
        r.wound.scale.set(0.6 + full * 0.55, 1, 0.6 + full * 0.55);
      });
    },
  };
}

function record(picture, ext) {
  const group = new T.Group();
  box(group, 0.38, 0.32, 0.02, std(0x8a3a2a, { roughness: 0.6 }), 0, 0, -0.025);
  const spin = new T.Group();
  spin.position.set(-0.03, 0, 0);
  group.add(spin);
  const grooves = canvas(512, 512, (g) => {
    g.fillStyle = '#141110'; g.beginPath(); g.arc(256, 256, 254, 0, 7); g.fill();
    for (let r = 100; r < 244; r += 6) { g.strokeStyle = r % 18 ? '#241f1c' : '#37302b'; g.lineWidth = 2; g.beginPath(); g.arc(256, 256, r, 0, 7); g.stroke(); }
    const sheen = g.createConicGradient(0, 256, 256);
    for (const [at, a] of [[0, 0], [0.1, 0.16], [0.2, 0], [0.5, 0], [0.6, 0.16], [0.7, 0], [1, 0]]) sheen.addColorStop(at, `rgba(255,240,215,${a})`);
    g.fillStyle = sheen; g.beginPath(); g.arc(256, 256, 254, 0, 7); g.fill();
    g.fillStyle = '#e0a040'; g.beginPath(); g.arc(256, 256, 88, 0, 7); g.fill();
    words(g, ext, 256, 216, 140, 40);
    words(g, 'KITBAG', 256, 304, 120, 24);
    g.fillStyle = '#141110'; g.beginPath(); g.arc(256, 256, 9, 0, 7); g.fill();
  });
  mesh(spin, new T.CircleGeometry(0.15, 64), ink(grooves, { transparent: true }), 0, 0, 0);
  const steel = std(0xc9c4ba, { metalness: 0.9, roughness: 0.25 });
  const arm = new T.Group();
  arm.position.set(0.155, 0.125, 0.02);
  group.add(arm);
  disc(group, 0.022, 0.014, steel, 0.155, 0.125, 0.008);
  box(arm, 0.009, 0.17, 0.008, steel, 0, -0.085, 0);
  box(arm, 0.024, 0.036, 0.012, std(0x221e19), 0, -0.175, 0);
  let angle = 0, last = 0;
  return {
    group,
    reveal() {},
    update(t, progress, working) {
      angle += Math.max(0, Math.min(0.05, t - last)) * (working ? 3.6 : 0.5); last = t;
      spin.rotation.z = -angle;
      const want = working || progress > 0 ? -0.42 - progress * 0.42 : 0.05;
      arm.rotation.z += (want - arm.rotation.z) * 0.08;
    },
  };
}

function film(picture, ext) {
  const group = new T.Group();
  const steel = std(0x8d877d, { metalness: 0.85, roughness: 0.3 }), dark = std(0x231d17);
  const reels = [-1, 1].map((s) => {
    const reel = new T.Group();
    reel.position.set(s * 0.1, 0.08, -0.01);
    group.add(reel);
    disc(reel, 0.078, 0.008, dark, 0, 0, -0.008);
    mesh(reel, new T.TorusGeometry(0.082, 0.008, 10, 48), steel, 0, 0, 0);
    for (let i = 0; i < 3; i++) box(reel, 0.016, 0.158, 0.008, steel, 0, 0, 0).rotation.z = (i * Math.PI) / 3;
    disc(reel, 0.02, 0.016, steel, 0, 0, 0.004);
    return reel;
  });
  const strip = canvas(768, 192, (g) => {
    g.fillStyle = '#17120d'; g.fillRect(0, 0, 768, 192);
    g.fillStyle = '#efe6ce';
    for (let x = 14; x < 768; x += 48) { g.fillRect(x, 12, 22, 18); g.fillRect(x, 162, 22, 18); }
    for (let i = 0; i < 3; i++) {
      const x = i * 256 + 18;
      if (picture) cover(g, picture, x, 44, 220, 104);
      else {
        g.fillStyle = ['#b07a6a', '#7a8a6a', '#6a7a9a'][i]; g.fillRect(x, 44, 220, 104);
        words(g, ext, x + 110, 96, 190, 46, '#fbf7ee');
      }
    }
  });
  strip.wrapS = T.RepeatWrapping;
  strip.repeat.set(1.25, 1);
  plane(group, 0.44, 0.088, ink(strip), 0, -0.085, 0.004);
  disc(group, 0.012, 0.02, steel, -0.19, -0.02, 0);
  disc(group, 0.012, 0.02, steel, 0.19, -0.02, 0);
  let angle = 0, last = 0;
  return {
    group,
    reveal() {},
    update(t, progress, working) {
      const dt = Math.max(0, Math.min(0.05, t - last)); last = t;
      angle += dt * (working ? 4.5 : 0.4);
      for (const r of reels) r.rotation.z = -angle;
      strip.offset.x = (strip.offset.x + dt * (working ? 0.5 : 0.04)) % 1;
    },
  };
}

const MAKE = {
  bgremove: (p, ext) => photo(p, ext, 'cut'),
  image: (p, ext) => photo(p, ext, 'develop'),
  mp3: cassette,
  flac: record,
  video: film,
};

function dispose(group) {
  group.removeFromParent();
  group.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
}

/** What comes out: a video turned into sound is a cassette, into a GIF a print. */
const outKind = (kind, ext) => (kind === 'video' && ext === 'MP3' ? 'mp3' : kind === 'video' && ext === 'GIF' ? 'image' : kind);

export function buildShow(scene, { F, kit, tween }) {
  const root = new T.Group();
  scene.add(root);
  const W = 0.48, Y0 = 0.6, H = 0.44;

  /* the steel frame around the window */
  {
    // with its 6 mm bevel the rim spans y 0.580 to 1.046: inside the deck panel, clear of the screen bezel
    const rim = kit.rounded(-0.262, 0.586, 0.524, 0.454, 0.014);
    rim.holes.push(kit.rounded(-0.24, 0.6, 0.48, 0.426, 0.012, new T.Path()));
    kit.slab(rim, 0.012, kit.chrome, F - 0.004);
  }
  const home = new T.Vector3(0, Y0 + H / 2 - 0.005, F - 0.085);

  /* the little room behind the window */
  const back = canvas(256, 256, (g) => {
    const r = g.createRadialGradient(128, 100, 20, 128, 128, 190);
    r.addColorStop(0, '#5a432d'); r.addColorStop(1, '#1d150e');
    g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  });
  plane(root, W + 0.06, H + 0.06, new T.MeshBasicMaterial({ map: back }), 0, Y0 + H / 2, F - 0.17);
  box(root, W, 0.016, 0.1, std(0xaaa59c, { metalness: 0.9, roughness: 0.3 }), 0, Y0 + 0.004, F - 0.12);
  const lamp = new T.PointLight(0xffdcae, 0.3, 0.8, 1.4);
  lamp.position.set(0.05, Y0 + H - 0.04, F + 0.02);
  root.add(lamp);
  const sheen = canvas(256, 256, (g) => {
    const l = g.createLinearGradient(20, 10, 210, 230);
    l.addColorStop(0, 'rgba(255,255,255,.2)'); l.addColorStop(0.3, 'rgba(255,255,255,.01)');
    l.addColorStop(0.75, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,220,170,.1)');
    g.fillStyle = l; g.fillRect(0, 0, 256, 256);
  });
  plane(root, W, H, new T.MeshBasicMaterial({ map: sheen, transparent: true, depthWrite: false }), 0, Y0 + H / 2, F - 0.015).renderOrder = 4;

  let kind = null, act = null, cooking = false, level = 0, shown = 0;

  /** Before a tool is picked: a single sheet with a question. */
  function blank(ext) {
    const group = new T.Group();
    const tex = canvas(384, 440, (g) => {
      g.fillStyle = '#f4ecd8'; g.beginPath(); g.moveTo(0, 0); g.lineTo(290, 0); g.lineTo(384, 94); g.lineTo(384, 440); g.lineTo(0, 440); g.fill();
      g.fillStyle = '#d8cdb4'; g.beginPath(); g.moveTo(290, 0); g.lineTo(290, 94); g.lineTo(384, 94); g.fill();
      words(g, ext, 192, 250, 320, 100, '#1d1712', JP);
    });
    plane(group, 0.22, 0.252, ink(tex, { transparent: true }), 0, 0, 0);
    return { group, reveal() {}, update(t) { group.rotation.z = Math.sin(t * 1.2) * 0.04; } };
  }

  /** Puts a new file in the window. */
  function load(picture, ext) {
    if (act) dispose(act.group);
    act = kind && MAKE[kind] ? MAKE[kind](picture, ext) : blank(ext);
    act.group.position.copy(home);
    root.add(act.group);
    level = shown = 0;
  }
  load(null, '投入');

  /** Shows the finished result for a moment, then lets it fall towards the tray. */
  async function drop(picture) {
    cooking = false;
    level = shown = 1;
    act.reveal(picture);
    await tween(450, () => {});
    await tween(260, (k) => { act.group.position.y = home.y - 0.5 * k * k; act.group.scale.setScalar(1 - k * 0.3); });
    act.group.visible = false;
  }

  /** The object for the tray, standing on its bottom edge. */
  function serve(tool, ext, picture) {
    // documents and tables come out as a printed sheet
    const made = (MAKE[outKind(tool, ext)] || MAKE.image)(picture, ext);
    made.reveal(picture);
    made.update(0, 1, false);
    const holder = new T.Group();
    made.group.scale.setScalar(0.68);
    made.group.position.y = 0.13;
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
      if (cooking) act.group.position.y = home.y + Math.sin(t * 7) * 0.002;
      lamp.intensity = cooking ? 0.55 : 0.3;
    },
    /** The hole the front panel needs. */
    hole: { x: -W / 2, y: Y0, w: W, h: H, r: 0.05 },
  };
}
