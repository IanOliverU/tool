// The Kitbag street: you stand in front of a vending machine on a lane beside a Japanese station.
// The machine, camera and screen live here; the world around them is built by the modules in ./world/.
// Everything is made from primitives and canvas textures. You can only look left and right.
import * as T from '../vendor/three.js';
import { LAYOUT, bake } from './world/kit.js';
import { buildArchitecture } from './world/architecture.js';
import { buildStalls } from './world/stalls.js';
import { buildCity } from './world/city.js';
import { buildProps } from './world/props.js';
import { createPost } from './world/post.js';
import { buildDeco } from './machine-deco.js';
import { buildShow } from './show.js';

const JP = '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif';
const MONO = '"Geist Mono", ui-monospace, monospace';

function tex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.6, ...o });
const lit = (map) => new T.MeshBasicMaterial({ map, toneMapped: false });

/** Fit text into a width by shrinking the font. */
function fit(g, text, x, y, max, size, font) {
  do { g.font = `700 ${size}px ${font}`; size -= 2; } while (g.measureText(text).width > max && size > 8);
  g.fillText(text, x, y);
}

const card = (w, h, bg, fg, rows) => tex(w, h, (g) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  const total = rows.reduce((a, [, s]) => a + s * 1.3, 0);
  let y = (h - total) / 2;
  for (const [text, s] of rows) { fit(g, text, w / 2, y + s * 0.65, w * 0.9, s, JP); y += s * 1.3; }
});

