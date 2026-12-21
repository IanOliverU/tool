// A few evening commuters on the lane, drawn as flat shadow figures (like walkers in a shadow-play or
// ghost NPCs in a game). Each figure is an upright plane that only yaws toward the camera; its silhouette
// comes from a procedural canvas atlas: 8 walk frames plus stand / reach / bend / sip / browse poses.
// They walk in from the far ends, stop at a drink machine or stall, pause, then walk back out.
// Never more than four figures; every stop is at |x| >= 7. buildPeople(world, ctx) returns { update(t, dt) }.

export function buildPeople(world, { T, scene }) {
  const root = new T.Group();
  root.name = 'people';
  scene.add(root);

  /* ---------- atlas drawing: everything in metres, y up, hip at the origin ---------- */
  const S = 160, CW = 240, CH = 320, GY = 308, CX = 120, COLS = 4, ROWS = 4; // px per metre, cell size, ground line, body centre
  const INK = '#15100e', FAR = '#2b211d', RIM = '#ffc08a'; // warm rim, like the low evening light on the lane
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // tr = pelvis / waist / chest half-depth (m at 1.75 m tall), hem = coat length as a share of height
  const CHARS = [
    { H: 1.82, tr: [0.1, 0.092, 0.112], coat: 'jacket', hem: 0.115, hair: 'short', bag: 'briefcase', period: 1.2, lean: 0.05 },
    { H: 1.62, tr: [0.092, 0.07, 0.082], coat: 'skirt', hem: 0.2, hair: 'ponytail', bag: 'backpack', period: 1.1, lean: 0.04 },
    { H: 1.74, tr: [0.15, 0.17, 0.15], coat: 'coat', hem: 0.24, hair: 'short', belly: true, period: 1.35, lean: 0.03 },
    { H: 1.15, tr: [0.115, 0.108, 0.115], hs: 1.3, hair: 'cap', bag: 'rucksack', period: 0.85, lean: 0.04, kid: true },
  ];

  function drawFigure(g, c, P, near, far) {
    const H = c.H, k = H / 1.75, hs = c.hs || 1, bb = Math.max(1, Math.sqrt(c.tr[0] / 0.1));
    const TH = 0.245 * H, SH = 0.25 * H, TOR = 0.3 * H, UA = 0.17 * H, FA = 0.15 * H;
    const disc = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); };
    const taper = (x1, y1, r1, x2, y2, r2) => {
      disc(x1, y1, r1); disc(x2, y2, r2);
      const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      g.beginPath();
      g.moveTo(x1 + nx * r1, y1 + ny * r1); g.lineTo(x2 + nx * r2, y2 + ny * r2);
      g.lineTo(x2 - nx * r2, y2 - ny * r2); g.lineTo(x1 - nx * r1, y1 - ny * r1);
      g.closePath(); g.fill();
    };
    // legs: thigh angle a, knee flex kf; foot pitches with the shin
    const legs = [0, 1].map((i) => {
      const a = P.la[i], s = a - P.lk[i];
      const kx = TH * Math.sin(a), ky = -TH * Math.cos(a);
      const ax = kx + SH * Math.sin(s), ay = ky - SH * Math.cos(s);
      const f = clamp(s * 0.7, -0.7, 0.6), cf = Math.cos(f), sf = Math.sin(f);
      const hx0 = -0.05 * k, tx0 = 0.14 * k, fy = -0.045 * k;
      const hx = ax + hx0 * cf - fy * sf, hy = ay + hx0 * sf + fy * cf;
      const tx = ax + tx0 * cf - fy * sf, ty = ay + tx0 * sf + fy * cf;
      return { kx, ky, ax, ay, hx, hy, tx, ty, bottom: Math.min(hy, ty) - 0.035 * k };
    });
    const hipY = -Math.min(legs[0].bottom, legs[1].bottom);
    g.save();
    g.setTransform(S, 0, 0, -S, CX, GY);
    g.translate(0, hipY);

    const L = P.lean, sL = Math.sin(L), cL = Math.cos(L);
    const tp = (t, o) => [t * sL + o * cL, t * cL - o * sL];
    const R = [c.tr[0] * k, c.tr[1] * k, c.tr[2] * k];
    const sh = tp(TOR, 0);
    const drawLeg = (i) => {
      const l = legs[i], r0 = 0.088 * k * bb, r1 = 0.06 * k * bb, r2 = 0.04 * k * bb;
      taper(0, -0.02, r0, l.kx, l.ky, r1);
      taper(l.kx, l.ky, r1, l.ax, l.ay, r2);
      taper(l.hx, l.hy, 0.035 * k, l.tx, l.ty, 0.03 * k);
    };
    const arm = (i) => {
      const a = P.aa[i], f = a + P.ae[i], r = 0.046 * k * Math.sqrt(bb);
      const ex = sh[0] + UA * Math.sin(a), ey = sh[1] - UA * Math.cos(a);
      const hx = ex + FA * Math.sin(f), hy = ey - FA * Math.cos(f);
      return { ex, ey, hx, hy, r, f };
    };
    const drawArm = (m) => {
      taper(sh[0], sh[1], m.r, m.ex, m.ey, m.r * 0.85);
      taper(m.ex, m.ey, m.r * 0.85, m.hx, m.hy, m.r * 0.7);
      disc(m.hx + 0.02 * Math.sin(m.f), m.hy - 0.02 * Math.cos(m.f), m.r * 0.85);
    };
    const arms = [arm(0), arm(1)];

    // far side first
    g.fillStyle = far;
    drawLeg(0); drawArm(arms[0]);

    g.fillStyle = near;
    // torso as a smooth union of capsules
    const p0 = tp(0, 0), p1 = tp(0.45 * TOR, 0.01), p2 = tp(0.8 * TOR, 0.012), p3 = tp(TOR - 0.01, 0.0);
    taper(p0[0], p0[1], R[0], p1[0], p1[1], R[1]);
    taper(p1[0], p1[1], R[1], p2[0], p2[1], R[2]);
    taper(p2[0], p2[1], R[2], p3[0], p3[1], 0.062 * k * bb);
    if (c.belly) { const b = tp(0.3 * TOR, 0.05 * k); disc(b[0], b[1], 0.2 * k); }
    // coat or skirt hanging from the hips
    if (c.coat) {
      const hem = -c.hem * H - (P.drop || 0);
      const top = c.coat === 'skirt' ? 0.06 : c.coat === 'jacket' ? 0.3 * TOR : 0.72 * TOR;
      const wd = c.coat === 'skirt' ? 0.1 : c.coat === 'jacket' ? R[1] + 0.01 : R[2] * 0.95;
      const flare = c.coat === 'skirt' ? 0.2 * k : 0.15 * k * (c.belly ? 1.4 : 1);
      const hb = -flare - 0.1 * Math.max(0, -Math.min(P.la[0], P.la[1])) - 0.04 * (P.sway || 0);
      const hf = flare + 0.1 * Math.max(0, Math.max(P.la[0], P.la[1]));
      const a = tp(top, -wd), b2 = tp(top, wd);
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.quadraticCurveTo(hb * 0.55 + a[0] * 0.45, hem * 0.45, hb, hem);
      g.lineTo(hf, hem);
      g.quadraticCurveTo(hf * 0.55 + b2[0] * 0.45, hem * 0.45, b2[0], b2[1]);
      g.closePath(); g.fill();
    }
    // bags on the back
    if (c.bag === 'backpack' || c.bag === 'rucksack') {
      const q = c.bag === 'rucksack' ? 0.85 : 1;
      g.save(); g.rotate(-L);
      const bx = -(R[2] + 0.03 * k * q), bw = 0.075 * k * q;
      taper(bx, 0.42 * TOR, bw, bx, 0.84 * TOR, bw);
      g.restore();
    }
    // neck and head
    const ha = L * 0.5 + (P.head || 0) + 0.05;
    const nx = sh[0] + 0.05 * H * Math.sin(ha), ny = sh[1] + 0.05 * H * Math.cos(ha);
    taper(sh[0], sh[1], 0.036 * k, nx, ny, 0.032 * k);
    const rx = 0.05 * H * hs, ry = 0.063 * H * hs;
    const hxc = nx + (ry * 0.95) * Math.sin(ha) + 0.012 * H, hyc = ny + (ry * 0.95) * Math.cos(ha);
    g.save();
    g.translate(hxc, hyc); g.rotate(-ha);
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 6.2832); g.fill();
    disc(rx * 0.93, -ry * 0.08, 0.013 * H * hs);                                                   // nose
    g.beginPath(); g.ellipse(rx * 0.25, -ry * 0.55, rx * 0.8, ry * 0.5, 0, 0, 6.2832); g.fill();   // jaw
    if (c.hair === 'short') { g.beginPath(); g.ellipse(-rx * 0.08, ry * 0.12, rx * 1.05, ry * 1.02, 0, 0, 6.2832); g.fill(); }
    if (c.hair === 'cap') {
      g.beginPath(); g.ellipse(-rx * 0.06, ry * 0.18, rx * 1.1, ry * 0.95, 0, 0, 6.2832); g.fill();
      taper(rx * 0.55, ry * 0.42, 0.011, rx * 0.55 + 0.1 * k, ry * 0.3, 0.007);
    }
    if (c.hair === 'ponytail') {
      g.beginPath(); g.ellipse(-rx * 0.1, ry * 0.1, rx * 1.08, ry * 1.04, 0, 0, 6.2832); g.fill();
      g.rotate(ha); // the tail hangs in world space
      const bx = -rx * 0.95, by = ry * 0.35;
      let px = bx * Math.cos(ha) + by * Math.sin(ha), py = -bx * Math.sin(ha) + by * Math.cos(ha);
      let q = -0.5 + (P.sway || 0) * 0.5;
      for (let s = 0; s < 4; s++) {
        const nx2 = px - 0.045 * H * Math.cos(q), ny2 = py - 0.045 * H * Math.sin(q);
        taper(px, py, 0.026 * k * (1 - s * 0.14), nx2, ny2, 0.026 * k * (1 - (s + 1) * 0.14));
        px = nx2; py = ny2; q += 0.45;
      }
    }
    g.restore();

    // near side over the body
    drawLeg(1);
    drawArm(arms[1]);
    // things in the hands
    if (c.bag === 'briefcase') {
      const m = arms[0];
      g.fillRect(m.hx - 0.17, m.hy - 0.3, 0.34, 0.25);
      taper(m.hx - 0.07, m.hy - 0.03, 0.01, m.hx + 0.07, m.hy - 0.03, 0.01);
    }
    if (P.can) {
      const m = arms[1];
      taper(m.hx + 0.02, m.hy - 0.03, 0.026, m.hx + 0.02, m.hy + 0.06, 0.026);
    }
    g.restore();
  }

  // poses: la/lk thigh angle and knee flex, aa/ae shoulder angle and elbow flex (index 1 is the near side)
  const stand = () => ({ la: [0.02, -0.02], lk: [0.06, 0.05], aa: [0.06, -0.05], ae: [0.15, 0.2], lean: 0.02, head: 0, sway: 0, drop: 0, can: false });
  function framePose(c, f) {
    const P = stand();
    if (f < 8) {
      const ph = f * Math.PI / 4, s = Math.sin(ph), co = Math.cos(ph), ls = c.kid ? 0.5 : 0.46;
      P.la = [ls * s, -ls * s];
      P.lk = [0.1 + 0.8 * Math.max(0, co), 0.1 + 0.8 * Math.max(0, -co)];
      P.aa = [-0.42 * s, 0.42 * s];
      if (c.bag === 'briefcase') P.aa[0] = 0.04 - 0.08 * s;
      P.ae = [0.2 + 0.35 * Math.max(0, s), 0.2 + 0.35 * Math.max(0, -s)];
      P.lean = c.lean; P.sway = co;
    } else if (f === 9) {          // reach to the machine buttons
      P.aa[1] = 1.5; P.ae[1] = 0.12; P.lean = 0.08;
    } else if (f === 10) {         // bend to the tray
      P.la = [1.05, 0.95]; P.lk = [1.9, 1.8]; P.lean = 0.75; P.head = -0.25;
      P.aa[1] = 0.85; P.ae[1] = 0.5; P.aa[0] = 0.5; P.ae[0] = 0.3; P.drop = 0.1; P.can = true;
    } else if (f === 11) {         // sip
      P.aa[1] = 0.9; P.ae[1] = 1.95; P.head = -0.18; P.lean = -0.03; P.can = true;
    } else if (f === 12) {         // browse the stall
      P.lean = 0.12; P.head = 0.1; P.aa[1] = 0.5; P.ae[1] = 0.9; P.sway = 0.2;
    }
    return P;
  }

  function buildAtlas(c) {
    const cv = document.createElement('canvas');
    cv.width = CW * COLS; cv.height = CH * ROWS;
    const a = cv.getContext('2d');
    const t1 = document.createElement('canvas'), t2 = document.createElement('canvas');
    t1.width = t2.width = CW; t1.height = t2.height = CH;
    const g1 = t1.getContext('2d'), g2 = t2.getContext('2d');
    for (let f = 0; f < 13; f++) {
      const P = framePose(c, f);
      g1.setTransform(1, 0, 0, 1, 0, 0); g1.clearRect(0, 0, CW, CH);
      g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, CW, CH);
      drawFigure(g1, c, P, INK, FAR);
      drawFigure(g2, c, P, RIM, RIM);
      // a soft top-to-bottom tone inside the shape, then the legs thin out a little like a ghost
      g1.setTransform(1, 0, 0, 1, 0, 0);
      g1.globalCompositeOperation = 'source-atop';
      const tone = g1.createLinearGradient(0, 40, 0, CH);
      tone.addColorStop(0, 'rgba(52,28,30,0.35)'); tone.addColorStop(1, 'rgba(98,62,60,0.45)');
      g1.fillStyle = tone; g1.fillRect(0, 0, CW, CH);
      for (const layer of [g1, g2]) {
        layer.setTransform(1, 0, 0, 1, 0, 0);
        layer.globalCompositeOperation = 'destination-out';
        const fadeLegs = layer.createLinearGradient(0, GY - 80, 0, GY + 6);
        fadeLegs.addColorStop(0, 'rgba(0,0,0,0)'); fadeLegs.addColorStop(1, 'rgba(0,0,0,0.5)');
        layer.fillStyle = fadeLegs; layer.fillRect(0, 0, CW, CH);
        layer.globalCompositeOperation = 'source-over';
      }
      g1.globalCompositeOperation = 'source-over';
      const x = (f % COLS) * CW, y = Math.floor(f / COLS) * CH;
      a.save();
      // glow all round, a brighter edge up and to one side, then the dark body on top
      a.filter = 'blur(5px)'; a.globalAlpha = 0.35;
      a.drawImage(t2, x, y);
      a.filter = 'blur(1px)'; a.globalAlpha = 0.6;
      a.drawImage(t2, x + 2, y - 2);
      a.filter = 'blur(0.6px)'; a.globalAlpha = 1;
      a.drawImage(t1, x, y);
      a.restore();
    }
    const tex = new T.CanvasTexture(cv);
    tex.colorSpace = T.SRGBColorSpace;
    tex.repeat.set(1 / COLS, 1 / ROWS);
    tex.anisotropy = 4;
    return { tex, cv };
  }
  const atlases = CHARS.map(buildAtlas);
  root.userData.atlas = atlases.map((a) => a.cv);

  /* ---------- figures: a yaw-only billboard plus a soft contact shadow ---------- */
  const quad = new T.PlaneGeometry(CW / S, CH / S);
  quad.translate(0, CH / S / 2 - (CH - GY) / S, 0);
  const blobTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  })();
  const blobGeo = new T.PlaneGeometry(0.9, 0.45);
  const blobMat = new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  const OPACITY = 0.97;

  function makePerson(ci) {
    const mat = new T.MeshBasicMaterial({
      map: atlases[ci].tex, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: T.DoubleSide, opacity: 0,
    });
    const mesh = new T.Mesh(quad, mat);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    const shadow = new T.Mesh(blobGeo, blobMat);
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.012; shadow.renderOrder = 2; shadow.visible = false;
    root.add(mesh, shadow);
    const p = { ci, mesh, shadow, mat, tex: atlases[ci].tex, x: 0, z: 0, fx: 1, fz: 0, frame: -1, child: !!CHARS[ci].kid, period: CHARS[ci].period, lag: 0, dx: 0 };
    mesh.onBeforeRender = (r, sc, camera) => {
      const dx = camera.position.x - p.x, dz = camera.position.z - p.z;
      const yaw = clamp(Math.atan2(dx, dz), -0.85, 0.85);
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      const flip = (p.fx * cy - p.fz * sy) >= 0 ? 1 : -1;
      mesh.matrixWorld.set(cy * flip, 0, sy, p.x, 0, 1, 0, 0, -sy * flip, 0, cy, p.z, 0, 0, 0, 1);
    };
    return p;
  }

  /* ---------- who walks, and when ---------- */
  const X_FAR = 14, X_FADE = 11.5, SPEED = 1.2;
  const YAW_NEG_Z = Math.PI / 2, YAW_POS_Z = -Math.PI / 2; // facing the stall / the drink machine
  const groups = [
    // office worker buying a can at the drink machine on the left
    { side: -1, z: 1.85, stopX: -10.4, stopZ: 2.15, face: YAW_POS_Z, buy: 4.2, crouch: true, delay: 3, members: [{ ci: 0, lag: 0, dx: 0 }] },
    // student at the drink machine on the right
    { side: 1, z: 1.7, stopX: 9.3, stopZ: 2.15, face: YAW_POS_Z, buy: 4.6, crouch: true, delay: 15, members: [{ ci: 1, lag: 0, dx: 0 }] },
    // heavy man and a kid browsing the stall on the right
    { side: 1, z: 1.3, stopX: 7.6, stopZ: 0.72, face: YAW_NEG_Z, buy: 5, crouch: false, delay: 27, members: [{ ci: 2, lag: 0, dx: 0 }, { ci: 3, lag: 0.9, dx: 1.05 }] },
  ];
  for (const g of groups) {
    g.dist = X_FAR - Math.abs(g.stopX);
    g.tWalk = g.dist / SPEED;
    g.total = g.tWalk + 0.7 + g.buy + 0.7 + g.tWalk;
    g.maxLag = Math.max(...g.members.map((m) => m.lag));
    g.t0 = null;
    g.fz = g.face === YAW_POS_Z ? 1 : -1;
    g.people = g.members.map((m) => { const p = makePerson(m.ci); p.lag = m.lag; p.dx = m.dx; return p; });
  }
  const seed = (() => { let a = 7; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  const rnd = (lo, hi) => lo + (hi - lo) * seed();
  const smooth = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

  function hide(p) { p.mesh.visible = false; p.shadow.visible = false; }

  function pose(g, p, u) {
    const side = g.side;
    const T1 = g.tWalk, T2 = T1 + 0.7, T3 = T2 + g.buy, T4 = T3 + 0.7;
    const sxp = g.stopX - side * p.dx;
    const dist = X_FAR - Math.abs(sxp);
    if (u < 0 || u > g.total + g.maxLag) { hide(p); return; }
    let x, frame = 8;
    if (u < T1) x = side * (X_FAR - SPEED * u * (dist / g.dist));
    else if (u < T4) x = sxp;
    else x = side * (Math.abs(sxp) + SPEED * (u - T4));
    if (u < T1 || u >= T4) {
      const cyc = u / p.period;
      frame = Math.min(7, Math.floor((cyc - Math.floor(cyc)) * 8));
    } else if (u >= T2 && u < T3) {
      const b = u - T2;
      if (g.crouch) frame = b < 0.3 ? 8 : b < 1.4 ? 9 : b < 2.7 ? 10 : b < g.buy - 0.3 ? 11 : 8;
      else frame = b < 0.2 || b > g.buy - 0.6 ? 8 : 12;
    }
    // facing: along the lane while walking, toward the machine or stall while stopped
    if (u < T1 + 0.3) { p.fx = -side; p.fz = 0; }
    else if (u < T3 + 0.3) { p.fx = 0; p.fz = g.fz; }
    else { p.fx = side; p.fz = 0; }
    const fade = 1 - smooth((Math.abs(x) - X_FADE) / (X_FAR - X_FADE + 0.5));
    if (fade <= 0.02) { hide(p); return; }
    const zk = u < T1 ? smooth((u - (T1 - 1.8)) / 1.8) : u < T4 ? 1 : 1 - smooth((u - T4) / 1.8);
    p.x = x;
    p.z = g.z + (g.stopZ + (p.child ? 0.05 : 0) - g.z) * zk;
    p.mat.opacity = OPACITY * fade;
    if (frame !== p.frame) {
      p.frame = frame;
      p.tex.offset.set((frame % COLS) / COLS, 1 - (Math.floor(frame / COLS) + 1) / ROWS);
    }
    p.mesh.visible = true;
    p.shadow.visible = true;
    p.shadow.position.x = x; p.shadow.position.z = p.z;
    p.shadow.scale.setScalar(p.child ? 0.65 : 1);
  }

  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) {
    // one person standing at a machine, no animation
    const g = groups[0];
    pose(g, g.people[0], g.tWalk + 0.7 + 0.2);
    return { update() {} };
  }

  function update(t) {
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      if (g.t0 === null) g.t0 = t + g.delay;
      let u = t - g.t0;
      if (u > g.total + g.maxLag + 0.2) { g.t0 = t + rnd(8, 20); u = t - g.t0; }
      for (const p of g.people) pose(g, p, u - p.lag);
    }
  }
  return { update };
}
