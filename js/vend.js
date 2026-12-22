// What the machine's screen shows: pick a tool, load your files (preview and rename them), spin, then take the results.
import { el, fmtSize, download, buildOptions, baseName } from './ui.js';
import { createMascot, NAME } from './mascot.js';
import { coverArt } from './cover.js';
import { player } from './player.js';
import { watchHints } from './tips.js';
import { duckMusic } from './music.js';
import { press, finished, oops } from './sounds.js';
import { morph } from './coin/morph.js';
import { shelf } from './shelf/store.js';
import { workStart, workStop, release, tray, settle } from './vendsfx.js';

// one set of line icons: same stroke, same round ends, one vermilion detail each
const ICONS = {
  bgremove: '<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/><circle class="hi" cx="12" cy="10" r="2.8"/><path class="hi" d="M7.5 17.5c.6-2.5 2.4-3.7 4.5-3.7s3.9 1.2 4.5 3.7"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle class="hi" cx="9" cy="10" r="1.7"/><path d="M5 18l5.2-5 3.3 3.2 2.5-2.4 4 4"/>',
  mp3: '<path d="M9 17.5V6l10-2v11.5"/><circle class="hi" cx="6.6" cy="17.5" r="2.4"/><circle class="hi" cx="16.6" cy="15.5" r="2.4"/>',
  flac: '<circle cx="12" cy="12" r="8.5"/><circle class="hi" cx="12" cy="12" r="2.6"/><path d="M12 6.4a5.6 5.6 0 0 1 5.6 5.6"/>',
  video: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path class="hi" d="M10 9.2v5.6l5-2.8z"/>',
  doc: '<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4"/><path class="hi" d="M9 12h6M9 15.5h6"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 14.5h17M9.5 9.5v10"/><path class="hi" d="M3.5 9.5h17"/>',
};
const icon = (id) => el('i', { class: 'ico', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[id]}</svg>` });

// a conversion that kept you waiting this long (ms) is announced like an arriving train
const LONG_JOB = 12000;

// what Pon says while each kind is being worked on
const WORKING = {
  doc: ['書類を書き写しています。少々お待ちください。', 'Copying your document. Just a moment.'],
  table: ['表を並べ替えています。少々お待ちください。', 'Arranging your table. Just a moment.'],
  bgremove: ['背景を消しています。少々お待ちください。', 'Clearing the background. The first time takes a little longer while the tools load.'],
  image: ['写真を現像しています。少々お待ちください。', 'Developing your picture. Please keep this tab open.'],
  mp3: ['テープを巻いています。少々お待ちください。', 'Winding the tape. Please keep this tab open.'],
  flac: ['レコードに針を落とします。少々お待ちください。', 'Needle down! Please keep this tab open.'],
  video: ['フィルムを回しています。少々お待ちください。', 'Rolling the film. Big videos take a while, so keep this tab open.'],
};

// what Pon says when a tool is picked
const INTRO = {
  doc: ['書類を変換します。ファイルを入れてください。', 'Document Converter: TXT, Markdown, HTML or Word goes in; PDF, text or a web page comes out.'],
  table: ['表を変換します。ファイルを入れてください。', 'Table Converter: CSV, TSV and JSON, turned into each other.'],
  bgremove: ['背景を消します。写真を入れてください。', 'Background Remover: this cuts the background out of your photo. Drop one or more photos into the machine.'],
  image: ['画像を変換します。形式を選んで、画像を入れてください。', 'Image Converter: change pictures to PNG, JPG, WEBP and more. Pick a format, then drop your pictures in.'],
  mp3: ['エムピースリーに変換します。ファイルを入れてください。', 'MP3 Converter: audio or video goes in, MP3 comes out. You can choose the bitrate and the sample rate in Hz.'],
  flac: ['フラックを変換します。ファイルを入れてください。', 'FLAC Converter: turn FLAC files into MP3, WAV, OGG, M4A or AIFF. Pick a format, then drop your files in.'],
  video: ['動画を変換します。大きい動画は少し時間がかかります。', 'Video Converter: change the format or size of a video. Big videos take a while.'],
};

const DROP_ICON = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 38v10a4 4 0 0 0 4 4h36a4 4 0 0 0 4-4V38"/><path d="M32 10v28M21 27l11 11 11-11"/></svg>';
const ext = (name) => (name.includes('.') ? name.split('.').pop() : '').toLowerCase();
const clean = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();

/* auto-detect: what a file is, and which tools can take it (the first one is used straight away) */
const kind = (f) => {
  const e = ext(f.name);
  if (f.type.startsWith('image/') || /^(png|jpe?g|webp|avif|bmp|gif|svg|ico)$/.test(e)) return 'image';
  if (e === 'flac') return 'flac';
  if (/^(mp4|mov|mkv|avi|webm|m4v|flv|wmv|ts)$/.test(e) || f.type.startsWith('video/')) return 'video';
  if (f.type.startsWith('audio/') || /^(mp3|wav|ogg|m4a|aac|opus|aiff?|wma)$/.test(e)) return 'audio';
  if (/^(csv|tsv|json)$/.test(e)) return 'table';
  if (/^(txt|md|markdown|html?|docx)$/.test(e)) return 'text';
  return '';
};
const OFFERS = { image: ['image', 'bgremove'], flac: ['flac', 'mp3'], audio: ['mp3'], video: ['video', 'mp3'], table: ['table'], text: ['doc'] };
const OFFER_NAME = { image: 'Convert', bgremove: 'Remove background', flac: 'Convert', video: 'Convert' };
const offerName = (id, k) => (id === 'mp3' ? (k === 'video' ? 'Take the audio' : 'To MP3') : OFFER_NAME[id]);

export function createVend(street, products) {
  const screen = street.panel;
  screen.addEventListener('click', (e) => { if (e.target.closest('button, a')) press(); });
  const pon = createMascot({
    onTalk: (v) => street.deco.talk(v),
  });
  let tool = null, meta = null, controls = null, busy = false;
  /** 'pick' (choose files), 'load' (preview and rename), 'spin', 'take' */
  let stage = 'pick';
  let items = [], current = null;
  /** files waiting for their tool to open, and the choices for what is loaded now */
  let pending = null, offers = null;
  // the station announcement (announce.js) speaks through the attendant
  if (street.announce) street.announce.voice = (jp, en) => pon.say(jp, en, 'happy');

  const TIPS = [
    ['ファイルは端末の外に出ません。安心してください。', 'A promise: your files never leave your device. Everything happens right here.'],
    ['ファイルはどこにでもドラッグできます。', 'Tip: you can drop a file anywhere on the page, or paste a screenshot.'],
    ['ダウンロードの前に、名前を変えられます。', 'Tip: you can preview and rename every file before you download it.'],
    ['何個でも一緒に入れられます。', 'You can put in several files at once. They are done one by one.'],
    ['左と右を見てください。いい夕方ですね。', 'Look left and right. Drag the street, or use your arrow keys.'],
  ];
  const hello = () => {
    const h = new Date().getHours();
    return h < 11 ? 'おはようございます！' : h < 18 ? 'こんにちは！' : 'こんばんは！';
  };
  watchHints(screen, (jp, en) => pon.say(jp, en), () => busy);
  let tips = 0, quiet = Date.now();
  for (const ev of ['pointerdown', 'keydown', 'pointermove']) addEventListener(ev, () => { quiet = Date.now(); }, { passive: true });
  setInterval(() => {
    if (busy || document.hidden || (stage !== 'pick') || Date.now() - quiet < 22000) return;
    quiet = Date.now();
    pon.say(...TIPS[tips++ % TIPS.length]);
  }, 2000);

  const input = el('input', { type: 'file', multiple: true, hidden: true });
  input.onchange = () => { add(input.files); input.value = ''; };
  document.body.append(input);

  const status = el('p', { class: 'vend-status', 'aria-live': 'polite' });
  const bar = el('i');
  // like the selection button on a real machine: every tool has a number
  const NUMBER = { bgremove: '01', image: '02', mp3: '03', flac: '04', video: '05', doc: '06', table: '07' };
  const STEPS = [['選択', 'Set'], ['処理', 'Run'], ['受取', 'Take']];
  /** The top bar of a tool screen: selection number, name, a three-step tracker and Back. */
  /** Two-line label like a ticket machine button: Japanese on top, small English beneath. */
  const two = (jp, en) => [el('b', {}, jp), el('small', {}, en)];
  /** The one instruction line, with the step number: "① ..." */
  const ask = (n, jp, en) => el('p', { class: 'ask' }, el('i', { 'aria-hidden': 'true' }, '①②③'[n - 1]), el('span', {}, el('b', {}, jp), el('small', {}, en)));
  const header = (title, step = 1) => el('header', { class: 'kiosk' },
    el('div', { class: 'sel' },
      el('b', { class: 'num', 'aria-hidden': 'true' }, NUMBER[meta.id] || '00'),
      el('h1', {}, title || tool.title, el('small', {}, meta.jp))),
    el('ol', { class: 'steps', 'aria-label': 'Steps' }, STEPS.map(([jp, en], i) => el('li', { class: i + 1 < step ? 'past' : i + 1 === step ? 'now' : '' },
      el('i', {}, i + 1 < step ? '✓' : String(i + 1)), el('span', {}, en), el('small', {}, jp)))),
    el('a', { class: 'btn ghost back', href: '#/' }, two('戻る', 'Back')));
  function show(view, ...parts) {
    screen.dataset.view = view;
    screen.replaceChildren(...parts.filter(Boolean)); // a missing part must not print as "null"
    screen.scrollTop = 0;
  }

  function forget() {
    for (const it of items) for (const u of [it.url, it.outUrl]) if (u) URL.revokeObjectURL(u);
    items = []; current = null;
  }

  /** The front screen: just drop a file. The tool names underneath are a shortcut. */
  function menu() {
    input.accept = '';
    show('menu',
      el('button', { class: 'drop any', type: 'button', onclick: () => input.click() },
        el('div', { class: 'kinds' }, ['image', 'mp3', 'video', 'doc'].map(icon)),
        el('strong', {}, 'Drop any file'),
        el('span', {}, 'photo · music · video · document')),
      el('nav', { class: 'quick', 'aria-label': 'Tools' }, products.map((p) => el('a', { href: `#/${p.id}` }, icon(p.id), p.name))));
    pon.compact(false);
    pon.say(`${hello()}ファイルを入れてください。`, `Hi, I’m ${NAME}! Drop any file here and I’ll show you what you can do with it.`);
  }

  /* ---------- 1. choose files ---------- */
  function ready() {
    street.announce?.hush();
    stage = 'pick';
    forget();
    street.clearTray();
    street.lookAt('screen');
    street.load(null, '投入');
    pon.compact(true);
    input.accept = tool.accept || '';
    const drop = el('button', { class: 'drop', type: 'button', onclick: () => input.click() },
      el('i', { class: 'drop-ico', 'aria-hidden': 'true', html: '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10 38v10a4 4 0 0 0 4 4h36a4 4 0 0 0 4-4V38"/><path d="M32 10v28M21 27l11 11 11-11"/></svg>' }),
      el('strong', {}, 'Drop files'));
    const hasOptions = (tool.options || []).length > 0;
    show('pick',
      header(),
      el('div', { class: 'cols' + (hasOptions ? '' : ' single') }, hasOptions ? controls.el : null, drop));
    street.screen(`コインをどうぞ`);
    pon.say(...INTRO[meta.id]);
  }

  /* ---------- 2. preview and rename ---------- */
  /** Opens the right tool for these files. Files of another kind than the first one are left out. */
  function detectAndOpen(all, id) {
    const k = kind(all[0]);
    if (!k) return false;
    const files = all.filter((f) => kind(f) === k);
    offers = { kind: k, ids: OFFERS[k] };
    const next = id || OFFERS[k][0];
    pending = files;
    location.hash = `#/${next}`;
    return true;
  }

  function add(list) {
    if (busy) return;
    const all = [...list];
    const good = tool ? all.filter((f) => !tool.filter || tool.filter(f)) : [];
    if (!good.length) {
      if (!all.length) return;
      // not for this tool (or no tool yet): switch to the one that fits
      if (detectAndOpen(all)) return;
      oops();
      pon.say('このファイルは使えません。', `Oh! This tool can’t take that kind of file. Try another one.`, 'oops');
      return;
    }
    if (stage === 'take') { forget(); street.clearTray(); }
    const k = kind(good[0]);
    offers = k && OFFERS[k].includes(meta.id) ? { kind: k, ids: OFFERS[k] } : null;
    press();
    for (const file of good) {
      items.push({ file, name: baseName(file.name) || 'file', url: URL.createObjectURL(file), out: null, outUrl: null, error: '' });
    }
    current = items[items.length - good.length];
    loaded();
    const skipped = all.length - good.length;
    pon.say('受け取りました。スタートを押してください。', `Got ${items.length === 1 ? 'it' : `${items.length} files`}!${skipped ? ` ${skipped} can’t be used here, so leave those out.` : ''} Check the preview, rename if you like, then press Start.`);
  }

  /** A player or picture for whatever this is; says so when the browser can't show it. */
  function media(blob, url, name) {
    const type = blob.type, e = ext(name);
    // text is shown as text (never run); a PDF uses the browser's own viewer
    if (/^(txt|md|markdown|html?|csv|tsv|json)$/.test(e)) {
      const pre = el('pre', { class: 'textview' });
      blob.slice(0, 6000).text().then((s) => { pre.textContent = s; });
      return pre;
    }
    if (e === 'pdf') return el('iframe', { class: 'pdfview', src: url, title: `Preview of ${name}` });
    const no = () => el('p', { class: 'nopreview' }, el('b', {}, e.toUpperCase() || 'FILE'), el('span', {}, 'This browser can’t preview it. Download it to open it.'));
    const fallback = (node) => { node.addEventListener('error', () => node.replaceWith(no())); return node; };
    if (type.startsWith('image/') || /^(png|jpe?g|webp|avif|gif|bmp|svg|ico)$/.test(e)) return fallback(el('img', { src: url, alt: `Preview of ${name}` }));
    if (type.startsWith('video/') || /^(mp4|webm|mov|mkv|avi|m4v)$/.test(e)) return fallback(el('video', { src: url, controls: true, playsinline: true }));
    if (type.startsWith('audio/') || /^(mp3|flac|wav|ogg|m4a|aac|opus)$/.test(e)) return player(url, (box) => box.replaceWith(no()));
    return no();
  }

  function bench(done) {
    const pane = el('div', { class: 'preview' });
    const receipt = done ? el('div', { class: 'lcd' }) : null;
    const rows = new Map();
    function select(it) {
      current = it;
      for (const [i, row] of rows) row.classList.toggle('on', i === it);
      const out = done && it.out;
      const blob = out ? it.out.blob : it.file;
      pane.replaceChildren(
        media(blob, out ? it.outUrl : it.url, out ? it.out.name : it.file.name),
        el('p', {}, out ? `${fmtSize(it.file.size)} → ${fmtSize(blob.size)}${it.out.info ? ' · ' + it.out.info : ''}` : `${fmtSize(it.file.size)} · original`));
      // music shows the cover stored in the file, taken from the original
      if (kind(it.file) === 'audio' || kind(it.file) === 'flac') {
        coverArt(it.file).then((art) => {
          if (!art || current !== it || !pane.isConnected) return;
          const src = URL.createObjectURL(art);
          const img = el('img', { class: 'cover', alt: `Cover art of ${it.name}` });
          img.onload = img.onerror = () => URL.revokeObjectURL(src);
          img.src = src;
          pane.querySelector('.cover')?.remove();
          pane.prepend(img);
        });
      }
      if (receipt) {
        const cell = (k, v, cls = '') => el('div', { class: 'cell ' + cls }, el('small', {}, k), el('b', {}, v));
        const diff = out ? Math.round((1 - blob.size / it.file.size) * 100) : 0;
        receipt.replaceChildren(
          cell('IN 入力', fmtSize(it.file.size)),
          cell('OUT 出力', out ? fmtSize(blob.size) : '—'),
          out ? (diff === 0 ? cell('SIZE 容量', 'SAME') : cell(diff > 0 ? 'SMALLER 軽量' : 'LARGER 増加', `${diff > 0 ? '−' : '+'}${Math.abs(diff)}%`, diff > 0 ? 'good' : 'warn')) : cell('STATUS', 'ERROR', 'warn'));
      }
    }
    const list = el('ul', { class: 'files' }, items.map((it) => {
      const suffix = done && it.out ? ext(it.out.name) : '';
      const name = el('input', { type: 'text', value: it.name, spellcheck: 'false', 'aria-label': `New name for ${it.file.name}` });
      name.oninput = () => { it.name = clean(name.value); };
      name.onchange = () => { it.name = clean(name.value) || baseName(it.file.name) || 'file'; name.value = it.name; };
      name.onfocus = () => { if (current !== it) select(it); };
      name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };
      const side = done
        ? (it.out ? el('button', { type: 'button', class: 'mini', title: 'Download', 'aria-label': `Download ${it.name}`, onclick: () => save(it) }, '↓') : el('span', { class: 'mini err', title: it.error }, '!'))
        : el('button', { type: 'button', class: 'mini', title: 'Remove', 'aria-label': `Remove ${it.file.name}`, onclick: () => remove(it) }, '✕');
      const row = el('li', {},
        el('button', { type: 'button', class: 'look', title: 'Preview', 'aria-label': `Preview ${it.file.name}`, onclick: () => select(it) }, '▶'),
        el('div', { class: 'rename' }, name, suffix ? el('small', {}, `.${suffix}`) : null),
        side,
        it.error ? el('p', { class: 'err' }, it.error) : null);
      rows.set(it, row);
      return row;
    }));
    select(items.includes(current) ? current : items[0]);
    return done ? [el('div', { class: 'stack' }, list, receipt), pane] : [list, pane];
  }

  function remove(it) {
    URL.revokeObjectURL(it.url);
    items = items.filter((i) => i !== it);
    if (!items.length) return ready();
    loaded();
  }

  function loaded() {
    stage = 'load';
    street.lookAt('screen');
    const hasOptions = (tool.options || []).length > 0;
    const [list, pane] = bench(false);
    const sec = (en, jp) => el('h2', { class: 'sec' }, en, el('small', {}, jp));
    const other = offers && offers.ids.length > 1
      ? el('div', { class: 'offers', role: 'group', 'aria-label': 'What to do with it' }, offers.ids.map((id) => el('button', {
        type: 'button', class: 'offer', 'aria-pressed': String(id === meta.id),
        onclick: () => { if (id !== meta.id) { pending = items.map((i) => i.file); location.hash = `#/${id}`; } },
      }, icon(id), offerName(id, offers.kind))))
      : null;
    show('load',
      header(),
      other,
      el('div', { class: 'bench two' },
        el('div', { class: 'stack' },
          el('div', { class: 'group files-group' }, sec(items.length > 1 ? `Files · ${items.length}` : 'File', '投入ファイル'), list),
          hasOptions ? el('div', { class: 'group' }, sec('Settings', '設定'), controls.el) : null),
        pane),
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'btn', onclick: start }, two('スタート', `Start · ${items.length} file${items.length > 1 ? 's' : ''}`)),
        el('button', { type: 'button', class: 'btn ghost', onclick: () => input.click() }, two('追加', 'Add more')),
        el('button', { type: 'button', class: 'btn ghost', onclick: ready }, two('取消', 'Clear'))));
    street.screen('スタートを押してね  PRESS START');
    const thumb = items[0];
    picture(thumb.file).then((p) => { if (stage === 'load' && items[0] === thumb) { street.load(p, ext(thumb.file.name).toUpperCase().slice(0, 4)); p?.close?.(); } });
  }

  /** What to print on the object in the machine: the image itself, or a song's cover. */
  const picture = async (blob) => {
    if (blob.type.startsWith('video/')) return still(blob);
    const art = blob.type.startsWith('image/') ? blob : await coverArt(blob);
    return art ? createImageBitmap(art).catch(() => null) : null;
  };
  /** One frame from a video, for the film in the window; null if the browser can't play it quickly. */
  const still = (blob) => new Promise((resolve) => {
    const v = document.createElement('video'), url = URL.createObjectURL(blob);
    let done = false;
    const end = (p) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      v.onloadeddata = v.onseeked = v.onerror = null;
      v.removeAttribute('src'); v.load();
      URL.revokeObjectURL(url);
      resolve(p);
    };
    const timer = setTimeout(end, 1500, null);
    v.muted = true; v.preload = 'auto';
    v.onerror = () => end(null);
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 0) / 4); };
    v.onseeked = () => createImageBitmap(v).then(end, () => end(null));
    v.src = url;
  });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- 3. spin ---------- */
  async function start() {
    if (busy || stage !== 'load' || !items.length) return;
    busy = true;
    stage = 'spin';
    street.screen('受付中…');
    const opts = { ...controls.vals };
    // your file turns into the coin while it is still on the screen
    const coinExt = ext(items[0].file.name).toUpperCase().slice(0, 4);
    const thumb = (current === items[0] && screen.querySelector('.preview > img, .preview > video')) || screen.querySelector('.files li');
    const from = await morph({ panel: screen, ext: coinExt, thumb }).catch(() => null);
    const title = el('div', { class: 'name' });
    const count = el('p', { class: 'count' });
    bar.style.width = '0';
    status.textContent = 'inserting…';
    street.announce?.hush();
    show('spin', header(null, 2), ask(2, '処理中です。しばらくお待ちください', 'Working. Please keep this tab open'), count, title, el('div', { class: 'bar' }, bar), status);
    street.lookAt('spin');
    let long = false; // a wait worth announcing at the end
    try {
      await street.insert(coinExt, from);
      pon.say(...WORKING[meta.id], 'work');
      street.setBusy(true);
      const started = performance.now();
      let halfway = false;
      workStart(meta.id); duckMusic(Infinity);
      for (const [n, it] of items.entries()) {
        it.error = ''; it.out = null;
        if (it.outUrl) { URL.revokeObjectURL(it.outUrl); it.outUrl = null; }
        count.textContent = items.length > 1 ? `File ${n + 1} of ${items.length}` : 'Working';
        title.textContent = it.name;
        title.title = it.file.name;
        const p = await picture(it.file);
        street.load(p, ext(it.file.name).toUpperCase().slice(0, 4));
        p?.close?.();
        let reached = 0;
        const progress = (v, label) => {
          reached = Math.max(0, Math.min(1, v));
          const all = (n + Math.max(0, Math.min(1, v))) / items.length;
          bar.style.width = `${all * 100}%`;
          if (label) status.textContent = label;
          if (!halfway && all >= 0.5 && performance.now() - started > 9000) { halfway = true; pon.say('半分できました。もう少しです。', 'Halfway there. Just a little more!', 'work'); }
          street.screen(`処理中 ${Math.round(all * 100)}%`, all);
        };
        progress(0.02, 'starting…');
        const began = performance.now();
        try {
          it.out = await tool.process(it.file, opts, progress);
          it.outUrl = URL.createObjectURL(it.out.blob);
        } catch (e) {
          console.error(e);
          it.error = e?.message || String(e);
        }
        // quick jobs still take long enough to be watched
        const from = reached, mark = performance.now(), left = Math.max(0, (n ? 450 : 1500) - (mark - began));
        while (performance.now() - mark < left) {
          progress(from + (1 - from) * ((performance.now() - mark) / left));
          await wait(120);
        }
        progress(1);
      }
      long = performance.now() - started >= LONG_JOB;
    } finally {
      workStop(); duckMusic(0);
      street.setBusy(false);
    }

    const first = items.find((i) => i.out);
    if (!first) {
      busy = false;
      oops();
      loaded();
      pon.say('申し訳ありません。返却します。', 'Oh no, the machine gave your coin back. The message by the file says what went wrong.', 'oops');
      return;
    }
    current = first;
    const p = (await picture(first.out.blob)) || (await picture(first.file));
    await street.drop(p);
    street.lookAt('tray');
    street.screen('ガコン！  KLANG!', 1);
    pon.say('ガコン！', 'Gakon! It is in the tray.', 'happy');
    await street.dispense(meta.id, ext(first.out.name).toUpperCase(), p, {
      onRelease: release,
      onHit: tray,
      onSettle: () => { settle(); if (!long || !street.announce) setTimeout(finished, 250); }, // the chime takes the timer's place
    });
    p?.close?.();
    await keep();
    await wait(450);
    busy = false;
    taken(long && !!street.announce);
  }

  /* ---------- 4. take ---------- */
  function taken(announced) {
    stage = 'take';
    street.lookAt('screen');
    const n = items.filter((i) => i.out).length;
    const failed = items.length - n;
    show('take',
      header('Ready to take', 3),
      el('div', { class: 'bench single' }, ...bench(true)),
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'btn', onclick: take }, two('ダウンロード', n > 1 ? `Download all (${n})` : 'Download')),
        el('button', { type: 'button', class: 'btn ghost', onclick: () => { for (const i of items) { i.out = null; i.error = ''; } loaded(); } }, two('設定を変える', 'Change settings')),
        el('button', { type: 'button', class: 'btn ghost', onclick: ready }, two('新しいファイル', 'New files'))));
    street.screen('お受け取りください  TAKE IT');
    if (announced) street.announce.arrive(failed ? `${n} ready, ${failed} did not work.` : '');
    else pon.say('できました！お受け取りください。ありがとうございました。', failed ? `${n} ready, ${failed} did not work. Preview and rename, then download.` : 'All done! Preview it, give it a new name, then download.', 'happy');
  }

  function save(it) {
    if (!it.out) return;
    download(it.out.blob, `${it.name || baseName(it.out.name)}.${ext(it.out.name)}`);
  }
  /** Every finished file is kept in the pick-up tray for a day, so it can be previewed and saved later. */
  async function keep() {
    let newest = null;
    for (const it of items.filter((i) => i.out)) {
      const name = `${it.name || baseName(it.out.name)}.${ext(it.out.name)}`;
      try { newest = await shelf.add({ blob: it.out.blob, name, tool: meta.id }); }
      catch (e) { console.warn('could not keep the file', e); }
    }
    // if nothing could be kept, the object that fell stays where it is
    if (newest) await street.shelve(newest);
  }
  function take() {
    items.filter((i) => i.out).forEach((it, n) => setTimeout(() => save(it), n * 350));
  }

  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer?.files.length) add(e.dataTransfer.files); });
  addEventListener('paste', (e) => { if (e.clipboardData?.files.length) add(e.clipboardData.files); });

  return {
    get busy() { return busy; },
    pon() { pon.again(); },
    take,
    slot() {
      if (busy) return;
      if (!tool || stage === 'pick') input.click();
      else if (stage === 'load') start();
    },
    open(t, cfg) {
      press();
      meta = t; tool = cfg;
      controls = buildOptions(cfg.options);
      street.select(t.id);
      ready();
      if (pending) { const files = pending; pending = null; add(files); }
    },
    close() {
      street.announce?.hush();
      tool = null; controls = null; stage = 'pick'; offers = null; pending = null;
      forget();
      street.clearTray();
      street.select(null);
      street.load(null, '投入');
      street.screen('画面タッチ');
      menu();
    },
  };
}
