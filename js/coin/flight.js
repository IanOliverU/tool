// The coin's physical motion: lifted, flicked into a spin, turned edge-on, tapped on the slot's lip and slid in.
// createCoin({ T, scene, F, tex, fit, tween }) returns insert(ext, { start, size, onFrame, onDrop }).
// `start` is where your file left the screen; without it the coin rises from below the slot.

const R = 0.031;       // the coin slot is 0.07 tall and its ring 0.029 inside, so this is as big as the coin can be
const HALF = 0.0042;   // half thickness: the slot is 0.01 wide
const SLOT = { x: 0.425, y: 0.82 };
const MONO = '"Geist Mono", ui-monospace, monospace';

// milliseconds
const LIFT = 340, TAP = 700, SEAT = 890, TOTAL = 1060;

const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (k) => k * k * (3 - 2 * k);
const out = (k) => 1 - (1 - k) ** 3;
const mix = (a, b, k) => a + (b - a) * k;

export function createCoin({ T, scene, F, tex, fit, tween }) {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const LIP = F + 0.0275;              // front of the dark slot: past this the coin is inside the machine
  const touch = LIP + R;               // centre when the leading edge meets the lip
  const inside = LIP - R - 0.006;      // wholly swallowed

  const coin = new T.Group();
  coin.rotation.order = 'YXZ';         // yaw, then tip, then roll about the coin's own axis
  coin.visible = false;
  scene.add(coin);

  const metal = (o) => new T.MeshStandardMaterial({ color: 0xe0ac45, metalness: 0.82, roughness: 0.3, emissive: 0x4a2f04, ...o });
  const add = (geo, mat) => {
    const m = new T.Mesh(geo, mat);
    m.castShadow = true;
    coin.add(m);
    return m;
  };

  // reeded edge: every other pair of vertices is pulled in a little
  const edgeGeo = new T.CylinderGeometry(R, R, HALF * 1.7, 96, 1, true);
  const p = edgeGeo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = (i % 97) % 2 ? 0.955 : 1;
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  edgeGeo.computeVertexNormals();
  add(edgeGeo, metal({ color: 0xc08a2c, flatShading: true })).rotation.x = Math.PI / 2;

  // raised rim on both sides
  const rimGeo = new T.TorusGeometry(R - 0.0026, 0.0022, 10, 64);
  const rimMat = metal({ color: 0xf6cd6e, roughness: 0.22 });
  for (const s of [-1, 1]) add(rimGeo, rimMat).position.z = s * (HALF - 0.0022);

  // the two stamped faces share one material
  const faceMat = metal({ color: 0xffffff, metalness: 0.55, roughness: 0.36, emissive: 0xffffff, emissiveIntensity: 0.22, bumpScale: 2 });
  const faceGeo = new T.CircleGeometry(R - 0.002, 64);
  for (const s of [-1, 1]) {
    const face = add(faceGeo, faceMat);
    face.position.z = s * (HALF - 0.0012);
    face.rotation.y = s > 0 ? 0 : Math.PI;
  }

  /** One drawing of the face; `ink` picks colours for the print or heights for the bump. */
  const strike = (ext, ink) => tex(256, 256, (g) => {
    g.fillStyle = ink.field; g.fillRect(0, 0, 256, 256);
    g.strokeStyle = ink.raised; g.lineWidth = 7;
    g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke();
    g.fillStyle = ink.raised;
    for (let i = 0; i < 36; i++) { g.beginPath(); g.arc(128 + Math.cos(i * Math.PI / 18) * 90, 128 + Math.sin(i * Math.PI / 18) * 90, 3.5, 0, 7); g.fill(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (ink.shade) { g.fillStyle = ink.shade; fit(g, ext, 131, 134, 152, 82, MONO); }
    g.fillStyle = ink.text; fit(g, ext, 128, 130, 152, 82, MONO);
  });

  function stamp(ext) {
    faceMat.map?.dispose(); faceMat.bumpMap?.dispose();
    faceMat.map = strike(ext, { field: '#e3b14c', raised: '#fbe09a', text: '#3f2a05', shade: '#fff0bd' });
    faceMat.emissiveMap = faceMat.map;
    faceMat.bumpMap = strike(ext, { field: '#606060', raised: '#ffffff', text: '#ffffff' });
    faceMat.bumpMap.colorSpace = T.NoColorSpace;
    faceMat.needsUpdate = true;
  }

  stamp('FILE'); // so the street's shader warm-up sees the textured material and the first insert does not hitch

  const HOME = new T.Vector3(0.5, 0.71, 0.7);
  const from = HOME.clone();
  let handed = 0; // the coin's size when it comes from the screen, 0 when it does not
  const curve = new T.QuadraticBezierCurve3(new T.Vector3(), new T.Vector3(0.5, 0.98, 0.66), new T.Vector3(SLOT.x, SLOT.y + 0.012, touch + 0.035));

  /** Where the coin is `ms` after it appears. Pure, so any moment can be looked at on its own. */
  function pose(ms) {
    let x = SLOT.x, y = SLOT.y, z, yaw = Math.PI / 2, tip = 0, roll = 0, size = 1;
    if (ms < LIFT) {
      // Up from below, face to the viewer so the stamp can be read, then a small dip to wind up the flick.
      // The camera is still coming down to the machine here, so the rise is what brings the coin into the frame.
      const k = ms / LIFT;
      x = from.x; z = from.z;
      y = handed ? from.y + 0.035 * smooth(k)
        : from.y - 0.1 + 0.16 * out(clamp(k / 0.7)) - 0.025 * smooth(clamp((k - 0.7) / 0.3));
      yaw = -0.22 * smooth(k); // wind up against the spin
      tip = -0.25 * (1 - k);
      size = mix(handed || 1.2, 1.6, out(clamp(k / 0.6)));
    } else if (ms < TAP) {
      const k = (ms - LIFT) / (TAP - LIFT);
      const u = 0.35 * k + 0.65 * smooth(k); // flicked off quickly, easing in to line up
      curve.v0.set(from.x, from.y + 0.035, from.z); // where the lift ends
      const at = curve.getPoint(u);
      x = at.x; y = at.y;
      z = mix(at.z, touch, clamp((k - 0.88) / 0.12) ** 2); // the last dart onto the lip
      yaw = mix(-0.22, Math.PI * 2.5 + 0.2, out(k)); // a turn and a quarter, arriving a little crooked
      tip = Math.sin(k * Math.PI * 3) * 0.3 * (1 - k);
      roll = Math.sin(k * Math.PI) * -0.5;
      size = mix(1.6, 1, smooth(clamp(k / 0.85)));
    } else if (ms < SEAT) {
      // tap: it kicks back off the lip, rattles, and drops into line
      const k = (ms - TAP) / (SEAT - TAP);
      const hop = Math.sin(clamp(k / 0.7) * Math.PI);
      const second = Math.sin(clamp((k - 0.7) / 0.3) * Math.PI);
      z = touch + hop * 0.03 + second * 0.006;
      y = SLOT.y + 0.012 * (1 - smooth(clamp(k / 0.75)));
      yaw = Math.PI / 2 + 0.2 * (1 - k) * Math.cos(k * Math.PI * 3);
      tip = 0.22 * Math.sin(k * Math.PI * 4) * (1 - k);
    } else {
      // seated: hangs for a beat, then rolls in faster and faster
      const k = clamp((ms - SEAT) / (TOTAL - SEAT));
      const u = k ** 2.4;
      z = mix(touch, inside, u);
      roll = -u * 1.9;
    }
    coin.position.set(x, y, z);
    coin.rotation.set(tip, yaw, roll);
    coin.scale.setScalar(size);
  }

  let run = 0;
  async function insert(ext, { start, size, onFrame, onDrop } = {}) {
    const id = ++run;
    stamp(ext);
    from.copy(start || HOME);
    handed = start ? size : 0;
    // reduced motion: no flight at all, just the sounds it would have made
    if (still.matches) { coin.visible = false; onDrop?.(); return; }
    pose(0);
    coin.visible = true;
    await tween(TOTAL, (k) => {
      if (id !== run) return;
      const ms = k * TOTAL;
      pose(ms);
      onFrame?.(k);
    });
    if (id !== run) return;
    coin.visible = false;
    onDrop?.();
  }
  return insert;
}
