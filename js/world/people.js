// A few evening commuters on the lane, drawn as flat shadow figures (like walkers in a shadow-play or
// ghost NPCs in a game). Each figure is an upright plane that yaws toward the camera; its silhouette
// comes from a procedural canvas atlas: side, front and back walk cycles plus stand / reach / bend /
// sip / browse poses. Which view is shown depends on the way the figure faces relative to the camera.
// They walk in from the far ends, wander across and along the lane, stop at a drink machine or stall,
// then walk back out. Never more than four figures; every point of every route is at |x| >= 5.
// buildPeople(world, ctx) returns { update(t, dt) }.

export function buildPeople(world, { T, scene }) {
  const root = new T.Group();
  root.name = 'people';
  scene.add(root);

  /* ---------- atlas drawing: everything in metres, y up, hip at the origin ---------- */
  const S = 128, CW = 192, CH = 256, GY = 245, CX = 96, COLS = 8, ROWS = 6; // px per metre, cell size, ground line, body centre
  const N = 12; // frames in one walk cycle (two steps)
  // atlas cells: side walk 0..11, then the side poses, then front and back walks each followed by a stand
  const STAND = N, REACH = N + 1, BEND = N + 2, SIP = N + 3, BROWSE = N + 4;
  const FRONT = N + 5, BACK = FRONT + N + 1, CELLS = BACK + N + 1;
  const INK = '#15100e', FAR = '#2b211d', RIM = '#e8b090'; // soft warm rim, like the low evening light on the lane
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  // tr = pelvis / waist / chest half-depth (m at 1.75 m tall), hem = coat length as a share of height
  const swing = (c) => (c.kid ? 0.5 : 0.46); // thigh swing while walking
  const CHARS = [
    { H: 1.82, tr: [0.1, 0.092, 0.112], coat: 'jacket', hem: 0.115, hair: 'short', bag: 'briefcase', fw: [0.215, 0.145, 0.155], lean: 0.05 },
    { H: 1.62, tr: [0.092, 0.07, 0.082], coat: 'skirt', hem: 0.2, hair: 'ponytail', bag: 'backpack', fw: [0.175, 0.11, 0.15], lean: 0.04 },
    { H: 1.74, tr: [0.15, 0.17, 0.15], coat: 'coat', hem: 0.24, hair: 'short', belly: true, fw: [0.245, 0.23, 0.205], lean: 0.03 },
    { H: 1.15, tr: [0.115, 0.108, 0.115], hs: 1.3, hair: 'cap', bag: 'rucksack', fw: [0.15, 0.115, 0.12], lean: 0.04, kid: true },
  ];

  // a case hanging from a hand at (x, y): the handle loops through the fingers, w is its half width
  function briefcase(g, x, y, w) {
    g.strokeStyle = g.fillStyle; g.lineWidth = 0.022;
    g.beginPath(); g.ellipse(x, y - 0.045, Math.min(0.055, w * 0.7), 0.045, 0, 0, 6.2832); g.stroke();
    g.beginPath(); g.roundRect(x - w, y - 0.32, w * 2, 0.25, 0.025); g.fill();
  }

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
    g.translate(P.drop ? -0.18 : 0, hipY); // bending reaches far forward: shift back to fit the cell

    const L = P.lean, sL = Math.sin(L), cL = Math.cos(L);
    const tp = (t, o) => [t * sL + o * cL, t * cL - o * sL];
    const R = [c.tr[0] * k, c.tr[1] * k, c.tr[2] * k];
    const sh = tp(TOR, 0);
    const drawLeg = (i) => {
      const l = legs[i], r0 = 0.092 * k * bb, r1 = 0.062 * k * bb, r2 = 0.042 * k * bb;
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
    taper(sh[0], sh[1], 0.047 * k, nx, ny, 0.038 * k);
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
      // while bending for the can the case is set down behind, so it stays inside the atlas cell
      const m = P.drop ? { hx: -0.36, hy: 0.31 - hipY } : arms[0];
      briefcase(g, m.hx, m.hy, 0.17);
    }
    if (P.can) {
      const m = arms[1];
      taper(m.hx + 0.02, m.hy - 0.03, 0.026, m.hx + 0.02, m.hy + 0.06, 0.026);
    }
    g.restore();
  }

  // Front and back views. ph is the walk phase (null = standing). Character space: f = forward,
  // lat = the character's own right; on screen the right hand is on the viewer's left from the front.
  // A little height is added for depth (nearer = lower on screen, as the camera looks down on the lane),
  // which also keeps the planted foot still while the whole plane travels toward or away from the camera.
  function drawFacing(g, c, ph, back, near, far) {
    const H = c.H, k = H / 1.75, hs = c.hs || 1, m = back ? 1 : -1, walking = ph !== null;
    const TH = 0.245 * H, SH = 0.25 * H, TOR = 0.3 * H, UA = 0.17 * H, FA = 0.15 * H;
    const [sw, ww, hw] = c.fw;
    const DEPTH = 0.13 * m; // screen height per metre of forward offset
    const disc = (x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill(); };
    const oval = (x, y, rx, ry, a = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 6.2832); g.fill(); };
    const taper = (x1, y1, r1, x2, y2, r2) => {
      disc(x1, y1, r1); disc(x2, y2, r2);
      const dx = x2 - x1, dy = y2 - y1, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      g.beginPath();
      g.moveTo(x1 + nx * r1, y1 + ny * r1); g.lineTo(x2 + nx * r2, y2 + ny * r2);
      g.lineTo(x2 - nx * r2, y2 - ny * r2); g.lineTo(x1 - nx * r1, y1 - ny * r1);
      g.closePath(); g.fill();
    };
    const sn = walking ? Math.sin(ph) : 0, cs = walking ? Math.cos(ph) : 0;
    const ls = walking ? swing(c) : 0;
    const legs = [1, -1].map((side) => { // right leg, then left (half a cycle later)
      const s = side * sn, co = side * cs;
      const a = ls * s, flex = walking ? 0.1 + 0.8 * Math.max(0, co) : 0.05;
      const lift = Math.max(0, co) * (walking ? 1 : 0);
      const knee = { f: TH * Math.sin(a), y: -TH * Math.cos(a) };
      const ank = { f: knee.f + SH * Math.sin(a - flex), y: knee.y - SH * Math.cos(a - flex) };
      const toe = back ? -0.012 * lift : 0.022 + 0.018 * lift; // the shoe tip below the ankle
      const y = ank.y + ank.f * DEPTH + lift * 0.04 * k;      // ankle height on screen, from the hip
      return { side, knee, ank, lift, toe, y, depth: ank.f, bottom: y - (Math.max(0, toe) + 0.044) * k };
    });
    const hipY = -Math.min(legs[0].bottom, legs[1].bottom); // the lower shoe always rests on the ground
    const shift = -m * cs * 0.038 * k;              // hips move over the planted leg
    const tilt = -m * cs * 0.022 * k;              // and the swinging side drops
    g.save();
    g.setTransform(S, 0, 0, -S, CX, GY);
    g.translate(0, hipY);

    const drawLeg = (l) => {
      const sx = l.side * m;
      const grow = 1 + 0.16 * l.depth * -m;        // the nearer leg is a touch larger
      const hx = shift + sx * hw * 0.55, hy = sx * -tilt;
      const kx = shift * 0.5 + sx * (hw * 0.55 + 0.022 * l.lift), ky = l.knee.y + l.knee.f * DEPTH;
      const ax = sx * (hw * 0.55 + 0.006), ay = l.y;
      const cx = kx + (ax - kx) * 0.3 + sx * 0.004, cy = ky + (ay - ky) * 0.3; // fullest part of the calf
      taper(hx, hy - 0.02, 0.087 * k, kx, ky, 0.054 * k * grow);
      taper(kx, ky, 0.052 * k * grow, cx, cy, 0.058 * k * grow);
      taper(cx, cy, 0.058 * k * grow, ax, ay, 0.033 * k * grow);
      // shoes: toes toward the viewer from the front, the heel from behind
      taper(ax, ay, 0.036 * k, ax + sx * 0.01, ay - l.toe * k, 0.04 * k);
      oval(ax + sx * 0.014, ay - (l.toe + 0.008) * k, 0.056 * k * grow, 0.036 * k * grow);
    };
    const shY = TOR - 0.055 * k, chest = shift * 0.35;
    const drawArm = (side, fwd) => {
      const sx = side * m;
      const x0 = chest + sx * (sw - 0.042 * k), y0 = shY - 0.045 * k - sx * -tilt * 0.8;
      const carrying = c.bag === 'briefcase' && side > 0;
      const a = carrying ? fwd * 0.12 : fwd * 0.5;                // shoulder angle
      const e = a + (walking ? 0.15 + 0.5 * Math.max(0, fwd) : 0.12); // forearm
      const fe = UA * Math.sin(a), fh = fe + FA * Math.sin(e);
      // a forward hand comes in across the body, a trailing one swings out
      const ex = x0 + sx * (0.072 * k - 0.025 * Math.max(0, fwd) + 0.02 * Math.max(0, -fwd)), ey = y0 - UA * Math.cos(a) * 0.98 + fe * DEPTH;
      const hx = ex + sx * (0.014 - 0.085 * Math.max(0, fwd) + 0.04 * Math.max(0, -fwd)) * k;
      const hy = ey - FA * Math.cos(e) * 0.95 + fh * DEPTH * 0.6 + Math.max(0, fwd) * 0.035 * k;
      const r = 0.046 * k;
      taper(x0, y0, r * 1.1, ex, ey, r * 0.85);
      taper(ex, ey, r * 0.85, hx, hy, r * 0.62);
      if (carrying) briefcase(g, hx, hy - 0.02 * k, 0.07); // seen end on
      oval(hx, hy - 0.028 * k, r * 0.7, r * 0.95);
    };
    // forward-ness of each arm (opposite to its own leg), and draw order by distance from the viewer
    const arms = [{ side: 1, fwd: -sn }, { side: -1, fwd: sn }];
    const nearness = (v) => -m * v; // front view: forward is nearer; back view: forward is farther
    const order = legs.slice().sort((a, b) => nearness(a.depth) - nearness(b.depth));
    const behind = arms.filter((a) => nearness(a.fwd) < 0), before = arms.filter((a) => nearness(a.fwd) >= 0);

    g.fillStyle = far;
    behind.forEach((a) => drawArm(a.side, a.fwd));
    drawLeg(order[0]);
    g.fillStyle = near;
    drawLeg(order[1]);

    // torso: shoulders, waist, hips with a soft curve between them
    const tl = -m * -cs * 0.016 * k; // shoulders tilt against the hips
    g.beginPath();
    g.moveTo(shift - hw, tilt - 0.03);
    g.quadraticCurveTo(shift * 0.7 - ww, TOR * 0.36, chest - sw * 0.93, TOR * 0.68 + tl);
    // rounded shoulders that slope up into the neck
    g.quadraticCurveTo(chest - sw * 1.04, TOR * 0.9 + tl, chest - sw * 0.7, TOR * 0.95 + tl * 0.6);
    g.quadraticCurveTo(chest - 0.07 * k, TOR, chest - 0.052 * k, TOR + 0.045 * k);
    g.lineTo(chest + 0.052 * k, TOR + 0.045 * k);
    g.quadraticCurveTo(chest + 0.07 * k, TOR, chest + sw * 0.7, TOR * 0.95 - tl * 0.6);
    g.quadraticCurveTo(chest + sw * 1.04, TOR * 0.9 - tl, chest + sw * 0.93, TOR * 0.68 - tl);
    g.quadraticCurveTo(shift * 0.7 + ww, TOR * 0.36, shift + hw, -tilt - 0.03);
    g.quadraticCurveTo(shift, -0.11 * k, shift - hw, tilt - 0.03);
    g.closePath(); g.fill();
    if (c.belly) oval(shift * 0.8, TOR * 0.3, ww * 1.03, 0.19 * k);
    if (c.coat) {
      const hem = -c.hem * H;
      const top = c.coat === 'skirt' ? 0.08 : c.coat === 'jacket' ? 0.3 * TOR : 0.6 * TOR;
      const wd = c.coat === 'skirt' ? ww + 0.012 : ww + 0.008;
      const flare = c.coat === 'skirt' ? hw * 1.45 : c.coat === 'jacket' ? hw * 1.05 : hw * 1.22;
      const drift = shift * 0.6 + sn * 0.018 * k;
      g.beginPath();
      g.moveTo(shift * 0.6 - wd, top);
      g.quadraticCurveTo(shift - hw * 1.06, 0, drift - flare, hem + tilt * 0.5);
      g.quadraticCurveTo(drift, hem - 0.025 * k, drift + flare, hem - tilt * 0.5);
      g.quadraticCurveTo(shift + hw * 1.06, 0, shift * 0.6 + wd, top);
      g.closePath(); g.fill();
    }
    before.forEach((a) => drawArm(a.side, a.fwd));

    // bags: a pack covers the back; from the front only its sides and straps show
    if (c.bag === 'backpack' || c.bag === 'rucksack') {
      const w = sw * (back ? 0.8 : 1.08), y = TOR * 0.6, h = TOR * (back ? 0.33 : 0.24);
      g.fillStyle = back ? far : near;
      g.beginPath(); g.roundRect(chest - w, y - h, w * 2, h * 2, 0.07 * k); g.fill();
      g.fillStyle = near;
    }

    // neck and head, following the body a little late
    const hx0 = shift * 0.2, ny = TOR + 0.042 * H;
    const rx = 0.047 * H * hs, ry = 0.063 * H * hs, hy0 = ny + ry * 0.92;
    taper(chest, TOR - 0.01, 0.056 * k, hx0, ny + 0.03 * k, 0.047 * k);
    g.save();
    g.translate(hx0, hy0);
    const tail = () => { // ponytail: a short chain that swings with the steps
      let px = back ? 0 : rx * 0.7, py = back ? ry * 0.45 : ry * 0.5, a = back ? 0 : 0.75;
      for (let s = 0; s < 4; s++) {
        const nx = px + 0.043 * H * Math.sin(a), ny2 = py - 0.043 * H * Math.cos(a);
        taper(px, py, 0.028 * k * (1 - s * 0.13), nx, ny2, 0.028 * k * (1 - (s + 1) * 0.13));
        px = nx; py = ny2; a = a * 0.5 + sn * 0.3 * (s / 3);
      }
    };
    if (c.hair === 'ponytail' && !back) tail();
    oval(0, ry * 0.08, rx, ry * 0.92);
    oval(0, -ry * 0.3, rx * 0.72, ry * 0.7);                                                     // jaw and chin
    oval(-rx * 0.96, -ry * 0.1, 0.007 * H * hs, 0.014 * H * hs); oval(rx * 0.96, -ry * 0.1, 0.007 * H * hs, 0.014 * H * hs); // ears
    if (c.hair === 'short') oval(0, ry * 0.14, rx * 1.08, ry * 0.98);
    if (c.hair === 'ponytail') { oval(0, ry * 0.08, rx * 1.16, ry * 1.04); if (back) { g.fillStyle = far; tail(); g.fillStyle = near; } }
    if (c.hair === 'cap') {
      oval(0, ry * 0.24, rx * 1.12, ry * 0.9);
      if (!back) oval(0, ry * 0.34, rx * 1.42, ry * 0.19);
    }
    g.restore();
    g.restore();
  }

  // poses: la/lk thigh angle and knee flex, aa/ae shoulder angle and elbow flex (index 1 is the near side)
  const stand = () => ({ la: [0.02, -0.02], lk: [0.06, 0.05], aa: [0.06, -0.05], ae: [0.15, 0.2], lean: 0.02, head: 0, sway: 0, drop: 0, can: false });
  function framePose(c, f) {
    const P = stand();
    if (f < N) {
      const ph = (f * 6.2832) / N, s = Math.sin(ph), co = Math.cos(ph), ls = swing(c);
      P.la = [ls * s, -ls * s];
      P.lk = [0.1 + 0.8 * Math.max(0, co), 0.1 + 0.8 * Math.max(0, -co)];
      P.aa = [-0.42 * s, 0.42 * s];
      if (c.bag === 'briefcase') P.aa[0] = 0.04 - 0.08 * s;
      P.ae = [0.2 + 0.35 * Math.max(0, s), 0.2 + 0.35 * Math.max(0, -s)];
      P.lean = c.lean; P.sway = co;
    } else if (f === REACH) {          // reach to the machine buttons
      P.aa[1] = 1.5; P.ae[1] = 0.12; P.lean = 0.08;
    } else if (f === BEND) {         // bend to the tray
      P.la = [1.05, 0.95]; P.lk = [1.9, 1.8]; P.lean = 0.75; P.head = -0.25;
      P.aa[1] = 0.85; P.ae[1] = 0.5; P.aa[0] = 0.5; P.ae[0] = 0.3; P.drop = 0.1; P.can = true;
    } else if (f === SIP) {         // sip
      P.aa[1] = 0.9; P.ae[1] = 1.95; P.head = -0.18; P.lean = -0.03; P.can = true;
    } else if (f === BROWSE) {         // browse the stall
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
    for (let f = 0; f < CELLS; f++) {
      g1.setTransform(1, 0, 0, 1, 0, 0); g1.clearRect(0, 0, CW, CH);
      g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, CW, CH);
      if (f < FRONT) {
        const P = framePose(c, f);
        drawFigure(g1, c, P, INK, FAR);
        drawFigure(g2, c, P, RIM, RIM);
      } else {
        const back = f >= BACK, i = f - (back ? BACK : FRONT), ph = i < N ? (i * 6.2832) / N : null;
        drawFacing(g1, c, ph, back, INK, FAR);
        drawFacing(g2, c, ph, back, RIM, RIM);
      }
      // a soft top-to-bottom tone inside the shape, then the legs thin out a little like a ghost
      g1.setTransform(1, 0, 0, 1, 0, 0);
      g1.globalCompositeOperation = 'source-atop';
      const tone = g1.createLinearGradient(0, 32, 0, CH);
      tone.addColorStop(0, 'rgba(52,28,30,0.35)'); tone.addColorStop(1, 'rgba(98,62,60,0.45)');
      g1.fillStyle = tone; g1.fillRect(0, 0, CW, CH);
      for (const layer of [g1, g2]) {
        layer.setTransform(1, 0, 0, 1, 0, 0);
        layer.globalCompositeOperation = 'destination-out';
        const fadeLegs = layer.createLinearGradient(0, GY - 64, 0, GY + 5);
        fadeLegs.addColorStop(0, 'rgba(0,0,0,0)'); fadeLegs.addColorStop(1, 'rgba(0,0,0,0.22)');
        layer.fillStyle = fadeLegs; layer.fillRect(0, 0, CW, CH);
        layer.globalCompositeOperation = 'source-over';
      }
      g1.globalCompositeOperation = 'source-over';
      const x = (f % COLS) * CW, y = Math.floor(f / COLS) * CH;
      a.save();
      // glow all round, a brighter edge up and to one side, then the dark body on top
      a.filter = 'blur(4px)'; a.globalAlpha = 0.18;
      a.drawImage(t2, x, y);
      a.filter = 'blur(1px)'; a.globalAlpha = 0.32;
      a.drawImage(t2, x + 1, y - 1);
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
    gr.addColorStop(0, 'rgba(0,0,0,0.72)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  })();
  const blobGeo = new T.PlaneGeometry(0.85, 0.5);
  const blobMat = new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false });
  const OPACITY = 0.97;
  // close to the camera a figure turns see-through, so it never walls off the view
  const NEAR = 5, CLEAR = 8, NEAR_OPACITY = 0.45; // metres, metres, share of OPACITY

  const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  const SIDE = 0, TOWARD = 1, AWAY = 2;
  // at midnight the street is shut and nobody is about. The clock lives in street.time (daytime.js),
  // which main.js hangs on window.__kitbag; open fades the figures out as the hour turns
  const shut = () => window.__kitbag?.street?.time?.get() === 'midnight';
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let open = 1;

  function makePerson(ci) {
    const c = CHARS[ci];
    const tex = atlases[ci].tex.clone(); // shares the image; only the cell offset differs
    const mat = new T.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: T.DoubleSide, opacity: 0,
    });
    const mesh = new T.Mesh(quad, mat);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    const shadow = new T.Mesh(blobGeo, blobMat.clone()); // its own, to fade with its figure
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.022; shadow.renderOrder = 2; shadow.visible = false;
    root.add(mesh, shadow);
    // stride = ground covered by one walk cycle, from the leg length and swing, so the feet do not slide
    const stride = 4 * 0.495 * c.H * Math.sin(swing(c));
    const p = { mesh, shadow, mat, tex, x: 0, z: 0, fx: 1, fz: 0, walk: -1, act: -1, view: SIDE, child: !!c.kid, stride, fresh: true, fade: 0 };
    mesh.onBeforeRender = (r, sc, camera) => {
      const dx = camera.position.x - p.x, dz = camera.position.z - p.z;
      const len = Math.hypot(dx, dz) || 1;
      const close = NEAR_OPACITY + (1 - NEAR_OPACITY) * smooth((len - NEAR) / (CLEAR - NEAR));
      const out = reduced ? (shut() ? 0 : 1) : open; // no update() runs under reduced motion
      mat.opacity = OPACITY * p.fade * close * out;
      shadow.material.opacity = p.fade * out; // the contact shadow stays, so the feet stay grounded
      const sy = dx / len, cy = dz / len; // the plane always faces the camera
      // how much the figure faces the camera: 1 = straight at it, -1 = straight away
      const toward = p.fx * sy + p.fz * cy;
      // hysteresis: switch to front/back inside 45 degrees, back to the side view outside 59 degrees
      if (p.act >= 0) p.view = SIDE;
      else if (toward > 0.71) p.view = TOWARD;
      else if (toward < -0.71) p.view = AWAY;
      else if (Math.abs(toward) < 0.52) p.view = SIDE;
      const still = p.walk < 0;
      let cell;
      if (p.act >= 0) cell = p.act;
      else if (p.view === SIDE) cell = still ? STAND : p.walk;
      else cell = (p.view === TOWARD ? FRONT : BACK) + (still ? N : p.walk);
      p.tex.offset.set((cell % COLS) / COLS, 1 - (Math.floor(cell / COLS) + 1) / ROWS);
      const flip = p.view !== SIDE || p.fx * cy - p.fz * sy >= 0 ? 1 : -1;
      mesh.matrixWorld.set(cy * flip, 0, sy, p.x, 0, 1, 0, 0, -sy * flip, 0, cy, p.z, 0, 0, 0, 1);
    };
    return p;
  }

  /* ---------- who walks where ---------- */
  // Points are [distance from the middle of the lane, z]. The open lane is about z 0.8 .. 2.3: the shop
  // things sit below that, the carts and drink machines by the railing above it. A stop may add how long,
  // which way to face ('shop' = -Z, 'rail' = +Z, 'in' = toward the middle) and what to do there.
  const X_FAR = 14, X_FADE = 11.5, SPEED = 1.15;
  const stop = (x, z, wait, face, act) => [x, z, wait, face, act];
  const groups = [
    // office worker: a can from the drink machine on the left, a look at a shop, and home again
    { side: -1, delay: 2, members: [{ ci: 0, route: [
      [14, 1.9], [11.6, 1.9], stop(10.4, 2.15, 5.6, 'rail', 'buy'), [9.6, 0.95], [6.4, 0.95], stop(5.6, 1.05, 2.2, 'shop'),
      [5.3, 2.1], [8.6, 2.1], [9.6, 1.4], [14, 1.4]] }] },
    // student: walks down the shop side, crosses to the drink machine on the right, wanders on
    { side: 1, delay: 9, members: [{ ci: 1, route: [
      [14, 1.15], [8.2, 1.15], [8.2, 2.15], stop(9.3, 2.15, 6, 'rail', 'buy'), [7.6, 1.9], [5.4, 1.9], stop(5, 1.8, 1.6, 'in'),
      [5, 0.95], [9.4, 0.95], [10.4, 1.7], [14, 1.7]] }] },
    // heavy man and a kid browsing the stall on the right
    { side: 1, delay: 30, members: [
      { ci: 2, route: [
        [14, 1.3], [8.6, 1.3], stop(7.7, 0.8, 6.4, 'shop', 'browse'), [6.8, 1.45], [5.4, 1.45], stop(5.1, 1.55, 1.8, 'in'),
        [5.2, 2.2], [14, 2.2]] },
      { ci: 3, lag: 0.5, route: [
        [14, 1.85], [8.2, 1.85], stop(6.75, 0.9, 6.4, 'shop', 'browse'), [6, 1.9], [4.9, 1.95], stop(4.7, 2, 1.8, 'in'),
        [5.6, 1.75], [8, 1.75], [14, 1.85]] },
    ] },
  ];

  // turn a route into timed legs: walks at SPEED, and waits
  function timeline(side, route) {
    const legs = [];
    let t = 0, d = 0, prev = null;
    for (const [ax, z, wait, face, act] of route) {
      const x = side * ax;
      if (prev) {
        const len = Math.hypot(x - prev[0], z - prev[1]);
        legs.push({ t0: t, t1: t + len / SPEED, x0: prev[0], z0: prev[1], x, z, d, len });
        t += len / SPEED; d += len;
      }
      if (wait) {
        const f = face === 'shop' ? [0, -1] : face === 'rail' ? [0, 1] : [-side, 0];
        legs.push({ t0: t, t1: t + wait, x0: x, z0: z, x, z, d, len: 0, wait, face: f, act });
        t += wait;
      }
      prev = [x, z];
    }
    return { legs, total: t };
  }

  for (const g of groups) {
    g.t0 = null;
    g.people = g.members.map((m) => Object.assign(makePerson(m.ci), { lag: m.lag || 0 }, timeline(g.side, m.route)));
    g.total = Math.max(...g.people.map((p) => p.total + p.lag));
  }
  const seed = (() => { let a = 7; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  const rnd = (lo, hi) => lo + (hi - lo) * seed();

  function actionAt(leg, b) {
    if (leg.act === 'buy') {
      const s = b - 0.7, buy = leg.wait - 1.4; // a beat to turn before and after
      return s < 0.3 || s > buy - 0.3 ? -1 : s < 1.4 ? REACH : s < 2.7 ? BEND : SIP;
    }
    if (leg.act === 'browse') return b < 0.9 || b > leg.wait - 1.3 ? -1 : BROWSE;
    return -1;
  }

  function place(p, u, dt) {
    if (u < 0 || u >= p.total) { p.mesh.visible = false; p.shadow.visible = false; p.fresh = true; return; }
    const leg = p.legs.find((l) => u < l.t1);
    let fx, fz;
    if (leg.wait) {
      p.x = leg.x; p.z = leg.z;
      p.walk = -1; p.act = actionAt(leg, u - leg.t0);
      [fx, fz] = leg.face;
    } else {
      const k = (u - leg.t0) / (leg.t1 - leg.t0);
      p.x = leg.x0 + (leg.x - leg.x0) * k;
      p.z = leg.z0 + (leg.z - leg.z0) * k;
      const cyc = (leg.d + leg.len * k) / p.stride;
      p.walk = Math.floor((cyc - Math.floor(cyc)) * N) % N;
      p.act = -1;
      fx = (leg.x - leg.x0) / leg.len; fz = (leg.z - leg.z0) / leg.len;
    }
    // turn smoothly toward the new heading, so corners pass through the views in order
    if (p.fresh) { p.fx = fx; p.fz = fz; p.fresh = false; }
    else {
      const now = Math.atan2(p.fz, p.fx);
      let diff = Math.atan2(fz, fx) - now;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      const a = now + diff * Math.min(1, dt * 9);
      p.fx = Math.cos(a); p.fz = Math.sin(a);
    }
    const fade = 1 - smooth((Math.abs(p.x) - X_FADE) / (X_FAR - X_FADE));
    p.fade = fade;
    p.mat.opacity = OPACITY * fade;
    p.mesh.visible = p.shadow.visible = fade > 0.02;
    p.shadow.position.x = p.x; p.shadow.position.z = p.z;
    p.shadow.scale.setScalar(p.child ? 0.65 : 1);
  }

  if (reduced) {
    // one person standing at a machine, no animation
    const p = groups[0].people[0];
    const at = p.legs.find((l) => l.wait);
    place(p, at.t0 + 0.2, 0);
    return { update() {} };
  }

  let last = null;
  function update(t) {
    const dt = last === null ? 0 : clamp(t - last, 0, 0.1);
    const first = last === null;
    last = t;
    open = !shut() ? 1 : first ? 0 : Math.max(0, open - dt / 1.5);
    if (!open) {
      for (const g of groups) {
        g.t0 = null; // when the street reopens they walk in from the far ends again
        for (const p of g.people) { p.mesh.visible = p.shadow.visible = false; p.fresh = true; }
      }
      return;
    }
    for (const g of groups) {
      if (g.t0 === null) g.t0 = t + g.delay;
      if (t - g.t0 > g.total + 0.2) g.t0 = t + rnd(6, 16);
      for (const p of g.people) place(p, t - g.t0 - p.lag, dt);
    }
  }
  return { update };
}
