import { $, el, createTool, sound, setSound } from './ui.js';
import { createVend } from './vend.js';
import { startMusic, stopMusic } from './music.js';

const TOOLS = [
  { id: 'bgremove', name: 'BG Remover', jp: '背景除去', blurb: 'Cut the background out of any picture with an on-device AI model. Transparent PNG in seconds.', load: () => import('./bgremove.js').then((m) => m.tool) },
  { id: 'image', name: 'Image', jp: '画像変換', blurb: 'Convert between PNG, JPG, JPEG, WEBP, AVIF, BMP and ICO. Resize and tune quality while you’re at it.', load: () => import('./image.js').then((m) => m.tool) },
  { id: 'mp3', name: 'MP3', jp: '音声変換', blurb: 'Make MP3s from almost any audio, and choose the sample rate (Hz), bitrate and channels yourself.', load: () => import('./audio.js').then((m) => m.audioTool('mp3')) },
  { id: 'flac', name: 'FLAC', jp: '高音質変換', blurb: 'Turn FLAC into MP3, WAV, OGG, M4A or AIFF — with sample-rate control.', load: () => import('./audio.js').then((m) => m.audioTool('flac')) },
  { id: 'video', name: 'Video', jp: '動画変換', blurb: 'Convert MP4, MOV, MKV, WEBM and more to other formats, GIFs, or just pull out the audio.', load: () => import('./video.js').then((m) => m.tool) },
  { id: 'doc', name: 'Document', jp: '書類変換', blurb: 'Turn TXT, Markdown, HTML and Word files into PDF, text or web pages.', load: () => import('./files.js').then((m) => m.docTool) },
  { id: 'table', name: 'Table', jp: '表変換', blurb: 'Convert between CSV, TSV and JSON, or make a Markdown or HTML table.', load: () => import('./files.js').then((m) => m.tableTool) },
];

const view = $('#view');
const tabs = $('#tabs');
let current = null;
const TAKES = { bgremove: 'PHOTO', image: 'PNG JPG WEBP', mp3: '→ MP3', flac: 'FLAC →', video: 'MP4 MOV', doc: 'DOCX MD TXT', table: 'CSV JSON' };

tabs.append(...TOOLS.map((t) => el('a', { href: `#/${t.id}`, 'data-id': t.id }, t.name, el('small', {}, t.jp))));

