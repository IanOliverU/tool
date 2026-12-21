// Pon, cut out and stood beside the machine. The machine itself stays plain.
import * as T from '../vendor/three.js';
import { ponImage } from './mascot.js';

const F = 0.35; // the machine's front face

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildDeco(scene, { tag }) {
  const root = new T.Group();
  scene.add(root);
  function mesh(geo, mat, x = 0, y = 0, z = 0) {
    const m = new T.Mesh(geo, mat);
    m.position.set(x, y, z);
    root.add(m);
    return m;
  }

  /* ---------- Pon, cut out and stood beside the machine ---------- */
  const ponMat = new T.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, color: 0xd9d2c6, visible: false });
  const pon = mesh(new T.PlaneGeometry(0.66, 0.72), ponMat, 0.92, 0.37, F + 0.34);
  pon.rotation.y = -0.16;
  tag(pon, { pon: true });
  const frames = [];
  Promise.all([false, true].map(ponImage)).then((images) => {
    for (const img of images) frames.push(canvas(528, 576, (g) => {
      // a white sticker edge
      g.filter = 'brightness(0) invert(1)';
      for (let a = 0; a < 16; a++) g.drawImage(img, 9 + Math.cos(a * 0.393) * 9, 9 + Math.sin(a * 0.393) * 9, 510, 557);
      g.filter = 'none';
      g.drawImage(img, 9, 9, 510, 557);
    }));
    ponMat.map = frames[0];
    ponMat.visible = true;
    ponMat.needsUpdate = true;
  });
  mesh(new T.CircleGeometry(0.24, 32), new T.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }), 0.92, 0.012, F + 0.32).rotation.x = -Math.PI / 2;

  let talking = false;
  function update(t, busy, near = 0) {
    pon.visible = near < 0.5; // out of the way while you use the screen
    // he bounces, and moves his mouth while the machine speaks
    pon.scale.y = 1 + Math.sin(t * (talking ? 9 : 2.2)) * (talking ? 0.022 : 0.008);
    pon.position.y = 0.36 * pon.scale.y + 0.01;
    if (frames.length === 2) {
      const want = frames[talking && Math.floor(t * 7) % 2 ? 1 : 0];
      if (ponMat.map !== want) ponMat.map = want;
    }
  }

  return { update, talk(v) { talking = v; }, progress() {} };
}
