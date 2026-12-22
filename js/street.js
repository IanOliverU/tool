// The Gakon street: you stand in front of a vending machine on a lane beside a Japanese station.
// The machine, camera and screen live here; the world around them is built by the modules in ./world/.
// Everything is made from primitives and canvas textures. You can turn all the way round, left or right.
import * as T from '../vendor/three.js';
import { createCoin } from './coin/flight.js';
import { createPickup } from './shelf/tray.js';
import { createReaction } from './coin/react.js';
import { LAYOUT, bake } from './world/kit.js';
import { buildArchitecture } from './world/architecture.js';
import { buildStalls } from './world/stalls.js';
import { buildCity } from './world/city.js';
import { buildProps } from './world/props.js';
import { buildPeople } from './world/people.js';
import { buildDetail } from './world/detail.js';
import { createPost } from './world/post.js';
import { buildDeco } from './machine-deco.js';
import { buildShow } from './show.js';
import { createSeasons } from './seasons.js';
import { createDaytime } from './daytime.js';
import { buildNight } from './world/night.js';
import { buildAir } from './world/air.js';
import { buildBehind } from './world/behind.js';
import { createRain } from './world/rain.js';
import { createFestival } from './world/festival.js';
import { createAnnounce } from './announce.js';
import { F, SCREEN, WINDOW, TRAY } from './machine/layout.js';
import { buildShell } from './machine/shell.js';
import { buildHeader } from './machine/header.js';
import { buildDeck } from './machine/deck.js';
import { buildTray } from './machine/tray.js';
import { buildSurround } from './machine/surround.js';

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

/** Hands the page back for a moment, so the loader can paint and a click is answered while the street is built. */
const breathe = () => new Promise((r) => { requestAnimationFrame(() => setTimeout(r, 0)); setTimeout(r, 60); });