async function route() {
  const id = location.hash.replace(/^#\/?/, '') || '';
  // don't pull the machine apart while it is working on a file
  if (vend?.busy) { if (id !== active) history.replaceState(null, '', `#/${active}`); return; }
  active = id;
  const t = TOOLS.find((x) => x.id === id);
  current?.destroy?.();
  current = null;
  view.replaceChildren();
  tabs.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.id === id));
  document.body.classList.toggle('in-tool', !!t);
  if (!t) return home();
  clearInterval(typer);
  dialog.hidden = true;
  document.title = `${t.name} — Kitbag`;
  try {
    const cfg = await t.load();
    if (location.hash.replace(/^#\/?/, '') !== id) return; // navigated away meanwhile
    if (vend) vend.open(t, cfg);
    else {
      current = createTool({ ...cfg, jp: t.jp });
      view.replaceChildren(current.el);
    }
  } catch (e) {
    console.error(e);
    view.replaceChildren(el('p', { class: 'mood' }, `couldn’t load this tool: ${e.message}`));
  }
}

function home() {
  document.title = 'Kitbag — background remover, image, audio & video converters';
  if (vend) { vend.close(); dialog.hidden = true; return; }
  view.append(
    el('p', { class: 'home-sub jp' }, 'ひとつの袋、いろんな道具。'),
    el('h1', { class: 'home-title' }, 'One bag, every little tool.'),
    el('p', { class: 'mood' }, 'private by design — files are processed on your device'),
    el('div', { class: 'cards' }, TOOLS.map((t, i) => el('a', { class: 'card', href: `#/${t.id}` },
      el('i', {}, String(i + 1).padStart(2, '0')), el('b', {}, t.name), el('em', {}, t.jp), el('span', {}, t.blurb)))),
  );
}

/* the street (falls back to the flat page if WebGL isn't available) */
const dialog = $('#dialog');
let typer = 0;
function say(jp, en) {
  clearInterval(typer);
  dialog.hidden = false;
  const jpEl = dialog.querySelector('.jp'), enEl = dialog.querySelector('.en');
  jpEl.textContent = jp; enEl.textContent = '';
  let i = 0;
  typer = setInterval(() => { enEl.textContent = en.slice(0, ++i); if (i >= en.length) clearInterval(typer); }, 28);
}
let vend = null, active = '';
/* preloader: move the coin along the slot as the street comes together */
const ld = { el: $('#loader'), fill: $('#ld-fill') };
const loading = (p) => { if (ld.fill) ld.fill.style.width = `${p * 100}%`; };
const loaded = async () => {
  if (!ld.el) return;
  loading(1);
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  setTimeout(() => { ld.el.classList.add('done'); setTimeout(() => ld.el.remove(), 800); }, 450);
};
try {
  loading(0.1);
  await Promise.race([document.fonts.load('700 40px "Noto Sans JP"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  loading(0.3);
  const { createStreet } = await import('./street.js');
  loading(0.62);
  await new Promise((r) => setTimeout(r, 30));
  const street = createStreet($('#room'), {
    onSlot: () => vend.slot(),
    onTake: () => vend.take(),
    onPon: () => vend.pon(),
  });
  window.__kitbag = { street }; // debug hook (seasons)
  vend = createVend(street,TOOLS.map((t) => ({ ...t, takes: TAKES[t.id] })));
  document.body.classList.add('has-street');
  loading(0.92);
} catch (e) {
  console.warn('3D street unavailable, using the flat page', e);
}

addEventListener('hashchange', route);
route();
loaded();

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
const waves = $('#waves'), mute = $('#mute');
const paint = () => {
  soundBtn.setAttribute('aria-pressed', String(sound.on));
  soundBtn.title = sound.on ? 'Sound and music on' : 'Sound and music off';
  waves.style.display = sound.on ? '' : 'none';
  mute.style.display = sound.on ? 'none' : '';
};
soundBtn.onclick = () => { setSound(!sound.on); sound.on ? startMusic() : stopMusic(); paint(); };
paint();
// browsers keep audio locked until the first touch: start the music then (if sound is on)
const unlockMusic = (e) => {
  if (e.target?.closest?.('#sound')) return;
  removeEventListener('pointerdown', unlockMusic); removeEventListener('keydown', unlockMusic);
  if (sound.on) startMusic();
};
addEventListener('pointerdown', unlockMusic); addEventListener('keydown', unlockMusic);

/* season switch: 桜 spring / 夏 summer / 紅葉 autumn / 雪 winter (remembered; defaults to the real season) */
{
  const seasons = window.__kitbag?.street?.seasons;
  const wrap = $('#season-wrap');
  if (!seasons) wrap.hidden = true;
  else {
    // small drawn icons, one colour per season
    const svg = (inner) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${inner}</svg>`;
    const ICON = {
      spring: svg('<g fill="#f4a9bb" stroke="#d9728c" stroke-width=".6">' + [0, 72, 144, 216, 288].map((a) => `<path transform="rotate(${a} 12 12)" d="M12 11.2C9.6 9.2 9.8 4.6 12 3c2.2 1.6 2.4 6.2 0 8.2z"/>`).join('') + '</g><circle cx="12" cy="12" r="1.7" fill="#f6d36b"/>'),
      summer: svg('<circle cx="12" cy="12" r="4.4" fill="#f6c453"/><g stroke="#f6c453" stroke-width="2" stroke-linecap="round">' + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path transform="rotate(${a} 12 12)" d="M12 3.2v2.4"/>`).join('') + '</g>'),
      autumn: svg('<path fill="#e4703c" stroke="#a63f1c" stroke-width=".5" stroke-linejoin="round" d="M12 2.6l1.7 3.4 2.4-1-.4 3.8 3.2-1.2-1.3 3.2 2.6.9-3.6 3 .7 1.9-4.2-.6.1 3.5h-2.4l.1-3.5-4.2.6.7-1.9-3.6-3 2.6-.9-1.3-3.2 3.2 1.2-.4-3.8 2.4 1z"/>'),
      winter: svg('<g stroke="#c9e6f7" stroke-width="1.7" stroke-linecap="round" fill="none">' + [0, 60, 120].map((a) => `<path transform="rotate(${a} 12 12)" d="M12 3v18M9.6 5.4L12 7.6l2.4-2.2M9.6 18.6L12 16.4l2.4 2.2"/>`).join('') + '</g>'),
    };
    const info = { spring: ['桜', 'Spring'], summer: ['夏', 'Summer'], autumn: ['紅葉', 'Autumn'], winter: ['雪', 'Winter'] };
    const btn = $('#season'), pop = $('#season-pop'), kanji = $('#season-kanji');
    kanji.className = 'season-ico';
    const paintSeason = () => {
      const now = seasons.get();
      kanji.innerHTML = ICON[now];
      btn.title = `Season: ${info[now][1]}`;
      pop.querySelectorAll('button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.s === now)));
    };
    const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    for (const s of seasons.names) {
      pop.append(el('button', { type: 'button', role: 'menuitemradio', 'data-s': s, onclick: () => { seasons.set(s); paintSeason(); close(); } }, el('i', { class: 'ico', html: ICON[s] }), el('b', { lang: 'ja' }, info[s][0]), el('small', {}, info[s][1])));
    }
    btn.onclick = () => { pop.hidden = !pop.hidden; btn.setAttribute('aria-expanded', String(!pop.hidden)); };
    addEventListener('pointerdown', (e) => { if (!pop.hidden && !e.target.closest?.('#season-wrap')) close(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    paintSeason();
  }
}

/* time of day: early morning to midnight, or auto from the clock (js/daytime.js) */
{
  const time = window.__kitbag?.street?.time;
  const wrap = $('#time-wrap');
  if (!time) wrap.hidden = true;
  else {
    const svg = (inner) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
    const rays = (color, list, cy = 12) => `<g stroke="${color}">${list.map((a) => `<path transform="rotate(${a} 12 ${cy})" d="M12 ${cy - 9}v2.4"/>`).join('')}</g>`;
    const horizon = '<path stroke="#cfc4ae" d="M3 18.5h18"/>';
    const moon = (fill) => `<path fill="${fill}" d="M19.5 14.6A8 8 0 0 1 9.4 4.5a8 8 0 1 0 10.1 10.1z"/>`;
    const ICON = {
      early: svg(horizon + '<path fill="#ffb0a0" d="M7.5 18.5a4.5 4.5 0 0 1 9 0z"/><path stroke="#ffb0a0" d="M12 9V4.5M9.8 6.6L12 4.4l2.2 2.2"/>'),
      morning: svg(horizon + '<path fill="#ffd978" d="M6.5 18.5a5.5 5.5 0 0 1 11 0z"/>' + rays('#ffd978', [-70, -35, 0, 35, 70], 17)),
      noon: svg('<circle cx="12" cy="12" r="5" fill="#ffd34d"/>' + rays('#ffd34d', [0, 45, 90, 135, 180, 225, 270, 315])),
      afternoon: svg('<circle cx="10" cy="9.5" r="4.6" fill="#ffc259"/><path fill="#e8e4da" d="M9.5 19.5a3.2 3.2 0 0 1 .3-6.4 4.2 4.2 0 0 1 8-.2 3.3 3.3 0 0 1-.3 6.6z"/>'),
      dusk: svg(horizon + '<path fill="#f2813c" d="M6.5 18.5a5.5 5.5 0 0 1 11 0z"/><path stroke="#f2813c" d="M12 4v5.2M9.8 7.2L12 9.4l2.2-2.2"/><path stroke="#cfc4ae" d="M7 21.5h10"/>'),
      evening: svg(horizon + '<path fill="#b9a6e8" d="M16.6 13.4A5 5 0 0 1 10.4 7a5.2 5.2 0 1 0 6.200 6.4z"/><circle cx="18" cy="7" r="1.1" fill="#f6efe0"/>'),
      night: svg(moon('#cfdcff') + '<circle cx="17.5" cy="6" r="1.1" fill="#f6efe0"/>'),
      midnight: svg(moon('#8fa4e8') + '<g stroke="#f6efe0" stroke-width="1.3"><path d="M17 3.5v4M15 5.500h4M20.500 9.500v2M19.500 10.500h2"/></g>'),
      auto: svg('<circle cx="12" cy="12" r="8.5" stroke="#cfc4ae"/><path stroke="#f6efe0" d="M12 7.500V12l3 2"/>'),
    };
    const info = {
      auto: ['自動', 'Auto'], early: ['早朝', 'Early'], morning: ['朝', 'Morning'], noon: ['正午', 'Noon'], afternoon: ['午後', 'Afternoon'],
      dusk: ['夕暮れ', 'Dusk'], evening: ['宵', 'Evening'], night: ['夜', 'Night'], midnight: ['深夜', 'Midnight'],
    };
    const btn = $('#time'), pop = $('#time-pop');
    const items = () => [...pop.children];
    const paintTime = () => {
      const mode = time.mode(), now = time.get();
      btn.innerHTML = ICON[now];
      const label = `Time of day: ${info[now][1]}${mode === 'auto' ? ' (auto)' : ''}`;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      for (const b of items()) b.setAttribute('aria-checked', String(b.dataset.t === mode));
    };
    const close = (refocus) => {
      if (pop.hidden) return;
      pop.hidden = true; btn.setAttribute('aria-expanded', 'false');
      if (refocus) btn.focus();
    };
    const open = () => {
      $('#season-pop').hidden = true; $('#season').setAttribute('aria-expanded', 'false');
      paintTime();
      pop.hidden = false; btn.setAttribute('aria-expanded', 'true');
      (items().find((b) => b.getAttribute('aria-checked') === 'true') || items()[0]).focus();
    };
    for (const t of ['auto', ...time.names]) {
      pop.append(el('button', { type: 'button', role: 'menuitemradio', 'data-t': t, onclick: () => { time.set(t); paintTime(); close(true); } },
        el('i', { class: 'ico', html: ICON[t] }), el('b', { lang: 'ja' }, info[t][0]), el('small', {}, info[t][1])));
    }
    btn.onclick = () => (pop.hidden ? open() : close());
    pop.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 3, ArrowUp: -3 }[e.key];
      const all = items(), at = all.indexOf(document.activeElement);
      const next = step ? (at + step + all.length) % all.length : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : -1;
      if (e.key === 'Tab') close();
      if (next < 0) return;
      e.preventDefault(); e.stopPropagation(); // arrows must not turn the street
      all[next].focus();
    });
    addEventListener('pointerdown', (e) => { if (!e.target.closest?.('#time-wrap')) close(); });
    addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });
    $('#season').addEventListener('click', () => close());
    // auto mode follows the clock, so the icon has to as well
    setInterval(paintTime, 30_000);
    paintTime();
  }
}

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
if (!vend) { addEventListener('resize', size); size(); frame(); }
