// The Kitbag shop: a small neon-lit Akihabara electronics store built from primitives.
// Each gadget on the counter is a tool station; click one to open it.
import * as T from '../vendor/three.js';
import { mascotSVG } from './ui.js';

const STATIONS = [
  { id: 'bgremove', jp: '背景除去', en: 'BG REMOVER', color: 0x2d4a8a, icon: '✂' },
  { id: 'image', jp: '画像変換', en: 'IMAGE', color: 0x35557f, icon: '▣' },
  { id: 'mp3', jp: '音声変換', en: 'MP3', color: 0x2d4a8a, icon: '♪' },
  { id: 'flac', jp: '高音質変換', en: 'FLAC', color: 0x35557f, icon: '♫' },
  { id: 'video', jp: '動画変換', en: 'VIDEO', color: 0x2d4a8a, icon: '▶' },
];

const canvasTex = (w, h, draw, opts = {}) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  if (opts.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...opts.repeat); }
  if (opts.nearest) { t.magFilter = T.NearestFilter; }
  return t;
};

const checker = () => canvasTex(256, 256, (g) => {
  g.fillStyle = '#4a4e52'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.06})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }
  g.strokeStyle = '#1b1c1e'; g.lineWidth = 5; g.strokeRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1.5; g.strokeRect(5, 5, 246, 246);
}, { repeat: [10, 18] });

const pegboard = () => canvasTex(256, 256, (g) => {
  g.fillStyle = '#2f6f68'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#17433e';
  for (let y = 8; y < 256; y += 16) for (let x = 8; x < 256; x += 16) { g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill(); }
}, { repeat: [5, 2] });

const blinds = () => canvasTex(256, 256, (g) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#fff';
  for (let y = 0; y < 256; y += 24) g.fillRect(0, y + 4, 256, 14);
});

function sign(lines, bg = '#f4efe2', fg = '#c8321e') {
  return canvasTex(256, 330, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg; g.textAlign = 'center';
    lines.forEach(([t, size, y, weight]) => { g.font = `${weight || 700} ${size}px "Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif`; g.fillText(t, w / 2, y); });
  });
}

function svgImage(mood) {
  const svg = mascotSVG(mood).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="225" ');
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  return img;
}

