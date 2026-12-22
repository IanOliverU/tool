// The moment your file becomes the coin: the thumbnail (or file row) lifts off the machine's screen, folds into a
// disc, flips to gold and leaves the glass towards the slot. It hands over to the 3D flight after 0.65 s.
// An overlay on <body>, so it survives the screen changing underneath and needs nothing from the stylesheet.

const CREAM = '#f3e9d2', SHU = '#d4432f', GOLD = '#d9a441', INK = '#4a3208';
const JP = '"Noto Sans JP", "Hiragino Sans", "Yu Gothic", sans-serif';
const MONO = '"Geist Mono", ui-monospace, monospace';
export const MORPH_MS = 650;
const at = (ms) => ms / MORPH_MS;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** Text centred in a width, shrinking to fit. */
function fit(g, text, x, y, max, size, font) {
  do { g.font = `700 ${size}px ${font}`; size -= 2; } while (g.measureText(text).width > max && size > 8);
  g.fillText(text, x, y, max);
}

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * 2)); c.height = Math.max(1, Math.round(h * 2));
  const g = c.getContext('2d');
  g.scale(2, 2);
  draw(g, w, h);
  c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:inherit';
  return c;
}

/** What gets folded up: the picture itself if there is one, otherwise a cream slip with the file's name. */
function slip(thumb, ext, w, h) {
  const media = thumb?.matches?.('img, video, canvas') ? thumb : null;
  const mw = media?.naturalWidth || media?.videoWidth || (media?.tagName === 'CANVAS' ? media.width : 0);
  const mh = media?.naturalHeight || media?.videoHeight || (media?.tagName === 'CANVAS' ? media.height : 0);
  const name = thumb?.querySelector?.('input')?.value || '';
  return canvas(w, h, (g) => {
    g.fillStyle = CREAM; g.fillRect(0, 0, w, h);
    if (mw && mh) {
      const k = Math.max(w / mw, h / mh); // crop to fill, so no checkerboard or letterbox travels with it
      g.drawImage(media, (w - mw * k) / 2, (h - mh * k) / 2, mw * k, mh * k);
    } else {
      g.fillStyle = SHU; g.fillRect(0, 0, Math.min(10, w * 0.04), h);
      g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
      const size = Math.min(22, h * 0.34);
      fit(g, name ? `${name}.${ext.toLowerCase()}` : ext, w / 2, h / 2, w * 0.82, size, JP);
    }
    g.strokeStyle = CREAM; g.lineWidth = 8; g.strokeRect(0, 0, w, h);
  });
}

/** Flat gold with the extension stamped in it, matching the face of the 3D coin in street.js. */
function face(ext, d) {
  return canvas(d, d, (g) => {
    const c = d / 2;
    const ring = (r, width, colour) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); g.arc(c, c, r, 0, 7); g.stroke(); };
    g.fillStyle = GOLD; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill();
    ring(c - d * 0.025, d * 0.05, '#a8771f'); // the milled edge
    ring(c * 0.77, d * 0.04, INK);
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, ext, c, c * 1.04, d * 0.62, d * 0.3, MONO);
  });
}

/**
 * Plays the file-into-coin moment and resolves where the coin left the glass.
 * @param {object} o
 * @param {HTMLElement} o.panel  the machine's #screen
 * @param {string} o.ext         what to stamp on the coin, e.g. "PNG"
 * @param {HTMLElement} [o.thumb] the preview picture/video, or the file row; must still be on screen when called
 * @returns {Promise<{x:number, y:number, size:number}>} centre and diameter of the coin, in viewport pixels
 */
