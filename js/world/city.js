// Everything that is not the lane itself: golden-hour sky, the layered city below and around the lane,
// trees, utility poles and wires, the railway and road underneath, birds, petals and dust.
import { T, LAYOUT, JP, random, tex, fit, mat, glow, mesh, box, plane, cyl, ball, group } from './kit.js';

const GROUND = -5;
const HAZE = '#d9a896';
/** The colour of the haze on the horizon (away from the sun), for the scene fog. */
export function fogColor() { return new T.Color(HAZE); }

/* ================= sky ================= */

function makeSky() {
  const material = new T.ShaderMaterial({
    side: T.BackSide, fog: false, depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uSun: { value: LAYOUT.sun.clone() },
      uHaze: { value: fogColor() },
      uHazeSun: { value: new T.Color('#ffbe72') },
      uLow: { value: new T.Color('#e3a9a6') },
      uMid: { value: new T.Color('#97a0c8') },
      uTop: { value: new T.Color('#4668a8') },
      uCloudLit: { value: new T.Color('#ffd2a0') },
      uCloudShade: { value: new T.Color('#8b7398') },
      uDeep: { value: new T.Color('#6d5258') },
      uCityLit: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() {
        vDir = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime, uCityLit;
      uniform vec3 uSun, uHaze, uHazeSun, uLow, uMid, uTop, uCloudLit, uCloudShade, uDeep;
      varying vec3 vDir;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
      }
      float fbm(vec2 p) {
        float a = 0.5, s = 0.0;
        for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        float mu = max(dot(d, uSun), 0.0);
        vec2 flat2 = normalize(d.xz + 1e-5), sun2 = normalize(uSun.xz);
        float toward = pow(max(dot(flat2, sun2), 0.0), 2.0);

        vec3 horizon = mix(uHaze, uHazeSun * 1.35, toward);
        vec3 col = mix(horizon, mix(uLow, uHazeSun, toward * 0.6), smoothstep(0.0, 0.11, h));
        col = mix(col, uMid, smoothstep(0.08, 0.34, h));
        col = mix(col, uTop, smoothstep(0.3, 0.9, h));

        // glow around the sun
        col += uHazeSun * (pow(mu, 6.0) * 0.45 + pow(mu, 40.0) * 0.9);
        col += vec3(1.0, 0.62, 0.3) * pow(mu, 350.0) * 3.0;

        // two layers of soft cloud, lit on the side facing the sun
        float cloudA = 0.0;
        if (h > 0.0) {
          vec2 p = d.xz / (h + 0.16);
          vec2 q = p * vec2(0.85, 1.25) + vec2(uTime * 0.006, uTime * 0.002);
          float warp = fbm(q * 1.7 + 11.0);
          float n = fbm(q + warp * 0.9);
          float a = smoothstep(0.47, 0.78, n);
          float n2 = fbm(q + warp * 0.9 + sun2 * 0.16);
          float lit = clamp((n - n2) * 4.5 + 0.45, 0.0, 1.0);
          vec3 cc = mix(uCloudShade, uCloudLit * (1.05 + toward * 0.8), lit);
          cc += uHazeSun * pow(mu, 8.0) * (1.0 - a) * 2.2;       // silver lining
          a *= smoothstep(0.015, 0.16, h);
          col = mix(col, cc, a * 0.88);
          // thin high streaks
          float s = fbm(p * vec2(0.5, 3.2) + 37.0 + uTime * 0.003);
          float a2 = smoothstep(0.55, 0.85, s) * smoothstep(0.06, 0.3, h) * 0.45;
          col = mix(col, uCloudLit * (0.9 + toward * 0.5), a2 * (1.0 - a));
          cloudA = a;
        }

        // far off, two ranks of rooftops standing in the haze, with a few windows after dark
        float town = 0.0;
        float az = atan(d.z, d.x);
        for (int i = 0; i < 2; i++) {
          float fi = float(i);
          float cell = az * (38.0 - fi * 14.0) + fi * 7.3;
          float r = hash(vec2(floor(cell), 3.0 + fi));
          float top = 0.052 - fi * 0.026 + r * r * (0.05 - fi * 0.022) + step(0.9, r) * 0.022;
          float m = (1.0 - smoothstep(top - 0.0015, top + 0.0015, h)) * step(-0.03, h);
          vec3 tone = mix(horizon, mix(uCloudShade, uTop, 0.3), 0.24 + fi * 0.26);
          vec2 win = vec2(fract(cell) * 6.0, h * 300.0);
          float on = step(0.86, hash(floor(win) + floor(cell) * 13.0)) * step(0.25, fract(win.x)) * step(fract(win.x), 0.75) * step(0.3, fract(win.y));
          tone += vec3(0.9, 0.6, 0.28) * on * uCityLit * (0.25 + fi * 0.2);
          col = mix(col, tone, m);
          town = max(town, m);
        }

        // the sun itself (far above 1 so it blooms)
        float disc = smoothstep(0.99945, 0.99968, mu);
        col += vec3(22.0, 12.5, 5.0) * disc * (1.0 - cloudA * 0.8) * (1.0 - town);

        // below the horizon: haze, then warm shade (this matters for the environment map)
        vec3 below = mix(horizon, uDeep, smoothstep(0.04, 0.4, -h));
        col = mix(col, below, smoothstep(0.0, 0.035, -h));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(120, 48, 32), material);
  sky.userData.dynamic = true;
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  sky.name = 'sky';
  return sky;
}

/* ================= geometry helpers ================= */

/** A sagging wire, lighter than the kit's: there are a great many of them here. */
function cable(parent, a, b, sag, radius, material) {
  const va = new T.Vector3(...a), vb = new T.Vector3(...b);
  const mid = va.clone().add(vb).multiplyScalar(0.5); mid.y -= sag * 2;
  const seg = Math.max(5, Math.min(14, Math.round(va.distanceTo(vb))));
  const m = mesh(parent, new T.TubeGeometry(new T.QuadraticBezierCurve3(va, mid, vb), seg, radius, 3), material);
  m.castShadow = false;
  return m;
}

/**
 * Merges the meshes under `from` into one mesh per material, added to `into`.
 * The city is far wider than the lane, so the kit's 8 m bins would cost hundreds of draw calls.
 * The results are flagged dynamic so that the later bake() leaves them as they are.
 */
function weld(from, into) {
  from.updateMatrixWorld(true);
  const bins = new Map();
  from.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const key = `${o.material.uuid}|${o.castShadow}|${o.receiveShadow}`;
    let list = bins.get(key);
    if (!list) bins.set(key, (list = []));
    list.push(o);
  });
  const v = new T.Vector3(), nm = new T.Matrix3();
  for (const list of bins.values()) {
    let verts = 0, count = 0;
    for (const o of list) {
      verts += o.geometry.attributes.position.count;
      count += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count;
    }
    const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), uv = new Float32Array(verts * 2);
    const index = new Uint32Array(count);
    let p = 0, i = 0;
    for (const o of list) {
      const a = o.geometry.attributes, gi = o.geometry.index;
      nm.getNormalMatrix(o.matrixWorld);
      for (let k = 0; k < a.position.count; k++) {
        v.fromBufferAttribute(a.position, k).applyMatrix4(o.matrixWorld).toArray(pos, (p + k) * 3);
        if (a.normal) v.fromBufferAttribute(a.normal, k).applyMatrix3(nm).normalize().toArray(nor, (p + k) * 3);
        if (a.uv) { uv[(p + k) * 2] = a.uv.getX(k); uv[(p + k) * 2 + 1] = a.uv.getY(k); }
      }
      if (gi) for (let k = 0; k < gi.count; k++) index[i++] = p + gi.getX(k);
      else for (let k = 0; k < a.position.count; k++) index[i++] = p + k;
      p += a.position.count;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    g.setIndex(new T.BufferAttribute(index, 1));
    const merged = new T.Mesh(g, list[0].material);
    merged.castShadow = list[0].castShadow;
    merged.receiveShadow = list[0].receiveShadow;
    merged.userData.dynamic = true;
    into.add(merged);
  }
}

/** A small self-contained moving thing (train, car), welded into as few meshes as possible. */
function solid(source) {
  const g = new T.Group();
  source.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  weld(source, g);
  return g;
}

/* ================= textures ================= */

function speckle(g, rnd, w, h, n, alpha, size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rnd() > 0.5 ? `rgba(255,245,230,${rnd() * alpha})` : `rgba(30,20,20,${rnd() * alpha})`;
    g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * size, 1 + rnd() * size);
  }
}

// One facade tile is 12 x 12 m: four bays of 3 m, four floors of 3 m.
const TILE = 12;
const STYLES = [
  { wall: '#d8c3a4', trim: '#efe2cb', kind: 'balcony', grout: true },
  { wall: '#a9a6a2', trim: '#d2cec6', kind: 'ribbon' },
  { wall: '#9c5c48', trim: '#d9c2a8', kind: 'window', grout: true },
  { wall: '#e6ddd0', trim: '#8a8580', kind: 'small' },
  { wall: '#46525e', trim: '#8d99a4', kind: 'glass' },
  { wall: '#8ea39a', trim: '#e4e0d2', kind: 'window' },
  { wall: '#c1904e', trim: '#efdcae', kind: 'ribbon', grout: true },
  { wall: '#c9a19a', trim: '#f2e3da', kind: 'balcony' },
];

