// The Kitbag tool shop: a small warm-lit Japanese workshop built from primitives.
// Each locker along the wall is a tool station; click one to open it.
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
  g.fillStyle = '#d9d2c0'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#1c1b1a'; g.fillRect(0, 0, 128, 128); g.fillRect(128, 128, 128, 128);
  g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256);
}, { repeat: [14, 26] });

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
  scene.fog = new T.FogExp2(0x6b3517, 0.075);

  const camera = new T.PerspectiveCamera(52, 1, 0.1, 60);
  const camBase = new T.Vector3(1.1, 1.25, 4.6);
  const look = new T.Vector3(-2.2, 1.2, -3);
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
  const peg = new T.Mesh(new T.PlaneGeometry(22, 1.5), new T.MeshStandardMaterial({ map: pegboard(), roughness: 0.8 }));
  peg.rotation.y = Math.PI / 2; peg.position.set(-4.46, 3.05, -6); scene.add(peg);
  const toolCols = [0xd9d4c8, 0xe0442d, 0xf0b030, 0x8aa0a8];
  for (let i = 0; i < 26; i++) {
    const t = new T.Mesh(new T.BoxGeometry(0.04, 0.12 + Math.random() * 0.4, 0.05 + Math.random() * 0.2), new T.MeshStandardMaterial({ color: toolCols[i % 4], roughness: 0.5, metalness: 0.4 }));
    t.position.set(-4.4, 3.05 + (Math.random() - 0.5) * 0.9, 4 - i * 0.82 + Math.random() * 0.3); t.castShadow = true; scene.add(t);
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
      const h = 0.2 + Math.random() * 0.35;
      const b = new T.Mesh(new T.BoxGeometry(0.34, h, 0.4 + Math.random() * 0.5), new T.MeshStandardMaterial({ color: palette[(i + s) % palette.length], roughness: 0.7 }));
      b.position.set(4.18, 0.93 + s * 0.8 + h / 2, 0.6 - i * 0.75); b.castShadow = true; b.receiveShadow = true; scene.add(b);
    }
  }

  /* ---- stations ---- */
  const crtFrames = {};
  ['idle', 'work', 'happy'].forEach((m) => { crtFrames[m] = svgImage(m); });
  const stations = [];
  const picks = [];

  STATIONS.forEach((st, i) => {
    const grp = new T.Group();
    const z = 2.4 - i * 1.75;
    grp.position.set(-3.6, 0, z);
    grp.userData.id = st.id;

    const bodyMat = new T.MeshStandardMaterial({ color: st.color, roughness: 0.55, metalness: 0.15, emissive: 0x000000 });
    const body = new T.Mesh(new T.BoxGeometry(1.5, 2, 1.6), bodyMat);
    body.position.set(0, 1, 0); body.castShadow = true; body.receiveShadow = true; grp.add(body);

    // drawers
    for (let d = 0; d < 2; d++) {
      const dr = new T.Mesh(new T.BoxGeometry(0.04, 0.34, 1.2), new T.MeshStandardMaterial({ color: 0x1b2d57, roughness: 0.5 }));
      dr.position.set(0.77, 0.3 + d * 0.45, 0); grp.add(dr);
      const hd = new T.Mesh(new T.BoxGeometry(0.06, 0.04, 0.5), new T.MeshStandardMaterial({ color: 0xd8d8d8, metalness: 0.8, roughness: 0.3 }));
      hd.position.set(0.82, 0.3 + d * 0.45, 0); grp.add(hd);
    }

    // big round dial (a drum "window")
    const rim = new T.Mesh(new T.TorusGeometry(0.46, 0.07, 12, 32), new T.MeshStandardMaterial({ color: 0xf0b030, roughness: 0.4, metalness: 0.4 }));
    rim.rotation.y = Math.PI / 2; rim.position.set(0.78, 1.28, 0); rim.castShadow = true; grp.add(rim);
    const glass = new T.Mesh(new T.CircleGeometry(0.44, 32), new T.MeshStandardMaterial({ color: 0x0a1424, roughness: 0.08, metalness: 0.6 }));
    glass.rotation.y = Math.PI / 2; glass.position.set(0.77, 1.28, 0); grp.add(glass);
    const needle = new T.Mesh(new T.BoxGeometry(0.02, 0.36, 0.02), new T.MeshBasicMaterial({ color: 0xff5f57 }));
    needle.position.set(0.79, 1.28, 0); grp.add(needle);
    const dial = new T.Group(); dial.position.set(0.79, 1.28, 0); dial.add(needle); needle.position.set(0, 0.16, 0); grp.add(dial);
    const dialTex = canvasTex(128, 128, (g) => { g.fillStyle = '#0a1424'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#7fb0ff'; g.font = '700 70px sans-serif'; g.textAlign = 'center'; g.fillText(st.icon, 64, 88); });
    const ic = new T.Mesh(new T.CircleGeometry(0.3, 24), new T.MeshBasicMaterial({ map: dialTex, transparent: true, opacity: 0.45 }));
    ic.rotation.y = Math.PI / 2; ic.position.set(0.775, 1.28, 0); grp.add(ic);

    // sign sticker
    const stk = new T.Mesh(new T.PlaneGeometry(0.42, 0.54), new T.MeshStandardMaterial({ map: sign([[st.jp, 46, 110], [st.en, 30, 175, 500], ['警告', 40, 255], ['EN-JP', 26, 300, 400]].slice(0, 3)), roughness: 0.6 }));
    stk.rotation.y = Math.PI / 2; stk.position.set(0.77, 0.85, -0.58); grp.add(stk);

    // CRT on top
    const crt = new T.Mesh(new T.BoxGeometry(0.9, 0.7, 0.8), new T.MeshStandardMaterial({ color: 0x9c917f, roughness: 0.7 }));
    crt.position.set(0, 2.38, 0); crt.castShadow = true; grp.add(crt);
    const scrCanvas = document.createElement('canvas'); scrCanvas.width = 256; scrCanvas.height = 192;
    const scrTex = new T.CanvasTexture(scrCanvas); scrTex.colorSpace = T.SRGBColorSpace;
    const scr = new T.Mesh(new T.PlaneGeometry(0.66, 0.5), new T.MeshBasicMaterial({ map: scrTex, toneMapped: false }));
    scr.rotation.y = Math.PI / 2; scr.position.set(0.455, 2.4, 0); grp.add(scr);
    const glow = new T.PointLight(0x4f8cff, 0.5, 2.6); glow.position.set(0.9, 2.4, 0); grp.add(glow);

    // label plate above the dial
    const plate = new T.Mesh(new T.PlaneGeometry(0.9, 0.2), new T.MeshBasicMaterial({ map: canvasTex(256, 56, (g, w, h) => { g.fillStyle = '#111'; g.fillRect(0, 0, w, h); g.fillStyle = '#f0b030'; g.font = '700 30px "Noto Sans JP", sans-serif'; g.textAlign = 'center'; g.fillText(st.jp + ' · ' + st.en, w / 2, 38); }) }));
    plate.rotation.y = Math.PI / 2; plate.position.set(0.77, 1.9, 0); grp.add(plate);

    scene.add(grp);
    const rec = { ...st, grp, bodyMat, dial, scrCanvas, scrTex, frame: 'idle', hover: 0 };
    stations.push(rec);
    [body, rim, glass, crt, stk, plate].forEach((m) => { m.userData.station = rec; picks.push(m); });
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
  const sun = new T.SpotLight(0xffa860, 260, 24, 0.5, 0.45, 1.2);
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
    camBase.z = 4.6 + Math.max(0, 1.5 - camera.aspect) * 2.5;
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
      s.bodyMat.emissive.setRGB(0.08 * s.hover, 0.16 * s.hover, 0.4 * s.hover);
      s.dial.rotation.x = t * (0.4 + s.hover * 4) * (s.id.length % 2 ? 1 : -1);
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
