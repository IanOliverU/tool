import { shelf, zipAll } from './shelf/store.js';
import { createShelfView } from './shelf/view.js';
import { $, el, createTool, sound, setSound, onWake, curtainUp } from './ui.js';
import { createVend } from './vend.js';
import { startMusic, stopMusic } from './music.js';
import { arm, boot } from './boot.js';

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
  document.title = `${t.name} — Gakon`;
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
  document.title = 'Gakon — background remover, image, audio & video converters';
  if (vend) { vend.close(); dialog.hidden = true; return; }
  view.append(
    el('p', { class: 'home-sub jp' }, 'ひとつの箱、いろんな道具。'),
    el('h1', { class: 'home-title' }, 'One box, every little tool.'),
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
/* preloader: three real steps. Each part of the bar is a CSS animation that keeps moving while the main thread is
   busy, and nothing is ever read back or restarted, so the bar cannot slip backwards. */
const ld = { el: $('#loader'), parts: [$('#loader .steps')] };
/** Carries the bar from wherever it has got to up to full, in one move. */
const fillUp = () => {
  const fill = $('#loader .bar b');
  if (!fill) return;
  fill.style.transform = getComputedStyle(fill).transform;
  fill.style.animation = 'none';
  void fill.offsetWidth; // start the transition from there
  fill.style.transition = 'transform .8s cubic-bezier(.4,0,.2,1)';
  fill.style.transform = 'scaleX(1)';
};
/** Step n is running (0..2); every step before it gets its tick. 3 ticks them all. */
const stage = (n) => ld.parts.forEach((list) => [...(list?.children || [])].forEach((item, i) => {
  item.classList.toggle('done', i < n);
  item.classList.toggle('now', i === n);
}));
// let a frame reach the screen before a step that blocks (the timeout covers background tabs, which get no frames)
const painted = () => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 500); });
const reveal = () => {
  document.body.classList.remove('loading');
  document.body.classList.add('lifted');
  // the machine powers up first; music and the welcome follow it
  const street = window.__kitbag?.street;
  const on = localStorage.getItem('kitbag.sound') !== '0';
  Promise.resolve(street && boot({ street, panel: street.panel, sound: { on } }))
    .catch((e) => console.warn('boot skipped', e))
    .finally(curtainUp); // only now may anything else make a sound
};
const loaded = async () => {
  if (!ld.el) return reveal();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  stage(3);
  fillUp();
  // the machine goes dark behind the loader, so it can power up once you see it
  const street = window.__kitbag?.street;
  if (street) await arm({ street, panel: street.panel }).catch(() => {});
  // hold a moment so the last tick is seen, then fade to the street
  setTimeout(() => { ld.el.classList.add('done'); setTimeout(() => { ld.el.remove(); reveal(); }, 950); }, 1000);
};
try {
  await Promise.race([document.fonts.load('700 40px "Noto Sans JP"'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
  const { createStreet } = await import('./street.js');
  stage(1);
  await painted();
  const street = await createStreet($('#room'), {
    onSlot: () => vend.slot(),
    onTake: () => vend.take(),
    onPon: () => vend.pon(),
    onShelf: (id) => files.open(id === 'all' ? undefined : id),
  });
  window.__kitbag = { street }; // debug hook (seasons)
  // the pick-up tray: kept files stand in the slot, and a button reaches them when the slot is out of view
  const files = createShelfView({ shelf, zipAll });
  const button = document.body.appendChild(Object.assign(document.createElement('button'), { type: 'button', id: 'shelf-open', hidden: true }));
  button.addEventListener('click', () => files.open());
  const sync = async () => {
    const list = await shelf.list();
    street.shelf.set(list);
    button.hidden = !list.length;
    button.textContent = `受け取り Files (${list.length})`;
  };
  shelf.onChange(sync);
  sync().catch((e) => console.warn('tray unavailable', e));
  vend = createVend(street,TOOLS.map((t) => ({ ...t, takes: TAKES[t.id] })));
  document.body.classList.add('has-street');
  // one frame first, so this step is on screen before the first render blocks
  await new Promise((r) => { requestAnimationFrame(r); setTimeout(r, 500); });
  stage(2);
  try { sessionStorage.removeItem('kitbag-retry'); } catch { /* private mode */ }
} catch (e) {
  console.warn('3D street unavailable, using the flat page', e);
  // a file that did not arrive (a busy server, a dropped connection) is worth one more try; a browser only retries by reloading
  let again = false;
  try {
    if (/fetch|import/i.test(e?.message) && !sessionStorage.getItem('kitbag-retry')) {
      sessionStorage.setItem('kitbag-retry', '1');
      again = true; // only once the mark is down, or it could reload for ever
    }
  } catch { /* private mode */ }
  if (again) setTimeout(() => location.reload(), 1500);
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
// sound stays off until the page has been clicked (and the loader has gone): then the music starts, unless muted before
onWake(() => { if (sound.on) startMusic(); paint(); });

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
      pop.querySelectorAll('button[data-s]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.s === now)));
    };
    const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
    for (const s of seasons.names) {
      pop.append(el('button', { type: 'button', role: 'menuitemradio', 'data-s': s, onclick: () => { seasons.set(s); paintSeason(); close(); } }, el('i', { class: 'ico', html: ICON[s] }), el('b', { lang: 'ja' }, info[s][0]), el('small', {}, info[s][1])));
    }
    // extra scenery on top of the season: each is its own switch
    const street = window.__kitbag.street;
    for (const [name, kanji, label, icon] of [
      ['rain', '雨', 'Rain', svg('<path fill="#9fb4c8" d="M7 14a4 4 0 0 1-.3-8 5.5 5.5 0 0 1 10.6 1A3.5 3.5 0 0 1 17 14z"/><path stroke="#7cc0ee" stroke-width="1.8" stroke-linecap="round" d="M8 17l-1 3M13 17l-1 3M18 17l-1 3"/>')],
      ['festival', '祭', 'Festival', svg('<path fill="#e2533a" d="M12 5c4.2 0 6.4 3.1 6.4 7s-2.2 7-6.4 7-6.4-3.1-6.4-7 2.2-7 6.4-7z"/><path stroke="#f6d36b" stroke-width="2" d="M9 4.5h6M9 19.5h6M12 2v2.5M12 20v2"/>')],
    ]) {
      const key = `kitbag-${name}`;
      const b = el('button', { type: 'button', role: 'menuitemcheckbox' }, el('i', { class: 'ico', html: icon }), el('b', { lang: 'ja' }, kanji), el('small', {}, label));
      const show = (on) => { street[name].set(on); b.setAttribute('aria-checked', String(on)); };
      b.onclick = () => { const on = !street[name].get(); show(on); try { localStorage.setItem(key, on ? '1' : ''); } catch { /* private mode */ } paintSeason(); close(); };
      pop.append(b);
      let saved = false;
      try { saved = localStorage.getItem(key) === '1'; } catch { /* private mode */ }
      show(saved);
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