function makeFacade(i) {
  const s = STYLES[i];
  const rnd = random(400 + i);
  const S = 512, C = 128;
  const lights = [], panes = [];
  const curtains = ['#d9c7a6', '#a8bccb', '#c58f7e', '#8fa482', '#e8e2d4'];
  const map = tex(S, S, (g) => {
    g.fillStyle = s.wall; g.fillRect(0, 0, S, S);
    if (s.grout) {
      for (let y = 0; y < S; y += 8) {
        g.fillStyle = 'rgba(60,40,30,.18)'; g.fillRect(0, y, S, 1);
        for (let x = (y / 8) % 2 ? 8 : 0; x < S; x += 16) g.fillRect(x, y, 1, 8);
      }
    }
    speckle(g, rnd, S, S, 2600, 0.14);
    for (let f = 0; f < 4; f++) {
      const y = f * C;
      g.fillStyle = s.trim; g.fillRect(0, y + C - 9, S, 9);
      g.fillStyle = 'rgba(30,15,20,.35)'; g.fillRect(0, y + C - 1, S, 3);
      for (let b = 0; b < 4; b++) {
        const x = b * C;
        let wx = x + 24, wy = y + 28, ww = 80, wh = 66;
        if (s.kind === 'ribbon') { wx = x + 3; ww = 122; wy = y + 34; wh = 62; }
        if (s.kind === 'small') { wx = x + 40; ww = 48; wy = y + 34; wh = 54; }
        if (s.kind === 'glass') { wx = x + 3; ww = 122; wy = y + 5; wh = 108; }
        if (s.kind === 'balcony') { wx = x + 16; ww = 96; wy = y + 18; wh = 92; }
        g.fillStyle = s.trim; g.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
        const sky = g.createLinearGradient(wx, wy, wx + ww * 0.4, wy + wh);
        sky.addColorStop(0, '#8fa0bd'); sky.addColorStop(0.45, '#4f5670'); sky.addColorStop(1, '#2b2c3c');
        g.fillStyle = sky; g.fillRect(wx, wy, ww, wh);
        const lit = rnd() < (s.kind === 'glass' ? 0.22 : 0.34);
        const curtain = curtains[Math.floor(rnd() * curtains.length)];
        const cw = rnd() * ww * 0.55, blind = rnd() < 0.3 ? rnd() * wh * 0.6 : 0;
        if (rnd() < 0.7) { g.fillStyle = curtain; g.globalAlpha = 0.7; g.fillRect(wx, wy, cw, wh); g.globalAlpha = 1; }
        if (blind) { g.fillStyle = '#cfc6b4'; for (let k = 0; k < blind; k += 6) g.fillRect(wx, wy + k, ww, 4); }
        g.fillStyle = 'rgba(255,200,160,.18)';
        g.beginPath(); g.moveTo(wx + ww * 0.55, wy); g.lineTo(wx + ww * 0.8, wy); g.lineTo(wx + ww * 0.35, wy + wh); g.lineTo(wx + ww * 0.1, wy + wh); g.fill();
        g.fillStyle = s.kind === 'glass' ? '#8d99a4' : '#d5d2cc';
        g.fillRect(wx + ww / 2 - 2, wy, 4, wh);
        if (s.kind !== 'small') g.fillRect(wx, wy + 16, ww, 3);
        g.fillStyle = 'rgba(20,10,20,.45)'; g.fillRect(wx, wy, ww, 5); // lintel shadow
        panes.push([wx, wy, ww, wh]);
        if (lit) lights.push({ wx, wy, ww, wh, cw, blind, tone: rnd() });
        if (s.kind === 'balcony') {
          g.fillStyle = 'rgba(40,20,25,.3)'; g.fillRect(x + 6, y + 112, 116, 8);
          if (rnd() < 0.45) { // washing
            for (let k = 0; k < 4; k++) { g.fillStyle = curtains[Math.floor(rnd() * 5)]; g.fillRect(x + 22 + k * 22, y + 56, 15, 22 + rnd() * 18); }
          }
        } else if (s.kind !== 'glass' && rnd() < 0.3) {
          g.fillStyle = '#d8d5cc'; g.fillRect(x + 84, y + 98, 34, 20);
          g.strokeStyle = '#77736c'; g.lineWidth = 2; g.beginPath(); g.arc(x + 95, y + 108, 7, 0, 7); g.stroke();
        }
      }
    }
    for (let k = 0; k < 14; k++) { // rain streaks
      const grad = g.createLinearGradient(0, 0, 0, S);
      grad.addColorStop(0, 'rgba(50,35,30,.0)'); grad.addColorStop(0.5, 'rgba(50,35,30,.12)'); grad.addColorStop(1, 'rgba(50,35,30,0)');
      g.fillStyle = grad; g.fillRect(rnd() * S, rnd() * S * 0.5, 2 + rnd() * 5, 120 + rnd() * 200);
    }
  }, { repeat: [1, 1] });
  // what glows: lit windows, plus a faint copy of the wall so shaded sides stay airy
  const em = tex(S, S, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
    g.globalAlpha = 0.16; g.fillStyle = s.wall; g.fillRect(0, 0, S, S); g.globalAlpha = 1;
    for (const l of lights) {
      const grad = g.createLinearGradient(0, l.wy, 0, l.wy + l.wh);
      const warm = l.tone < 0.75;
      grad.addColorStop(0, warm ? '#ffd58a' : '#dff0ee');
      grad.addColorStop(1, warm ? '#c87a38' : '#86a8ac');
      g.fillStyle = grad; g.fillRect(l.wx, l.wy + l.blind, l.ww, l.wh - l.blind);
      g.fillStyle = 'rgba(90,40,20,.45)'; g.fillRect(l.wx, l.wy, l.cw, l.wh);
      g.fillStyle = 'rgba(40,20,20,.7)'; g.fillRect(l.wx + l.ww / 2 - 2, l.wy, 4, l.wh); g.fillRect(l.wx, l.wy + 16, l.ww, 3);
      g.fillRect(l.wx + l.ww * (0.15 + l.tone * 0.5), l.wy + l.wh * 0.66, 16, l.wh * 0.34);
    }
  }, { repeat: [1, 1] });
  const rough = tex(256, 256, (g) => {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#2a2a2a';
    for (const [x, y, w, h] of panes) g.fillRect(x / 2, y / 2, w / 2, h / 2);
  }, { repeat: [1, 1], data: true });
  return mat(0xffffff, { map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 1.15, roughnessMap: rough, roughness: 1, metalness: 0.12 });
}

const ADS = [
  ['#e9dfc4', '#2f6b46', 'つばめ麦茶', 'ひとくち、夏の風', 'leaf'],
  ['#22406b', '#ffe2a8', 'ほしぞら温泉', '駅からバスで十二分', 'spa'],
  ['#d8503c', '#fff4e2', 'まるふく不動産', 'お部屋さがしは二階へ', 'house'],
  ['#3b2a22', '#f2c98a', 'ことり珈琲', '朝七時から焙煎中', 'cup'],
  ['#f3b43f', '#3a2a18', 'ひなた学習塾', '春期講習 受付中', 'sun'],
  ['#7fc0c8', '#10343c', 'かもめ引越便', '小さな荷物も大歓迎', 'bird'],
  ['#56356b', '#ffd9e4', '夕凪酒造', '辛口「港の灯」', 'bottle'],
  ['#f4f1ea', '#c0395a', 'しろくま氷菓', 'ミルク金時はじめました', 'ice'],
];

function adAtlas() {
  const rnd = random(77);
  return tex(1024, 1024, (g) => {
    ADS.forEach(([bg, fg, name, copy, icon], i) => {
      const x = (i % 2) * 512, y = Math.floor(i / 2) * 256;
      g.save(); g.translate(x, y);
      g.fillStyle = bg; g.fillRect(0, 0, 512, 256);
      g.fillStyle = 'rgba(255,255,255,.14)';
      g.beginPath(); g.arc(420, 120, 150, 0, 7); g.fill();
      g.fillStyle = fg; g.strokeStyle = fg; g.lineWidth = 10;
      g.save(); g.translate(420, 108);
      if (icon === 'leaf') { g.rotate(-0.6); g.beginPath(); g.ellipse(0, 0, 60, 28, 0, 0, 7); g.fill(); g.strokeStyle = bg; g.lineWidth = 4; g.beginPath(); g.moveTo(-55, 0); g.lineTo(55, 0); g.stroke(); }
      if (icon === 'spa') { g.beginPath(); g.ellipse(0, 34, 62, 22, 0, 0, 7); g.stroke(); for (const k of [-30, 0, 30]) { g.beginPath(); g.moveTo(k, 20); g.bezierCurveTo(k - 22, -5, k + 22, -30, k, -60); g.stroke(); } }
      if (icon === 'house') { g.beginPath(); g.moveTo(-62, 0); g.lineTo(0, -55); g.lineTo(62, 0); g.lineTo(46, 0); g.lineTo(46, 52); g.lineTo(-46, 52); g.lineTo(-46, 0); g.fill(); }
      if (icon === 'cup') { g.fillRect(-42, -15, 72, 62); g.beginPath(); g.arc(34, 12, 18, -1.6, 1.6); g.stroke(); for (const k of [-24, 6]) { g.beginPath(); g.moveTo(k, -26); g.quadraticCurveTo(k + 18, -44, k, -62); g.stroke(); } }
      if (icon === 'sun') { g.beginPath(); g.arc(0, 0, 32, 0, 7); g.fill(); for (let k = 0; k < 10; k++) { g.rotate(Math.PI / 5); g.fillRect(-5, 42, 10, 24); } }
      if (icon === 'bird') { g.beginPath(); g.moveTo(-70, -5); g.quadraticCurveTo(-30, -55, 0, 0); g.quadraticCurveTo(30, -55, 70, -5); g.quadraticCurveTo(30, -25, 0, 22); g.quadraticCurveTo(-30, -25, -70, -5); g.fill(); }
      if (icon === 'bottle') { g.fillRect(-26, -20, 52, 82); g.fillRect(-10, -66, 20, 50); g.fillStyle = bg; g.fillRect(-18, 2, 36, 40); }
      if (icon === 'ice') { g.beginPath(); g.arc(0, -8, 50, Math.PI, 0); g.fill(); g.beginPath(); g.moveTo(-58, -2); g.lineTo(58, -2); g.lineTo(34, 48); g.lineTo(-34, 48); g.fill(); }
      g.restore();
      g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle';
      fit(g, name, 28, 92, 320, 66, JP, 900);
      fit(g, copy, 30, 162, 320, 30, JP, 700);
      g.fillRect(30, 196, 180, 5);
      fit(g, '駅前三丁目 すぐそこ', 30, 222, 300, 20, JP, 500);
      g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 8; g.strokeRect(4, 4, 504, 248);
      speckle(g, rnd, 512, 256, 500, 0.1);
      g.restore();
    });
  });
}

const VSIGNS = ['喫茶こもれび', '歯科みどり', '麻雀つき', '整体ほぐし庵', '書道教室', '居酒屋とまり木', 'カラオケ虹', '古書あかね堂', '写真のアオイ', 'そば処やまね', '眼鏡のミナト', '手芸いとまき', '英会話そら', '串焼きけむり', '理容なぎさ', '税理士 榊'];
function signAtlas() {
  const cols = [['#f6efdc', '#a02c26'], ['#1d5c78', '#fff5da'], ['#b8332b', '#ffefd2'], ['#f4c445', '#33240f'], ['#2d5e3c', '#f3ecd4'], ['#f7f4ee', '#1f3b70'], ['#3b2b56', '#ffd8a0'], ['#e8784a', '#fffaf0']];
  return tex(1024, 512, (g) => {
    VSIGNS.forEach((name, i) => {
      const x = (i % 8) * 128, y = Math.floor(i / 8) * 256;
      const [bg, fg] = cols[(i * 3) % cols.length];
      g.fillStyle = bg; g.fillRect(x, y, 128, 256);
      g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(x + 8, y + 8, 112, 240);
      g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
      const chars = [...name.replace(' ', '')];
      const step = Math.min(44, 224 / chars.length);
      chars.forEach((ch, k) => {
        g.font = `900 ${step * 0.92}px ${JP}`;
        g.fillText(ch === 'ー' ? '｜' : ch, x + 64, y + 128 + (k - (chars.length - 1) / 2) * step);
      });
    });
  });
}