export async function createStreet(canvas, { onSlot, onTake, onPon, onShelf } = {}) {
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
  buildArchitecture(world); await breathe();
  const stalls = buildStalls(world); await breathe();
  const city = buildCity(world); await breathe();
  const props = buildProps(world); await breathe();
  const people = buildPeople(world, { T, scene, LAYOUT }); await breathe();
  const animated = [stalls, city, props, people].filter(Boolean);
  const sky = animated.find((a) => a.sky)?.sky;
  const behind = sky && buildBehind(sky);
  buildDetail(world); await breathe();
  bake(world); await breathe();

  /* ---------- the Gakon machine ---------- */
  // built like its neighbours: a square cabinet, lit header, steel trim and printed labels
  const enamel = std(0xded7c6, { roughness: 0.34, metalness: 0.2 });
  const dark = std(0x141210, { roughness: 0.35 });
  const chrome = std(0xaaa59c, { roughness: 0.3, metalness: 0.9 });
  function rounded(x0, y0, w, h, r, path = new T.Shape()) {
    path.moveTo(x0 + r, y0);
    path.lineTo(x0 + w - r, y0); path.quadraticCurveTo(x0 + w, y0, x0 + w, y0 + r);
    path.lineTo(x0 + w, y0 + h - r); path.quadraticCurveTo(x0 + w, y0 + h, x0 + w - r, y0 + h);
    path.lineTo(x0 + r, y0 + h); path.quadraticCurveTo(x0, y0 + h, x0, y0 + h - r);
    path.lineTo(x0, y0 + r); path.quadraticCurveTo(x0, y0, x0 + r, y0);
    return path;
  }
  const slab = (shape, depth, mat, z) => mesh(new T.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 2, curveSegments: 12 }), mat, 0, 0, z);

  const picks = [];
  const tag = (m, data) => { m.userData.pick = data; picks.push(m); return m; };
  /** Shared toolbox for the modules in ./machine/. */
  const label = (w, h, x, y, draw, { z = F + 0.003, lit = false, px = 1500 } = {}) => plane(w, h, new T.MeshBasicMaterial({
    transparent: true, color: lit ? 0xeae3d6 : 0xbdb6a8, toneMapped: false,
    map: tex(Math.round(w * px), Math.round(h * px), draw),
  }), x, y, z);
  const text = (g, t, x, y, max, size, color) => { g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, t, x, y, max, size, JP); };
  const paint = (g, x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const updaters = []; // per-frame callbacks: fn(t, busy, dt)
  const onUpdate = (fn) => { updaters.push(fn); };
  const kit = { scene, F, SCREEN, WINDOW, TRAY, enamel, dark, chrome, std, mesh, box, plane, cyl, rounded, slab, label, text, paint, tex, fit, JP, MONO, onUpdate, tag: null };
  kit.tag = tag;
  for (const part of [buildShell, buildHeader, buildDeck, buildTray, buildSurround]) { part(kit); await breathe(); }
  // the big touchscreen; the real controls are an HTML layer pinned onto this rectangle
  mesh(new T.ShapeGeometry(rounded(-0.655, SCREEN.y - 0.375, 1.31, 0.75, 0.008), 4), dark, 0, 0, F + 0.004);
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
  const show = buildShow(scene, { F, kit, tween: (...a) => tween(...a) });
  // a small readout to the left of the window
  const lcd = document.createElement('canvas'); lcd.width = 340; lcd.height = 100;
  const lcdTex = new T.CanvasTexture(lcd); lcdTex.colorSpace = T.SRGBColorSpace; lcdTex.anisotropy = 8;
  mesh(new T.ShapeGeometry(rounded(-0.66, 0.8, 0.34, 0.11, 0.008), 4), dark, 0, 0, F + 0.003);
  plane(0.31, 0.091, new T.MeshBasicMaterial({ map: lcdTex, toneMapped: false, transparent: true }), -0.49, 0.855, F + 0.006);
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
  tag(slab(rounded(0.36, 0.72, 0.13, 0.17, 0.01), 0.012, chrome, F), { slot: true });
  tag(mesh(new T.TorusGeometry(0.034, 0.005, 10, 40), slotGlow, 0.425, 0.82, F + 0.024), { slot: true });
  tag(box(0.01, 0.07, 0.008, dark, 0.425, 0.82, F + 0.023), { slot: true });
  label(0.12, 0.028, 0.425, 0.745, (g, w, h) => text(g, '硬貨投入口', w / 2, h / 2, w * 0.95, h * 0.8, '#201a14'), { z: F + 0.022 });

  const trayLight = new T.PointLight(0xffd8a0, 0, 1.2, 1.5); trayLight.position.set(0, 0.45, 0.45); scene.add(trayLight);

  deco = buildDeco(scene, { tag });
  await breathe();

  /* ---------- light ---------- */
  const hemi = new T.HemisphereLight(0xc4b4d8, 0x5a3a26, 0.55);
  scene.add(hemi);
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
  let post = null; // set below, once the camera exists
  const night = buildNight(scene, [...stalls.lanterns, ...(props.userData.lanterns ?? [])]);
  const air = buildAir(scene, sun);
  const time = createDaytime({ T, scene, renderer, sun, sky, getPost: () => post, night });
  const seasons = createSeasons({ T, scene, renderer, world, sun, hemi, spill, sky, camera, getPost: () => post, time });
  const extras = { T, scene, world, city, camera, renderer, sun, hemi, sky, seasons, time, getPost: () => post, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches };
  const rain = createRain(extras);
  const festival = createFestival(extras);
  const announce = createAnnounce(extras);
  // nothing big moves, so shadows are drawn only when something does
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  /* ---------- camera: look around the lane, step up to the screen, or lower to the tray ---------- */
  // yaw is never wrapped, so turning has no seam; home is the whole turn that faces the machine again
  const view = { yaw: 0, want: 0, home: 0, k: 0, cy: SCREEN.y, half: 0.41 };
  const TURN = Math.PI * 2;
  const SHOTS = { screen: { cy: SCREEN.y, half: 0.41 }, tray: { cy: 0.95, half: 0.68 }, spin: { cy: 1.19, half: 0.64 } };
  // scroll zoom in the lane view: q is 1/zoom, pan is how far the frame has moved toward the pointer (part of the window)
  const MAX_ZOOM = 3.5;
  const zoom = { q: 1, x: 0, y: 0, to: { q: 1, x: 0, y: 0 } };
  let mode = 'street';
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
    const z = 1 / zoom.q;
    camera.setViewOffset(innerWidth, innerHeight, z * zoom.x * innerWidth, z * ((covered() + guide() - TOP) / 2 + zoom.y * innerHeight), innerWidth, innerHeight);
    const d = Math.max((covered() ? 1.05 : view.half) / (tan * room), 0.66 / (tan * camera.aspect));
    camera.position.set(0, T.MathUtils.lerp(1.45, view.cy, k), T.MathUtils.lerp(2.7, SCREEN.z + d, k));
    // Blend from the lane view to the close shot as seen facing the machine, then turn that about the camera,
    // so stepping up from behind swings round instead of pulling the aim through the camera.
    const yaw = view.home + (view.yaw - view.home) * (1 - k), sin = Math.sin(yaw), cos = Math.cos(yaw);
    aim.set(0, 1.14, 0).lerp(near.set(0, view.cy, SCREEN.z), k).sub(camera.position);
    aim.set(aim.x * cos - aim.z * sin, aim.y, aim.x * sin + aim.z * cos).add(camera.position);
    camera.lookAt(aim);
    const wide = Math.min(100, 2 * T.MathUtils.radToDeg(Math.atan(tanHalf * (1 + 0.05 * (1 - k)) * zoom.q)));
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
    // turned away: also drop it once the whole of it is off to one side
    behind ||= [p0, p1, p2, p3].every((p) => p.x < 0) || [p0, p1, p2, p3].every((p) => p.x > innerWidth);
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
  // two fingers on the lane pinch to zoom; the fingers down on the canvas, and the spread and middle of the pair
  const touches = new Map();
  let pinch = null;
  const spread = () => {
    const [a, b] = [...touches.values()];
    return { d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const lift = (e) => {
    touches.delete(e.pointerId);
    if (!pinch) return false;
    if (!touches.size) pinch = null; // the finger left behind neither turns nor taps
    return true;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' && !drag?.shelf) {
      if (e.isPrimary) { touches.clear(); pinch = null; } // nothing can be left over from an earlier touch
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pinch || (touches.size === 2 && mode === 'street')) {
        pinch = spread();
        drag = null;
        canvas.setPointerCapture(e.pointerId);
        pickup.hover(null);
        return;
      }
    }
    if (drag?.shelf && e.pointerId !== drag.pointer) return; // a second finger does not steal the file
    const p = pickAt(e); // also aims `ray`
    const shelf = e.button === 0 && !p?.pon && !p?.slot && pickup.down(ray, { touch: e.pointerType === 'touch' });
    drag = { x: e.clientX, y: e.clientY, yaw: view.want, moved: false, shelf, pointer: e.pointerId };
    canvas.setPointerCapture(e.pointerId);
    if (shelf) canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointermove', (e) => {
    const finger = touches.get(e.pointerId);
    if (finger) { finger.x = e.clientX; finger.y = e.clientY; }
    if (pinch) {
      if (!finger || touches.size < 2 || mode !== 'street') return;
      const now = spread();
      // the middle of the two fingers drags the picture; their spread zooms about it
      zoomBy(1, (pinch.x - now.x) / innerWidth, (pinch.y - now.y) / innerHeight, true);
      zoomBy(now.d / pinch.d, now.x / innerWidth - 0.5, now.y / innerHeight - 0.5);
      pinch = now;
      return;
    }
    if (drag?.shelf) { // a file in the tray takes priority over looking around
      if (e.pointerId !== drag.pointer) return;
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > (e.pointerType === 'touch' ? 9 : 4)) drag.moved = true;
      if (drag.moved) { pickAt(e); pickup.drag(ray); }
      return;
    }
    if (drag) {
      if (Math.abs(e.clientX - drag.x) > 6) drag.moved = true;
      if (drag.moved && mode === 'street') view.want = drag.yaw + ((e.clientX - drag.x) / innerWidth) * -2.2 * zoom.to.q; // finer when zoomed in
    }
    const p = pickAt(e);
    const id = !drag && !p?.pon && !p?.slot ? pickup.hit(ray) : (pickup.hover(null), null);
    canvas.style.cursor = drag?.moved ? 'grabbing' : p ? 'pointer' : 'grab'; // the files are taken hold of, not clicked
  });
  const letGo = (e) => { if (lift(e)) return; if (drag && e.pointerId === drag.pointer) { pickup.cancel(); drag = null; canvas.style.cursor = 'grab'; } };
  canvas.addEventListener('pointercancel', letGo);
  canvas.addEventListener('lostpointercapture', letGo); // after a normal release there is nothing left to drop
  canvas.addEventListener('pointerleave', () => pickup.hover(null));
  canvas.addEventListener('pointerup', (e) => {
    if (lift(e)) return;
    if (drag?.shelf) {
      if (e.pointerId !== drag.pointer) return;
      drag = null;
      canvas.style.cursor = 'grab';
      const id = pickup.up();
      if (id) onShelf?.(id);
      return;
    }
    const tap = drag && !drag.moved;
    drag = null;
    if (!tap) return;
    const p = pickAt(e);
    if (p?.pon) return onPon?.();
    if (p?.slot) return onSlot?.();
    const id = pickup.hit(ray);
    if (id) onShelf?.(id);
  });
  /** Zooms by `factor`, keeping whatever is at (sx, sy) where it is (both measured from the centre, as parts of the window).
      With `slide`, (sx, sy) is instead how far to move the frame, in parts of the window as seen. */
  function zoomBy(factor, sx = 0, sy = 0, slide = false) {
    const to = zoom.to;
    const q = T.MathUtils.clamp(to.q / factor, 1 / MAX_ZOOM, 1);
    const room = (1 - q) / 2; // the frame never leaves what the unzoomed view shows
    const by = slide ? to.q : to.q - q;
    to.x = T.MathUtils.clamp(to.x + sx * by, -room, room);
    to.y = T.MathUtils.clamp(to.y + sy * by, -room, room);
    to.q = q;
  }
  const unzoom = () => Object.assign(zoom.to, { q: 1, x: 0, y: 0 });
  addEventListener('wheel', (e) => {
    // only over the lane and the machine's screen: the pick-up tray, menus and a scrolling docked panel keep the wheel
    const onScreen = e.target instanceof Node && panel.contains(e.target) && panel.scrollHeight <= panel.clientHeight + 1;
    if (mode !== 'street' || (e.target !== canvas && !onScreen)) return;
    e.preventDefault(); // also stops a trackpad pinch from zooming the whole page
    const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1);
    zoomBy(Math.exp(-T.MathUtils.clamp(px, -240, 240) * (e.ctrlKey ? 0.01 : 0.0018)), e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5);
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (mode !== 'street' || e.target.closest?.('input, select, textarea, dialog')) return;
    if (e.key === 'ArrowLeft') view.want -= 0.25 * zoom.to.q;
    if (e.key === 'ArrowRight') view.want += 0.25 * zoom.to.q;
    if (e.ctrlKey || e.metaKey) return; // the browser's own page zoom
    if (e.key === '+' || e.key === '=') zoomBy(1.25);
    if (e.key === '-') zoomBy(0.8);
    if (e.key === '0') unzoom();
  });

  /* ---------- tweens ---------- */
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tweens = new Set();
  const tween = (ms, fn) => new Promise((done) => tweens.add({ t0: performance.now(), ms: reduce ? 1 : ms, fn, done }));

  /* ---------- the coin, and what comes out ---------- */
  const fly = createCoin({ T, scene, F, tex, fit, tween });
  const pickup = createPickup({ T, scene, F, tex, fit, tween });
  const reaction = createReaction({ T, scene, F, WINDOW, slotGlow, screen, onUpdate, nudge: (v) => { shake = v; } });
  /** Pays with the file. `from` is where it left the screen: { x, y, size } in pixels. */
  async function insert(ext, from) {
    let start, size;
    if (from) {
      // the same spot in the room, a little in front of the machine
      camera.updateMatrixWorld();
      const ray = new T.Vector3((from.x / innerWidth) * 2 - 1, 1 - (from.y / innerHeight) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
      const reach = (0.7 - camera.position.z) / ray.z;
      if (reach > 0) {
        start = camera.position.clone().addScaledVector(ray, reach);
        const perPixel = (2 * reach * Math.tan(T.MathUtils.degToRad(camera.fov / 2))) / innerHeight;
        size = Math.max(1, Math.min(3, (from.size * perPixel) / 0.062));
      }
    }
    let taken = null;
    await fly(ext, { start, size, onFrame: (k) => reaction.near(k), onDrop: () => { taken = reaction.accept(ext); } });
    await taken;
  }

  function clearTray() {
    pickup.clearPending(); // a fallen thing whose file was never kept
    trayLight.intensity = 0;
  }
  /** Drops the result into the tray, onto the heap of kept files. `picture` is an optional ImageBitmap. */
  async function dispense(kind, ext, picture, { onRelease, onHit, onSettle } = {}) {
    clearTray();
    trayLight.intensity = 1.1;
    onRelease?.();
    let hits = 0;
    await pickup.incoming(kind, ext, picture, {
      onHit: (power) => {
        if (!hits++) shake = reduce ? 0 : 1;
        onHit?.(power);
      },
    });
    trayLight.intensity = 0;
    onSettle?.();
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

    const step = last ? Math.min(4, (now - last) / 16.7) : 1;
    last = now;
    const ease = Math.min(1, 0.09 * step);
    const shot = covered() ? { cy: 1.1 } : SHOTS[mode] || SHOTS.screen;
    shot.half ??= view.half;
    view.yaw += (view.want - view.yaw) * Math.min(1, 0.12 * step);
    if (mode !== 'street') unzoom(); // using the screen always starts from the normal view
    const zk = reduce ? 1 : Math.min(1, 0.16 * step);
    for (const key of ['q', 'x', 'y']) zoom[key] += (zoom.to[key] - zoom[key]) * zk;
    view.k += ((mode === 'street' ? 0 : 1) - view.k) * ease;
    view.cy += (shot.cy - view.cy) * ease;
    view.half += (shot.half - view.half) * ease;
    placeCamera();
    pinScreen();
    slotGlow.emissiveIntensity = selected && !busy ? 1.3 + Math.sin(now / 220) : 0;
    if (tweens.size) renderer.shadowMap.needsUpdate = true;
    if (!reduce) for (const a of animated) a.update?.(now / 1000);
    show.update(reduce ? 0 : now / 1000, reduce ? 1 : step / 60);
    pickup.update();
    for (const u of updaters) u(reduce ? 0 : now / 1000, busy, step / 60);
    seasons.update(reduce ? 0 : now / 1000, step / 60, busy);
    behind?.update(seasons.get(), step / 60);
    rain.update(now / 1000, step / 60, busy);
    festival.update(now / 1000, step / 60, busy);
    announce.update(now / 1000, step / 60);
    deco.update(reduce ? 0 : now / 1000, busy, view.k);
    air.update(reduce ? 0 : now / 1000, renderer.domElement.height * camera.projectionMatrix.elements[5] * 0.5);
    if (post) post.render(now / 1000); else renderer.render(scene, camera);
    // a slower graphics chip gets the lighter look
    if (!busy && quality === 'high' && frames < 240 && now > 4000 && !document.hidden) {
      frames++;
      if (step > 1.9) slow++;
      if (frames === 240 && slow > 150) { quality = 'low'; post?.setQuality?.('low'); renderer.setPixelRatio(1); resize(); }
    }
  }
  // Compile the shaders in the background before the first frame, which would otherwise freeze the page doing it.
  // The scene is drawn into an off-screen target by the post pass, so compile for one of those.
  await breathe();
  const offscreen = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType });
  try {
    if (post) renderer.setRenderTarget(offscreen);
    const ready = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null);
    await Promise.race([ready, new Promise((r) => setTimeout(r, 20000))]);
  } catch (e) { console.warn('shader warm-up skipped', e); }
  offscreen.dispose();
  requestAnimationFrame(frame);

  /** The thing that just fell takes on the kept file it stands for. */
  const shelve = (record) => pickup.add(record);

  return {
    shelve,
    shelf: pickup,
    scene,
    screen,
    deco,
    insert,
    load: show.load,
    drop: show.drop,
    dispense,
    clearTray,
    panel,
    seasons,
    time,
    rain,
    festival,
    announce,
    select(id) { show.use(id); selected = id; mode = id ? 'screen' : 'street'; if (id) view.want = view.home = Math.round(view.yaw / TURN) * TURN; }, // the short way round
    setBusy(v) { busy = v; show.cook(v); post?.setQuality?.(v ? 'low' : quality); renderer.shadowMap.needsUpdate = true; },
    lookAt(shot) { mode = selected ? shot : 'street'; },
  };
}
