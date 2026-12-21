import { $, el, createTool, mascotSVG, sound, setSound } from './ui.js';

const TOOLS = [
  { id: 'bgremove', name: 'BG Remover', blurb: 'Cut the background out of any picture with an on-device AI model. Transparent PNG in seconds.', load: () => import('./bgremove.js').then((m) => m.tool) },
  { id: 'image', name: 'Image', blurb: 'Convert between PNG, JPG, JPEG, WEBP, AVIF, BMP and ICO. Resize and tune quality while you’re at it.', load: () => import('./image.js').then((m) => m.tool) },
  { id: 'mp3', name: 'MP3', blurb: 'Make MP3s from almost any audio, and choose the sample rate (Hz), bitrate and channels yourself.', load: () => import('./audio.js').then((m) => m.audioTool('mp3')) },
  { id: 'flac', name: 'FLAC', blurb: 'Turn FLAC into MP3, WAV, OGG, M4A or AIFF — with sample-rate control.', load: () => import('./audio.js').then((m) => m.audioTool('flac')) },
  { id: 'video', name: 'Video', blurb: 'Convert MP4, MOV, MKV, WEBM and more to other formats, GIFs, or just pull out the audio.', load: () => import('./video.js').then((m) => m.tool) },
];

const view = $('#view');
const tabs = $('#tabs');
let current = null;

tabs.append(...TOOLS.map((t) => el('a', { href: `#/${t.id}`, 'data-id': t.id }, t.name)));

async function route() {
  const id = location.hash.replace(/^#\/?/, '') || '';
  current?.destroy?.();
  current = null;
  view.replaceChildren();
  tabs.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.id === id));
  const t = TOOLS.find((x) => x.id === id);
  if (!t) return home();
  document.title = `${t.name} — Kitbag`;
  view.append(el('p', { class: 'mood' }, 'loading…'));
  try {
    const cfg = await t.load();
    if (location.hash.replace(/^#\/?/, '') !== id) return; // navigated away meanwhile
    current = createTool(cfg);
    view.replaceChildren(current.el);
  } catch (e) {
    console.error(e);
    view.replaceChildren(el('p', { class: 'mood' }, `couldn’t load this tool: ${e.message}`));
  }
}

function home() {
  document.title = 'Kitbag — background remover, image, audio & video converters';
  view.append(
    el('div', { class: 'mascot-wrap', html: mascotSVG('idle') }),
    el('h1', { class: 'home-title' }, 'One bag, every little tool.'),
    el('p', { class: 'mood' }, 'private by design — files are processed on your device'),
    el('div', { class: 'cards' }, TOOLS.map((t, i) => el('a', { class: 'card', href: `#/${t.id}` },
      el('i', {}, String(i + 1).padStart(2, '0')), el('b', {}, t.name), el('span', {}, t.blurb)))),
  );
}

addEventListener('hashchange', route);
route();

/* clock */
const clock = $('#clock');
const tick = () => {
  const d = new Date();
  const tz = new Intl.DateTimeFormat([], { timeZoneName: 'short' }).formatToParts(d).find((p) => p.type === 'timeZoneName')?.value || '';
  clock.textContent = `${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}, ${tz}`;
};
tick();
setInterval(tick, 15_000);

/* sound toggle */
const soundBtn = $('#sound');
const wave = $('#wave');
const paint = () => {
  soundBtn.setAttribute('aria-pressed', String(sound.on));
  wave.setAttribute('points', sound.on ? '0,5 3,2 6,8 9,2 12,8 15,2 18,8 21,2 26,5' : '0,5 26,5');
};
soundBtn.onclick = () => { setSound(!sound.on); paint(); };
paint();

/* ambient pixel-dust background */
const cv = $('#bg');
const g = cv.getContext('2d');
let W, H, dots;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
function size() {
  W = cv.width = innerWidth; H = cv.height = innerHeight;
  dots = Array.from({ length: Math.round((W * H) / 22000) }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 0.08 + Math.random() * 0.25, s: Math.random() < 0.15 ? 3 : 2 }));
}
function frame() {
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#2f7bff';
  for (const d of dots) {
    d.y -= d.v; if (d.y < -4) { d.y = H + 4; d.x = Math.random() * W; }
    g.globalAlpha = 0.25 + d.v;
    g.fillRect(Math.round(d.x), Math.round(d.y), d.s, d.s);
  }
  if (!reduce) requestAnimationFrame(frame);
}
addEventListener('resize', size);
size();
frame();