/** A plane showing one cell of an atlas. */
function cell(parent, w, h, material, cols, rows, i, x, y, z, turn = 0) {
  const g = new T.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  const cx = i % cols, cy = Math.floor(i / cols) % rows;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, (cx + uv.getX(k)) / cols, 1 - (cy + 1 - uv.getY(k)) / rows);
  const m = mesh(parent, g, material, x, y, z);
  m.rotation.y = turn;
  return m;
}

/** A vertical or flat quad whose UVs are in metres, so textures keep their real scale. */
function surf(parent, w, h, material, x, y, z, turn = 0, tw = TILE, th = TILE, uo = 0, vo = 0) {
  const g = new T.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uo + (uv.getX(k) * w) / tw, vo + (uv.getY(k) * h) / th);
  const m = mesh(parent, g, material, x, y, z);
  m.rotation.y = turn;
  return m;
}
function floorQuad(parent, w, d, material, x, y, z, tw = 6, th = 6) {
  const m = surf(parent, w, d, material, x, y, z, 0, tw, th);
  m.rotation.x = -Math.PI / 2;
  return m;
}

/* ================= materials shared by the builders ================= */

function makeKit() {
  const rnd = random(5);
  const noisy = (base, n, alpha, draw) => tex(256, 256, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, 256, 256);
    speckle(g, rnd, 256, 256, n, alpha, 3);
    draw?.(g);
  }, { repeat: [1, 1] });

  const roofCrete = noisy('#9a938a', 2600, 0.22, (g) => {
    g.strokeStyle = 'rgba(50,40,40,.3)'; g.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
    g.fillStyle = 'rgba(60,45,35,.12)';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(rnd() * 256, rnd() * 256, 10 + rnd() * 30, 8 + rnd() * 18, rnd() * 3, 0, 7); g.fill(); }
  });
  const tile = (base) => noisy(base, 900, 0.18, (g) => {
    for (let y = 0; y < 256; y += 32) {
      g.fillStyle = 'rgba(10,8,15,.45)'; g.fillRect(0, y, 256, 5);
      g.fillStyle = 'rgba(255,220,190,.22)'; g.fillRect(0, y + 5, 256, 4);
      for (let x = 0; x < 256; x += 21) { g.fillStyle = 'rgba(10,8,15,.3)'; g.fillRect(x, y, 4, 32); g.fillStyle = 'rgba(255,225,200,.12)'; g.fillRect(x + 9, y + 6, 5, 26); }
    }
  });
  const fan = tex(128, 96, (g) => {
    g.fillStyle = '#d6d2c8'; g.fillRect(0, 0, 128, 96);
    g.fillStyle = '#2e2c2e'; g.beginPath(); g.arc(52, 48, 36, 0, 7); g.fill();
    g.strokeStyle = '#c9c5bb'; g.lineWidth = 2;
    for (let r = 8; r < 38; r += 7) { g.beginPath(); g.arc(52, 48, r, 0, 7); g.stroke(); }
    for (let a = 0; a < 6.28; a += 0.52) { g.beginPath(); g.moveTo(52, 48); g.lineTo(52 + Math.cos(a) * 36, 48 + Math.sin(a) * 36); g.stroke(); }
    g.fillStyle = '#8d8981'; for (let y = 14; y < 84; y += 8) g.fillRect(100, y, 18, 3);
  });
  const shop = tex(512, 128, (g) => {
    for (let i = 0; i < 4; i++) {
      const x = i * 128;
      g.fillStyle = '#3a2a22'; g.fillRect(x, 0, 128, 128);
      const grad = g.createLinearGradient(0, 20, 0, 128);
      grad.addColorStop(0, '#ffdc9a'); grad.addColorStop(1, '#b8763a');
      g.fillStyle = grad; g.fillRect(x + 6, 34, 116, 94);
      for (let s = 0; s < 3; s++) {
        g.fillStyle = 'rgba(70,35,20,.7)'; g.fillRect(x + 8, 60 + s * 24, 112, 3);
        for (let k = 0; k < 10; k++) { g.fillStyle = ['#c4483a', '#4a7a58', '#e8dcc0', '#3f5f8a', '#d99a3a'][Math.floor(rnd() * 5)]; const hh = 8 + rnd() * 11; g.fillRect(x + 10 + k * 11, 60 + s * 24 - hh, 8, hh); }
      }
      g.fillStyle = ['#a8362c', '#27566e', '#40683e', '#c58a2c'][i];
      g.fillRect(x, 6, 128, 24);
      for (let k = 0; k < 5; k++) { g.fillStyle = '#f4ead2'; g.fillRect(x + 4 + k * 25, 34, 21, 18); g.fillStyle = 'rgba(0,0,0,0)'; }
      g.fillStyle = '#fff3d8'; g.textAlign = 'center'; g.textBaseline = 'middle';
      fit(g, ['青果まつば', '鮮魚うしお', 'パン木の実', '酒と米 たなか'][i], x + 64, 19, 116, 19);
      g.fillStyle = '#3a2a22'; g.fillRect(x + 62, 52, 4, 76);
    }
  });

  return {
    facades: STYLES.map((_, i) => makeFacade(i)),
    roof: mat(0xffffff, { map: roofCrete, roughness: 0.95 }),
    tiles: [mat(0xffffff, { map: tile('#4a5160'), roughness: 0.45, metalness: 0.25 }), mat(0xffffff, { map: tile('#8a4436'), roughness: 0.55 }), mat(0xffffff, { map: tile('#3f5a58'), roughness: 0.5, metalness: 0.2 })],
    fan: mat(0xffffff, { map: fan, roughness: 0.6 }),
    ac: mat('#d3cfc5', { roughness: 0.55 }),
    metal: mat('#8c8f92', { roughness: 0.4, metalness: 0.7 }),
    rust: mat('#7a4a34', { roughness: 0.8, metalness: 0.3 }),
    dark: mat('#34303a', { roughness: 0.7, metalness: 0.2 }),
    concrete: mat('#a69d92', { roughness: 0.9 }),
    white: mat('#e8e2d6', { roughness: 0.6 }),
    cream: mat('#d9caa8', { roughness: 0.6 }),
    tank: mat('#c9cfc9', { roughness: 0.35, metalness: 0.15 }),
    wood: mat('#6a4a36', { roughness: 0.85 }),
    bark: mat('#4c3a30', { roughness: 0.95 }),
    wire: mat('#1d1a20', { roughness: 0.5, metalness: 0.4 }),
    ceramic: mat('#dfe5e0', { roughness: 0.2 }),
    red: mat('#b23b30', { roughness: 0.5 }),
    cloth: ['#e9e3d5', '#7d9cc4', '#d1786a', '#88a874', '#e3bf62'].map((c) => mat(c, { roughness: 0.9, side: T.DoubleSide })),
    ads: (() => { const a = adAtlas(); return { lit: glow(0xffffff, 1.05, { map: a }), paper: mat(0xffffff, { map: a, roughness: 0.6, emissiveMap: a, emissive: 0xffffff, emissiveIntensity: 0.22 }) }; })(),
    signs: glow(0xffffff, 1.15, { map: signAtlas() }),
    shop: glow(0xffffff, 1.2, { map: shop }),
    lamp: glow('#ffd29a', 4),
    lampCool: glow('#e8f6ff', 3),
    redLamp: glow('#ff4030', 4),
  };
}

/* ================= props ================= */

function acUnit(p, K, x, y, z, turn = Math.PI) {
  const g = group(p, x, y, z, turn);
  box(g, 0.8, 0.55, 0.3, K.ac, 0, 0.33, 0);
  plane(g, 0.74, 0.5, K.fan, 0, 0.33, 0.152);
  box(g, 0.1, 0.06, 0.34, K.dark, -0.28, 0.03, 0);
  box(g, 0.1, 0.06, 0.34, K.dark, 0.28, 0.03, 0);
  cyl(g, 0.025, 0.5, K.cream, 0.46, 0.25, -0.08, 6);
}
function waterTank(p, K, x, y, z, round) {
  const g = group(p, x, y, z);
  for (const [a, b] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) box(g, 0.09, 0.9, 0.09, K.dark, a, 0.45, b);
  box(g, 1.4, 0.08, 1.4, K.dark, 0, 0.9, 0);
  if (round) {
    cyl(g, 0.72, 1.25, K.tank, 0, 1.56, 0, 12);
    for (const h of [1.15, 2.05]) cyl(g, 0.74, 0.05, K.metal, 0, h, 0, 12);
    mesh(g, new T.ConeGeometry(0.76, 0.3, 12), K.tank, 0, 2.33, 0);
  } else {
    box(g, 1.5, 1.05, 1.3, K.tank, 0, 1.47, 0);
    for (let k = -1; k <= 1; k++) { box(g, 0.04, 1.08, 1.33, K.metal, k * 0.5, 1.47, 0); }
    box(g, 1.53, 0.04, 1.33, K.metal, 0, 1.47, 0);
    box(g, 0.4, 0.1, 0.4, K.cream, 0.3, 2.04, 0);
  }
  cyl(g, 0.04, 1.3, K.metal, 0.78, 0.65, 0.2, 6);
}
function antenna(p, K, x, y, z, h = 1.6) {
  cyl(p, 0.022, h, K.metal, x, y + h / 2, z, 5);
  for (let k = 0; k < 4; k++) box(p, 0.55 - k * 0.09, 0.018, 0.018, K.metal, x, y + h - 0.05 - k * 0.14, z);
}
function railing(p, K, x, y, z, len, turn = 0, h = 0.75) {
  const g = group(p, x, y, z, turn);
  box(g, len, 0.045, 0.045, K.metal, 0, h, 0);
  box(g, len, 0.025, 0.025, K.metal, 0, h * 0.55, 0);
  const n = Math.max(2, Math.round(len / 1));
  for (let i = 0; i <= n; i++) box(g, 0.03, h, 0.03, K.metal, -len / 2 + (len * i) / n, h / 2, 0);
}
function laundry(p, K, rnd, x, y, z, len) {
  for (const s of [-1, 1]) cyl(p, 0.025, 1.5, K.metal, x + (s * len) / 2, y + 0.75, z, 5);
  cyl(p, 0.015, len, K.metal, x, y + 1.42, z, 5).rotation.z = Math.PI / 2;
  for (let k = -len / 2 + 0.25; k < len / 2 - 0.2; k += 0.38) {
    const h = 0.3 + rnd() * 0.45;
    plane(p, 0.3, h, K.cloth[Math.floor(rnd() * 5)], x + k, y + 1.4 - h / 2, z + (rnd() - 0.5) * 0.04).castShadow = false;
  }
}
function billboard(p, K, i, x, y, z, w, turn, lit) {
  const g = group(p, x, y, z, turn);
  const h = w / 2;
  box(g, w + 0.16, h + 0.16, 0.12, K.dark, 0, h / 2 + 0.55, 0);
  cell(g, w, h, lit ? K.ads.lit : K.ads.paper, 2, 4, i % 8, 0, h / 2 + 0.55, 0.065);
  for (const s of [-0.35, 0.35]) { box(g, 0.1, 0.6, 0.1, K.metal, s * w, 0.3, -0.04); }
  for (let k = -1; k <= 1; k += 2) { box(g, 0.04, 0.04, 0.4, K.metal, k * w * 0.3, h + 0.7, 0.2); box(g, 0.22, 0.07, 0.09, K.lamp, k * w * 0.3, h + 0.7, 0.42); }
}
function vSign(p, K, i, x, y, z, turn) {
  const g = group(p, x, y, z, turn);
  box(g, 0.6, 1.9, 0.14, K.dark, 0, 0, 0);
  cell(g, 0.54, 1.8, K.signs, 8, 2, i % 16, 0, 0, 0.073);
  cell(g, 0.54, 1.8, K.signs, 8, 2, (i + 5) % 16, 0, 0, -0.073, Math.PI);
}