export function createStreet(canvas, { onSlot, onTake, onPon } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  // haze comes from the post-processing pass
  const camera = new T.PerspectiveCamera(50, 1, 0.05, 320);

  function mesh(geo, mat, x = 0, y = 0, z = 0, parent = scene) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = !mat.isMeshBasicMaterial;
    parent.add(m);
    return m;
  }
  const box = (w, h, d, mat, x, y, z, parent) => mesh(new T.BoxGeometry(w, h, d), mat, x, y, z, parent);
  const plane = (w, h, mat, x, y, z, parent) => mesh(new T.PlaneGeometry(w, h), mat, x, y, z, parent);
  const cyl = (r, h, mat, x, y, z, parent, seg = 20) => mesh(new T.CylinderGeometry(r, r, h, seg), mat, x, y, z, parent);
  const printed = (w, h, bg, fg, rows) => std(0xffffff, { map: card(w, h, bg, fg, rows) });

  /* ---------- the world around the machine ---------- */
  const world = new T.Group();
  scene.add(world);
  buildArchitecture(world);
  const animated = [buildStalls(world), buildCity(world), buildProps(world)].filter(Boolean);
  const sky = animated.find((a) => a.sky)?.sky;
  bake(world);

  /* ---------- the Kitbag machine ---------- */
  // one quiet shell: warm ivory, black glass, brushed steel and a single vermilion accent
  const enamel = std(0xd6cebd, { roughness: 0.55, metalness: 0.05 });
  const dark = std(0x141210, { roughness: 0.35 });
  const chrome = std(0xaaa59c, { roughness: 0.3, metalness: 0.9 });
  const accent = std(0xb0432c, { roughness: 0.45 });
  const F = 0.35; // front face
  function rounded(x0, y0, w, h, r, path = new T.Shape()) {
    path.moveTo(x0 + r, y0);
    path.lineTo(x0 + w - r, y0); path.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
    path.lineTo(x0 + w, y0 + h - r); path.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
    path.lineTo(x0 + r, y0 + h); path.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
    path.lineTo(x0, y0 + r); path.quadraticCurveTo(x0, y0, x0 + r, y0);
    return path;
  }
  const slab = (shape, depth, mat, z) => mesh(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.012, bevelSegments: 4, curveSegments: 40 }), mat, 0, 0, z);
  const front = rounded(-0.73, 0.06, 1.46, 2.17, 0.11);
  front.holes.push(rounded(-0.24, 0.6, 0.48, 0.49, 0.05, new T.Path()));
  front.holes.push(rounded(-0.44, 0.215, 0.88, 0.31, 0.07, new T.Path()));
  slab(front, 0.08, enamel, F - 0.094);
  box(1.44, 2.14, 0.3, enamel, 0, 1.15, -0.2);                        // back
  for (const s of [-1, 1]) box(0.08, 2.1, 0.33, enamel, s * 0.69, 1.14, 0.1);
  box(1.36, 0.08, 0.33, enamel, 0, 2.17, 0.1);
  box(1.36, 0.06, 0.6, dark, 0, 0.03, 0);                             // plinth
  const words = (w, h, x, y, rows, color = '#2a241d') => plane(w, h, new T.MeshBasicMaterial({
    transparent: true, color: 0xcfc8ba,
    map: tex(Math.round(w * 1600), Math.round(h * 1600), (g, cw, ch) => {
      g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
      rows.forEach(([text, size], i) => fit(g, text, cw / 2, (ch / rows.length) * (i + 0.5), cw * 0.96, size, JP));
    }),
  }), x, y, F + 0.002);
  words(0.62, 0.16, 0, 2.045, [['道具  kitbag', 112]]);
  box(0.09, 0.012, 0.004, accent, 0, 1.935, F + 0.002);
  words(0.5, 0.05, 0, 0.13, [['取り出し口', 50]], '#6a6155');
  const picks = [];
  const tag = (m, data) => { m.userData.pick = data; picks.push(m); return m; };
  // the big touchscreen; the real controls are an HTML layer pinned onto this rectangle
  const SCREEN = { w: 1.24, h: 0.68, y: 1.47, z: F + 0.012 };
  mesh(new T.ShapeGeometry(rounded(-0.655, SCREEN.y - 0.375, 1.31, 0.75, 0.04), 12), dark, 0, 0, F + 0.004);
  plane(SCREEN.w, SCREEN.h, new T.MeshBasicMaterial({ color: 0x0e0b08 }), 0, SCREEN.y, F + 0.009);
  const panel = document.createElement('section');
  panel.id = 'screen';
  panel.setAttribute('aria-label', 'Vending machine screen');
  document.body.append(panel);
  let deco = null;
  const PW = 930, PH = Math.round((PW * SCREEN.h) / SCREEN.w);
  panel.style.width = `${PW}px`;
  panel.style.height = `${PH}px`;

  /* ---------- the window: each kind of file gets its own show while it is processed ---------- */
  // tween is declared further down; the window only uses it once everything is running
  const show = buildShow(scene, { F, tween: (...a) => tween(...a) });
  // a thin steel frame around the window
  const rim = rounded(-0.258, 0.582, 0.516, 0.526, 0.062);
  rim.holes.push(rounded(-0.24, 0.6, 0.48, 0.49, 0.05, new T.Path()));
  slab(rim, 0.006, chrome, F - 0.002);

  // a small readout to the left of the window
  const lcd = document.createElement('canvas'); lcd.width = 340; lcd.height = 100;
  const lcdTex = new T.CanvasTexture(lcd); lcdTex.colorSpace = T.SRGBColorSpace; lcdTex.anisotropy = 8;
  mesh(new T.ShapeGeometry(rounded(-0.65, 0.805, 0.34, 0.1, 0.03), 8), dark, 0, 0, F + 0.003);
  plane(0.31, 0.091, new T.MeshBasicMaterial({ map: lcdTex, toneMapped: false, transparent: true }), -0.48, 0.855, F + 0.006);
  function screen(text, progress) {
    if (progress != null) show.progress(progress);
    const g = lcd.getContext('2d');
    g.clearRect(0, 0, 340, 100);
    g.fillStyle = '#ffc878'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, text, 170, progress == null ? 52 : 40, 320, 44, `${MONO}, ${JP}`);
    if (progress != null) { g.globalAlpha = 0.25; g.fillRect(30, 76, 280, 8); g.globalAlpha = 1; g.fillRect(30, 76, 280 * Math.max(0, Math.min(1, progress)), 8); }
    lcdTex.needsUpdate = true;
  }
  screen('画面タッチ');

  // coin slot: a steel pill to the right of the window
  const slotGlow = std(0xb0432c, { emissive: 0xff7a48, emissiveIntensity: 0 });
  tag(slab(rounded(0.42, 0.775, 0.1, 0.16, 0.05), 0.012, chrome, F), { slot: true });
  tag(mesh(new T.TorusGeometry(0.034, 0.005, 10, 40), slotGlow, 0.47, 0.855, F + 0.03), { slot: true });
  tag(box(0.01, 0.07, 0.008, dark, 0.47, 0.855, F + 0.029), { slot: true });

  // the tray, a soft slot cut into the front
  plane(0.9, 0.33, std(0x100d0a), 0, 0.37, 0.06);
  box(0.9, 0.025, 0.36, dark, 0, 0.21, 0.24);
  for (const s of [-1, 1]) box(0.02, 0.32, 0.34, dark, s * 0.45, 0.37, 0.23);
  box(0.9, 0.02, 0.34, dark, 0, 0.535, 0.23);
  const trayLight = new T.PointLight(0xffd8a0, 0, 1.2, 1.5); trayLight.position.set(0, 0.45, 0.45); scene.add(trayLight);

  deco = buildDeco(scene, { tag });

  /* ---------- light ---------- */
  scene.add(new T.HemisphereLight(0xc4b4d8, 0x5a3a26, 0.55));
  const sun = new T.DirectionalLight(0xffb372, 3.4);
  sun.position.copy(LAYOUT.sun).multiplyScalar(40);
  sun.castShadow = true;
  const size = Math.min(4096, renderer.capabilities.maxTextureSize);
  sun.shadow.mapSize.set(size, size);
  Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 13, bottom: -11, near: 10, far: 80 });
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.025;
  scene.add(sun);
  const spill = new T.PointLight(0xffe2b4, 0.5, 3.5, 1.6); spill.position.set(0, 1.5, 0.95); scene.add(spill);
  if (sky) {
    const pmrem = new T.PMREMGenerator(renderer);
    const envScene = new T.Scene();
    envScene.add(sky.clone());
    scene.environment = pmrem.fromScene(envScene, 0.04, 0.1, 400).texture;
    scene.environmentIntensity = 0.5;
    pmrem.dispose();
  }
  // nothing big moves, so shadows are drawn only when something does
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  /* ---------- camera: look around the lane, step up to the screen, or lower to the tray ---------- */
  const view = { yaw: 0, want: 0, k: 0, cy: SCREEN.y, half: 0.41 };
  const SHOTS = { screen: { cy: SCREEN.y, half: 0.41 }, tray: { cy: 0.95, half: 0.68 }, spin: { cy: 1.19, half: 0.64 } };
  let mode = 'street';
  const YAW = 1.42;
  const clampYaw = (v) => Math.max(-YAW, Math.min(YAW, v));
  let post = null;
  try { post = createPost(renderer, scene, camera); } catch (e) { console.warn('postprocessing unavailable', e); }
  let shake = 0;
  const TOP = 76; // room for the logo
  const covered = () => (innerWidth < 700 ? innerHeight * 0.5 : 0); // the docked controls on a phone
  // room along the bottom for Pon while you use the screen
  const guide = () => (covered() ? 0 : 118);
  let tanHalf = 0.5;
  const aim = new T.Vector3(), near = new T.Vector3(), corner = new T.Vector3();
  function placeCamera() {
    const k = view.k;
    // far enough that the shot fits both across and down
    const tan = tanHalf;
    const room = Math.max(0.3, (innerHeight - TOP - 16 - covered() - guide()) / innerHeight);
    camera.setViewOffset(innerWidth, innerHeight, 0, (covered() + guide() - TOP) / 2, innerWidth, innerHeight);
    const d = Math.max((covered() ? 1.05 : view.half) / (tan * room), 0.66 / (tan * camera.aspect));
    camera.position.set(0, T.MathUtils.lerp(1.45, view.cy, k), T.MathUtils.lerp(2.7, SCREEN.z + d, k));
    const dist = 2.7, yaw = view.yaw * (1 - k);
    aim.set(Math.sin(yaw) * dist, 1.14, 2.7 - Math.cos(yaw) * dist).lerp(near.set(0, view.cy, SCREEN.z), k);
    camera.lookAt(aim);
    const wide = Math.min(100, 2 * T.MathUtils.radToDeg(Math.atan(tanHalf * (1 + 0.05 * (1 - k)))));
    if (Math.abs(camera.fov - wide) > 0.01) { camera.fov = wide; camera.updateProjectionMatrix(); }
    if (shake > 0.01) { camera.position.y += Math.sin(performance.now() / 18) * 0.012 * shake; shake *= 0.86; }
  }

  /** Stretches the HTML layer so its corners sit exactly on the corners of the 3D screen. */
  let pinned = '';
  function pinScreen() {
    const docked = innerWidth < 700; // too small to read on the machine, so dock it
    panel.classList.toggle('docked', docked);
    if (docked) { panel.style.transform = ''; panel.style.visibility = ''; pinned = ''; return; }
    camera.updateMatrixWorld();
    let behind = false;
    const [p0, p1, p2, p3] = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([sx, sy]) => {
      corner.set((sx * SCREEN.w) / 2, SCREEN.y + (sy * SCREEN.h) / 2, SCREEN.z).applyMatrix4(camera.matrixWorldInverse);
      behind ||= corner.z > -0.05;
      corner.applyMatrix4(camera.projectionMatrix);
      return { x: ((corner.x + 1) / 2) * innerWidth, y: ((1 - corner.y) / 2) * innerHeight };
    });
    panel.style.visibility = behind ? 'hidden' : '';
    if (behind) return;
    const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, sx = p0.x - p1.x + p2.x - p3.x;
    const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, sy = p0.y - p1.y + p2.y - p3.y;
    const den = dx1 * dy2 - dx2 * dy1;
    const g = (sx * dy2 - dx2 * sy) / den, h = (dx1 * sy - sx * dy1) / den;
    const m = [(p1.x - p0.x + g * p1.x) / PW, (p1.y - p0.y + g * p1.y) / PW, 0, g / PW,
      (p3.x - p0.x + h * p3.x) / PH, (p3.y - p0.y + h * p3.y) / PH, 0, h / PH,
      0, 0, 1, 0, p0.x, p0.y, 0, 1];
    const css = `matrix3d(${m.map((v) => +v.toFixed(7)).join(',')})`;
    if (css !== pinned) panel.style.transform = pinned = css;
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    post?.setSize(w, h, renderer.getPixelRatio());
    camera.aspect = w / h;
    const freeH = Math.max(200, h - TOP - covered());
    const half = Math.max(0.52 * (h / freeH), 0.34 * (h / w));
    tanHalf = Math.min(half, Math.tan(T.MathUtils.degToRad(50)));
    camera.fov = 2 * T.MathUtils.radToDeg(Math.atan(tanHalf));
    camera.setViewOffset(w, h, 0, (covered() - TOP) / 2, w, h);
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  /* ---------- input ---------- */
  const ray = new T.Raycaster(), mouse = new T.Vector2();
  const pickAt = (e) => {
    mouse.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(mouse, camera);
    return ray.intersectObjects(picks, false)[0]?.object.userData.pick || null;
  };
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw: view.want, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (drag) {
      if (Math.abs(e.clientX - drag.x) > 6) drag.moved = true;
      if (drag.moved && mode === 'street') view.want = clampYaw(drag.yaw + ((e.clientX - drag.x) / innerWidth) * -2.2);
    }
    const p = pickAt(e);
    canvas.style.cursor = drag?.moved ? 'grabbing' : p ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointercancel', () => { drag = null; });
  canvas.addEventListener('pointerup', (e) => {
    const tap = drag && !drag.moved;
    drag = null;
    if (!tap) return;
    const p = pickAt(e);
    if (p?.pon) onPon?.();
    else if (p?.slot) onSlot?.();
    else if (p?.item) onTake?.();
  });
  addEventListener('keydown', (e) => {
    if (mode !== 'street' || e.target.closest?.('input, select, textarea')) return;
    if (e.key === 'ArrowLeft') view.want = clampYaw(view.want - 0.25);
    if (e.key === 'ArrowRight') view.want = clampYaw(view.want + 0.25);
  });

  /* ---------- tweens ---------- */
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tweens = new Set();
  const tween = (ms, fn) => new Promise((done) => tweens.add({ t0: performance.now(), ms: reduce ? 1 : ms, fn, done }));

  /* ---------- the coin, and what comes out ---------- */
  const coin = new T.Group();
  cyl(0.07, 0.014, std(0xd9a441, { metalness: 0.85, roughness: 0.3, emissive: 0x3a2400 }), 0, 0, 0, coin, 40).rotation.x = Math.PI / 2;
  const coinFace = plane(0.11, 0.11, new T.MeshBasicMaterial({ transparent: true, toneMapped: false }), 0, 0, 0.0085, coin);
  coin.visible = false; scene.add(coin);

  async function insert(ext) {
    coinFace.material.map?.dispose();
    coinFace.material.map = tex(128, 128, (g) => {
      g.strokeStyle = '#4a3208'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke();
      g.fillStyle = '#4a3208'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, ext, 64, 68, 88, 46, MONO);
    });
    coinFace.material.needsUpdate = true;
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(0.62, 0.7, 1.35), new T.Vector3(0.52, 1.1, 0.85), new T.Vector3(0.47, 0.855, F + 0.075));
    coin.visible = true; coin.scale.setScalar(1);
    await tween(750, (k) => { curve.getPoint(k, coin.position); coin.rotation.y = k * Math.PI * 2; });
    await tween(260, (k) => { coin.position.z = F + 0.075 - k * 0.1; coin.scale.setScalar(1 - k * 0.35); });
    coin.visible = false;
  }

  let item = null;
  function clearTray() {
    if (!item) return;
    scene.remove(item);
    item.traverse((o) => {
      const at = picks.indexOf(o);
      if (at >= 0) picks.splice(at, 1);
      o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose();
    });
    item = null;
    trayLight.intensity = 0;
  }
  /** Drops the tool's object into the tray. `picture` is an optional ImageBitmap of the result. */
  async function dispense(kind, ext, picture, onLand) {
    clearTray();
    item = show.serve(kind, ext, picture);
    item.traverse((o) => { if (o.isMesh) tag(o, { item: true }); });
    item.scale.setScalar(1.08);
    item.position.set(0, 0.3, 0.2);
    scene.add(item);
    trayLight.intensity = 1.1;
    await tween(420, (k) => { item.position.y = 0.3 - 0.064 * k * k; item.position.z = 0.2 + 0.1 * k; item.rotation.z = (1 - k) * 0.5; });
    shake = reduce ? 0 : 1;
    onLand?.();
    await tween(340, (k) => { item.position.y = 0.236 + Math.sin(k * Math.PI) * 0.02; item.rotation.x = -0.12 * k; });
  }

  /* ---------- loop ---------- */
  let selected = null, busy = false, last = 0;
  let quality = 'high', frames = 0, slow = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    for (const t of tweens) {
      const k = Math.max(0, Math.min(1, (now - t.t0) / t.ms));
      t.fn(k);
      if (k === 1) { tweens.delete(t); t.done(); }
    }
    // while converting, draw less often so the work gets the processor
    if (busy && !tweens.size && !drag && now - last < 32) return;
    const step = last ? Math.min(4, (now - last) / 16.7) : 1;
    last = now;
    const ease = Math.min(1, 0.09 * step);
    const shot = covered() ? { cy: 1.1 } : SHOTS[mode] || SHOTS.screen;
    shot.half ??= view.half;
    view.yaw += (view.want - view.yaw) * Math.min(1, 0.12 * step);
    view.k += ((mode === 'street' ? 0 : 1) - view.k) * ease;
    view.cy += (shot.cy - view.cy) * ease;
    view.half += (shot.half - view.half) * ease;
    placeCamera();
    pinScreen();
    slotGlow.emissiveIntensity = selected && !busy && !item ? 1.3 + Math.sin(now / 220) : 0;
    if (tweens.size) renderer.shadowMap.needsUpdate = true;
    if (!reduce) for (const a of animated) a.update?.(now / 1000);
    show.update(reduce ? 0 : now / 1000, reduce ? 1 : step / 60);
    deco.update(reduce ? 0 : now / 1000, busy, view.k);
    if (post) post.render(now / 1000); else renderer.render(scene, camera);
    // a slower graphics chip gets the lighter look
    if (!busy && quality === 'high' && frames < 240 && now > 4000 && !document.hidden) {
      frames++;
      if (step > 1.9) slow++;
      if (frames === 240 && slow > 150) { quality = 'low'; post?.setQuality?.('low'); renderer.setPixelRatio(1); resize(); }
    }
  }
  requestAnimationFrame(frame);

  return {
    screen,
    deco,
    insert,
    load: show.load,
    drop: show.drop,
    dispense,
    clearTray,
    panel,
    select(id) { show.use(id); selected = id; mode = id ? 'screen' : 'street'; if (id) view.want = 0; },
    setBusy(v) { busy = v; show.cook(v); post?.setQuality?.(v ? 'low' : quality); renderer.shadowMap.needsUpdate = true; },
    lookAt(shot) { mode = selected ? shot : 'street'; },
  };
}
