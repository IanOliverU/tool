// Shared UI: mascot, sound, and the generic "drop files → options → queue" tool view.

export const $ = (sel, root = document) => root.querySelector(sel);

export function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v;
    else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) n.append(kid);
  return n;
}

export function fmtSize(n) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

export function baseName(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(0, i) : name;
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = el('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/* ---------- sound (tiny WebAudio blips; toggled from the header) ---------- */
let ctx = null;
export const sound = { on: localStorage.getItem('kitbag.sound') !== '0' };

export function setSound(on) {
  sound.on = on;
  localStorage.setItem('kitbag.sound', on ? '1' : '0');
}

function blip(freqs, dur = 0.09, type = 'square', vol = 0.04) {
  if (!sound.on) return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    freqs.forEach((f, i) => {
      const t = ctx.currentTime + i * dur;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = f;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + dur);
    });
  } catch { /* audio is optional */ }
}
export const sfx = {
  drop: () => blip([520, 780]),
  done: () => blip([660, 880, 1320], 0.08),
  fail: () => blip([220, 160], 0.14, 'sawtooth'),
};

/* ---------- mascot: "Bagsy", a little kit bag ---------- */
const BAG = [
  '............r...',
  '......hhhh..r...',
  '.....h....h.w...',
  '.....h....h.w...',
  '..rrrrrzzrrrrr..',
  '.lzzzzzzzzzzzzs.',
  '.lbbbbbbbbbbqbs.',
  '.lbbbbbbbbbbbbs.',
  '.lbbbbbbbbbbbbs.',
  '.lbbbbbbbbbbbbs.',
  '.lbbbbbbbbbbbbs.',
  '.lbbbbbbbbbbbbs.',
  '.lbbbbbbbbbbbbs.',
  '..ssssssssssss..',
  '..ff........ff..',
];
const COLORS = { b: '#2f7bff', l: '#6fa8ff', s: '#1d4fb8', z: '#f2f2f2', h: '#ffb347', q: '#ffb347', r: '#ff5f57', w: '#9aa0a6', f: '#0e2a66' };
const MOUTHS = {
  idle: [[6, 11], [7, 11], [8, 11], [9, 11]],
  work: [[7, 11], [8, 11], [7, 12], [8, 12]],
  happy: [[5, 11], [6, 12], [7, 12], [8, 12], [9, 12], [10, 11]],
  error: [[5, 12], [6, 11], [7, 11], [8, 11], [9, 11], [10, 12]],
};

