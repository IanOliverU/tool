// What the machine's screen shows: pick a tool, load your files (preview and rename them), spin, then take the results.
import { el, fmtSize, download, buildOptions, baseName } from './ui.js';
import { createMascot } from './mascot.js';
import { press, coin, gakon, finished, oops, startWash, stopWash } from './sounds.js';

// one small drawing per tool, matching the object that drops into the tray
const ICONS = {
  bgremove: '<rect x="22" y="6" width="76" height="80" fill="#8d8577"/><path d="M22 6h19v20H22zm38 0h19v20H60zM41 26h19v20H41zm38 0h19v20H79zM22 46h19v20H22zm38 0h19v20H60zM41 66h19v20H41zm38 0h19v20H79z" fill="#d8d0bc"/><circle cx="60" cy="40" r="24" fill="#e8a832" stroke="#fdf8ea" stroke-width="5"/><circle cx="60" cy="40" r="11" fill="#5a3218"/><path d="M57 66h6v20h-6z" fill="#5a7a3a"/>',
  image: '<rect x="28" y="10" width="62" height="72" fill="#cfc8b6" transform="rotate(8 60 46)"/><g transform="rotate(-5 60 46)"><rect x="28" y="10" width="62" height="72" fill="#f4ecd8"/><rect x="33" y="15" width="52" height="50" fill="#b07a6a"/><circle cx="70" cy="30" r="7" fill="#f8e0a8"/><path d="M33 65l24-32 28 32z" fill="#3a3a5a"/></g>',
  mp3: '<rect x="14" y="18" width="92" height="60" rx="6" fill="#4a433a"/><rect x="21" y="24" width="78" height="38" fill="#efe6ce"/><path d="M21 38h78v8H21z" fill="#c8553a"/><rect x="34" y="46" width="52" height="14" rx="7" fill="#1d1712"/><circle cx="43" cy="53" r="5" fill="#efe6ce"/><circle cx="77" cy="53" r="5" fill="#efe6ce"/><path d="M36 78l5-11h38l5 11z" fill="#2c2824"/>',
  flac: '<rect x="16" y="12" width="62" height="70" fill="#8a3a2a"/><circle cx="74" cy="47" r="34" fill="#16120f" stroke="#5a5046"/><circle cx="74" cy="47" r="24" fill="none" stroke="#3a332c"/><circle cx="74" cy="47" r="12" fill="#e0a040"/><circle cx="74" cy="47" r="3" fill="#16120f"/>',
  file: '<path d="M34 8h38l18 18v58H34z" fill="#8d8577"/><path d="M72 8v18h18z" fill="#5c564b"/><path d="M44 40h36v5H44zm0 14h36v5H44zm0 14h24v5H44z" fill="#d8d0bc"/>',
  video: '<rect x="12" y="20" width="96" height="56" rx="4" fill="#3a352e"/><rect x="22" y="26" width="76" height="18" fill="#efe6ce"/><path d="M22 39h76v5H22z" fill="#4a6a7a"/><circle cx="38" cy="62" r="11" fill="#0c0a08"/><circle cx="82" cy="62" r="11" fill="#0c0a08"/><circle cx="38" cy="62" r="4" fill="#d8d0bc"/><circle cx="82" cy="62" r="4" fill="#d8d0bc"/>',
};
const icon = (id) => el('i', { html: `<svg viewBox="0 0 120 92" aria-hidden="true">${ICONS[id]}</svg>` });

// how the tools are shelved
const SHELVES = [
  { name: 'Image', jp: '画像', icon: 'image', tools: ['bgremove', 'image'] },
  { name: 'Music', jp: '音楽', icon: 'mp3', tools: ['mp3', 'flac'] },
  { name: 'Video', jp: '動画', icon: 'video', tools: ['video'] },
  { name: 'File', jp: '書類', icon: 'file', tools: [] },
];