/* ================= buildings ================= */

const VIEW = new T.Vector3(0, 1.5, 1.5);

/**
 * A flat-roofed block. x/z are its centre, w/d its footprint, floors of 3 m up from the ground.
 * detail 2 = close to the viewer (balconies, pipes, roof clutter), 1 = some, 0 = shell only.
 */
function block(p, K, rnd, { x, z, w, d, floors, style, detail = 1, top }) {
  const h = floors * 3;
  const y1 = top ?? GROUND + h;
  const base = y1 - h;
  const fm = K.facades[style % K.facades.length];
  const uo = Math.floor(rnd() * 4) / 4, vo = Math.floor(rnd() * 4) / 4;
  const faces = [
    { n: [0, -1], cx: x, cz: z - d / 2, len: w, turn: Math.PI },
    { n: [0, 1], cx: x, cz: z + d / 2, len: w, turn: 0 },
    { n: [-1, 0], cx: x - w / 2, cz: z, len: d, turn: -Math.PI / 2 },
    { n: [1, 0], cx: x + w / 2, cz: z, len: d, turn: Math.PI / 2 },
  ].filter((f) => (VIEW.x - f.cx) * f.n[0] + (VIEW.z - f.cz) * f.n[1] > 0);
  for (const f of faces) surf(p, f.len, h, fm, f.cx, base + h / 2, f.cz, f.turn, TILE, TILE, uo, vo);
  floorQuad(p, w, d, K.roof, x, y1, z);
  // parapet
  const trim = mat(STYLES[style % STYLES.length].trim, { roughness: 0.75 });
  box(p, w + 0.12, 0.28, 0.14, trim, x, y1 + 0.12, z - d / 2);
  box(p, w + 0.12, 0.28, 0.14, trim, x, y1 + 0.12, z + d / 2);
  box(p, 0.14, 0.28, d, trim, x - w / 2, y1 + 0.12, z);
  box(p, 0.14, 0.28, d, trim, x + w / 2, y1 + 0.12, z);

  const spot = () => [x + (rnd() - 0.5) * (w - 1.8), z + (rnd() - 0.5) * (d - 1.8)];
  if (detail >= 1) {
    // stair head on the roof
    if (w > 4 && rnd() < 0.6) {
      const [sx, sz] = spot();
      box(p, 1.6, 1.7, 1.5, trim, sx, y1 + 0.85, sz);
      box(p, 1.75, 0.1, 1.65, K.dark, sx, y1 + 1.74, sz);
      plane(p, 0.6, 1.2, K.dark, sx, y1 + 0.6, sz - 0.76).rotation.y = Math.PI;
    }
    if (rnd() < 0.7) { const [sx, sz] = spot(); waterTank(p, K, sx, y1, sz, rnd() < 0.5); }
    for (let k = 0, n = 1 + Math.floor(rnd() * 3); k < n; k++) { const [sx, sz] = spot(); acUnit(p, K, sx, y1, sz, Math.PI + (rnd() - 0.5) * 0.3); }
    if (rnd() < 0.6) { const [sx, sz] = spot(); antenna(p, K, sx, y1, sz, 1.2 + rnd() * 1.4); }
  }
  if (detail >= 2) {
    railing(p, K, x, y1 + 0.26, z - d / 2, w, 0, 0.55);
    if (rnd() < 0.55) { const [sx, sz] = spot(); laundry(p, K, rnd, sx, y1, sz, 1.8); }
    for (let k = 0; k < 3; k++) { // vents and ducts
      const [sx, sz] = spot();
      cyl(p, 0.11, 0.35, K.metal, sx, y1 + 0.18, sz, 8);
      cyl(p, 0.18, 0.06, K.metal, sx, y1 + 0.38, sz, 8);
    }
    box(p, w * 0.6, 0.1, 0.1, K.cream, x, y1 + 0.09, z + (rnd() - 0.5) * d * 0.5);
    for (const f of faces) {
      const g = group(p, f.cx, base, f.cz, f.turn); // local +z points out of the wall
      const bays = Math.round(f.len / 3);
      const balc = STYLES[style % STYLES.length].kind === 'balcony';
      for (let fl = 1; fl < floors; fl++) {
        if (base + fl * 3 < -4.6) continue;
        if (balc && f.turn === Math.PI) {
          box(g, f.len - 0.2, 0.12, 0.55, trim, 0, fl * 3 + 0.02, 0.27);
          railing(g, K, 0, fl * 3 + 0.08, 0.52, f.len - 0.25, 0, 0.9);
          for (let b = 1; b < bays; b++) box(g, 0.05, 1.7, 0.5, K.white, -f.len / 2 + b * 3, fl * 3 + 0.9, 0.26);
        } else {
          box(g, f.len, 0.09, 0.14, trim, 0, fl * 3 + 0.04, 0.07);
          for (let b = 0; b < bays; b++) if (rnd() < 0.22) acUnit(g, K, -f.len / 2 + 1.5 + b * 3 + 0.7, fl * 3 + 0.1, 0.2, 0);
        }
      }
      cyl(g, 0.05, h, K.cream, -f.len / 2 + 0.22, h / 2, 0.09, 5);
      cyl(g, 0.035, h, K.dark, f.len / 2 - 0.3, h / 2, 0.08, 6);
      // lit shopfront and awning at street level
      if (f.turn === Math.PI && z > 17) {
        surf(g, f.len - 0.3, 2.6, K.shop, 0, 1.35, 0.05, 0, 12, 2.6);
        const aw = box(g, f.len - 0.2, 0.07, 0.9, rnd() < 0.5 ? K.red : mat('#35655a'), 0, 2.85, 0.45);
        aw.rotation.x = 0.28;
      }
    }
  }
}

function gableGeometry(w, d, rise) {
  // ridge along x; two slopes and two gable ends
  const x = w / 2, z = d / 2;
  const P = [], U = [];
  const tri = (a, b, c, ua, ub, uc) => { P.push(...a, ...b, ...c); U.push(...ua, ...ub, ...uc); };
  const slope = Math.hypot(z, rise) / 3, u = w / 3;
  tri([-x, 0, -z], [-x, rise, 0], [x, rise, 0], [0, 0], [0, slope], [u, slope]);
  tri([-x, 0, -z], [x, rise, 0], [x, 0, -z], [0, 0], [u, slope], [u, 0]);
  tri([x, 0, z], [x, rise, 0], [-x, rise, 0], [0, 0], [0, slope], [u, slope]);
  tri([x, 0, z], [-x, rise, 0], [-x, 0, z], [0, 0], [u, slope], [u, 0]);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
  g.computeVertexNormals();
  return g;
}

/** A small house with a tiled gable roof. `top` is the eaves height. */
function house(p, K, rnd, { x, z, w, d, top, style, tiles = 0, turn = 0 }) {
  const g = group(p, x, 0, z, turn);
  const h = top - GROUND;
  const fm = K.facades[style];
  const uo = Math.floor(rnd() * 4) / 4;
  surf(g, w, h, fm, 0, GROUND + h / 2, -d / 2, Math.PI, TILE, TILE, uo, 0);
  surf(g, d, h, fm, -w / 2, GROUND + h / 2, 0, -Math.PI / 2, TILE, TILE, uo, 0);
  surf(g, d, h, fm, w / 2, GROUND + h / 2, 0, Math.PI / 2, TILE, TILE, uo, 0);
  const rise = d * 0.24;
  mesh(g, gableGeometry(w + 0.5, d + 0.6, rise), K.tiles[tiles % 3], 0, top, 0);
  const gable = new T.BufferGeometry(); // the two triangular ends
  gable.setAttribute('position', new T.Float32BufferAttribute([
    -w / 2, 0, -d / 2, -w / 2, 0, d / 2, -w / 2, rise * 0.92, 0,
    w / 2, 0, d / 2, w / 2, 0, -d / 2, w / 2, rise * 0.92, 0,
  ], 3));
  gable.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1, 0, 0, 1, 0, 0.5, 1], 2));
  gable.computeVertexNormals();
  mesh(g, gable, mat(STYLES[style].wall, { roughness: 0.85 }), 0, top, 0);
  cyl(g, 0.09, w + 0.6, K.dark, 0, top + rise + 0.03, 0, 8).rotation.z = Math.PI / 2;
  box(g, w + 0.5, 0.07, 0.09, K.cream, 0, top - 0.02, -d / 2 - 0.3);
  cyl(g, 0.035, h, K.dark, -w / 2 + 0.15, GROUND + h / 2, -d / 2 - 0.06, 6);
  box(g, w * 0.55, 0.06, 0.6, K.tiles[(tiles + 1) % 3], w * 0.1, top - 1.35, -d / 2 - 0.28).rotation.x = -0.3;
  acUnit(g, K, -w * 0.25, top - 2.7, -d / 2 - 0.2);
  if (rnd() < 0.5) antenna(g, K, w * 0.25, top + rise, 0, 1.1);
}

/* ================= trees ================= */

