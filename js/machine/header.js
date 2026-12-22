// The lit sign above the screen: a steel-framed lightbox with a printed diffuser that breathes softly.
// Everything here is built from primitives and canvas textures. Positions are in the machine's own space:
// x runs left to right across the front, y is height from the ground, z comes out of the front face (ctx.F).
import * as T from '../../vendor/three.js';

export function buildHeader(ctx) {
  const { F, chrome, dark, std, box, plane, cyl, label, tex, JP, MONO, onUpdate } = ctx;
  const CY = 2.053;          // centre height of the sign
  const W = 1.40, H = 0.30;  // outer size of the frame
  const FT = 0.02;           // frame bar thickness

  // dark tray behind the diffuser, then the four steel bars of the frame
  box(W - 0.01, H - 0.01, 0.01, dark, 0, CY, F + 0.002);
  box(W, FT, 0.026, chrome, 0, CY + H / 2 - FT / 2, F + 0.007);
  box(W, FT, 0.026, chrome, 0, CY - H / 2 + FT / 2, F + 0.007);
  for (const s of [-1, 1]) box(FT, H - FT * 2, 0.026, chrome, s * (W / 2 - FT / 2), CY, F + 0.007);
  // thin dark lip inside the frame so the glass looks recessed
  const iw = W - FT * 2, ih = H - FT * 2;
  box(iw, 0.004, 0.012, dark, 0, CY + ih / 2 - 0.002, F + 0.008);
  box(iw, 0.004, 0.012, dark, 0, CY - ih / 2 + 0.002, F + 0.008);

  // the diffuser: vermilion enamel print lit from behind
  const px = 1500, pw = Math.round(iw * px), ph = Math.round(ih * px);
  const map = tex(pw, ph, (g, w, h) => {
    // base colour with a brighter middle, like a tube behind opal acrylic
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#9c3622'); base.addColorStop(0.5, '#c44c30'); base.addColorStop(1, '#a43a25');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w * 0.42, h * 0.5, 0, w * 0.42, h * 0.5, w * 0.55);
    glow.addColorStop(0, 'rgba(255,170,110,0.22)'); glow.addColorStop(1, 'rgba(255,170,110,0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    const ivory = '#fbf1dc';
    // simple: the kanji badge and the name, centred
    g.font = `900 ${h * 0.66}px ${JP}`;
    const nameW = Math.min(w * 0.5, g.measureText('gakon').width);
    const bs = h * 0.58, gap = h * 0.2, total = bs + gap + nameW;
    const bx = (w - total) / 2, by = (h - bs) / 2;
    g.fillStyle = ivory; g.beginPath(); g.roundRect(bx, by, bs, bs, bs * 0.16); g.fill();
    g.font = `900 ${bs * 0.78}px ${JP}`; g.fillStyle = '#a93a24'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('ガ', bx + bs / 2, by + bs * 0.54);
    g.font = `900 ${h * 0.66}px ${JP}`; g.fillStyle = '#fffaf0'; g.textAlign = 'left';
    // centre the body of the letters on the badge: the g's tail hangs below and must not count
    g.textBaseline = 'alphabetic';
    g.fillText('gakon', bx + bs + gap, h * 0.5 + g.measureText('aon').actualBoundingBoxAscent / 2, nameW);
    // soft vignette so the edges sit a little darker than the middle
    const vg = g.createLinearGradient(0, 0, w, 0);
    vg.addColorStop(0, 'rgba(40,6,0,0.28)'); vg.addColorStop(0.08, 'rgba(40,6,0,0)');
    vg.addColorStop(0.92, 'rgba(40,6,0,0)'); vg.addColorStop(1, 'rgba(40,6,0,0.28)');
    g.fillStyle = vg; g.fillRect(0, 0, w, h);
  });
  const faceMat = new T.MeshBasicMaterial({ map, toneMapped: false, color: new T.Color(1, 1, 1) });
  plane(iw, ih, faceMat, 0, CY, F + 0.0125);

  // bright strip under the sign, the lamp that makes the bloom
  const stripMat = new T.MeshBasicMaterial({ color: new T.Color(0xffe0b0).multiplyScalar(1.8), toneMapped: false });
  plane(W - 0.05, 0.008, stripMat, 0, CY - H / 2 - 0.0085, F + 0.004);
  box(W - 0.03, 0.004, 0.006, chrome, 0, CY - H / 2 - 0.0165, F + 0.003);

  // bolts: corners and the middle of each long side
  const bolts = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
  for (const [sx, sy] of bolts) {
    const x = sx * (W / 2 - 0.0105), y = CY + sy * (H / 2 - FT / 2);
    const b = cyl(0.0058, 0.006, chrome, x, y, F + 0.0215, undefined, 10); b.rotation.x = Math.PI / 2;
    box(0.0075, 0.0012, 0.002, dark, x, y, F + 0.0248);
  }

  // slow breathing: the diffuser and the strip rise and fall together, never a flicker
  onUpdate((t, busy) => {
    const k = 1.1 + 0.07 * Math.sin(t * (busy ? 2.2 : 0.9));
    faceMat.color.setScalar(k);
    stripMat.color.setRGB(1.9 * (0.9 + 0.1 * Math.sin(t * 0.9 + 0.6)), 1.6 * (0.9 + 0.1 * Math.sin(t * 0.9 + 0.6)), 1.15 * (0.9 + 0.1 * Math.sin(t * 0.9 + 0.6)));
  });
}