export function createRoom(canvas, { onPick, onHover } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  scene.background = new T.Color(0x1a0d05);
  scene.fog = new T.FogExp2(0x4a2236, 0.07);

  const camera = new T.PerspectiveCamera(52, 1, 0.1, 60);
  const camBase = new T.Vector3(1.9, 1.75, 5.4);
  const look = new T.Vector3(-2.6, 1.0, -2.2);
  camera.position.copy(camBase);

  /* ---- shell ---- */
  const floor = new T.Mesh(new T.PlaneGeometry(9, 22), new T.MeshStandardMaterial({ map: checker(), roughness: 0.32, metalness: 0.05 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -6); floor.receiveShadow = true;
  scene.add(floor);

  const wallMat = new T.MeshStandardMaterial({ color: 0x8c7a62, roughness: 0.95 });
  const back = new T.Mesh(new T.PlaneGeometry(9, 4), wallMat); back.position.set(0, 2, -13); scene.add(back);
  const leftWall = new T.Mesh(new T.PlaneGeometry(22, 4), wallMat); leftWall.rotation.y = Math.PI / 2; leftWall.position.set(-4.5, 2, -6); leftWall.receiveShadow = true; scene.add(leftWall);
  const rightWall = new T.Mesh(new T.PlaneGeometry(22, 4), wallMat); rightWall.rotation.y = -Math.PI / 2; rightWall.position.set(4.5, 2, -6); rightWall.receiveShadow = true; scene.add(rightWall);
  const ceil = new T.Mesh(new T.PlaneGeometry(9, 22), new T.MeshStandardMaterial({ color: 0x2a211a, roughness: 1 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 4, -6); scene.add(ceil);

  // pegboard with hanging tools along the left wall, above the lockers
  const peg = new T.Mesh(new T.PlaneGeometry(22, 0.9), new T.MeshStandardMaterial({ map: pegboard(), roughness: 0.8 }));
  peg.rotation.y = Math.PI / 2; peg.position.set(-4.46, 3.5, -6); scene.add(peg);
  const toolCols = [0xd9d4c8, 0xe0442d, 0xf0b030, 0x8aa0a8];
  for (let i = 0; i < 26; i++) {
    const t = new T.Mesh(new T.BoxGeometry(0.04, 0.12 + Math.random() * 0.4, 0.05 + Math.random() * 0.2), new T.MeshStandardMaterial({ color: toolCols[i % 4], roughness: 0.5, metalness: 0.4 }));
    t.position.set(-4.4, 3.5 + (Math.random() - 0.5) * 0.6, 4 - i * 0.82 + Math.random() * 0.3); t.castShadow = true; scene.add(t);
  }

  // window with blinds on the right wall
  const win = new T.Mesh(new T.PlaneGeometry(3.4, 2), new T.MeshBasicMaterial({ color: 0xffd8a0 }));
  win.rotation.y = -Math.PI / 2; win.position.set(4.44, 2.1, 0.5); scene.add(win);
  const bars = new T.Mesh(new T.PlaneGeometry(3.4, 2), new T.MeshBasicMaterial({ map: blinds(), transparent: true, blending: T.MultiplyBlending, premultipliedAlpha: true }));
  bars.rotation.y = -Math.PI / 2; bars.position.set(4.43, 2.1, 0.5); scene.add(bars);

  // shelves on the right wall with boxes and bags
  const palette = [0xc8321e, 0x2d4a8a, 0xf0b030, 0xe8e0d0, 0x3d7a52, 0xd9822b];
  for (let s = 0; s < 3; s++) {
    const shelf = new T.Mesh(new T.BoxGeometry(0.5, 0.05, 14), new T.MeshStandardMaterial({ color: 0x5a3e28, roughness: 0.8 }));
    shelf.position.set(4.2, 0.9 + s * 0.8, -6); shelf.receiveShadow = true; scene.add(shelf);
    for (let i = 0; i < 18; i++) {
      if (s === 2) {
        const tv = new T.Mesh(new T.BoxGeometry(0.46, 0.4, 0.5), new T.MeshStandardMaterial({ color: 0x8d8576, roughness: 0.7 })); tv.position.set(4.16, 2.55, 0.6 - i * 0.75); tv.castShadow = true; scene.add(tv);
        const sc = new T.Mesh(new T.PlaneGeometry(0.4, 0.3), new T.MeshBasicMaterial({ color: i % 3 ? 0x2a3a52 : 0x0a0f18 })); sc.rotation.y = -Math.PI / 2; sc.position.set(3.92, 2.56, 0.6 - i * 0.75); scene.add(sc);
        continue;
      }
      const h = 0.2 + Math.random() * 0.35;
      const b = new T.Mesh(new T.BoxGeometry(0.34, h, 0.4 + Math.random() * 0.5), new T.MeshStandardMaterial({ color: palette[(i + s) % palette.length], roughness: 0.7 }));
      b.position.set(4.18, 0.93 + s * 0.8 + h / 2, 0.6 - i * 0.75); b.castShadow = true; b.receiveShadow = true; scene.add(b);
    }
  }

  /* ---- stations: one gadget per tool, on a counter under a neon sign ---- */
  const NEON = { bgremove: 0xff4fa0, image: 0x41e6ff, mp3: 0xffd23f, flac: 0x7dffb0, video: 0xb98cff };
  const hexCss = (h) => '#' + h.toString(16).padStart(6, '0');
  const neonTex = (jp, en, hex, w = 512, h = 128) => canvasTex(w, h, (g) => {
    const css = hexCss(hex);
    g.fillStyle = '#07040c'; g.fillRect(0, 0, w, h);
    g.strokeStyle = css; g.shadowColor = css; g.shadowBlur = 18; g.lineWidth = 5; g.strokeRect(10, 10, w - 20, h - 20);
    g.fillStyle = css; g.textAlign = 'center';
    g.font = '700 52px "Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif'; g.fillText(jp, w / 2, h * 0.5);
    g.font = '500 24px "Geist Mono", monospace'; g.fillText(en, w / 2, h * 0.8);
  });
  const M = (color, rough = 0.6, metal = 0.2) => new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  const box = (w, h, d, mat, x, y, z, parent) => { const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m; };

  const crtFrames = {};
  ['idle', 'work', 'happy'].forEach((m) => { crtFrames[m] = svgImage(m); });
  const stations = [];
  const picks = [];
  const wood = M(0x2b2118, 0.8, 0.05);

  const DEVICES = {
    // photo copier: lid, glass, scanning light bar
    bgremove(grp, mat) {
      box(1.2, 0.45, 1.3, mat, 0, 1.125, 0, grp);
      const lid = new T.Group(); lid.position.set(-0.6, 1.36, 0); lid.rotation.z = 0.14; grp.add(lid);
      box(1.2, 0.07, 1.3, M(0xd8dcde, 0.5), 0.6, 0.04, 0, lid);
      box(0.9, 0.01, 1.0, M(0x0b1a22, 0.1, 0.6), 0, 1.355, 0, grp).position.x = 0;
      const bar = box(0.04, 0.03, 1.0, new T.MeshBasicMaterial({ color: 0x7dffb0 }), 0, 1.37, 0, grp);
      box(0.02, 0.1, 0.1, new T.MeshBasicMaterial({ color: 0xff3b30 }), 0.61, 1.15, 0.45, grp);
      box(0.02, 0.1, 0.1, new T.MeshBasicMaterial({ color: 0x40d060 }), 0.61, 1.15, 0.27, grp);
      return (t, h) => { bar.position.x = Math.sin(t * (1.2 + h * 3)) * 0.38; lid.rotation.z = 0.14 + h * 0.12; };
    },
    // photo printer with a sheet sliding out
    image(grp, mat) {
      box(1.1, 0.5, 1.2, mat, 0, 1.15, 0, grp);
      box(0.02, 0.05, 0.95, M(0x111111), 0.56, 1.0, 0, grp);
      const sheet = box(0.5, 0.012, 0.85, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, emissive: 0x222222 }), 0.78, 1.0, 0, grp);
      box(0.02, 0.14, 0.4, new T.MeshBasicMaterial({ color: 0x41e6ff }), 0.56, 1.28, -0.35, grp);
      return (t, h) => { sheet.position.x = 0.62 + (((t * (0.5 + h)) % 1.4) < 0.7 ? ((t * (0.5 + h)) % 1.4) / 0.7 : 1) * 0.22; };
    },
    // cassette deck: two spinning reels, VU lights
    mp3(grp, mat) {
      box(1.2, 0.4, 1.35, mat, 0, 1.1, 0, grp);
      box(0.02, 0.24, 0.95, M(0x05070a, 0.1, 0.5), 0.61, 1.12, 0, grp);
      const reels = [-0.22, 0.22].map((z) => {
        const r = new T.Group(); r.position.set(0.625, 1.12, z); grp.add(r);
        const c = new T.Mesh(new T.CylinderGeometry(0.085, 0.085, 0.02, 14), M(0xf0f0f0, 0.5)); c.rotation.z = Math.PI / 2; r.add(c);
        for (let k = 0; k < 3; k++) { const sp = new T.Mesh(new T.BoxGeometry(0.03, 0.02, 0.17), new T.MeshBasicMaterial({ color: 0x222222 })); sp.rotation.x = (k * Math.PI) / 3; sp.position.x = 0.012; r.add(sp); }
        return r;
      });
      const vu = Array.from({ length: 6 }, (_, k) => box(0.02, 0.03, 0.05, new T.MeshBasicMaterial({ color: k < 4 ? 0xffd23f : 0xff4040 }), 0.61, 1.28, -0.28 + k * 0.07, grp));
      return (t, h) => { reels.forEach((r, i) => { r.rotation.x = t * (1 + h * 5) * (i ? 1 : 1.2); }); vu.forEach((v, k) => { v.scale.y = 0.4 + 1.6 * Math.abs(Math.sin(t * (3 + h * 6) + k * 1.3)); }); };
    },
    // turntable: spinning record, tonearm
    flac(grp, mat) {
      box(1.3, 0.18, 1.3, mat, 0, 1.0, 0, grp);
      const plat = new T.Mesh(new T.CylinderGeometry(0.46, 0.46, 0.03, 40), M(0xb8bcc2, 0.3, 0.8)); plat.position.set(0, 1.11, 0); grp.add(plat);
      const rec = new T.Group(); rec.position.set(0, 1.13, 0); grp.add(rec);
      rec.add(new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.015, 40), M(0x0a0a0a, 0.25, 0.3)));
      const label = new T.Mesh(new T.CylinderGeometry(0.13, 0.13, 0.02, 24), new T.MeshBasicMaterial({ color: 0x7dffb0 })); rec.add(label);
      const arm = new T.Group(); arm.position.set(-0.45, 1.2, 0.5); grp.add(arm);
      box(0.03, 0.025, 0.6, M(0xdddddd, 0.3, 0.8), 0, 0, -0.3, arm);
      return (t, h) => { rec.rotation.y = t * (1.4 + h * 4); arm.rotation.y = 0.45 + Math.sin(t * 0.3) * 0.02 - h * 0.15; };
    },
    // VCR with a blinking light and a tape on top
    video(grp, mat) {
      box(1.25, 0.22, 1.4, mat, 0, 1.0, 0, grp);
      box(0.02, 0.06, 0.8, M(0x000000, 0.2), 0.63, 1.0, 0, grp);
      const led = box(0.02, 0.04, 0.04, new T.MeshBasicMaterial({ color: 0xff2d2d }), 0.63, 1.06, 0.58, grp);
      box(0.5, 0.05, 0.32, M(0x1e1e22, 0.5), -0.1, 1.135, 0.2, grp);
      box(0.4, 0.06, 0.2, new T.MeshBasicMaterial({ color: 0xb98cff }), 0.63, 0.98, -0.5, grp).scale.x = 0.05;
      return (t, h) => { led.visible = h > 0.5 || Math.sin(t * 3) > 0; };
    },
  };

  STATIONS.forEach((st, i) => {
    const grp = new T.Group();
    const z = 2.4 - i * 1.75;
    grp.position.set(-3.6, 0, z);
    const neon = NEON[st.id];

    // counter with a neon strip along the front edge
    box(1.5, 0.9, 1.6, wood, 0, 0.45, 0, grp);
    box(0.02, 0.03, 1.5, new T.MeshBasicMaterial({ color: neon }), 0.76, 0.86, 0, grp);

    const bodyMat = M(st.id === 'mp3' || st.id === 'video' ? 0x232327 : st.id === 'flac' ? 0x6b4423 : st.id === 'image' ? 0xe8dfc8 : 0xbfc4c8, 0.55, 0.15);
    const anim = DEVICES[st.id](grp, bodyMat);

    // shelf + CRT showing the mascot
    box(0.04, 0.72, 0.04, wood, -0.3, 1.26, 0.7, grp); box(0.04, 0.72, 0.04, wood, -0.3, 1.26, -0.7, grp);
    box(0.95, 0.05, 1.7, wood, -0.2, 1.62, 0, grp);
    const crt = box(0.8, 0.62, 0.7, M(0x9c917f, 0.7), -0.15, 1.97, 0, grp);
    const scrCanvas = document.createElement('canvas'); scrCanvas.width = 256; scrCanvas.height = 192;
    const scrTex = new T.CanvasTexture(scrCanvas); scrTex.colorSpace = T.SRGBColorSpace;
    const scr = new T.Mesh(new T.PlaneGeometry(0.6, 0.45), new T.MeshBasicMaterial({ map: scrTex, toneMapped: false }));
    scr.rotation.y = Math.PI / 2; scr.position.set(0.255, 1.99, 0); grp.add(scr);
    const glow = new T.PointLight(0x4f8cff, 0.5, 2.4); glow.position.set(0.7, 2.0, 0); grp.add(glow);

    // neon sign on the wall above
    const sg = new T.Mesh(new T.PlaneGeometry(1.5, 0.375), new T.MeshBasicMaterial({ map: neonTex(st.jp, st.en, neon), toneMapped: false }));
    sg.rotation.y = Math.PI / 2; sg.position.set(-0.84, 2.85, 0); grp.add(sg);
    const nl = new T.PointLight(neon, 1.2, 3.2); nl.position.set(0.2, 2.6, 0); grp.add(nl);

    scene.add(grp);
    const rec = { ...st, grp, bodyMat, anim, scrCanvas, scrTex, nl, frame: 'idle', hover: 0 };
    stations.push(rec);
    grp.traverse((o) => { if (o.isMesh) { o.userData.station = rec; picks.push(o); } });
  });

  function drawCRT(rec, mood) {
    rec.frame = mood;
    const g = rec.scrCanvas.getContext('2d');
    g.fillStyle = '#02060f'; g.fillRect(0, 0, 256, 192);
    const img = crtFrames[mood];
    if (img.complete) g.drawImage(img, 8, 0, 240, 180);
    g.fillStyle = 'rgba(0,0,0,.28)';
    for (let y = 0; y < 192; y += 3) g.fillRect(0, y, 256, 1);
    rec.scrTex.needsUpdate = true;
  }
  const initFrames = () => stations.forEach((s) => drawCRT(s, 'idle'));
  Promise.all(Object.values(crtFrames).map((i) => i.decode().catch(() => {}))).then(initFrames);
  initFrames();

  // big neon sign at the far end: Akihabara electric town
  const far = new T.Mesh(new T.PlaneGeometry(4.6, 1.15), new T.MeshBasicMaterial({ map: neonTex('秋葉原 電気街', 'AKIHABARA · KITBAG DENKI', 0xff4fa0, 1024, 256), toneMapped: false }));
  far.position.set(0, 2.6, -12.9); scene.add(far);
  const farLight = new T.PointLight(0xff4fa0, 6, 14); farLight.position.set(0, 2.6, -11); scene.add(farLight);
  const cyanLight = new T.PointLight(0x41e6ff, 3, 9); cyanLight.position.set(-2, 2.8, -4.5); scene.add(cyanLight);

  // paper lantern near the camera
  const lantern = new T.Mesh(new T.CylinderGeometry(0.22, 0.22, 0.5, 16), new T.MeshStandardMaterial({ color: 0xff8a3a, emissive: 0xff7a20, emissiveIntensity: 1.6, roughness: 0.9 }));
  lantern.position.set(2.6, 3.1, -2.2); scene.add(lantern);
  const cord = new T.Mesh(new T.CylinderGeometry(0.01, 0.01, 1, 6), new T.MeshBasicMaterial({ color: 0x111111 })); cord.position.set(2.6, 3.85, -2.2); scene.add(cord);
  const lampLight = new T.PointLight(0xff9a50, 8, 9, 1.6); lampLight.position.set(2.6, 3.1, -2.2); scene.add(lampLight);

  // ceiling tubes
  const tubes = [];
  for (let i = 0; i < 5; i++) {
    const tb = new T.Mesh(new T.BoxGeometry(0.1, 0.06, 1.6), new T.MeshBasicMaterial({ color: 0xcfe8ff }));
    tb.position.set(-1, 3.94, -2 - i * 3.2); scene.add(tb); tubes.push(tb);
  }

  /* ---- light ---- */
  scene.add(new T.AmbientLight(0xffb27a, 0.55));
  scene.add(new T.HemisphereLight(0xffcf9a, 0x2a1608, 0.55));
  const sun = new T.SpotLight(0xffa860, 150, 24, 0.5, 0.45, 1.2);
  sun.position.set(4.2, 3.2, 3.2);
  sun.target.position.set(-3.5, 0.8, -3);
  sun.map = blinds();
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  /* ---- dust in the beams ---- */
  const N = 220;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = -3 + Math.random() * 7; pos[i * 3 + 1] = Math.random() * 3.6; pos[i * 3 + 2] = 5 - Math.random() * 14; }
  const dustGeo = new T.BufferGeometry(); dustGeo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const dust = new T.Points(dustGeo, new T.PointsMaterial({ color: 0xffd6a0, size: 0.03, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false }));
  scene.add(dust);

  /* ---- interaction ---- */
  const ray = new T.Raycaster();
  const mouse = new T.Vector2(0, 0);
  const par = { x: 0, y: 0 };
  let hovered = null;
  let focused = null;

  const setPointer = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const pick = () => {
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(picks, false)[0];
    return hit ? hit.object.userData.station : null;
  };
  addEventListener('pointermove', (e) => {
    setPointer(e);
    if (disabled) return;
    const s = pick();
    if (s !== hovered) {
      hovered = s;
      document.body.style.cursor = s ? 'pointer' : '';
      onHover?.(s ? s.id : null);
    }
  });
  addEventListener('pointerdown', (e) => {
    if (disabled || e.target.closest('a, button, input, select, label, #dialog')) return;
    setPointer(e);
    const s = pick();
    if (s) onPick?.(s.id);
  });

  let disabled = false;
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // narrower screens: back the camera up a little so the lockers stay in frame
    camBase.z = 5.4 + Math.max(0, 1.5 - camera.aspect) * 2.5;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const clock = new T.Clock();
  let raf = 0;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let nextBlink = 0;

  function frame() {
    const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
    par.x += (mouse.x - par.x) * 0.04; par.y += (mouse.y - par.y) * 0.04;
    const f = focused ? 0.35 : 1;
    camera.position.set(camBase.x + par.x * 0.45 * f + Math.sin(t * 0.3) * 0.03, camBase.y + par.y * 0.15 * f + Math.sin(t * 0.5) * 0.02, camBase.z);
    camera.lookAt(look.x + par.x * 0.6 * f, look.y + par.y * 0.2 * f, look.z);

    stations.forEach((s) => {
      const want = s === hovered || s.id === focused ? 1 : 0;
      s.hover += (want - s.hover) * 0.15;
      s.bodyMat.emissive.setRGB(0.1 * s.hover, 0.1 * s.hover, 0.16 * s.hover);
      s.nl.intensity = 1.2 + s.hover * 3.5;
      s.anim(t, s.hover);
      const mood = s.hover > 0.5 ? 'happy' : (t + s.id.length * 1.7) % 6 < 0.25 ? 'work' : 'idle';
      if (mood !== s.frame) drawCRT(s, mood);
    });
    tubes.forEach((tb, i) => { tb.material.color.setScalar(0.8 + 0.2 * Math.sin(t * 40 + i) * (Math.sin(t * 0.7 + i * 3) > 0.96 ? 1 : 0.1) + 0.2); });
    lampLight.intensity = 8 + Math.sin(t * 2.1) * 0.4;
    lantern.rotation.z = Math.sin(t * 0.8) * 0.03;
    const p = dustGeo.attributes.position.array;
    for (let i = 0; i < N; i++) { p[i * 3 + 1] += Math.sin(t + i) * 0.0006 + 0.0007; p[i * 3] += Math.cos(t * 0.5 + i) * 0.0005; if (p[i * 3 + 1] > 3.7) p[i * 3 + 1] = 0; }
    dustGeo.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
    if (!reduce || !raf) raf = requestAnimationFrame(frame);
  }
  frame();

  return {
    stations: STATIONS,
    focus(id) { focused = id; },
    setDisabled(v) { disabled = v; if (v) { hovered = null; document.body.style.cursor = ''; } },
    renderer,
  };
}
