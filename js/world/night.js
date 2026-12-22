// What only exists after dark: light baked onto the pavement, halos round the lanterns, a soft fill from the
// shop side, and at midnight the shutters. daytime.js drives it with set(n); everything is off by day.
import { T, LAYOUT, JP, tex, fit } from './kit.js';

const SHOPS = 7; // per side, as in stalls.js
const W = (LAYOUT.x1 - LAYOUT.stallStartX) / SHOPS;
const RAMEN_X = LAYOUT.stallStartX + W * 0.5; // the one late shop
const shopX = (i) => (i < SHOPS ? 1 : -1) * (LAYOUT.stallStartX + W * ((i % SHOPS) + 0.5));
const Z0 = LAYOUT.stallZ, Z1 = 3.35;

/** Pools of light on the pavement, each [x, z, radius along x, radius along z, rgb, strength]. */
function spillMap(pools) {
  const w = 2048, h = 256, px = w / (LAYOUT.x1 - LAYOUT.x0), pz = h / (Z1 - Z0);
  return tex(w, h, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'lighter';
    for (const [x, z, rx, rz, rgb, a] of pools) {
      g.setTransform(rx * px, 0, 0, rz * pz, (x - LAYOUT.x0) * px, (z - Z0) * pz);
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [at, k] of [[0, 1], [0.25, 0.8], [0.5, 0.42], [0.75, 0.13], [1, 0]]) grad.addColorStop(at, `rgba(${rgb},${a * k})`);
      g.fillStyle = grad; g.fillRect(-1, -1, 2, 2);
    }
  }, { data: true }); // linear values: they are light, not paint
}

const AMBER = '255,166,84', ORANGE = '255,112,40', RED = '255,70,36', COOL = '196,214,255', WARM = '255,206,150', MOON = '70,108,220';
const MACHINES = [
  [-LAYOUT.vendingX, 0.6, 1.2, 1.3, COOL, 0.6], [LAYOUT.vendingX, 0.6, 1.2, 1.3, COOL, 0.6],
  [0, 1.15, 1.3, 1.2, WARM, 0.55], [-10.4, 2.5, 1.1, 1.2, COOL, 0.55],
];

function eveningPools() {
  const p = [...MACHINES];
  for (let i = 0; i < SHOPS * 2; i++) {
    const x = shopX(i), c = i === 0 ? ORANGE : AMBER;
    p.push([x, -0.3, W * 0.58, 1.75, c, 0.85]);
    for (const s of [-1, 1]) p.push([x + s * (W / 2 - 0.2), -0.3, 0.55, 0.85, ORANGE, 0.4]);
  }
  for (const x of [-5.7, 6.3]) p.push([x, 2.7, 1.8, 1.4, ORANGE, 0.7]); // the carts
  for (let k = -8; k <= 8; k++) p.push([k * 2.4, 1.6, 0.95, 1.0, WARM, 0.14]); // canopy tubes
  for (const x of [-19.3, 19.3]) p.push([x, 1.4, 2.4, 2, AMBER, 0.5]); // the gates at each end
  return p;
}
function closedPools() {
  const p = [...MACHINES];
  for (let k = -6; k <= 6; k += 3) p.push([k * 2.4, 1.55, 1.9, 1.8, WARM, 0.5]); // the tubes left on
  p.push([RAMEN_X, -0.2, W * 0.75, 2.2, RED, 1], [RAMEN_X, -0.45, 1.1, 1.2, AMBER, 0.55]);
  for (let x = -18; x <= 18; x += 4.5) p.push([x, 2.9, 3.4, 2.4, MOON, 0.2]); // moonlight from the open side
  for (const x of [-19.3, 19.3]) p.push([x, 1.4, 2.4, 2, AMBER, 0.35]);
  return p;
}

const dot = () => tex(64, 64, (g) => {
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.3, 'rgba(255,255,255,.45)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
});

const shutterMap = () => tex(512, 512, (g) => {
  g.fillStyle = '#8d918f'; g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 22) {
    g.fillStyle = 'rgba(255,255,255,.22)'; g.fillRect(0, y, 512, 4);
    g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(0, y + 18, 512, 4);
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(70,50,35,.1)'; g.fillRect((i * 97) % 512, (i * 53) % 420, 2 + (i % 4), 30 + (i % 7) * 12); }
  g.fillStyle = '#5b5f5e'; g.fillRect(0, 488, 512, 24);
  g.fillStyle = '#2c2e2e'; g.fillRect(232, 494, 48, 9);
  g.fillStyle = '#e9e2cf'; g.fillRect(156, 196, 200, 96);
  g.fillStyle = '#33291f'; g.textAlign = 'center'; g.textBaseline = 'middle';
  fit(g, '本日終了', 256, 230, 170, 42, JP, 800);
  fit(g, 'また明日どうぞ', 256, 268, 170, 22, JP, 500);
});

