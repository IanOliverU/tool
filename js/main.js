import { $, el, createTool, mascotSVG, sound, setSound } from './ui.js';

const TOOLS = [
  { id: 'bgremove', name: 'BG Remover', jp: '背景除去', blurb: 'Cut the background out of any picture with an on-device AI model. Transparent PNG in seconds.', load: () => import('./bgremove.js').then((m) => m.tool) },
  { id: 'image', name: 'Image', jp: '画像変換', blurb: 'Convert between PNG, JPG, JPEG, WEBP, AVIF, BMP and ICO. Resize and tune quality while you’re at it.', load: () => import('./image.js').then((m) => m.tool) },
  { id: 'mp3', name: 'MP3', jp: '音声変換', blurb: 'Make MP3s from almost any audio, and choose the sample rate (Hz), bitrate and channels yourself.', load: () => import('./audio.js').then((m) => m.audioTool('mp3')) },
  { id: 'flac', name: 'FLAC', jp: '高音質変換', blurb: 'Turn FLAC into MP3, WAV, OGG, M4A or AIFF — with sample-rate control.', load: () => import('./audio.js').then((m) => m.audioTool('flac')) },
  { id: 'video', name: 'Video', jp: '動画変換', blurb: 'Convert MP4, MOV, MKV, WEBM and more to other formats, GIFs, or just pull out the audio.', load: () => import('./video.js').then((m) => m.tool) },
];

const view = $('#view');
const tabs = $('#tabs');
let current = null;

tabs.append(...TOOLS.map((t) => el('a', { href: `#/${t.id}`, 'data-id': t.id }, t.name, el('small', {}, t.jp))));

async function route() {
  const id = location.hash.replace(/^#\/?/, '') || '';
  current?.destroy?.();
  current = null;
  view.replaceChildren();
  tabs.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.id === id));
  const t = TOOLS.find((x) => x.id === id);
  document.body.classList.toggle('in-tool', !!t);
  room?.focus(t ? t.id : null);
  room?.setDisabled(!!t);
  if (!t) return home();
  dialog.hidden = true;
  document.title = `${t.name} — Kitbag`;
  view.append(el('p', { class: 'mood' }, 'loading…'));
  try {
    const cfg = await t.load();
    if (location.hash.replace(/^#\/?/, '') !== id) return; // navigated away meanwhile
    current = createTool({ ...cfg, jp: t.jp });
    view.replaceChildren(current.el);
  } catch (e) {
    console.error(e);
    view.replaceChildren(el('p', { class: 'mood' }, `couldn’t load this tool: ${e.message}`));
  }
}

function home() {
  document.title = 'Kitbag — background remover, image, audio & video converters';
  if (room) { say(...WELCOME); return; }
  view.append(
    el('div', { class: 'mascot-wrap', html: mascotSVG('idle') }),
    el('p', { class: 'home-sub jp' }, 'ひとつの袋、いろんな道具。'),
    el('h1', { class: 'home-title' }, 'One bag, every little tool.'),
    el('p', { class: 'mood' }, 'private by design — files are processed on your device'),
    el('div', { class: 'cards' }, TOOLS.map((t, i) => el('a', { class: 'card', href: `#/${t.id}` },
      el('i', {}, String(i + 1).padStart(2, '0')), el('b', {}, t.name), el('em', {}, t.jp), el('span', {}, t.blurb)))),
  );
}

/* 3D room (falls back to the flat page if WebGL isn't available) */
const dialog = $('#dialog');
let typer = 0;
function say(jp, en) {
  if (!room) return;
  clearInterval(typer);
  dialog.hidden = false;
  const jpEl = dialog.querySelector('.jp'), enEl = dialog.querySelector('.en');
  jpEl.textContent = jp; enEl.textContent = '';
  let i = 0;
  typer = setInterval(() => { enEl.textContent = en.slice(0, ++i); if (i >= en.length) clearInterval(typer); }, 28);
}
const WELCOME = ['いらっしゃいませ！秋葉原の道具屋へようこそ。', 'Welcome to the shop! Pick a gadget to get started.'];
let room = null;
try {
  await Promise.race([document.fonts.load('700 40px "Noto Sans JP"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  const { createRoom } = await import('./room.js');
  room = await createRoom($("#room"), {
    onPick: (id) => { location.hash = `#/${id}`; },
    onHover: (id) => {
      const t = TOOLS.find((x) => x.id === id);
      if (t) say(`${t.jp} — ${t.name}`, t.blurb); else say(...WELCOME);
    },
  });
  document.body.classList.add('has-room');
} catch (e) {
  console.warn('3D room unavailable, using the flat page', e);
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
  dots = Array.from({ length: Math.round((W * H) / 22000) }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 0.08 + Math.random() * 0.25, s: Math.random() < 0.15 ? 3 : 2, p: Math.random() < 0.4, ph: Math.random() * 6 }));
}
function frame() {
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#2f7bff';
  for (const d of dots) {
    if (d.p) { d.y += d.v * 1.6; d.x += Math.sin((d.y + d.ph * 50) / 40) * 0.5 + 0.2; if (d.y > H + 4 || d.x > W + 4) { d.y = -4; d.x = Math.random() * W; } g.fillStyle = '#ff9fc0'; g.globalAlpha = 0.35 + d.v; g.fillRect(Math.round(d.x), Math.round(d.y), d.s + 1, d.s); g.fillStyle = '#2f7bff'; continue; }
    d.y -= d.v; if (d.y < -4) { d.y = H + 4; d.x = Math.random() * W; }
    g.globalAlpha = 0.25 + d.v;
    g.fillRect(Math.round(d.x), Math.round(d.y), d.s, d.s);
  }
  if (!reduce) requestAnimationFrame(frame);
}
if (!room) { addEventListener('resize', size); size(); frame(); }