function makeFoliage() {
  const rnd = random(31);
  const map = tex(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 150; i++) {
      const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 100;
      const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
      const L = 40 + rnd() * 45 + (128 - y) * 0.12;
      g.save(); g.translate(x, y); g.rotate(a + (rnd() - 0.5) * 1.6);
      g.fillStyle = `hsl(${72 + rnd() * 32},${45 + rnd() * 25}%,${L * 0.72}%)`;
      g.beginPath(); g.moveTo(-23, 0); g.quadraticCurveTo(0, -13, 23, 0); g.quadraticCurveTo(0, 13, -23, 0); g.fill();
      g.strokeStyle = 'rgba(255,250,190,.55)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-20, 0); g.lineTo(20, 0); g.stroke();
      g.restore();
    }
  });
  const time = { value: 0 };
  const material = new T.MeshStandardMaterial({
    map, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.75,
    emissive: new T.Color('#6a5a20'), emissiveMap: map, emissiveIntensity: 0.55, // light through the leaves
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        vec3 c = instanceMatrix[3].xyz;
        float ph = uTime * 1.6 + c.x * 2.1 + c.y * 1.7 + c.z * 2.7;
        transformed.x += sin(ph) * 0.07;
        transformed.y += sin(ph * 1.31) * 0.045;
      }`);
  };
  return { material, time, quad: new T.PlaneGeometry(1, 1), bins: new Map() };
}

function limb(p, material, a, b, r0, r1) {
  const va = new T.Vector3(...a), vb = new T.Vector3(...b);
  const dir = vb.clone().sub(va), len = dir.length();
  const m = mesh(p, new T.CylinderGeometry(r1, r0, len, 6, 1, true), material);
  m.position.copy(va).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
  return m;
}

/** A full crown of leaf cards on a branching trunk. (x, y, z) is the middle of the crown. */
function tree(p, K, F, rnd, x, y, z, r, cards = 1100) {
  const fork = [x + (rnd() - 0.5) * 0.3, y - r * 0.85, z + (rnd() - 0.5) * 0.3];
  limb(p, K.bark, [x, GROUND, z], fork, r * 0.14, r * 0.09);
  const clumps = [[x, y, z, r * 0.68]];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.283 + rnd();
    const up = -0.45 + rnd() * 1.1;
    const c = [x + Math.cos(a) * r * 0.68, y + up * r * 0.7, z + Math.sin(a) * r * 0.62, r * (0.34 + rnd() * 0.2)];
    clumps.push(c);
    limb(p, K.bark, fork, [c[0], c[1] - c[3] * 0.3, c[2]], r * 0.055, 0.015);
  }
  const key = Math.floor(x / 14) * 1000 + Math.floor(z / 14);
  let list = F.bins.get(key);
  if (!list) F.bins.set(key, (list = []));
  const total = clumps.reduce((a, c) => a + c[3] * c[3], 0);
  for (const [cx, cy, cz, cr] of clumps) {
    const n = Math.round((cards * cr * cr) / total);
    const hue = 0.2 + rnd() * 0.08;
    for (let k = 0; k < n; k++) {
      const u = rnd() * 2 - 1, a = rnd() * 6.283, s = Math.sqrt(1 - u * u);
      const dir = new T.Vector3(s * Math.cos(a), u, s * Math.sin(a));
      const rr = cr * (0.55 + Math.pow(rnd(), 0.5) * 0.55);
      const pos = new T.Vector3(cx, cy, cz).addScaledVector(dir, rr);
      const height = (pos.y - (y - r)) / (2 * r);
      const colour = new T.Color().setHSL(hue + (rnd() - 0.5) * 0.05 - height * 0.025, 0.42 + rnd() * 0.25, 0.3 + height * 0.36 + rnd() * 0.14, T.SRGBColorSpace);
      list.push({ pos, dir, size: 0.28 + rnd() * 0.2 + r * 0.035, spin: rnd() * 6.283, jx: rnd() - 0.5, jy: rnd() - 0.5, colour });
    }
  }
}

function plantFoliage(root, F) {
  const dummy = new T.Object3D(), z = new T.Vector3(0, 0, 1), n = new T.Vector3();
  for (const list of F.bins.values()) {
    const im = new T.InstancedMesh(F.quad, F.material, list.length);
    list.forEach((c, i) => {
      dummy.position.copy(c.pos);
      n.set(c.dir.x + c.jx * 0.9, c.dir.y + 0.35 + c.jy * 0.9, c.dir.z).normalize();
      dummy.quaternion.setFromUnitVectors(z, n);
      dummy.rotateZ(c.spin);
      dummy.scale.setScalar(c.size);
      dummy.updateMatrix();
      im.setMatrixAt(i, dummy.matrix);
      im.setColorAt(i, c.colour);
    });
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    im.userData.dynamic = true;
    im.castShadow = false;
    im.receiveShadow = false;
    root.add(im);
  }
}

/* ================= poles and wires ================= */

/** A concrete utility pole with crossarms, insulators, a transformer and a street lamp. Returns wire points. */
function pole(p, K, x, z, top, transformer = true) {
  const h = top - GROUND;
  mesh(p, new T.CylinderGeometry(0.1, 0.17, h, 12), K.concrete, x, GROUND + h / 2, z);
  const points = [];
  for (const [dy, len] of [[0.12, 1.5], [0.62, 1.2], [1.5, 0.8]]) {
    const y = top - dy;
    box(p, 0.08, 0.08, len, K.rust, x, y, z);
    limb(p, K.rust, [x, y - 0.35, z], [x, y, z + len * 0.35], 0.015, 0.015);
    limb(p, K.rust, [x, y - 0.35, z], [x, y, z - len * 0.35], 0.015, 0.015);
    for (const k of [-0.46, -0.22, 0.22, 0.46]) {
      cyl(p, 0.038, 0.1, K.ceramic, x, y + 0.09, z + k * len, 6);
      points.push([x, y + 0.14, z + k * len]);
    }
  }
  if (transformer) {
    for (const s of [-0.3, 0.3]) {
      cyl(p, 0.21, 0.55, K.tank, x + s, top - 2.25, z, 10);
      cyl(p, 0.23, 0.05, K.metal, x + s, top - 1.97, z, 10);
      for (const k of [-0.08, 0.08]) cyl(p, 0.025, 0.14, K.ceramic, x + s + k, top - 1.9, z, 6);
      cable(p, [x + s, top - 1.83, z], [x + s * 0.3, top - 0.55, z + 0.25], -0.05, 0.008, K.wire);
    }
    box(p, 0.95, 0.07, 0.4, K.rust, x, top - 2.56, z);
  }
  for (let y = top - 3.2; y > top - 6.5; y -= 0.34) box(p, 0.42, 0.025, 0.025, K.metal, x, y, z);
  box(p, 0.3, 0.5, 0.14, K.cream, x, top - 3.6, z - 0.17);
  box(p, 0.05, 0.05, 0.7, K.metal, x, top - 2.9, z - 0.35);
  box(p, 0.22, 0.09, 0.3, K.dark, x, top - 2.9, z - 0.72);
  box(p, 0.16, 0.03, 0.22, K.lamp, x, top - 2.96, z - 0.72);
  return points;
}

function wireRun(p, K, a, b, rnd, sag, radius = 0.008) {
  for (let i = 0; i < a.length; i++) cable(p, a[i], b[i], sag * (0.7 + rnd() * 0.6), radius, K.wire);
}

/* ================= railway and road below ================= */

function railway(root, p, K, rnd) {
  const gravel = tex(256, 256, (g) => {
    g.fillStyle = '#6f625a'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `hsl(${18 + rnd() * 22},${8 + rnd() * 16}%,${22 + rnd() * 46}%)`;
      g.beginPath(); g.ellipse(rnd() * 256, rnd() * 256, 1.5 + rnd() * 4, 1 + rnd() * 3, rnd() * 3, 0, 7); g.fill();
    }
  }, { repeat: [1, 1] });
  floorQuad(p, 190, 5.6, mat(0xffffff, { map: gravel, roughness: 1 }), 0, GROUND + 0.04, 10.3, 3, 3);

  const tracks = [8.95, 11.65];
  const sleepers = new T.InstancedMesh(new T.BoxGeometry(0.2, 0.08, 1.9), mat('#4e3d34', { roughness: 0.9 }), 2 * 200);
  const d = new T.Object3D();
  let n = 0;
  for (const z of tracks) {
    for (let i = 0; i < 200; i++) {
      d.position.set(-60 + i * 0.6, GROUND + 0.09, z); d.updateMatrix();
      sleepers.setMatrixAt(n++, d.matrix);
    }
    for (const s of [-0.53, 0.53]) {
      box(p, 190, 0.11, 0.07, mat('#7d6458', { roughness: 0.3, metalness: 0.85 }), 0, GROUND + 0.18, z + s);
      box(p, 190, 0.015, 0.075, mat('#e3d3c0', { roughness: 0.18, metalness: 0.95 }), 0, GROUND + 0.242, z + s);
    }
  }
  sleepers.instanceMatrix.needsUpdate = true;
  sleepers.computeBoundingSphere();
  sleepers.userData.dynamic = true;
  root.add(sleepers);

  // catenary portals
  let prev = null;
  for (let x = -63; x <= 63; x += 14) {
    for (const z of [7.6, 13]) {
      box(p, 0.14, 6.4, 0.14, K.metal, x, GROUND + 3.2, z);
      box(p, 0.4, 0.3, 0.4, K.concrete, x, GROUND + 0.15, z);
    }
    for (const y of [6.4, 5.9]) box(p, 0.08, 0.08, 5.5, K.metal, x, GROUND + y, 10.3);
    for (let z = 7.8; z < 12.7; z += 0.9) limb(p, K.metal, [x, GROUND + 5.9, z], [x, GROUND + 6.4, z + 0.45], 0.02, 0.02);
    for (const z of tracks) { cyl(p, 0.04, 0.16, K.ceramic, x, GROUND + 5.76, z, 8); cyl(p, 0.015, 0.9, K.metal, x, GROUND + 5.4, z, 5); }
    const pts = tracks.map((z) => [x, GROUND + 4.95, z]);
    const up = tracks.map((z) => [x, GROUND + 5.68, z]);
    if (prev) {
      wireRun(p, K, prev.up, up, rnd, 0.3, 0.008);
      for (let i = 0; i < 2; i++) cable(p, prev.pts[i], pts[i], 0.01, 0.009, K.wire);
    }
    prev = { pts, up };
  }
  // signals, relay cabinets and fences
  for (const [x, z] of [[-17, 7.55], [23, 13.05], [46, 7.55]]) {
    cyl(p, 0.07, 3.6, K.metal, x, GROUND + 1.8, z, 8);
    box(p, 0.28, 0.75, 0.22, K.dark, x, GROUND + 3.6, z);
    ball(p, 0.07, glow('#5cffb0', 4), x - 0.14, GROUND + 3.8, z, 8);
    ball(p, 0.07, mat('#3a1c18'), x - 0.14, GROUND + 3.5, z, 8);
    box(p, 0.7, 0.9, 0.45, K.cream, x + 1.3, GROUND + 0.45, z);
  }
  for (const z of [7.25, 13.4]) {
    for (let x = -60; x <= 60; x += 1.8) box(p, 0.06, 1.1, 0.06, K.concrete, x, GROUND + 0.55, z);
    for (const y of [0.55, 0.95]) box(p, 120, 0.05, 0.04, K.concrete, 0, GROUND + y, z);
  }
}

function makeTrain(K) {
  const g = new T.Group();
  const sideTex = tex(1024, 192, (c) => {
    c.fillStyle = '#e3ddd0'; c.fillRect(0, 0, 1024, 192);
    c.fillStyle = '#e07a3c'; c.fillRect(0, 126, 1024, 22);
    c.fillStyle = '#2f6e72'; c.fillRect(0, 150, 1024, 9);
    for (let x = 16; x < 1024; x += 128) {
      if ((x / 128 | 0) % 3 === 1) {
        c.fillStyle = '#b9b4aa'; c.fillRect(x + 20, 30, 80, 156);
        c.fillStyle = '#43475a'; c.fillRect(x + 27, 40, 30, 62); c.fillRect(x + 63, 40, 30, 62);
      } else {
        c.fillStyle = '#7d8088'; c.fillRect(x, 36, 112, 72);
        c.fillStyle = '#ffd9a0'; c.fillRect(x + 6, 42, 100, 60);
        c.fillStyle = 'rgba(80,50,50,.75)';
        for (const k of [22, 58, 88]) { c.beginPath(); c.arc(x + k, 76, 10, 0, 7); c.fill(); c.fillRect(x + k - 13, 86, 26, 16); }
        c.fillStyle = '#7d8088'; c.fillRect(x + 54, 42, 5, 60);
      }
    }
    c.fillStyle = '#4a5060'; c.textBaseline = 'middle'; c.font = `700 20px ${JP}`; c.fillText('汐見台線', 150, 170);
  });
  const side = mat(0xffffff, { map: sideTex, roughness: 0.3, metalness: 0.35, emissiveMap: sideTex, emissive: 0xffffff, emissiveIntensity: 0.3 });
  const shell = mat('#d8d3c8', { roughness: 0.35, metalness: 0.4 });
  for (let car = 0; car < 3; car++) {
    const x = car * 12.4;
    box(g, 12, 2.5, 2.3, shell, x, GROUND + 2.0, 0);
    plane(g, 12, 2.5, side, x, GROUND + 2.0, -1.156).rotation.y = Math.PI;
    plane(g, 12, 2.5, side, x, GROUND + 2.0, 1.156);
    box(g, 11.6, 0.18, 1.9, K.metal, x, GROUND + 3.34, 0);
    for (const k of [-3.5, 0, 3.5]) box(g, 1.9, 0.24, 1.3, K.concrete, x + k, GROUND + 3.52, 0);
    box(g, 11.4, 0.3, 2.0, K.dark, x, GROUND + 0.62, 0);
    for (const k of [-4.4, -3.2, 3.2, 4.4]) for (const s of [-0.55, 0.55]) cyl(g, 0.34, 0.14, K.dark, x + k, GROUND + 0.55, s, 12).rotation.x = Math.PI / 2;
    for (const k of [-1.2, 1.2]) box(g, 1.6, 0.4, 1.8, K.dark, x + k, GROUND + 0.5, 0);
  }
  for (const [x, s] of [[-6.02, -1], [30.82, 1]]) {
    plane(g, 1.9, 1.0, mat('#2c3244', { roughness: 0.15, metalness: 0.6 }), x, GROUND + 2.45, 0).rotation.y = (s * Math.PI) / 2;
    for (const z of [-0.7, 0.7]) plane(g, 0.22, 0.13, s < 0 ? K.lampCool : K.redLamp, x + s * 0.002, GROUND + 1.25, z).rotation.y = (s * Math.PI) / 2;
  }
  return solid(g);
}

function carBody(K, paint, kind) {
  const g = new T.Group();
  const body = mat(paint, { roughness: 0.25, metalness: 0.45 });
  const glass = mat('#2a3146', { roughness: 0.08, metalness: 0.7 });
  // side outlines, extruded across the car with rounded edges
  const shape = (pts, depth, material, bevel) => {
    const o = new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)));
    const geo = new T.ExtrudeGeometry(o, { depth, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
    const m = new T.Mesh(geo, material);
    m.position.z = -depth / 2;
    g.add(m);
  };
  shape([[-1.54, 0.42], [1.54, 0.42], [1.54, 0.7], [1.32, 0.82], [0.62, 0.9], [-1.18, 0.9], [-1.52, 0.82]], 1.31, body, 0.07);
  const back = kind ? -1.46 : -0.98, front = kind ? 0.56 : 0.5;
  shape([[back, 0.9], [front + 0.34, 0.9], [front - 0.14, 1.4], [back + (kind ? 0.1 : 0.34), 1.4]], 1.26, glass, 0.03);
  const left = back + (kind ? 0.1 : 0.34), right = front - 0.14;
  shape([[left, 1.41], [right, 1.41], [right - 0.08, 1.47], [left + 0.08, 1.47]], 1.26, body, 0.04);
  const off = (left + right) / 2;
  box(g, 0.07, 0.52, 1.34, body, off, 1.15, 0);
  for (const x of [-1.05, 1.05]) for (const z of [-0.68, 0.68]) cyl(g, 0.31, 0.2, K.dark, x, 0.32, z, 12).rotation.x = Math.PI / 2;
  for (const z of [-0.5, 0.5]) { box(g, 0.05, 0.12, 0.25, glow('#fff0c8', 3), 1.61, 0.68, z); box(g, 0.05, 0.12, 0.25, K.redLamp, -1.61, 0.68, z); }
  if (paint === '#e0a83a') box(g, 0.34, 0.16, 0.5, glow('#fff2c0', 2), off, 1.57, 0);
  return solid(g);
}

function road(root, p, K, rnd) {
  const asphalt = tex(512, 512, (g) => {
    g.fillStyle = '#4b464a'; g.fillRect(0, 0, 512, 512);
    speckle(g, rnd, 512, 512, 7000, 0.2);
    g.fillStyle = '#d9d2c2';
    g.fillRect(0, 36, 512, 9); g.fillRect(0, 466, 512, 9);
    g.fillStyle = '#d8a94a'; g.fillRect(0, 252, 300, 8);
  }, { repeat: [1, 1] });
  const m = floorQuad(p, 190, 4.6, mat(0xffffff, { map: asphalt, roughness: 0.75 }), 0, GROUND + 0.03, 16, 8, 4.6);
  m.renderOrder = 0;
  for (const x of [-12, 15]) for (let z = 14.1; z < 18.1; z += 0.75) floorQuad(p, 2.6, 0.38, K.white, x, GROUND + 0.05, z);
  for (const z of [13.62, 18.45]) box(p, 190, 0.14, 0.32, K.concrete, 0, GROUND + 0.07, z);
  // street lamps and vending boxes on the far pavement
  for (let x = -55; x <= 55; x += 11) {
    cyl(p, 0.055, 3.8, K.dark, x + 3, GROUND + 1.9, 18.7, 7);
    box(p, 0.05, 0.05, 0.8, K.dark, x + 3, GROUND + 3.75, 18.3);
    box(p, 0.24, 0.1, 0.36, K.lamp, x + 3, GROUND + 3.68, 17.95);
    if (Math.abs(x) < 40) {
      box(p, 0.8, 1.5, 0.55, rnd() < 0.5 ? K.red : K.white, x + 6, GROUND + 0.75, 18.8);
      plane(p, 0.66, 0.8, glow('#dff4ff', 1.5), x + 6, GROUND + 0.98, 18.51).rotation.y = Math.PI;
    }
  }
  const cars = [];
  const paints = ['#e0a83a', '#e6e2da', '#5e8f96', '#b4443a', '#45506e'];
  for (let i = 0; i < 5; i++) {
    const g = carBody(K, paints[i], i % 2);
    const dir = i % 2 ? -1 : 1;
    g.rotation.y = dir > 0 ? 0 : Math.PI;
    g.position.set(-55 + i * 27, GROUND, dir > 0 ? 15 : 17);
    root.add(g);
    // one speed and even spacing per lane, so no car ever drives through another
    cars.push({ g, dir, speed: dir > 0 ? 3.6 : 4.1, x0: -55 + (i >> 1) * (dir > 0 ? 130 / 3 : 65) });
  }
  return cars;
}

/* ================= far skyline ================= */

function skyline(p, K, rnd) {
  const win = tex(256, 256, (g) => {
    g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 256, 256);
    for (let y = 6; y < 256; y += 21) {
      for (let x = 5; x < 256; x += 16) {
        g.fillStyle = rnd() < 0.09 ? '#ffffff' : rnd() < 0.5 ? '#a9a9b4' : '#bcbcc4';
        g.fillRect(x, y, 10, 12);
      }
    }
  }, { repeat: [1, 1] });
  const haze = fogColor();
  const bands = [
    { r0: 56, r1: 66, k: 0.4, base: '#6a4e62', n: 62, h: [5, 13] },
    { r0: 72, r1: 84, k: 0.62, base: '#66506c', n: 62, h: [7, 19] },
    { r0: 90, r1: 105, k: 0.8, base: '#625678', n: 66, h: [9, 24] },
  ];
  for (const b of bands) {
    const mats = [0, 0.07, -0.06].map((d) => glow(`#${new T.Color(b.base).lerp(haze, b.k + d).getHexString()}`, 1, { map: win, fog: false }));
    const roof = glow(`#${new T.Color(b.base).lerp(haze, Math.min(0.95, b.k + 0.12)).getHexString()}`, 1, { fog: false });
    for (let i = 0; i < b.n; i++) {
      const a = ((i + rnd() * 0.8) / b.n) * Math.PI * 2;
      const r = b.r0 + rnd() * (b.r1 - b.r0);
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const w = 3 + rnd() * 6;
      let h = b.h[0] + Math.pow(rnd(), 1.7) * (b.h[1] - b.h[0]);
      if (Math.cos(a) > 0.85) h = Math.min(h, 8 + (r - 56) * 0.05); // and nothing tall in front of the mountain
      const g = group(p, x, GROUND, z, a + Math.PI + (rnd() - 0.5) * 0.5); // local +z faces the middle
      const m = mats[Math.floor(rnd() * 3)];
      surf(g, w, h, m, 0, h / 2, 1.5, 0, 9, 12, rnd(), 0);
      surf(g, 3, h, m, -w / 2, h / 2, 0, -Math.PI / 2, 9, 12, rnd(), 0);
      surf(g, 3, h, m, w / 2, h / 2, 0, Math.PI / 2, 9, 12, rnd(), 0);
      box(g, w, 0.3, 3, roof, 0, h, 0);
      if (rnd() < 0.5) box(g, w * 0.35, 1 + rnd() * 2, 2, roof, (rnd() - 0.5) * w * 0.5, h + 0.8, 0);
      if (rnd() < 0.2) { box(g, 0.16, 3, 0.16, roof, w * 0.3, h + 1.5, 0); box(g, 0.25, 0.25, 0.25, K.redLamp, w * 0.3, h + 3, 0); }
    }
  }
  // a lattice broadcast tower, hazy, off to one side
  const c = glow(`#${new T.Color('#b4564a').lerp(haze, 0.5).getHexString()}`, 1, { fog: false });
  const tx = 44, tz = 62, H = 30;
  const corner = (i, t) => { const s = 3.2 * (1 - t) + 0.35; return [tx + (i === 0 || i === 3 ? -s : s), GROUND + t * H, tz + (i < 2 ? -s : s)]; };
  for (let k = 0; k < 7; k++) {
    for (let i = 0; i < 4; i++) {
      const a = corner(i, k / 7), b = corner(i, (k + 1) / 7);
      limb(p, c, a, b, 0.13, 0.11);
      limb(p, c, a, corner((i + 1) % 4, (k + 1) / 7), 0.05, 0.05);
      limb(p, c, b, corner((i + 1) % 4, (k + 1) / 7), 0.06, 0.06);
    }
  }
  box(p, 2.6, 0.7, 2.6, c, tx, GROUND + H * 0.7, tz);
  cyl(p, 0.12, 6, c, tx, GROUND + H + 3, tz, 6);
  ball(p, 0.3, K.redLamp, tx, GROUND + H + 6, tz, 8);
}

