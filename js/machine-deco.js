// Pon, cut out and stood beside the machine. The machine itself stays plain.
import * as T from '../vendor/three.js';
import { ponImage, WHO } from './mascot.js';

const GIRL = WHO === 'nagi';
// she is a tall station cut-out; Pon is a small sticker
const SIZE = GIRL ? { w: 0.5, h: 1.25, x: 0.98 } : { w: 0.66, h: 0.72, x: 0.92 };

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
  const pon = mesh(new T.PlaneGeometry(SIZE.w, SIZE.h), ponMat, SIZE.x, SIZE.h / 2 + 0.01, F + 0.34);
  pon.rotation.y = -0.16;
  tag(pon, { pon: true });
  // one picture per moment of a gesture: [mouth open, how she is posed]
  const POSES = {
    rest: {}, blink: { blink: true }, ears: { ears: 9 },
    waveA: { arm: -5, tail: 6 }, waveB: { arm: 10, tail: -5 },
  };
  const frames = new Map();
  const card = (img) => (GIRL ? canvas(480, 1200, (g) => g.drawImage(img, 0, 0, 480, 1200)) : canvas(528, 576, (g) => {
    // a white sticker edge
    g.filter = 'brightness(0) invert(1)';
    for (let a = 0; a < 16; a++) g.drawImage(img, 9 + Math.cos(a * 0.393) * 9, 9 + Math.sin(a * 0.393) * 9, 510, 557);
    g.filter = 'none';
    g.drawImage(img, 9, 9, 510, 557);
  }));
  for (const [name, pose] of Object.entries(POSES)) {
    for (const open of [false, true]) {
      ponImage(open, pose).then((img) => {
        frames.set(name + open, card(img));
        if (name === 'rest' && !open) {
          ponMat.map = frames.get('restfalse'); ponMat.visible = true; ponMat.needsUpdate = true;
          shadowMat.map = silhouette(ponMat.map); shadowMat.visible = true; shadowMat.needsUpdate = true;
        }
      });
    }
  }
  // Her shadow: the same shape laid on the pavement, falling back from her feet, with a darker touch at the boots
  const shadowMat = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.5, visible: false });
  const cast = new T.PlaneGeometry(SIZE.w, SIZE.h * 0.7);
  cast.translate(0, SIZE.h * 0.35, 0);                 // hinge at the feet
  const shadow = mesh(cast, shadowMat, SIZE.x, 0.013, F + 0.34);
  shadow.rotation.set(-Math.PI / 2, 0, -1.15);         // flat on the ground, falling to her right, away from the lamp
  const contact = canvas(256, 64, (g) => {
    g.scale(4, 1);
    const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    r.addColorStop(0, 'rgba(0,0,0,.55)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  });
  mesh(new T.PlaneGeometry(SIZE.w * 0.62, 0.1), new T.MeshBasicMaterial({ map: contact, transparent: true, depthWrite: false }), SIZE.x + 0.015, 0.014, F + 0.34).rotation.set(-Math.PI / 2, 0, -0.16);
  /** A soft black copy of her picture. */
  const silhouette = (card) => canvas(264, 288, (g) => {
    g.filter = 'blur(5px)';
    g.drawImage(card.image, 6, 6, 252, 276);
    g.globalCompositeOperation = 'source-in';
    g.filter = 'none';
    g.fillStyle = '#140b08'; g.fillRect(0, 0, 264, 288);
  });

  let talking = false;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function update(t, busy, near = 0) {
    pon.visible = near < 0.5; // out of the way while you use the screen
    shadow.visible = pon.visible;
    // a little bounce, and the mouth moves while the machine speaks
    pon.scale.y = 1 + Math.sin(t * (talking ? 9 : 2.2)) * (talking ? (GIRL ? 0.006 : 0.022) : 0.004);
    pon.position.y = (SIZE.h / 2) * pon.scale.y + 0.01;
    // small gestures: a blink, an ear twitch now and then, a wave while talking and every so often when idle
    let pose = 'rest';
    if (!calm) {
      const wave = talking || t % 11 < 1.6;
      if (t % 3.7 < 0.14) pose = 'blink';
      else if (wave) pose = Math.floor(t * 3.2) % 2 ? 'waveA' : 'waveB';
      else if (t % 6.3 < 0.18) pose = 'ears';
      pon.rotation.z = Math.sin(t * 1.3) * 0.012;
    }
    const want = frames.get(pose + (talking && Math.floor(t * 7) % 2 === 1)) || frames.get('restfalse');
    if (want && ponMat.map !== want) ponMat.map = want;
  }

  return { update, talk(v) { talking = v; }, progress() {} };
}
