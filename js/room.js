// The Kitbag shop: a neon-lit Akihabara electronics store.
// The scene is modelled in Blender (tools/build_shop.py) and loaded from assets/shop.glb;
// this file lights it, animates the named parts and makes each gadget a clickable tool station.
import * as T from '../vendor/three.js';

const STATIONS = [
  { id: 'bgremove', jp: '背景除去', en: 'BG REMOVER', neon: 0xf1e3c2 },
  { id: 'image', jp: '画像変換', en: 'IMAGE', neon: 0xf1e3c2 },
  { id: 'mp3', jp: '音声変換', en: 'MP3', neon: 0xf1e3c2 },
  { id: 'flac', jp: '高音質変換', en: 'FLAC', neon: 0xf1e3c2 },
  { id: 'video', jp: '動画変換', en: 'VIDEO', neon: 0xf1e3c2 },
];

const hexCss = (h) => '#' + h.toString(16).padStart(6, '0');

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  t.flipY = false; // glTF UVs have their origin top-left
  return t;
}

const neonTex = (jp, en, hex, w = 512, h = 128) => canvasTex(w, h, (g) => {
  const css = hexCss(hex);
  g.fillStyle = '#100d0a'; g.fillRect(0, 0, w, h);
  g.strokeStyle = css; g.shadowColor = css; g.shadowBlur = 4; g.lineWidth = 3; g.strokeRect(10, 10, w - 20, h - 20);
  g.fillStyle = css; g.textAlign = 'center';
  g.font = `700 ${h * 0.4}px "Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif`; g.fillText(jp, w / 2, h * 0.52);
  g.font = `500 ${h * 0.19}px "Geist Mono", monospace`; g.fillText(en, w / 2, h * 0.82);
});