/* ================= birds, petals, dust ================= */

function makeBirds(root) {
  const rnd = random(91);
  const skin = new T.MeshBasicMaterial({ color: '#3a2c3e', side: T.DoubleSide });
  const tri = (pts) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); g.computeVertexNormals(); return g; };
  const wingL = tri([0, 0, 0.08, 0, 0, -0.09, -0.34, 0, -0.05]);
  const wingR = tri([0, 0, -0.09, 0, 0, 0.08, 0.34, 0, -0.05]);
  const body = new T.SphereGeometry(0.06, 8, 6).scale(0.8, 0.8, 2.6);
  const birds = [];
  for (let i = 0; i < 11; i++) {
    const g = new T.Group();
    const make = (geom) => { const m = new T.Mesh(geom, skin); m.userData.dynamic = true; g.add(m); return m; };
    make(body);
    const l = make(wingL), r = make(wingR);
    root.add(g);
    const flock = i < 6 ? 0 : 1;
    birds.push({
      g, l, r,
      cx: flock ? 24 : -9, cz: flock ? 16 : 30, cy: flock ? 4.5 : 8.5,
      R: (flock ? 6 : 10) + rnd() * 3, speed: (flock ? -0.23 : 0.17) * (0.93 + rnd() * 0.14),
      phase: flock * 2 + rnd() * 0.9, dy: rnd() * 1.6, beat: 7 + rnd() * 3, size: 0.85 + rnd() * 0.35,
    });
  }
  return (t) => {
    for (const b of birds) {
      const a = b.phase + t * b.speed;
      b.g.position.set(b.cx + Math.cos(a) * b.R, b.cy + b.dy + Math.sin(t * 0.7 + b.phase * 5) * 0.35, b.cz + Math.sin(a) * b.R);
      b.g.rotation.set(0, Math.atan2(-Math.sin(a) * Math.sign(b.speed), Math.cos(a) * Math.sign(b.speed)), 0);
      b.g.scale.setScalar(b.size);
      const flap = Math.sin(t * b.beat + b.phase * 9) * 0.75 * (0.6 + 0.4 * Math.sin(t * 0.9 + b.phase * 3));
      b.l.rotation.z = -flap;
      b.r.rotation.z = flap;
    }
  };
}