// what Pon says while each kind is being worked on
const WORKING = {
  bgremove: ['背景を消しています。少々お待ちください。', 'Clearing the background! The first time I fetch my cutting tools, so give me a moment.'],
  image: ['写真を現像しています。少々お待ちください。', 'Developing your picture. Please keep this tab open.'],
  mp3: ['テープを巻いています。少々お待ちください。', 'Winding the tape. Please keep this tab open.'],
  flac: ['レコードに針を落とします。少々お待ちください。', 'Needle down! Please keep this tab open.'],
  video: ['フィルムを回しています。少々お待ちください。', 'Rolling the film. Big videos take a while, so keep this tab open.'],
};

// what Pon says when a tool is picked
const INTRO = {
  bgremove: ['背景を消します。写真を入れてください。', 'Background Remover: I cut the background out of your photo. Drop one or more photos into the machine.'],
  image: ['画像を変換します。形式を選んで、画像を入れてください。', 'Image Converter: change pictures to PNG, JPG, WEBP and more. Pick a format, then drop your pictures in.'],
  mp3: ['エムピースリーに変換します。ファイルを入れてください。', 'MP3 Converter: audio or video goes in, MP3 comes out. You can choose the bitrate and the sample rate in Hz.'],
  flac: ['フラックを変換します。ファイルを入れてください。', 'FLAC Converter: turn FLAC files into MP3, WAV, OGG, M4A or AIFF. Pick a format, then drop your files in.'],
  video: ['動画を変換します。大きい動画は少し時間がかかります。', 'Video Converter: change the format or size of a video. Big videos take a while.'],
};

