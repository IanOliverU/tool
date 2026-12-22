// The floor: relief and shine of the paving slabs, cracks in their colour, and one painted map of
// the whole lane (R = ground-in dirt, G = damp, B = moss) so that no two stretches look alike.
import { T, LAYOUT, random, tex } from './kit.js';

const PI = Math.PI;

/** A wandering crack from (x, y), with the odd branch. */
function crack(g, r, x, y, a, len, width) {
  g.lineWidth = width;
  g.beginPath(); g.moveTo(x, y);
  for (let d = 0; d < len; d += 9) {
    a += (r() - 0.5) * 1.1;
    x += Math.cos(a) * 9; y += Math.sin(a) * 9;
    g.lineTo(x, y);
    if (r() < 0.08 && width > 0.9) { g.stroke(); crack(g, r, x, y, a + (r() < 0.5 ? 1 : -1), len * 0.3, width * 0.6); g.lineWidth = width; g.beginPath(); g.moveTo(x, y); }
  }
  g.stroke();
}

/** Extra wear painted over the slabs' colour canvas (S x S, tiles of tw x th). */
export function dressPaving(g, S, tiles, tw, th) {
  const r = random(1201);
  g.save();
  for (const t of tiles) {
    // dirt packed into the joints
    g.strokeStyle = `rgba(24,18,12,${0.28 + r() * 0.4})`; g.lineWidth = 2 + r() * 2.5;
    g.strokeRect(t.x + 1, t.y + 1, tw - 2, th - 2);
    if (r() < 0.2) { // a knocked-off corner
      const cx = t.x + (r() < 0.5 ? 3 : tw - 3), cy = t.y + (r() < 0.5 ? 3 : th - 3), s = 6 + r() * 12;
      g.fillStyle = 'rgba(38,30,22,.75)';
      g.beginPath(); g.moveTo(cx - s, cy); g.lineTo(cx, cy - s * 0.8); g.lineTo(cx + s * 0.8, cy + s * 0.2); g.lineTo(cx, cy + s); g.fill();
    }
  }
  // exposed aggregate
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = ['rgba(215,200,178,.5)', 'rgba(32,27,22,.5)', 'rgba(150,110,82,.45)', 'rgba(120,128,130,.4)'][(r() * 4) | 0];
    g.beginPath(); g.arc(r() * S, r() * S, 0.7 + r() * r() * 2.6, 0, PI * 2); g.fill();
  }
  g.strokeStyle = 'rgba(22,16,12,.55)';
  for (let i = 0; i < 6; i++) crack(g, r, 60 + r() * (S - 120), 60 + r() * (S - 120), r() * 6.28, 60 + r() * 150, 1.6);
  g.restore();
}

/** Normal and roughness maps of the slabs, worked out from a height field so every slab sits a little askew. */
export function pavingMaps(S, tiles, tw, th) {
  const N = 512, k = N / S, r = random(77);
  const h = new Float32Array(N * N).fill(-1.6); // the joints
  const rough = new Uint8ClampedArray(N * N).fill(245);
  for (const t of tiles) {
    const tx = (r() - 0.5) * 2.2, ty = (r() - 0.5) * 2.2, lift = (r() - 0.5) * 0.7, gloss = 165 + t.warm * 60;
    const x0 = Math.round((t.x + 3) * k), x1 = Math.round((t.x + tw - 3) * k);
    const y0 = Math.round((t.y + 3) * k), y1 = Math.round((t.y + th - 3) * k);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (((y % N) + N) % N) * N + (((x % N) + N) % N);
        const edge = Math.min(x - x0, x1 - 1 - x, y - y0, y1 - 1 - y);
        const bevel = Math.min(1, (edge + 0.5) / 4);
        h[i] = -1.6 + (1.6 + lift + tx * ((x - x0) / (x1 - x0) - 0.5) + ty * ((y - y0) / (y1 - y0) - 0.5)) * Math.sqrt(bevel);
        rough[i] = gloss + (1 - bevel) * 50;
      }
    }
  }
  for (let i = 0; i < N * N; i++) { h[i] += (r() - 0.5) * 0.5; rough[i] += (r() - 0.5) * 44; }
  const canvas = (put) => tex(N, N, (g) => {
    const out = g.createImageData(N, N);
    put(out.data);
    g.putImageData(out, 0, 0);
  }, { data: true });
  const normal = canvas((d) => {
    for (let y = 0; y < N; y++) {
      const up = ((y + N - 1) % N) * N, down = ((y + 1) % N) * N, row = y * N;
      for (let x = 0; x < N; x++) {
        const nx = (h[row + ((x + N - 1) % N)] - h[row + ((x + 1) % N)]) * 0.55;
        const ny = (h[down + x] - h[up + x]) * 0.55;
        const len = Math.sqrt(nx * nx + ny * ny + 1), i = (row + x) * 4;
        d[i] = (nx / len) * 127.5 + 127.5; d[i + 1] = (ny / len) * 127.5 + 127.5; d[i + 2] = (1 / len) * 127.5 + 127.5; d[i + 3] = 255;
      }
    }
  });
  const roughness = canvas((d) => {
    for (let i = 0; i < N * N; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = rough[i]; d[i * 4 + 3] = 255; }
  });
  return { normal, roughness };
}