export async function createRoom(canvas, { onPick, onHover } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.92;
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  scene.background = new T.Color(0x1a0b06);
  scene.fog = new T.FogExp2(0x4a2410, 0.08); // warm evening air toward the back

  // soft reflections for the metal parts
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.08;

  // close to the first counter, looking down the row so the gadgets fill the frame
  const camera = new T.PerspectiveCamera(50, 1, 0.1, 60);
  const camBase = new T.Vector3(-0.75, 1.75, 4.55);
  const look = new T.Vector3(-3.45, 1.66, 0.85);
  camera.position.copy(camBase);

  /* ---- load the modelled shop ---- */
  const draco = new T.DRACOLoader().setDecoderPath(new URL('../vendor/draco/', import.meta.url).href);
  const loader = new T.GLTFLoader().setDRACOLoader(draco);
  const gltf = await loader.loadAsync(new URL('../assets/shop.glb', import.meta.url).href);
  const shop = gltf.scene;
  scene.add(shop);
  const byName = (n) => shop.getObjectByName(n);

  const stations = [];
  const picks = [];
  const neonMats = {};
  const base = {}; // initial transforms for animated nodes

  const keep = (n) => { const o = byName(n); if (o) base[n] = { p: o.position.clone(), r: o.rotation.clone(), o }; return o; };

  shop.traverse((o) => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    const mat = o.material;
    const sc = /^(bgremove|image|mp3|flac|video)_screen$/.exec(o.name);
    const sg = /^sign_(bgremove|image|mp3|flac|video|far)$/.exec(o.name);
    if (sc) {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192;
      const tex = new T.CanvasTexture(cv); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; tex.flipY = false;
      o.material = new T.MeshBasicMaterial({ map: tex, toneMapped: false });
      o.userData.screen = { id: sc[1], cv, tex };
    } else if (sg) {
      const st = STATIONS.find((s) => s.id === sg[1]);
      o.material = new T.MeshBasicMaterial({
        map: st ? neonTex(st.jp, st.en, st.neon) : neonTex('秋葉原 電気街', 'AKIHABARA · KITBAG DENKI', 0xf1e3c2, 1024, 256),
        toneMapped: false,
      });
    } else if (/^neon_/.test(mat.name)) {
      neonMats[mat.name.slice(5)] = mat;
    }
  });
  // shadows: blinds, counters and gadgets cast; everything receives
  shop.traverse((o) => {
    if (o.isMesh && (/^slat/.test(o.name) || o.name.startsWith('wr_') || /^(bgremove|image|mp3|flac|video)_/.test(o.name) || /^(upr|brd|cb|crate|bin|vm_)/.test(o.name))) o.castShadow = true;
  });

  STATIONS.forEach((st) => {
    const grp = byName('st_' + st.id);
    const screens = [];
    grp.traverse((o) => { if (o.isMesh) { picks.push(o); o.userData.stationId = st.id; if (o.userData.screen) screens.push(o.userData.screen); } });
    const rec = { ...st, grp, screens, frame: 'idle', hover: 0, x0: grp.position.x, neonMat: neonMats[st.id] };
    stations.push(rec);
    const nl = new T.PointLight(st.neon, 0.08, 2.6, 1.6);
    nl.position.set(-2.6, 2.22, grp.position.z);
    scene.add(nl);
    rec.nl = nl;
    // animated parts
    ['bar', 'lid', 'sheet', 'reel_a', 'reel_b', 'needle_a', 'needle_b', 'record', 'arm', 'led', 'tape'].forEach((p) => keep(`${st.id}_${p}`));
  });
  const stationById = Object.fromEntries(stations.map((s) => [s.id, s]));

  function drawCRT(rec, mood) {
    rec.frame = mood;
    for (const s of rec.screens) {
      const g = s.cv.getContext('2d');
      g.fillStyle = '#17120d'; g.fillRect(0, 0, 256, 192);
      // the screen names the machine and tells you what a click does
      g.fillStyle = '#f1e3c2'; g.textAlign = 'center';
      g.font = `700 ${rec.jp.length > 4 ? 40 : 48}px "Noto Sans JP", "Yu Gothic", sans-serif`; g.fillText(rec.jp, 128, 92);
      g.font = '500 20px "Geist Mono", monospace'; g.fillText(mood === 'happy' ? '▶ CLICK' : mood === 'work' ? 'READY_' : 'READY', 128, 140);
      g.fillStyle = 'rgba(0,0,0,.28)';
      for (let y = 0; y < 192; y += 3) g.fillRect(0, y, 256, 1);
      s.tex.needsUpdate = true;
    }
  }
  stations.forEach((s) => drawCRT(s, 'idle'));

  /* ---- light ---- */
  // one strong warm key, a faint cool fill, and deep shadow everywhere else
  scene.add(new T.HemisphereLight(0xc9a98a, 0x140c08, 0.14));
  // afternoon sun through the blinds (the slats in the model cast the stripes)
  const sun = new T.SpotLight(0xff8a35, 85, 20, 0.62, 0.7, 1.0);
  sun.position.set(2.4, 3.5, 2.6);
  // the window blind, projected by the light itself so the stripes always land on the machines
  sun.map = new T.CanvasTexture((() => {
    const c = document.createElement('canvas'); c.width = c.height = 512;
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
    g.filter = 'blur(3px)'; g.fillStyle = '#0c0705';
    for (let y = -512; y < 512; y += 84) { g.save(); g.translate(0, y); g.transform(1, 0.22, 0, 1, 0, 0); g.fillRect(-20, 0, 552, 40); g.restore(); }
    return c;
  })());
  sun.target.position.set(-3.2, 1.1, -0.9);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const lampLight = new T.PointLight(0xff9a50, 2.5, 7, 1.6); lampLight.position.set(2.6, 3.1, -2.2); scene.add(lampLight);
  const farLight = new T.PointLight(0xff8a45, 5, 10); farLight.position.set(-1, 2.6, -4.6); scene.add(farLight);
  const cyanLight = new T.PointLight(0x8a7a6a, 0.8, 8); cyanLight.position.set(-2, 2.8, -4.5); scene.add(cyanLight);
  // warm light inside every gadget bay, plus a low orange wash across the machine fronts
  for (const s of stations) {
    const bay = new T.PointLight(0xffc890, 0.22, 1.9, 1.4);
    bay.position.set(-3.0, 1.5, s.grp.position.z);
    scene.add(bay);
  }
  const wash = new T.DirectionalLight(0xff8a45, 0.3);
  wash.position.set(3, 1.5, 2);
  scene.add(wash);
  const tubeMat = (() => { let m = null; shop.traverse((o) => { if (o.isMesh && o.material.name === 'tube') m = o.material; }); return m; })();

  /* ---- dust in the beams ---- */
  const N = 110;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { pos[i * 3] = -3 + Math.random() * 7; pos[i * 3 + 1] = Math.random() * 3.6; pos[i * 3 + 2] = 4 - Math.random() * 9; }
  const dustGeo = new T.BufferGeometry(); dustGeo.setAttribute('position', new T.BufferAttribute(pos, 3));
  scene.add(new T.Points(dustGeo, new T.PointsMaterial({ color: 0xffd6a0, size: 0.016, transparent: true, opacity: 0.35, blending: T.AdditiveBlending, depthWrite: false })));

  /* ---- post: bloom makes the neon glow ---- */
  let composer = null;
  try {
    composer = new T.EffectComposer(renderer);
    composer.addPass(new T.RenderPass(scene, camera));
    composer.addPass(new T.UnrealBloomPass(new T.Vector2(innerWidth, innerHeight), 0.32, 0.45, 0.92));
    composer.addPass(new T.OutputPass());
  } catch (e) { console.warn('postprocessing unavailable', e); composer = null; }

  /* ---- interaction ---- */
  const ray = new T.Raycaster();
  const mouse = new T.Vector2(0, 0);
  const par = { x: 0, y: 0 };
  let hovered = null, focused = null, disabled = false;

  const setPointer = (e) => {
    const r = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    mouse.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const pick = () => {
    ray.setFromCamera(mouse, camera);
    const hit = ray.intersectObjects(picks, false)[0];
    return hit ? stationById[hit.object.userData.stationId] : null;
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

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    // narrow windows widen the lens (moving back would put the camera behind the front wall)
    camera.fov = Math.min(80, Math.max(50, 2 * T.MathUtils.radToDeg(Math.atan(0.62 / camera.aspect))));
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  /* ---- animation of the modelled parts ---- */
  const A = (n) => base[n];
  function animate(s, t) {
    const h = s.hover, id = s.id;
    s.grp.position.x = s.x0 + h * 0.05;
    let a;
    if (id === 'bgremove') {
      if ((a = A('bgremove_bar'))) a.o.position.x = a.p.x + Math.sin(t * (1.2 + h * 3)) * 0.38;
      if ((a = A('bgremove_lid'))) a.o.rotation.z = a.r.z + h * 0.14;
    } else if (id === 'image') {
      if ((a = A('image_sheet'))) { const c = (t * (0.5 + h)) % 1.4; a.o.position.x = a.p.x + (c < 0.7 ? c / 0.7 : 1) * 0.22; }
    } else if (id === 'mp3') {
      if ((a = A('mp3_reel_a'))) a.o.rotation.x = a.r.x + t * (1.2 + h * 5);
      if ((a = A('mp3_reel_b'))) a.o.rotation.x = a.r.x + t * (1.2 + h * 5) * 1.3;
      if ((a = A('mp3_needle_a'))) a.o.rotation.x = a.r.x + Math.sin(t * (3 + h * 5)) * 0.5 - 0.1;
      if ((a = A('mp3_needle_b'))) a.o.rotation.x = a.r.x + Math.sin(t * (2.3 + h * 5) + 1.7) * 0.5 - 0.1;
    } else if (id === 'flac') {
      if ((a = A('flac_record'))) a.o.rotation.y = a.r.y + t * (1.4 + h * 4);
      if ((a = A('flac_arm'))) a.o.rotation.y = a.r.y + Math.sin(t * 0.3) * 0.02 - h * 0.12;
    } else if (id === 'video') {
      if ((a = A('video_led'))) a.o.visible = h > 0.5 || Math.sin(t * 3) > 0;
    }
    if (s.neonMat) s.neonMat.emissiveIntensity = 0.12 + h * 2;
    s.nl.intensity = 0.08 + h * 1.4;
  }

  const clock = new T.Clock();
  let raf = 0, settle = 0, running = false;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function frame() {
    clock.getDelta();
    const t = clock.elapsedTime;
    par.x += (mouse.x - par.x) * 0.04; par.y += (mouse.y - par.y) * 0.04;
    const f = focused ? 0.35 : 1;
    camera.position.set(camBase.x + par.x * 0.2 * f + Math.sin(t * 0.3) * 0.03, camBase.y + par.y * 0.08 * f + Math.sin(t * 0.5) * 0.02, camBase.z);
    camera.lookAt(look.x + par.x * 0.25 * f, look.y + par.y * 0.1 * f, look.z);

    for (const s of stations) {
      const want = s === hovered || s.id === focused ? 1 : 0;
      s.hover += (want - s.hover) * 0.15;
      animate(s, t);
      const mood = s.hover > 0.5 ? 'happy' : (t + s.id.length * 1.7) % 6 < 0.25 ? 'work' : 'idle';
      if (mood !== s.frame) drawCRT(s, mood);
    }
    if (tubeMat) tubeMat.emissiveIntensity = 0.7 * (0.9 + 0.1 * (Math.sin(t * 40) * (Math.sin(t * 0.7) > 0.96 ? 1 : 0.1)));
    lampLight.intensity = 2.5 + Math.sin(t * 2.1) * 0.2;
    const p = dustGeo.attributes.position.array;
    for (let i = 0; i < N; i++) { p[i * 3 + 1] += Math.sin(t + i) * 0.0006 + 0.0007; p[i * 3] += Math.cos(t * 0.5 + i) * 0.0005; if (p[i * 3 + 1] > 3.7) p[i * 3 + 1] = 0; }
    dustGeo.attributes.position.needsUpdate = true;
    if (composer) composer.render(); else renderer.render(scene, camera);
    // while a tool is open the room freezes (after it has settled) so conversions get all the CPU/GPU
    if (disabled && --settle <= 0) { running = false; return; }
    if (!reduce || !raf) raf = requestAnimationFrame(frame);
  }
  function start() { if (!running) { running = true; clock.getDelta(); frame(); } }
  start();

  return {
    stations: STATIONS,
    focus(id) { focused = id; },
    setDisabled(v) { disabled = v; if (v) { hovered = null; document.body.style.cursor = ''; settle = 30; } else start(); },
    renderer,
  };
}