function makeAir(root) {
  const rnd = random(123);
  const shape = new T.Shape();
  shape.moveTo(0, -0.5); shape.bezierCurveTo(0.55, -0.2, 0.45, 0.45, 0.08, 0.5); shape.lineTo(0, 0.36); shape.lineTo(-0.08, 0.5); shape.bezierCurveTo(-0.45, 0.45, -0.55, -0.2, 0, -0.5);
  const P = 90;
  const petals = new T.InstancedMesh(new T.ShapeGeometry(shape, 4),
    new T.MeshStandardMaterial({ color: '#ffc4cc', emissive: '#7a3a44', emissiveIntensity: 0.6, roughness: 0.7, side: T.DoubleSide }), P);
  petals.instanceMatrix.setUsage(T.DynamicDrawUsage);
  petals.frustumCulled = false;
  petals.userData.dynamic = true;
  root.add(petals);
  const seeds = [];
  for (let i = 0; i < P; i++) {
    const near = i < 55;
    seeds.push({
      x: rnd() * 22, y: rnd() * 4, z: near ? (rnd() < 0.7 ? rnd() * 1.6 : 3.2 + rnd() * 0.4) : 3.6 + rnd() * 3,
      fall: 0.09 + rnd() * 0.14, drift: 0.12 + rnd() * 0.25, spin: 0.8 + rnd() * 2, ph: rnd() * 6.28, s: 0.022 + rnd() * 0.016,
    });
  }
  const d = new T.Object3D();
  const wrap = (v, n) => ((v % n) + n) % n;
  return (t) => {
    seeds.forEach((s, i) => {
      d.position.set(
        -11 + wrap(s.x + t * s.drift + Math.sin(t * 0.7 + s.ph) * 0.3, 22),
        -0.4 + wrap(s.y - t * s.fall, 4) * 0.82,
        s.z + Math.sin(t * 0.9 + s.ph * 2) * 0.18,
      );
      d.rotation.set(t * s.spin + s.ph, t * s.spin * 0.6, Math.sin(t + s.ph));
      d.scale.setScalar(s.s);
      d.updateMatrix();
      petals.setMatrixAt(i, d.matrix);
    });
    petals.instanceMatrix.needsUpdate = true;
  };
}

/* ================= the whole city ================= */

