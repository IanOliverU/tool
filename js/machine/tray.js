// Everything around the pick-up tray: bezel, small print, vents, and the dark cavity with its chute, flap and sill.
// Fixed: the opening itself (ctx.TRAY) and the tray light, which street.js animates.
// Positions are in the machine's own space: x across the front, y up, z out of the front face (ctx.F).
// Keep-clear zone for dropped items (street.js plan()): x +-0.41, z 0.14..0.30, floor top y 0.236, nothing above it
// except the ceiling at y 0.525. Everything added here sits below the floor, behind z 0.12, or outside x +-0.41.
import * as T from '../../vendor/three.js';

export function buildTray(ctx) {
  const { F, TRAY, dark, chrome, std, mesh, box, plane, cyl, label, text, paint, tex, onUpdate, scene } = ctx;
  const FLOOR = 0.236, TOP = TRAY.y + TRAY.h;           // floor the items land on, ceiling of the opening
  const X0 = TRAY.w / 2;                                 // half width of the opening
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };

  /* ---------- the cavity: back wall, side walls, ceiling, chute floor ---------- */
  const backTex = tex(1024, 340, (g, w, h) => {
    paint(g, 0, 0, w, h, '#443e37');
    // vertical ribs of the rear panel
    for (let x = 0; x < w; x += 22) {
      const l = g.createLinearGradient(x, 0, x + 22, 0);
      l.addColorStop(0, 'rgba(255,255,255,0.07)'); l.addColorStop(0.35, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(0,0,0,0.28)');
      g.fillStyle = l; g.fillRect(x, 0, 22, h);
    }
    // darker towards the top and the corners so the cavity has depth
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(0,0,0,0.6)'); v.addColorStop(0.55, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    const s = g.createLinearGradient(0, 0, w, 0);
    s.addColorStop(0, 'rgba(0,0,0,0.55)'); s.addColorStop(0.18, 'rgba(0,0,0,0)'); s.addColorStop(0.82, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,0.55)');
    g.fillStyle = s; g.fillRect(0, 0, w, h);
    // a steel kick rail along the foot of the back wall
    paint(g, 0, h - 26, w, 8, '#6c675f'); paint(g, 0, h - 18, w, 18, '#1d1a17');
  });
  backTex.anisotropy = 4;
  plane(TRAY.w + 0.04, TRAY.h + 0.02, std(0xffffff, { map: backTex, roughness: 0.85 }), 0, (FLOOR + TOP) / 2 + 0.005, 0.04);

  const steel = std(0x4a453f, { roughness: 0.42, metalness: 0.65 });
  const wallH = TOP - FLOOR + 0.01, wallY = (TOP + FLOOR) / 2;
  for (const s of [-1, 1]) {
    box(0.03, wallH, 0.3, steel, s * 0.425, wallY, 0.185);                  // side walls, inner face at x +-0.41
    box(0.006, 0.012, 0.3, chrome, s * 0.4095, FLOOR + 0.006, 0.185);        // bright strip where wall meets floor
  }
  box(TRAY.w + 0.04, 0.02, 0.3, dark, 0, TOP + 0.01, 0.185);               // ceiling

  // rubber mat on the floor: flat part where items land, a gentle ramp behind it that feeds them forward
  const matTex = tex(1024, 512, (g, w, h) => {
    paint(g, 0, 0, w, h, '#2a2724');
    for (let y = 8; y < h; y += 26) {                                       // moulded ribs running across the tray
      paint(g, 0, y, w, 7, 'rgba(255,255,255,0.09)'); paint(g, 0, y + 7, w, 6, 'rgba(0,0,0,0.5)');
    }
    for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    paint(g, 0, 0, 14, h, '#0e0d0c'); paint(g, w - 14, 0, 14, h, '#0e0d0c');
  });
  const matMat = std(0xffffff, { map: matTex, roughness: 0.78 });
  const flat = plane(0.82, 0.24, matMat, 0, FLOOR - 0.0015, 0.225); flat.rotation.x = -Math.PI / 2;
  flat.material.map.repeat.set(1, 1);
  const ramp = plane(0.82, 0.1, matMat, 0, FLOOR + 0.017, 0.07); ramp.rotation.x = -Math.PI / 2 + 0.34;
  box(TRAY.w, 0.04, 0.3, dark, 0, FLOOR - 0.022, 0.185);                    // solid base under the mat

  // sill: a steel anti-theft lip standing up at the front, low enough that nothing hides behind it
  box(TRAY.w + 0.04, 0.056, 0.026, chrome, 0, FLOOR - 0.006, F - 0.012);
  box(TRAY.w - 0.04, 0.008, 0.012, dark, 0, FLOOR + 0.02, F - 0.012);       // rubber strip along its top
  box(TRAY.w + 0.07, 0.014, 0.05, chrome, 0, TRAY.y - 0.003, F + 0.008);    // step under the opening

  // flap: hinged at the top, pushed in and resting up under the ceiling, behind the item area
  const hinge = new T.Group(); hinge.position.set(0, TOP - 0.006, 0.12); hinge.rotation.x = -0.33; scene.add(hinge);
  box(0.84, 0.005, 0.08, chrome, 0, 0, -0.04, hinge);
  box(0.84, 0.008, 0.012, dark, 0, 0.001, -0.08, hinge);                    // rubber edge
  cyl(0.008, 0.86, chrome, 0, TOP - 0.006, 0.12, undefined, 14).rotation.z = Math.PI / 2; // hinge barrel
  for (const s of [-1, 1]) {
    cyl(0.011, 0.02, chrome, s * 0.435, TOP - 0.006, 0.12, undefined, 14).rotation.z = Math.PI / 2; // hinge pins
    box(0.022, 0.03, 0.03, chrome, s * 0.425, TOP - 0.01, 0.1);                                      // hinge brackets
  }

  /* ---------- bezel: steel frame, rubber gasket, screws ---------- */
  box(0.98, 0.032, 0.05, chrome, 0, TOP + 0.02, F + 0.01);                   // hood over the opening
  for (const s of [-1, 1]) box(0.028, TRAY.h + 0.03, 0.04, chrome, s * 0.458, (TRAY.y + TOP) / 2, F + 0.006);
  box(0.9, 0.014, 0.012, dark, 0, TOP - 0.004, F + 0.002);                   // gaskets inside the frame
  for (const s of [-1, 1]) box(0.012, TRAY.h - 0.02, 0.012, dark, s * 0.445, (TRAY.y + TOP) / 2, F + 0.002);
  box(0.96, 0.012, 0.008, dark, 0, TOP + 0.036, F + 0.036);                  // shadow line under the hood edge

  // status LED on the hood: slow pulse while idle, fast while a file is being processed
  cyl(0.011, 0.008, dark, 0.41, TOP + 0.02, F + 0.037, undefined, 16).rotation.x = Math.PI / 2;
  const ledMat = new T.MeshBasicMaterial({ color: 0xff5a30, toneMapped: false });
  const led = mesh(new T.SphereGeometry(0.0072, 14, 10), ledMat, 0.41, TOP + 0.02, F + 0.04);
  led.castShadow = false;
  onUpdate((t, busy) => { const k = busy ? 0.55 + 0.45 * Math.sin(t * 14) : 0.5 + 0.35 * Math.sin(t * 2); ledMat.color.setRGB(1 * k + 0.1, 0.35 * k, 0.19 * k); });

  // screws: round heads with a slot, placed once as instances
  const spots = [
    [-0.458, TOP + 0.02], [0.458, TOP + 0.02], [-0.458, TRAY.y - 0.01], [0.458, TRAY.y - 0.01],
    [-0.24, TOP + 0.02], [0.24, TOP + 0.02], [-0.24, TRAY.y - 0.01], [0.24, TRAY.y - 0.01],
  ];
  const heads = new T.InstancedMesh(new T.CylinderGeometry(0.0065, 0.0065, 0.005, 12).rotateX(Math.PI / 2), chrome, spots.length);
  const slots = new T.InstancedMesh(new T.BoxGeometry(0.0095, 0.0014, 0.001), dark, spots.length);
  const m = new T.Object3D();
  spots.forEach(([x, y], i) => {
    const zz = y > 0.45 ? F + 0.0365 : F + 0.0185;
    m.rotation.set(0, 0, 0); m.position.set(x, y, zz); m.updateMatrix(); heads.setMatrixAt(i, m.matrix);
    m.rotation.z = (i * 0.9) % 3; m.position.z = zz + 0.0028; m.updateMatrix(); slots.setMatrixAt(i, m.matrix);
  });
  heads.castShadow = false; slots.castShadow = false;
  scene.add(heads, slots);

  /* ---------- small print ---------- */
  // pick-up plate under the opening, with arrows pointing up at it
  label(0.58, 0.052, 0, 0.147, (g, w, h) => {
    rr(g, 0, 0, w, h, h * 0.2); g.fillStyle = '#f5f0e2'; g.fill();
    rr(g, 3, 3, w - 6, h - 6, h * 0.16); g.lineWidth = 3; g.strokeStyle = '#201a14'; g.stroke();
    g.fillStyle = '#c8452c';
    for (const x of [w * 0.09, w * 0.91]) {
      g.beginPath(); g.moveTo(x, h * 0.2); g.lineTo(x + h * 0.3, h * 0.55); g.lineTo(x + h * 0.11, h * 0.55); g.lineTo(x + h * 0.11, h * 0.8);
      g.lineTo(x - h * 0.11, h * 0.8); g.lineTo(x - h * 0.11, h * 0.55); g.lineTo(x - h * 0.3, h * 0.55); g.closePath(); g.fill();
    }
    text(g, '取り出し口', w * 0.38, h * 0.52, w * 0.3, h * 0.6, '#201a14');
    text(g, 'PICK UP', w * 0.69, h * 0.54, w * 0.22, h * 0.5, '#c8452c');
  }, { px: 1700 });

  // yellow caution sticker
  label(0.2, 0.15, -0.585, 0.38, (g, w, h) => {
    rr(g, 0, 0, w, h, w * 0.04); g.fillStyle = '#f4c542'; g.fill();
    rr(g, 5, 5, w - 10, h - 10, w * 0.03); g.lineWidth = 4; g.strokeStyle = '#201a14'; g.stroke();
    g.fillStyle = '#201a14';
    g.beginPath(); g.moveTo(w / 2, h * 0.07); g.lineTo(w / 2 + h * 0.13, h * 0.34); g.lineTo(w / 2 - h * 0.13, h * 0.34); g.closePath(); g.fill();
    g.fillStyle = '#f4c542'; g.fillRect(w / 2 - 3, h * 0.17, 6, h * 0.08); g.fillRect(w / 2 - 3, h * 0.27, 6, 6);
    text(g, '安心', w / 2, h * 0.43, w * 0.5, h * 0.12, '#201a14');
    text(g, 'ファイルは', w / 2, h * 0.6, w * 0.84, h * 0.13, '#201a14');
    text(g, '端末内で処理します', w / 2, h * 0.8, w * 0.88, h * 0.12, '#201a14');
  });

  // louvres on the right: a recessed grille with angled steel slats
  label(0.17, 0.15, 0.585, 0.38, (g, w, h) => {
    rr(g, 0, 0, w, h, 8); g.fillStyle = '#0f0d0b'; g.fill();
    for (let i = 0; i < 8; i++) {
      const y = h * 0.07 + i * (h * 0.115);
      const l = g.createLinearGradient(0, y, 0, y + h * 0.08);
      l.addColorStop(0, '#d8d3c8'); l.addColorStop(0.5, '#8a857c'); l.addColorStop(1, '#3a3631');
      g.fillStyle = l; g.fillRect(w * 0.07, y, w * 0.86, h * 0.07);
    }
    rr(g, 2, 2, w - 4, h - 4, 7); g.lineWidth = 3; g.strokeStyle = '#a9a398'; g.stroke();
  });

  // lower vent slots along the base
  label(1.1, 0.05, 0, 0.088, (g, w, h) => {
    const n = 22, gap = w / n;
    for (let i = 0; i < n; i++) {
      rr(g, i * gap + gap * 0.18, h * 0.12, gap * 0.64, h * 0.76, h * 0.3); g.fillStyle = '#0d0b09'; g.fill();
      paint(g, i * gap + gap * 0.22, h * 0.82, gap * 0.56, 2, 'rgba(255,255,255,0.28)');
    }
  }, { px: 1700 });

  // rubber bumper pads and levelling bolts on the plinth
  for (const s of [-1, 1]) {
    box(0.16, 0.03, 0.03, dark, s * 0.56, 0.02, 0.33);
    cyl(0.011, 0.018, chrome, s * 0.56, 0.047, 0.335, undefined, 6);
  }
}