/** The painted map of the whole floor: 40 m by 4.2 m, from the stall fronts (top) to the open edge. */
export function laneMap() {
  const W = 2048, H = 256, z0 = -0.7, depth = 4.2;
  const px = (x) => (x - LAYOUT.x0) / (LAYOUT.x1 - LAYOUT.x0) * W;
  const pz = (z) => (z - z0) / depth * H;
  const r = random(3301);
  const t = tex(W, H, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter';
    const RGB = { dirt: '255,0,0', damp: '0,255,0', moss: '0,0,255' };
    /** A soft ellipse, sizes in metres. */
    const soft = (kind, x, z, rx, rz, a) => {
      g.save(); g.translate(px(x), pz(z)); g.scale(rx * W / 40, rz * H / depth);
      const f = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      f.addColorStop(0, `rgba(${RGB[kind]},${a})`); f.addColorStop(0.55, `rgba(${RGB[kind]},${a * 0.65})`); f.addColorStop(1, `rgba(${RGB[kind]},0)`);
      g.fillStyle = f; g.fillRect(-1, -1, 2, 2); g.restore();
    };
    /** A clump of soft ellipses, so the outline is irregular. */
    const clump = (kind, x, z, size, a, n = 6) => {
      for (let i = 0; i < n; i++) soft(kind, x + (r() - 0.5) * size * 1.6, z + (r() - 0.5) * size * 0.8, size * (0.3 + r() * 0.6), size * (0.2 + r() * 0.4), a * (0.5 + r() * 0.5));
    };
    // where the broom never reaches: stall fronts, drain channels, the kerb
    for (const [z, spread, a] of [[-0.6, 0.3, 0.55], [-0.45, 0.16, 0.45], [3.1, 0.2, 0.55], [3.3, 0.22, 0.6]]) {
      for (let x = -20; x < 20; x += 0.22) soft('dirt', x + r() * 0.2, z + (r() - 0.5) * 0.06, 0.2 + r() * 0.35, spread * (0.6 + r() * 0.8), a * (0.3 + r() * 0.7));
    }
    // column feet and spills
    for (let x = -18; x <= 18; x += 4) { clump('dirt', x, 3.2, 0.3, 0.5); clump('moss', x + 0.1, 3.3, 0.22, 0.8, 4); }
    for (let i = 0; i < 90; i++) clump('dirt', -20 + r() * 40, -0.4 + r() * 3.5, 0.08 + r() * r() * 0.5, 0.18 + r() * 0.3, 5);
    for (let i = 0; i < 70; i++) soft('dirt', -20 + r() * 40, -0.3 + r() * 3.3, 0.02 + r() * 0.04, 0.02 + r() * 0.03, 0.9);
    // the path most feet take stays cleaner: nothing more there. Damp lies by the drains and under the lamps
    for (let i = 0; i < 34; i++) {
      const x = -19 + r() * 38, z = r() < 0.5 ? -0.25 + r() * 0.35 : 2.55 + r() * 0.55;
      clump('damp', x, z, 0.12 + r() * 0.36, 0.55 + r() * 0.35);
    }
    for (const [x, z, s] of [[-1.55, 0.95, 0.34], [1.75, 0.55, 0.42], [-3.1, 2.3, 0.45], [2.9, 2.75, 0.3], [6.4, 1.2, 0.3], [-7.4, 0.9, 0.4]]) clump('damp', x, z, s, 0.7, 7);
    for (let i = 0; i < 130; i++) {
      const open = r() < 0.7;
      clump('moss', -20 + r() * 40, open ? 3.26 + (r() - 0.5) * 0.16 : -0.58 + (r() - 0.5) * 0.14, 0.05 + r() * 0.16, 0.5 + r() * 0.5, 4);
    }
    // long cracks, and saw-cut repairs where a pipe was dug up
    g.strokeStyle = 'rgba(255,0,0,.75)';
    for (let i = 0; i < 26; i++) crack(g, r, r() * W, pz(-0.3 + r() * 3.2), (r() < 0.5 ? 0 : PI) + (r() - 0.5) * 1.6, 25 + r() * 90, 1.3);
    crack(g, r, px(-1.9), pz(1.35), 0.55, 70, 1.4);
    for (const [x, z, w, d] of [[-5.4, 0.35, 1.3, 0.5], [1.15, 1.75, 0.75, 0.46], [8.2, 1.3, 1.6, 0.4], [-13.6, 1.6, 0.7, 0.7], [14.3, 0.4, 0.9, 0.45]]) {
      g.fillStyle = 'rgba(255,0,0,.2)'; g.fillRect(px(x), pz(z), px(x + w) - px(x), pz(z + d) - pz(z));
      g.strokeStyle = 'rgba(255,0,0,.6)'; g.lineWidth = 2; g.strokeRect(px(x), pz(z), px(x + w) - px(x), pz(z + d) - pz(z));
    }
  }, { data: true });
  t.wrapS = t.wrapT = T.ClampToEdgeWrapping;
  return t;
}