export function mascotSVG(mood = 'idle') {
  let px = '';
  BAG.forEach((row, y) => [...row].forEach((c, x) => {
    if (COLORS[c]) px += `<rect x="${x}" y="${y}" width="1" height="1" fill="${COLORS[c]}"/>`;
  }));
  const eye = (x) => `<g class="eye"><rect x="${x}" y="7" width="2" height="3" fill="#000"/><rect x="${x}" y="7" width="1" height="1" fill="#fff"/></g>`;
  const cheeks = '<rect x="2" y="10" width="2" height="1" fill="#ff7fa3"/><rect x="12" y="10" width="2" height="1" fill="#ff7fa3"/>';
  const mouth = MOUTHS[mood].map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="#000"/>`).join('');
  return `<svg class="mascot" viewBox="0 0 16 15" shape-rendering="crispEdges" role="img" aria-label="Bagsy, the Kitbag mascot">${px}${eye(4)}${eye(10)}${cheeks}${mouth}</svg>`;
}

/* ---------- generic tool view ---------- */
/**
 * cfg: {
 *   title, accept, dropTitle, dropHint, auto, note,
 *   options: [{ id, label, type: 'select'|'range'|'number'|'check'|'color', ..., show(vals) }],
 *   process(file, opts, progress(0..1, label?)) -> { blob, name, info? }
 * }
 */
export function createTool(cfg) {
  const root = el('section');
  const mascotWrap = el('div', { class: 'mascot-wrap', html: mascotSVG('idle') });
  const mood = el('p', { class: 'mood' }, cfg.idleText || 'drop something in');
  const input = el('input', { type: 'file', accept: cfg.accept, multiple: true });
  const drop = el('label', { class: 'drop' },
    el('strong', { html: cfg.dropTitle || 'Drag &amp; Drop<br>Files' }),
    el('span', {}, cfg.dropHint || 'or click to browse'),
    el('em', {}, 'ドラッグ＆ドロップ'),
    input);
  const optsBox = el('div', { class: 'opts' });
  const queue = el('ul', { class: 'queue' });
  const goBtn = el('button', { class: 'btn', disabled: true }, cfg.actionLabel || 'Convert');
  const allBtn = el('button', { class: 'btn ghost', disabled: true }, 'Download all');
  const clearBtn = el('button', { class: 'btn ghost', disabled: true }, 'Clear');
  const actions = el('div', { class: 'actions' }, cfg.auto ? null : goBtn, allBtn, clearBtn);

  root.append(
    el('h1', { class: 'tool-title' }, cfg.title, cfg.jp ? el('small', { class: 'jp' }, cfg.jp) : null),
    mascotWrap, mood, drop, optsBox, actions, queue,
    cfg.note ? el('p', { class: 'note', html: cfg.note }) : null,
  );

  const setMood = (m, text) => {
    mascotWrap.className = 'mascot-wrap ' + (m === 'work' ? 'work' : m === 'happy' ? 'happy' : '');
    mascotWrap.innerHTML = mascotSVG(m);
    mood.textContent = text;
  };

  /* options */
  const vals = {};
  const fields = [];
  for (const o of cfg.options || []) {
    vals[o.id] = o.value;
    let ctrl;
    const out = el('span', { class: 'val' });
    const sync = () => { if (o.type === 'range') out.textContent = o.format ? o.format(vals[o.id]) : vals[o.id]; };
    if (o.type === 'select') {
      ctrl = el('select', {}, o.choices.map(([v, l]) => el('option', { value: v, ...(String(v) === String(o.value) ? { selected: true } : {}) }, l)));
      ctrl.onchange = () => { vals[o.id] = ctrl.value; refresh(); };
    } else if (o.type === 'check') {
      ctrl = el('input', { type: 'checkbox', ...(o.value ? { checked: true } : {}) });
      ctrl.onchange = () => { vals[o.id] = ctrl.checked; refresh(); };
    } else {
      ctrl = el('input', { type: o.type, value: o.value, min: o.min, max: o.max, step: o.step });
      ctrl.oninput = () => { vals[o.id] = o.type === 'range' || o.type === 'number' ? Number(ctrl.value) : ctrl.value; sync(); refresh(); };
    }
    sync();
    const wrap = el('label', { class: 'opt' + (o.type === 'check' ? ' check' : '') },
      o.type === 'check' ? [ctrl, o.label] : [o.label, ctrl], o.type === 'range' ? out : null);
    fields.push({ o, wrap });
    optsBox.append(wrap);
  }
  function refresh() {
    for (const { o, wrap } of fields) wrap.style.display = !o.show || o.show(vals) ? '' : 'none';
  }
  refresh();

  /* queue */
  const items = [];
  let busy = false;

  function addFiles(list) {
    const files = [...list].filter((f) => !cfg.filter || cfg.filter(f));
    if (!files.length) { setMood('error', 'that file type is not supported here'); sfx.fail(); return; }
    sfx.drop();
    for (const file of files) {
      const thumb = el('div', { class: 'thumb' }, file.type.startsWith('image/') ? el('img', { src: URL.createObjectURL(file), alt: '' }) : (file.name.split('.').pop() || '').toUpperCase().slice(0, 4));
      const sub = el('div', { class: 'sub' }, `${fmtSize(file.size)} · waiting`);
      const bar = el('i');
      const side = el('div');
      const row = el('li', { class: 'item' }, thumb,
        el('div', { class: 'meta' }, el('div', { class: 'name', title: file.name }, file.name), sub, el('div', { class: 'bar' }, bar)), side);
      queue.append(row);
      items.push({ file, row, thumb, sub, bar, side, state: 'idle', result: null });
    }
    update();
    if (cfg.auto) run();
  }

  function update() {
    const pending = items.some((i) => i.state === 'idle');
    goBtn.disabled = busy || !pending;
    allBtn.disabled = !items.some((i) => i.result);
    clearBtn.disabled = busy || !items.length;
    if (!busy) {
      const done = items.filter((i) => i.result).length;
      if (!items.length) setMood('idle', cfg.idleText || 'drop something in');
      else if (pending) setMood('idle', `${items.filter((i) => i.state === 'idle').length} ready`);
      else if (done) setMood('happy', `done — ${done} file${done > 1 ? 's' : ''}`);
    }
  }

  async function run() {
    if (busy) return;
    busy = true;
    update();
    for (const it of items) {
      if (it.state !== 'idle') continue;
      it.state = 'running';
      setMood('work', `working on ${it.file.name}…`);
      it.sub.className = 'sub';
      const progress = (p, label) => {
        it.bar.style.width = `${Math.max(0, Math.min(1, p)) * 100}%`;
        if (label) it.sub.textContent = label;
      };
      try {
        progress(0.02, 'starting…');
        const res = await cfg.process(it.file, { ...vals }, progress);
        it.result = res;
        it.state = 'done';
        progress(1);
        it.sub.className = 'sub ok';
        it.sub.textContent = `${fmtSize(it.file.size)} → ${fmtSize(res.blob.size)}${res.info ? ' · ' + res.info : ''}`;
        if (res.blob.type.startsWith('image/')) {
          it.thumb.replaceChildren(el('img', { src: URL.createObjectURL(res.blob), alt: '' }));
        }
        it.side.replaceChildren(el('button', { class: 'btn', onclick: () => download(res.blob, res.name) }, 'Download'));
        sfx.done();
      } catch (e) {
        console.error(e);
        it.state = 'error';
        it.sub.className = 'sub err';
        it.sub.textContent = e?.message || String(e);
        it.bar.style.width = '0';
        it.side.replaceChildren(el('button', { class: 'btn ghost', onclick: () => { it.state = 'idle'; it.sub.className = 'sub'; it.sub.textContent = 'waiting'; it.side.replaceChildren(); update(); if (cfg.auto) run(); } }, 'Retry'));
        sfx.fail();
      }
    }
    busy = false;
    update();
    if (items.some((i) => i.state === 'error') && !items.some((i) => i.state === 'idle')) {
      const ok = items.filter((i) => i.result).length;
      if (!ok) setMood('error', 'something went wrong — see the error below');
    }
  }

  goBtn.onclick = run;
  allBtn.onclick = () => {
    items.filter((i) => i.result).forEach((i, n) => setTimeout(() => download(i.result.blob, i.result.name), n * 250));
  };
  clearBtn.onclick = () => { items.length = 0; queue.replaceChildren(); update(); };

  input.onchange = () => { addFiles(input.files); input.value = ''; };
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => addFiles(e.dataTransfer.files));
  // allow dropping anywhere on the page section
  root.addEventListener('dragover', (e) => e.preventDefault());
  root.addEventListener('drop', (e) => { if (e.target !== drop && !drop.contains(e.target)) { e.preventDefault(); addFiles(e.dataTransfer.files); } });
  // paste images from the clipboard
  const onPaste = (e) => { const fs = [...(e.clipboardData?.files || [])]; if (fs.length) addFiles(fs); };
  document.addEventListener('paste', onPaste);

  return { el: root, destroy: () => document.removeEventListener('paste', onPaste) };
}