export function buildCity(root) {
  const rnd = random(2024);
  const K = makeKit();
  const F = makeFoliage();
  const p = group(root);
  const sky = makeSky();
  root.add(sky);

  /* ground far below, and the embankment holding up the lane */
  const earth = tex(512, 512, (g) => {
    g.fillStyle = '#6b5c58'; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) for (let x = 0; x < 512; x += 64) {
      g.fillStyle = `hsl(${10 + rnd() * 30},${8 + rnd() * 12}%,${28 + rnd() * 22}%)`;
      g.fillRect(x + 6, y + 6, 46 + rnd() * 8, 46 + rnd() * 8);
      if (rnd() < 0.3) { g.fillStyle = '#56673c'; for (let k = 0; k < 14; k++) { g.beginPath(); g.arc(x + 8 + rnd() * 46, y + 8 + rnd() * 46, 3 + rnd() * 6, 0, 7); g.fill(); } }
    }
    speckle(g, rnd, 512, 512, 5000, 0.2);
  }, { repeat: [1, 1] });
  const land = mesh(p, new T.CircleGeometry(112, 48), mat(0xffffff, { map: earth, roughness: 1 }), 0, GROUND, 0);
  land.rotation.x = -Math.PI / 2;
  { const uv = land.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 7, uv.getY(i) * 7); }
  surf(p, 41, 4.8, K.roof, 0, -2.6, 3.52, 0, 4, 4);

  /* --- rooftops just beyond the railing --- */
  // [x, width, roof height] - kept low so the eye travels over them
  const low = [[-18.5, 6, -1.4], [-12, 6, -2.3], [-5.5, 6, -2.0], [0.8, 6, -2.6], [7, 6, -1.7], [13.5, 6, -2.4], [20, 6, -1.1], [27, 6, -1.8], [-26, 6, -2.0], [34, 9, -1.4], [-34, 9, -1.6]];
  low.forEach(([x, w, top], i) => {
    if (i % 2 === 0) block(p, K, rnd, { x, z: 5.5, w, d: 2.7, floors: 2, style: (i * 3 + 1) % 8, detail: Math.abs(x) < 24 ? 2 : 1, top });
    else house(p, K, rnd, { x, z: 5.5, w: w - 0.8, d: 2.7, top: top - 0.3, style: (i * 3 + 2) % 8, tiles: i });
  });
  // small things on the closest roofs
  for (const [x, , top] of low.slice(0, 7).filter((_, i) => i % 2 === 0)) {
    for (let k = 0; k < 4; k++) {
      const px = x - 2 + k * 1.3 + rnd() * 0.4;
      cyl(p, 0.14, 0.24, K.rust, px, top + 0.12, 4.55, 9);
      ball(p, 0.19, mat(['#4f6b34', '#6c8a3c', '#3f5c38'][k % 3], { roughness: 0.9 }), px, top + 0.36, 4.55, 8);
      if (k % 2) ball(p, 0.06, mat('#d8607a'), px + 0.1, top + 0.5, 4.48, 6);
    }
  }

  /* --- full, sunlit trees --- */
  for (const [x, y, z, r, n] of [
    [-8.8, -0.2, 5.6, 1.7, 1500], [-3.0, -1.4, 6.5, 1.35, 900], [4.1, -0.9, 6.3, 1.5, 1100], [10.4, 0.0, 5.3, 1.65, 1500],
    [-15.6, -0.1, 6.4, 1.8, 1200], [16.8, -0.5, 6.4, 1.6, 1000], [23.6, 0.1, 5.0, 1.9, 1100], [-22.5, 0.3, 4.9, 2.0, 1100],
    [-30, -0.6, 6.2, 2.0, 700], [30.5, -0.5, 6.4, 2.1, 700],
    [-24, -1.6, 20.5, 1.8, 500], [-7, -2.2, 19.8, 1.4, 450], [9.5, -1.8, 19.9, 1.7, 500], [26, -1.4, 20.6, 2.0, 500], [41, -1.6, 20, 1.8, 350], [-42, -1.8, 20, 1.8, 350],
  ]) tree(p, K, F, rnd, x, y, z, r, n);
  // a little park further back
  for (let i = 0; i < 16; i++) tree(p, K, F, rnd, -16 + rnd() * 11, -2.4 + rnd(), 30 + rnd() * 8, 1.6 + rnd() * 0.8, 260);

  /* --- railway and road --- */
  railway(root, p, K, rnd);
  const train = makeTrain(K);
  train.position.set(-90, 0, 11.65);
  train.name = 'train';
  root.add(train);
  const parked = makeTrain(K);
  parked.position.set(30, 0, 8.95);
  root.add(parked);
  const cars = road(root, p, K, rnd);

  /* --- first row of buildings across the road --- */
  let x = -48;
  let i = 0;
  while (x < 48) {
    const w = [6, 6, 9][Math.floor(rnd() * 3)];
    const cx = x + w / 2;
    const z = 22.5 + rnd() * 1.5;
    // lower in the middle so the city opens up in layers
    let floors = 2 + Math.floor(rnd() * (Math.abs(cx) < 14 ? 2 : 4));
    const open = Math.abs(cx) < 11; // the view to Fuji (behind.js) stays low
    if (open) floors = 2;
    if (i % 4 === 2 && floors < 4) {
      house(p, K, rnd, { x: cx, z, w: w - 0.6, d: 5, top: GROUND + 5.6, style: (i * 5) % 8, tiles: i });
    } else {
      block(p, K, rnd, { x: cx, z, w, d: 5, floors, style: (i * 5 + 2) % 8, detail: Math.abs(cx) < 30 ? 2 : 1 });
      const top = GROUND + floors * 3;
      if (i % 2 === 0) vSign(p, K, i, cx - w / 2 + 0.7, top - 1.6, z - 2.95, Math.PI / 2);
      if (i % 3 === 1 && !open) billboard(p, K, i, cx, top + 0.25, z - 1.8, Math.min(w - 1, 5), Math.PI, i % 2);
    }
    x += w + 0.35 + rnd() * 0.5;
    i++;
  }
  billboard(p, K, 1, -9, GROUND + 6.3, 20.2, 4.4, Math.PI, true);
  billboard(p, K, 6, 12, GROUND + 6.3, 20.4, 4.2, Math.PI, false);

  /* --- houses packed behind the first row, then taller blocks fading back --- */
  for (let hx = -46; hx < 46; hx += 5.4 + rnd()) {
    house(p, K, rnd, { x: hx, z: 28.5 + rnd() * 1.6, w: 4.4, d: 4, top: GROUND + 3 + rnd() * 3, style: Math.floor(rnd() * 8), tiles: Math.floor(rnd() * 3), turn: (rnd() - 0.5) * 0.3 });
  }
  for (const [z, n0, n1, spread] of [[35, 2, 3, 46], [43, 3, 4, 48], [50.5, 3, 6, 48]]) {
    for (let bx = -spread; bx < spread;) {
      const w = [6, 6, 9, 9][Math.floor(rnd() * 4)];
      const cx = bx + w / 2;
      if (!(z < 40 && cx > -18 && cx < -5)) {
        let floors = n0 + Math.floor(rnd() * (n1 - n0 + 1)) + (rnd() < 0.08 ? 3 : 0);
        const open = Math.abs(cx) < (z - 2.7) * 0.55; // the view to Fuji again
        if (open) floors = Math.min(floors, z < 40 ? 2 : 3);
        const zz = z + rnd() * 3 - 1.5;
        block(p, K, rnd, { x: cx, z: zz, w, d: 5, floors, style: Math.floor(rnd() * 8), detail: rnd() < 0.55 ? 1 : 0 });
        if (!open && rnd() < 0.18) billboard(p, K, Math.floor(rnd() * 8), cx, GROUND + floors * 3 + 0.3, zz - 1.8, 5, Math.PI, rnd() < 0.5);
      }
      bx += w + 0.6 + rnd() * 1.4;
    }
  }

  /* --- beyond both ends of the lane --- */
  for (const s of [-1, 1]) {
    const k = s < 0 ? 0 : 3;
    block(p, K, rnd, { x: s * 24.4, z: -0.2, w: 6, d: 6, floors: 2, style: 2 + k, detail: 2, top: -0.4 });
    billboard(p, K, 3 + k, s * 23.4, -0.15, -0.2, 3.6, s < 0 ? Math.PI / 2 : -Math.PI / 2, true);
    block(p, K, rnd, { x: s * 31, z: -4.5, w: 6, d: 6, floors: 4, style: 7 - k, detail: 2 });
    block(p, K, rnd, { x: s * 31.5, z: 2.6, w: 6, d: 5, floors: 3, style: 1 + k, detail: 1 });
    vSign(p, K, 4 + k, s * 27.8, 2.6, -2.6, s < 0 ? Math.PI / 2 : -Math.PI / 2);
    vSign(p, K, 9 + k, s * 28.2, 0.8, 1.2, s < 0 ? Math.PI / 2 : -Math.PI / 2);
    block(p, K, rnd, { x: s * 39, z: -1.5, w: 6, d: 9, floors: 5, style: 4, detail: 1 });
    block(p, K, rnd, { x: s * 47, z: 3, w: 6, d: 9, floors: 4, style: 6 - k, detail: 1 });
    block(p, K, rnd, { x: s * 47, z: -9, w: 9, d: 9, floors: 6, style: k, detail: 0 });
    billboard(p, K, 4 + k, s * 36.4, 10.3, -1.5, 5.4, s < 0 ? Math.PI / 2 : -Math.PI / 2, false);
  }

  /* --- behind the stalls: buildings climbing the hill side --- */
  i = 0;
  for (let bx = -27; bx < 27; i++) {
    const w = [6, 6, 9][i % 3];
    const cx = bx + w / 2;
    const d = 4 + rnd() * 2;
    const floors = 3 + Math.floor(rnd() * 3); // tops between y = 4 and 10
    const zz = -3.4 - rnd() * 1.2 - d / 2;
    block(p, K, rnd, { x: cx, z: zz, w, d, floors, style: (i * 3 + 4) % 8, detail: Math.abs(cx) < 20 ? 2 : 1 });
    const top = GROUND + floors * 3;
    if (i % 3 === 0) vSign(p, K, i + 2, cx + w / 2 - 0.6, Math.max(4.3, top - 1.4), zz + d / 2 + 0.45, Math.PI / 2);
    if (i % 4 === 1) billboard(p, K, i + 2, cx, top + 0.25, zz + 1, Math.min(w - 1, 5), 0, true);
    bx += w + 0.15;
  }
  for (const [z, floors, spread] of [[-15, 5, 44], [-26, 6, 46], [-40, 7, 40]]) {
    for (let bx = -spread; bx < spread; bx += 9 + rnd() * 3) {
      block(p, K, rnd, { x: bx, z: z + rnd() * 3, w: 9, d: 6, floors: floors + Math.floor(rnd() * 2), style: Math.floor(rnd() * 8), detail: z > -20 ? 1 : 0 });
    }
  }
  for (let k = 0; k < 12; k++) tree(p, K, F, rnd, -30 + k * 5.4 + rnd() * 2, 3 + rnd(), -12.2 - rnd(), 1.5 + rnd() * 0.6, 220);

  /* --- utility poles and their wires --- */
  const nearPoles = [-27, -13.5, -5.6, 7.4, 17.5, 29].map((px, k) => pole(p, K, px, 4.15, [4.6, 4.9, 4.5, 4.8, 4.5, 4.7][k], k !== 2 && k !== 4));
  for (let k = 0; k + 1 < nearPoles.length; k++) wireRun(p, K, nearPoles[k], nearPoles[k + 1], rnd, 0.16, 0.007);
  const farPoles = [-44, -29, -15, -9, 13, 27, 43].map((px) => pole(p, K, px, 19.3, 3.2 + rnd() * 0.6, rnd() < 0.7));
  for (let k = 0; k + 1 < farPoles.length; k++) wireRun(p, K, farPoles[k], farPoles[k + 1], rnd, 0.22, 0.01);
  // service drops crossing the view
  for (const [a, b] of [
    [[-13.5, 2.6, 4.15], [-10, -1.6, 5.5]], [[-5.6, 2.4, 4.15], [-1, -2.2, 5.6]], [[7.4, 2.6, 4.15], [12, -2.0, 5.4]],
    [[-5.6, 3.9, 4.15], [-15, 1.2, 19.3]], [[7.4, 4.1, 4.15], [13, 1.8, 19.3]], [[17.5, 3.6, 4.15], [22, -0.6, 5.5]],
    [[-27, 3.4, 4.15], [-31, 6, -3]], [[29, 3.4, 4.15], [31, 6, -3]],
  ]) {
    cable(p, a, b, 0.25, 0.008, K.wire);
    cable(p, [a[0], a[1] - 0.14, a[2]], [b[0], b[1] - 0.1, b[2]], 0.34, 0.006, K.wire);
  }
  // wires behind the stalls, above roof height
  for (let k = 0; k < 4; k++) cable(p, [-24, 4.6 + k * 0.28, -2.7], [0, 4.9 + k * 0.22, -2.75], 0.3, 0.008, K.wire);
  for (let k = 0; k < 4; k++) cable(p, [0, 4.9 + k * 0.22, -2.75], [24, 4.4 + k * 0.3, -2.7], 0.3, 0.008, K.wire);
  // sparrows resting on the near wires
  for (const [sx, sy, sz] of [[-9.6, 4.45, 4.15], [-9.2, 4.43, 4.15], [1.2, 4.3, 4.15], [1.55, 4.3, 4.15], [1.95, 4.31, 4.15]]) {
    ball(p, 0.055, mat('#5a4034', { roughness: 0.9 }), sx, sy, sz, 8);
    ball(p, 0.036, mat('#3e2c26', { roughness: 0.9 }), sx + 0.03, sy + 0.06, sz, 6);
  }

  skyline(p, K, rnd);
  plantFoliage(root, F);

  // only what stands close to the lane may cast a shadow; distant things skip shadows altogether
  root.updateMatrixWorld(true);
  const bb = new T.Box3();
  p.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    bb.setFromObject(o);
    const near = bb.max.z <= 4.5 && bb.min.z >= 3.4 && bb.min.x > -20 && bb.max.x < 20;
    o.castShadow = near && o.castShadow;
    o.receiveShadow = o.receiveShadow && bb.min.z < 7 && bb.max.z > -8 && bb.min.x < 24 && bb.max.x > -24;
  });

  const welded = group(root);
  weld(p, welded);
  p.removeFromParent();

  const birds = makeBirds(root);
  const air = makeAir(root);

  /* The train on the far track comes round by itself. An announcement can call it: it only ever jumps while it is
     out of sight (past x = 75), back to where every round begins. */
  const START = -95, LOOP = 320, CRUISE = 9, GONE = 75;
  let shift = 62, speed = CRUISE, now = 0, called = ''; // '' | 'coming' (this one must leave first) | 'passing'
  const round = () => (((now * CRUISE + shift) % LOOP) + LOOP) % LOOP;
  const restart = () => { shift -= round(); called = 'passing'; };
  function drive(t) {
    const dt = Math.max(0, Math.min(0.1, t - now));
    now = t;
    const want = called === 'coming' ? 20 : called === 'passing' ? 12 : CRUISE;
    speed += (want - speed) * Math.min(1, dt * 1.5);
    shift += (speed - CRUISE) * dt;
    if (START + round() >= GONE) {
      if (called === 'coming') restart();
      else if (called === 'passing') { called = ''; speed = CRUISE; }
    }
    train.position.x = START + round();
    train.visible = train.position.x < GONE;
  }
  const express = {
    get x() { return train.position.x; },
    get coming() { return called === 'coming'; },
    /** Makes sure a train passes the lane soon. */
    call() {
      if (train.position.x >= GONE) { restart(); train.position.x = START; train.visible = true; }
      else called = train.position.x < -10 ? 'passing' : 'coming';
    },
  };

  function update(seconds) {
    const t = seconds || 0;
    sky.material.uniforms.uTime.value = t;
    F.time.value = t;
    drive(t);
    for (const c of cars) c.g.position.x = ((((c.x0 + c.dir * c.speed * t + 65) % 130) + 130) % 130) - 65;
    birds(t);
    air(t);
  }
  update(0);
  return { sky, update, train: express };
}