const ext = (name) => (name.includes('.') ? name.split('.').pop() : '').toLowerCase();
const clean = (s) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim();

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

  const TIPS = [
    ['ファイルは端末の外に出ません。安心してください。', 'A promise: your files never leave your device. Everything happens right here.'],
    ['ファイルはどこにでもドラッグできます。', 'Tip: you can drop a file anywhere on the page, or paste a screenshot.'],
    ['ダウンロードの前に、名前を変えられます。', 'Tip: you can preview and rename every file before you download it.'],
    ['何個でも一緒に入れられます。', 'Put in several files at once. I will work through them one by one.'],
    ['左と右を見てください。いい夕方ですね。', 'Look left and right. Drag the street, or use your arrow keys.'],
  ];
  const hello = () => {
    const h = new Date().getHours();
    return h < 11 ? 'おはようございます！' : h < 18 ? 'こんにちは！' : 'こんばんは！';
  };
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
  const header = (title) => el('header', {},
    el('h1', {}, title || tool.title, el('small', {}, meta.jp)),
    el('a', { class: 'btn ghost', href: '#/' }, '✕ Back'));
  function show(view, ...parts) {
    screen.dataset.view = view;
    screen.replaceChildren(...parts);
    screen.scrollTop = 0;
  }

  function forget() {
    for (const it of items) for (const u of [it.url, it.outUrl]) if (u) URL.revokeObjectURL(u);
    items = []; current = null;
  }

  /** The categories; a category with more than one tool then asks which. */
  function menu() {
    const tile = (tag, attrs, pic, name, note) => el(tag, attrs,
      icon(pic), el('b', {}, name), el('small', {}, note));
    const page = (title, sub, back, tiles) => show('menu',
      el('header', {}, el('h1', {}, title, el('small', {}, sub)), back),
      el('nav', { class: 'cats', style: `--n:${tiles.length}` }, tiles));
    const categories = () => page('What do you need?', 'ファイルがコインです · Your file is the coin', null,
      SHELVES.map((shelf) => {
        const [first, ...more] = shelf.tools;
        if (!first) return tile('div', { class: 'soon' }, shelf.icon, shelf.name, '準備中 · Coming soon');
        if (!more.length) return tile('a', { href: `#/${first}` }, shelf.icon, shelf.name, shelf.jp);
        return tile('button', { type: 'button', onclick: () => inside(shelf) }, shelf.icon, shelf.name, shelf.jp);
      }));
    const inside = (shelf) => {
      press();
      page(shelf.name, shelf.jp, el('button', { class: 'btn ghost', type: 'button', onclick: categories }, '← Back'),
        shelf.tools.map((id) => {
          const p = products.find((x) => x.id === id);
          return tile('a', { href: `#/${id}` }, id, p.name, p.takes);
        }));
      pon.say('どちらにしますか？', 'Which one would you like?');
    };
    categories();
    pon.compact(false);
    pon.say(`${hello()}道具を選んでください。`, 'Hi, I’m Pon, and this is my machine! Pick a category on the screen to begin.');
  }

  /* ---------- 1. choose files ---------- */
  function ready() {
    stage = 'pick';
    forget();
    street.clearTray();
    street.lookAt('screen');
    street.load(null, '投入');
    pon.compact(true);
    input.accept = tool.accept || '';
    const drop = el('button', { class: 'drop', type: 'button', onclick: () => input.click() },
      el('strong', {}, 'Drop your files here'),
      el('span', {}, 'or touch to choose them'),
      el('em', {}, 'コインを入れてください'));
    const hasOptions = (tool.options || []).length > 0;
    show('pick',
      header(),
      el('div', { class: 'cols' + (hasOptions ? '' : ' single') }, hasOptions ? controls.el : null, drop),
      el('p', { class: 'note', html: tool.note || '' }));
    street.screen(`コインをどうぞ`);
    pon.say(...INTRO[meta.id]);
  }

  /* ---------- 2. preview and rename ---------- */
  function add(list) {
    if (!tool || busy) return;
    const all = [...list];
    const good = all.filter((f) => !tool.filter || tool.filter(f));
    if (!good.length) {
      if (!all.length) return;
      oops();
      pon.say('このファイルは使えません。', `Oh! This tool can’t take that kind of file. Try another one.`, 'oops');
      return;
    }
    if (stage === 'take') { forget(); street.clearTray(); }
    press();
    for (const file of good) {
      items.push({ file, name: baseName(file.name) || 'file', url: URL.createObjectURL(file), out: null, outUrl: null, error: '' });
    }
    current = items[items.length - good.length];
    loaded();
    const skipped = all.length - good.length;
    pon.say('受け取りました。スタートを押してください。', `Got ${items.length === 1 ? 'it' : `${items.length} files`}!${skipped ? ` I left out ${skipped} I can’t take.` : ''} Check the preview, rename if you like, then press Start.`);
  }

  /** A player or picture for whatever this is; says so when the browser can't show it. */
  function media(blob, url, name) {
    const type = blob.type, e = ext(name);
    const no = () => el('p', { class: 'nopreview' }, el('b', {}, e.toUpperCase() || 'FILE'), el('span', {}, 'This browser can’t preview it. Download it to open it.'));
    const fallback = (node) => { node.addEventListener('error', () => node.replaceWith(no())); return node; };
    if (type.startsWith('image/') || /^(png|jpe?g|webp|avif|gif|bmp|svg|ico)$/.test(e)) return fallback(el('img', { src: url, alt: `Preview of ${name}` }));
    if (type.startsWith('video/') || /^(mp4|webm|mov|mkv|avi|m4v)$/.test(e)) return fallback(el('video', { src: url, controls: true, playsinline: true }));
    if (type.startsWith('audio/') || /^(mp3|flac|wav|ogg|m4a|aac|opus)$/.test(e)) return fallback(el('audio', { src: url, controls: true }));
    return no();
  }

  function bench(done) {
    const pane = el('div', { class: 'preview' });
    const rows = new Map();
    function select(it) {
      current = it;
      for (const [i, row] of rows) row.classList.toggle('on', i === it);
      const out = done && it.out;
      const blob = out ? it.out.blob : it.file;
      pane.replaceChildren(
        media(blob, out ? it.outUrl : it.url, out ? it.out.name : it.file.name),
        el('p', {}, out ? `${fmtSize(it.file.size)} → ${fmtSize(blob.size)}${it.out.info ? ' · ' + it.out.info : ''}` : `${fmtSize(it.file.size)} · original`));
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
    return [list, pane];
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
    show('load',
      header(),
      el('div', { class: 'bench' + (hasOptions ? '' : ' single') }, hasOptions ? controls.el : null, ...bench(false)),
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'btn', onclick: start }, `Start ▶  ${items.length} file${items.length > 1 ? 's' : ''}`),
        el('button', { type: 'button', class: 'btn ghost', onclick: () => input.click() }, '+ Add more'),
        el('button', { type: 'button', class: 'btn ghost', onclick: ready }, 'Clear')));
    street.screen('スタートを押してね  PRESS START');
    const thumb = items[0];
    picture(thumb.file).then((p) => { if (stage === 'load' && items[0] === thumb) { street.load(p, ext(thumb.file.name).toUpperCase().slice(0, 4)); p?.close?.(); } });
  }

  const picture = (blob) => (blob.type.startsWith('image/') ? createImageBitmap(blob).catch(() => null) : Promise.resolve(null));
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------- 3. spin ---------- */
  async function start() {
    if (busy || stage !== 'load' || !items.length) return;
    busy = true;
    stage = 'spin';
    street.screen('受付中…');
    const opts = { ...controls.vals };
    const title = el('div', { class: 'name' });
    const count = el('p', { class: 'count' });
    bar.style.width = '0';
    status.textContent = 'inserting…';
    show('spin', header(), count, title, el('div', { class: 'bar' }, bar), status);
    street.lookAt('spin');
    try {
      coin();
      await street.insert(ext(items[0].file.name).toUpperCase().slice(0, 4));
      pon.say(...WORKING[meta.id], 'work');
      street.setBusy(true);
      const started = performance.now();
      let halfway = false;
      startWash(meta.id);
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
        const from = reached, mark = performance.now(), left = Math.max(0, (n ? 1400 : 4200) - (mark - began));
        while (performance.now() - mark < left) {
          progress(from + (1 - from) * ((performance.now() - mark) / left));
          await wait(120);
        }
        progress(1);
      }
    } finally {
      stopWash();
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
    const p = await picture(first.out.blob);
    await street.drop(p);
    street.lookAt('tray');
    street.screen('ガコン！  KLANG!', 1);
    pon.say('ガコン！', 'Gakon! It is in the tray.', 'happy');
    await street.dispense(meta.id, ext(first.out.name).toUpperCase(), p, () => { gakon(); setTimeout(finished, 600); });
    p?.close?.();
    await wait(900);
    busy = false;
    taken();
  }

  /* ---------- 4. take ---------- */
  function taken() {
    stage = 'take';
    street.lookAt('screen');
    const n = items.filter((i) => i.out).length;
    const failed = items.length - n;
    show('take',
      header('Ready to take'),
      el('div', { class: 'bench single' }, ...bench(true)),
      el('div', { class: 'actions' },
        el('button', { type: 'button', class: 'btn', onclick: take }, n > 1 ? `Download all (${n})` : 'Download'),
        el('button', { type: 'button', class: 'btn ghost', onclick: () => { for (const i of items) { i.out = null; i.error = ''; } loaded(); } }, 'Change settings'),
        el('button', { type: 'button', class: 'btn ghost', onclick: ready }, 'New files')));
    street.screen('お受け取りください  TAKE IT');
    pon.say('できました！お受け取りください。ありがとうございました。', failed ? `${n} ready, ${failed} did not work. Preview and rename, then download.` : 'All done! Preview it, give it a new name, then download.', 'happy');
  }

  function save(it) {
    if (!it.out) return;
    download(it.out.blob, `${it.name || baseName(it.out.name)}.${ext(it.out.name)}`);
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
      if (!tool || busy) return;
      if (stage === 'pick') input.click();
      else if (stage === 'load') start();
    },
    open(t, cfg) {
      press();
      meta = t; tool = cfg;
      controls = buildOptions(cfg.options);
      street.select(t.id);
      ready();
    },
    close() {
      tool = null; controls = null; stage = 'pick';
      forget();
      street.clearTray();
      street.select(null);
      street.load(null, '投入');
      street.screen('画面タッチ');
      menu();
    },
  };
}