/** lanterns: the hanging groups from stalls.js and props.js; a group with userData.open stays lit at midnight. */
export function buildNight(scene, lanterns) {
  const root = new T.Group();
  root.name = 'night';
  scene.add(root);

  // multiplies what is already on the floor (floor * (1 + light)), so paving and markings keep their detail
  const spill = (pools) => {
    const m = new T.MeshBasicMaterial({
      map: spillMap(pools), transparent: true, depthWrite: false, fog: false,
      blending: T.CustomBlending, blendSrc: T.DstColorFactor, blendDst: T.OneFactor,
    });
    const o = new T.Mesh(new T.PlaneGeometry(LAYOUT.x1 - LAYOUT.x0, Z1 - Z0), m);
    o.rotation.x = -Math.PI / 2;
    o.position.set(0, 0.019, (Z0 + Z1) / 2);
    o.renderOrder = -1;
    root.add(o);
    // and a little of the light's own colour, so warm pools still read warm on the blue-lit stone
    const sheen = o.clone();
    sheen.material = new T.MeshBasicMaterial({ map: m.map, transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending });
    sheen.position.y += 0.001;
    root.add(sheen);
    return [o, sheen];
  };
  const evening = spill(eveningPools()), closed = spill(closedPools());

  scene.updateMatrixWorld(true);
  const soft = dot(), at = new T.Vector3();
  const halos = (list) => {
    const pos = [];
    for (const g of list) { g.getWorldPosition(at); pos.push(at.x, at.y - 0.18 * (g.userData.drop ?? 1) * g.scale.y, at.z); }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    const o = new T.Points(geo, new T.PointsMaterial({ map: soft, size: 0.8, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
    root.add(o);
    return o;
  };
  const haloShut = halos(lanterns.filter((g) => !g.userData.open)), haloOpen = halos(lanterns.filter((g) => g.userData.open));

  // shop light reaching across the lane, onto the faces that look back at the shops (railing, carts)
  const fill = new T.DirectionalLight(0xffb070, 0);
  fill.position.set(0, 3, -8);
  root.add(fill);

  const shutters = new T.InstancedMesh(new T.PlaneGeometry(W - 0.17, 1), new T.MeshStandardMaterial({ map: shutterMap(), roughness: 0.55, metalness: 0.25 }), SHOPS * 2 - 1);
  const tint = new T.Color(), put = new T.Object3D();
  for (let i = 1; i < SHOPS * 2; i++) shutters.setColorAt(i - 1, tint.set(['#c9ccc8', '#a9b6b4', '#c4b8a4', '#aab0bc'][i % 4]));
  shutters.receiveShadow = true;
  shutters.frustumCulled = false;
  root.add(shutters);
  let rolled = -1;
  function roll(k) {
    if (k === rolled) return;
    rolled = k;
    const top = 2.31, h = Math.max(0.001, top * k);
    for (let i = 1; i < SHOPS * 2; i++) {
      put.position.set(shopX(i), top - h / 2, Z0 - 0.006);
      put.scale.set(1, h, 1);
      put.updateMatrix();
      shutters.setMatrixAt(i - 1, put.matrix);
    }
    shutters.instanceMatrix.needsUpdate = true;
    shutters.visible = k > 0.005;
  }

  // the late shop's red sign, bleeding into the night
  const signGlow = new T.Mesh(new T.PlaneGeometry(3.4, 1.5), new T.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
  signGlow.position.set(RAMEN_X, 2.52, Z0 + 0.17);
  root.add(signGlow);

  // the canopy tubes throwing soft light down through the night air (tubes() in architecture.js)
  const xs = [];
  for (let k = -8; k <= 8; k++) if (Math.abs(k * 2.4) <= 19.3) xs.push(k);
  const beamGeo = new T.CylinderGeometry(0.34, 1, 1, 24, 1, true);
  beamGeo.setAttribute('aLate', new T.InstancedBufferAttribute(new Float32Array(xs.map((k) => (k % 3 ? 0 : 1))), 1));
  const beams = new T.InstancedMesh(beamGeo, new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { uK: { value: 0 }, uShut: { value: 0 } },
    vertexShader: /* glsl */`
      attribute float aLate;
      uniform float uShut;
      varying vec3 vN, vView;
      varying float vY, vOn;
      void main() {
        vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        // normals of the squashed cone
        vN = normalize(normalMatrix * (normal / vec3(instanceMatrix[0][0], instanceMatrix[1][1], instanceMatrix[2][2])));
        vView = -mv.xyz;
        vY = position.y + 0.5;
        vOn = mix(1.0, aLate, uShut);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform float uK;
      varying vec3 vN, vView;
      varying float vY, vOn;
      void main() {
        float core = pow(abs(dot(normalize(vN), normalize(vView))), 2.5);
        float a = core * vY * vY * smoothstep(0.0, 0.25, vY) * smoothstep(0.6, 2.2, length(vView));
        gl_FragColor = vec4(vec3(1.0, 0.82, 0.55) * a * uK * vOn, 1.0);
      }`,
  }), xs.length);
  const drop = 2.2;
  xs.forEach((k, i) => {
    put.position.set(k * 2.4, 2.76 - drop / 2, 1.6);
    put.scale.set(1.05, drop, 0.55);
    put.updateMatrix();
    beams.setMatrixAt(i, put.matrix);
  });
  beams.frustumCulled = false;
  root.add(beams);

  const fade = (o, hex, k) => { o.material.color.set(hex).multiplyScalar(k); o.visible = k > 0.005; };
  /** n: the blended hour values from daytime.js. night 0..1 is after dark, shut 0..1 is closing time. */
  function set(n) {
    const night = n.night, shut = n.shut;
    for (const [pair, k] of [[evening, night * (1 - shut)], [closed, shut]]) {
      fade(pair[0], 0xffffff, 3.2 * k);
      fade(pair[1], 0xffffff, 0.075 * k);
    }
    fade(haloShut, 0xff8038, 0.42 * night * (1 - 0.92 * shut));
    fade(haloOpen, 0xff8038, 0.42 * night);
    fade(signGlow, 0xff3418, 0.3 * shut);
    const dark = Math.max(night, n.stars || 0);
    beams.material.uniforms.uK.value = 0.13 * dark;
    beams.material.uniforms.uShut.value = shut;
    beams.visible = dark > 0.01;
    fill.color.set(0xffb070).lerp(tint.set(0x6f8fe0), shut);
    fill.intensity = night * (0.42 - 0.1 * shut);
    roll(shut);
  }
  set({ night: 0, shut: 0 });
  return { set };
}