export async function morph({ panel, ext, thumb }) {
  const screen = panel.getBoundingClientRect();
  const src = thumb?.isConnected ? thumb : panel;
  const box = src.getBoundingClientRect();
  // a picture drawn with object-fit: contain is smaller than its box: start from what is actually seen
  let { left, top, width, height } = box;
  const nw = src.naturalWidth || src.videoWidth, nh = src.naturalHeight || src.videoHeight;
  if (nw && nh) {
    const k = Math.min(width / nw, height / nh), w = nw * k, h = nh * k;
    left += (width - w) / 2; top += (height - h) / 2; width = w; height = h;
  }
  if (src === panel) { left += width * 0.4; top += height * 0.4; width *= 0.2; height *= 0.2; }
  const size = Math.round(Math.max(56, Math.min(92, screen.width * 0.11)));
  // a row scrolled out of view (phones) still starts inside the screen
  const cx = Math.max(screen.left, Math.min(screen.right, left + width / 2));
  const cy = Math.max(screen.top, Math.min(screen.bottom, top + height / 2));
  // off the glass towards the slot: down and to the right, or up out of the sheet when docked on a phone
  const docked = panel.classList.contains('docked');
  const out = {
    x: cx + (screen.left + screen.width * 0.84 - cx) * 0.7,
    y: docked ? screen.top - size : cy + (screen.bottom - cy) * 0.85,
    size: Math.round(size * 1.15),
  };
  if (document.hidden) return out;

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coin = document.createElement('div');
  coin.className = 'coin-morph';
  coin.setAttribute('aria-hidden', 'true');
  coin.style.cssText = 'position:fixed;left:0;top:0;z-index:40;pointer-events:none;overflow:hidden;box-sizing:border-box';
  const gold = face(ext, size);
  const wasInert = panel.inert, wasSeen = thumb?.style.visibility;
  panel.inert = true; // no second Start, rename or Back while the file is in the air

  try {
    if (still) {
      // no travel and no flip: the coin only fades in where the file was
      Object.assign(coin.style, { width: `${size}px`, height: `${size}px`, borderRadius: '50%', transform: `translate(${cx - size / 2}px, ${cy - size / 2}px)` });
      coin.append(gold);
      document.body.append(coin);
      coin.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: 'both' });
      await wait(260);
      return { x: cx, y: cy, size };
    }

    const art = slip(thumb, ext, width, height);
    coin.append(art, gold);
    document.body.append(coin);

    /** One keyframe: centred on (x, y), w by h, squashed by sx for the flip. */
    const key = (ms, x, y, w, h, o = {}) => ({
      offset: at(ms),
      width: `${w}px`, height: `${h}px`,
      borderRadius: o.round ? `${Math.max(w, h) / 2}px` : '10px',
      transform: `translate(${x - w / 2}px, ${y - h / 2}px) rotate(${o.turn || 0}deg) scale(${(o.s || 1) * (o.sx ?? 1)}, ${o.s || 1})`,
      boxShadow: `0 ${o.lift ?? 0}px ${(o.lift ?? 0) * 1.6}px rgba(20,10,4,${o.lift ? 0.45 : 0})`,
      ...(o.ease ? { easing: o.ease } : {}),
    });
    const mx = left + width / 2, my = top + height / 2;
    coin.animate([
      key(0, mx, my, width, height, { ease: 'cubic-bezier(.3,.7,.4,1)' }),
      key(130, mx, my - 10, width, height, { s: 1.04, turn: -2, lift: 10, ease: 'cubic-bezier(.6,0,.25,1)' }), // lift
      key(370, cx, cy - 16, size, size, { round: true, lift: 12, ease: 'ease-in' }),                            // fold
      key(435, cx, cy - 22, size, size, { round: true, sx: 0.07, lift: 14, ease: 'ease-out' }),                 // edge on
      key(500, cx, cy - 26, size, size, { round: true, s: 1.08, lift: 16, ease: 'cubic-bezier(.55,-0.35,.8,.6)' }), // gold
      key(MORPH_MS, out.x, out.y, size, size, { round: true, s: 1.15, turn: 24, lift: 22 }),                    // off
    ], { duration: MORPH_MS, fill: 'both' });
    // swap faces while it is edge on
    const swap = (from, to) => [{ opacity: from, offset: 0 }, { opacity: from, offset: at(435) }, { opacity: to, offset: at(435) }, { opacity: to, offset: 1 }];
    art.animate(swap(1, 0), { duration: MORPH_MS, fill: 'both' });
    gold.animate(swap(0, 1), { duration: MORPH_MS, fill: 'both' });
    if (thumb) thumb.style.visibility = 'hidden'; // it left: there is only one of it

    await wait(MORPH_MS);
    return out;
  } finally {
    panel.inert = wasInert;
    if (thumb) thumb.style.visibility = wasSeen;
    // stay a beat so the 3D coin is already there when this one goes
    coin.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, delay: 30, fill: 'forwards' });
    setTimeout(() => coin.remove(), 140);
  }
}
