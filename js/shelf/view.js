// 取り出し口, the pick-up tray: every converted file, to look at, play and take home for a day.
// createShelfView({ shelf, zipAll }) -> { open(id?), close(), isOpen }
import { el, fmtSize, baseName, download } from '../ui.js';
import { player } from '../player.js';
import { coverArt } from '../cover.js';
import { KEEP_MS } from './store.js';

const CSS = new URL('../../css/shelf.css', import.meta.url).href;
const TEXT_LIMIT = 200 * 1024, TABLE_LIMIT = 400 * 1024, ROWS = 200, COLS = 50;

const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  down: svg('<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>'),
  trash: svg('<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>'),
  pen: svg('<path d="M5 19l1-4L16 5l3 3L9 18z"/>'),
  play: svg('<path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none"/>'),
  pause: svg('<path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z" fill="currentColor" stroke="none"/>'),
  loud: svg('<path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/><path d="M16.5 9a4.5 4.5 0 0 1 0 6"/>'),
  mute: svg('<path d="M4 9.5h4l5-4v13l-5-4H4z" fill="currentColor"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>'),
  loop: svg('<path d="M17 3l3 3-3 3M4 12V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 12v3a3 3 0 0 1-3 3H4"/>'),
  pip: svg('<path d="M4 5h16v14H4z"/><path d="M12 12h6v5h-6z" fill="currentColor"/>'),
  full: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
  note: svg('<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'),
  tray: svg('<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h5l1 2.5h4l1-2.5h5"/>'),
};

const extOf = (name) => (name.lastIndexOf('.') > 0 ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '');
const clock = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
const sizeOf = (r) => r.size ?? r.blob?.size ?? 0;

function kindOf(r) {
  if (r.kind && r.kind !== 'other') return r.kind;
  const type = r.type || r.blob?.type || '', ext = extOf(r.name);
  if (type.startsWith('image/')) return 'image';
  if (type.startsWith('video/')) return 'video';
  if (type.startsWith('audio/')) return 'audio';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'csv' || ext === 'tsv') return 'table';
  if (type.startsWith('text/') || ['txt', 'md', 'json', 'html', 'srt', 'vtt'].includes(ext)) return 'text';
  return 'other';
}

/** How long before the tray lets a file go. */
function left(r, short) {
  const min = Math.max(1, Math.ceil((r.at + KEEP_MS - Date.now()) / 60000));
  const hours = Math.round(min / 60);
  if (short) return min < 60 ? `残り${min}分` : `残り${hours}時間`;
  return min < 60 ? `残り${min}分 ${min} min left` : `残り${hours}時間 ${hours} h left`;
}

/** CSV / TSV, quotes included; stops after `max` rows. */
function parseRows(text, sep, max) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length && rows.length < max; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if ((cell || row.length) && rows.length < max) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.length > 1 || r[0] !== '');
}

const label = (jp, en) => [el('span', { lang: 'ja' }, jp), el('small', {}, en)];
const button = (cls, attrs, ...kids) => el('button', { type: 'button', class: cls, ...attrs }, ...kids);
const iconButton = (icon, name, onclick, cls = 'shelf-ib') => button(cls, { 'aria-label': name, title: name, html: ICON[icon], onclick });

export function createShelfView({ shelf, zipAll }) {
  if (!document.querySelector('link[href$="css/shelf.css"]')) document.head.append(el('link', { rel: 'stylesheet', href: CSS }));

  let ui = null, records = [], selected = null, unsubscribe = null, returnTo = null, ticker = 0, dragging = false;
  let shown = null; // what the stage holds: { id, size, cleanup[] }
  let turn = 0;     // only the latest refresh may paint
  const thumbs = new Map(); // id -> { url, own }
  let volume = 1, muted = false, rate = 1, loop = false; // the next video opens the way you left the last one

  /* ---------- the frame ---------- */
  function build() {
    const count = el('span', { class: 'shelf-count', 'aria-live': 'polite' });
    const list = el('ul', { class: 'shelf-list', 'aria-label': 'ファイル Files' });
    const stage = el('div', { class: 'shelf-stage' });
    const info = el('div', { class: 'shelf-info' });
    const notice = el('p', { class: 'shelf-notice' });
    const status = el('span', { class: 'shelf-status', role: 'status' });
    const zip = button('shelf-btn main', { onclick: takeAll }, label('まとめて保存', 'Download all · ZIP'));
    const clear = button('shelf-btn', { onclick: () => confirming(true) }, label('全部消す', 'Clear all'));
    const no = button('shelf-btn', { onclick: () => confirming(false) }, label('やめる', 'Keep'));
    const yes = button('shelf-btn main', { onclick: clearAll }, label('消す', 'Delete all'));
    const ask = el('b', {});
    const confirm = el('div', { class: 'shelf-confirm', role: 'alertdialog', 'aria-label': 'Delete all files', hidden: true }, ask, no, yes);
    const actions = el('div', { class: 'shelf-all' }, status, clear, zip);
    const closeBtn = iconButton('close', '閉じる Close', () => close());
    const main = el('div', { class: 'shelf-main' }, list, el('section', { class: 'shelf-view' }, stage, info));
    const empty = el('div', { class: 'shelf-empty' },
      el('i', { html: ICON.tray }), el('b', { lang: 'ja' }, 'まだ何もありません'), el('p', {}, 'Nothing here yet. Converted files land in this tray.'));
    const dialog = el('dialog', { class: 'shelf', 'aria-labelledby': 'shelf-title' },
      el('header', { class: 'shelf-head' },
        el('h2', { id: 'shelf-title' }, el('span', { lang: 'ja' }, '取り出し口'), el('small', {}, 'Pick-up tray')), count, closeBtn),
      main, empty,
      el('footer', { class: 'shelf-foot' }, notice, actions, confirm));
    document.body.append(dialog);

    // nothing done in here may reach the machine or the street underneath
    for (const type of ['keyup', 'paste', 'wheel', 'pointerdown', 'pointerup', 'click', 'change', 'input']) dialog.addEventListener(type, (e) => e.stopPropagation());
    for (const type of ['dragenter', 'dragover', 'dragleave', 'drop']) dialog.addEventListener(type, (e) => { e.preventDefault(); e.stopPropagation(); });
    dialog.addEventListener('keydown', onKey);
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); back(); });
    dialog.addEventListener('close', () => { if (!dialog.open) tidy(); });
    // a press that starts and ends on the dimmed backdrop closes the tray
    let pressed = false;
    dialog.addEventListener('mousedown', (e) => { pressed = e.target === dialog; });
    dialog.addEventListener('click', (e) => { if (pressed && e.target === dialog) close(); });

    return { dialog, count, list, stage, info, notice, status, zip, clear, confirm, ask, no, actions, main, empty, closeBtn };
  }

  function confirming(on) {
    ui.confirm.hidden = !on;
    ui.actions.hidden = on;
    ui.ask.textContent = `${records.length}件すべて消しますか？ Delete all ${records.length}?`;
    if (on) ui.no.focus(); else if (!ui.clear.disabled) ui.clear.focus();
  }

  // Esc backs out of one thing at a time
  function back() {
    if (!ui.confirm.hidden) confirming(false);
    else close();
  }

  function onKey(e) {
    e.stopPropagation();
    if (e.key === 'Escape') {
      if (document.fullscreenElement) return;
      e.preventDefault(); back(); return;
    }
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !ui.confirm.hidden) return;
    // fields, players and scrolling previews keep their own arrows
    if (e.target.closest?.('input, select, textarea, .shelf-video, .player, .shelf-keys')) return;
    const at = records.findIndex((r) => r.id === selected);
    const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, Home: 0, End: records.length - 1 }[e.key];
    if (to === undefined || !records.length) return;
    e.preventDefault();
    // focus follows to the list: whatever had it may be replaced along with the preview
    select(records[Math.max(0, Math.min(records.length - 1, to))].id, true);
  }

  /* ---------- the list ---------- */
  function thumbFor(r) {
    const box = el('span', { class: 'shelf-thumb' });
    const tag = () => box.replaceChildren(el('em', {}, extOf(r.name).slice(0, 4).toUpperCase() || '?'));
    const show = (url) => box.replaceChildren(el('img', { src: url, alt: '', draggable: 'false', onerror: tag }));
    const had = thumbs.get(r.id);
    if (had) { if (had.url) show(had.url); else tag(); return box; }
    const keep = (pic) => {
      const own = typeof pic !== 'string';
      const url = own ? URL.createObjectURL(pic) : pic;
      thumbs.set(r.id, { url, own });
      show(url);
    };
    if (r.thumb) keep(r.thumb);
    else if (kindOf(r) === 'image' && r.blob) keep(r.blob);
    else {
      tag();
      const entry = { url: null, own: false };
      thumbs.set(r.id, entry);
      if (kindOf(r) === 'audio' && r.blob) coverArt(r.blob).then((pic) => { if (pic && thumbs.get(r.id) === entry) keep(pic); });
    }
    return box;
  }

  const dropThumb = (id) => { const t = thumbs.get(id); if (t?.own) URL.revokeObjectURL(t.url); thumbs.delete(id); };

  // Chromium can hand a file to the desktop by dragging it out of the page; elsewhere the button does it
  function dragOut(e, r) {
    if (!r.blob) return;
    const url = URL.createObjectURL(r.blob);
    const name = r.name.replace(/[\\/:*?"<>|]+/g, '_');
    e.dataTransfer.effectAllowed = 'copy';
    e.dataTransfer.setData('DownloadURL', `${r.blob.type || 'application/octet-stream'}:${name}:${url}`);
    e.dataTransfer.setData('text/plain', r.name);
    dragging = true;
    // the browser may still be reading the file after the drop, so the address outlives the drag by a minute
    e.currentTarget.addEventListener('dragend', () => { dragging = false; setTimeout(() => URL.revokeObjectURL(url), 60_000); }, { once: true });
  }

  function paintList() {
    const focused = ui.list.contains(document.activeElement);
    const top = ui.list.scrollTop, sideways = ui.list.scrollLeft;
    ui.list.replaceChildren(...records.map((r) => el('li', { draggable: 'true', ondragstart: (e) => dragOut(e, r) },
      button('shelf-row', { 'data-id': String(r.id), title: r.name, onclick: () => select(r.id, true) },
        thumbFor(r),
        el('span', { class: 'shelf-meta' }, el('b', {}, r.name), el('small', {}, `${fmtSize(sizeOf(r))} · ${left(r, true)}`))))));
    ui.list.scrollTop = top;
    ui.list.scrollLeft = sideways;
    mark(focused);
  }

  function mark(focus) {
    for (const row of ui.list.querySelectorAll('.shelf-row')) {
      const on = row.dataset.id === String(selected);
      row.setAttribute('aria-current', on ? 'true' : 'false');
      row.tabIndex = on ? 0 : -1;
      if (!on) continue;
      if (focus) row.focus({ preventScroll: true });
      row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  function select(id, focus) {
    selected = id;
    mark(focus);
    showSelected();
  }

  async function refresh() {
    const mine = ++turn;
    let next, kept;
    try {
      next = await shelf.list();
      kept = await shelf.persisted;
    } catch (e) {
      console.error(e);
      ui.status.textContent = '読み込めません Could not read the tray';
      return;
    }
    if (mine !== turn || !ui.dialog.open) return;
    const was = records.findIndex((r) => r.id === selected);
    records = next;
    for (const id of [...thumbs.keys()]) if (!records.some((r) => r.id === id)) dropThumb(id);
    if (!records.some((r) => r.id === selected)) selected = records[Math.max(0, Math.min(was, records.length - 1))]?.id ?? null;

    const total = records.reduce((n, r) => n + sizeOf(r), 0);
    ui.count.textContent = records.length ? `${records.length}件 ${records.length} file${records.length > 1 ? 's' : ''} · ${fmtSize(total)}` : '';
    const drag = navigator.userAgentData && matchMedia('(pointer: fine)').matches ? ' Drag a file out to your desktop too.' : '';
    ui.notice.classList.toggle('warn', kept === false);
    ui.notice.replaceChildren(...(kept === false
      ? [el('span', { lang: 'ja' }, '一時保存です。必要なファイルは保存してください。'), ' Not saved for later: these can disappear when you close or reload the page. Download what you need.']
      : [el('span', { lang: 'ja' }, '1日間、この端末の中だけに保存。'), ` Kept for one day, only on this device.${drag}`]));
    ui.main.hidden = !records.length;
    ui.empty.hidden = !!records.length;
    ui.zip.disabled = ui.clear.disabled = !records.length;
    if (!records.length) { ui.confirm.hidden = true; ui.actions.hidden = false; }
    const inside = ui.dialog.contains(document.activeElement);
    paintList();
    showSelected();
    if (!inside || !ui.dialog.contains(document.activeElement)) focusFirst();
  }

  const focusFirst = () => (ui.list.querySelector('[aria-current="true"]') || ui.closeBtn).focus({ preventScroll: true });

  /* ---------- the big preview ---------- */
  function clearStage() {
    if (!shown) return;
    shown.cleanup.forEach((fn) => fn());
    shown = null;
    ui.stage.replaceChildren();
    ui.info.replaceChildren();
  }

  function showSelected() {
    const r = records.find((x) => x.id === selected);
    if (!r) return clearStage();
    if (shown?.id === r.id && shown.size === sizeOf(r)) return paintInfo(r); // a rename must not restart the video
    clearStage();
    const view = shown = { id: r.id, size: sizeOf(r), cleanup: [], facts: '' };
    paintInfo(r);
    preview(r, view).catch((e) => { console.error(e); if (shown === view) unplayable(r, 'このファイルは開けません', 'This file could not be opened.'); });
  }

  function urlFor(view, blob) {
    const url = URL.createObjectURL(blob);
    view.cleanup.push(() => URL.revokeObjectURL(url));
    return url;
  }

  function fact(view, text) {
    view.facts = text;
    const out = ui.info.querySelector('.shelf-facts');
    if (shown === view && out) out.textContent = text;
  }

  function unplayable(r, jp, en, extra) {
    ui.stage.replaceChildren(el('div', { class: 'shelf-card' },
      el('b', { class: 'ext' }, extOf(r.name).toUpperCase() || 'FILE'),
      el('p', { lang: 'ja' }, jp), el('p', { class: 'en' }, en),
      el('div', { class: 'shelf-card-actions' }, r.blob ? button('shelf-btn main', { onclick: () => download(r.blob, r.name) }, label('保存する', 'Download')) : null, extra)));
  }

  async function preview(r, view) {
    const kind = kindOf(r), ext = extOf(r.name);
    if (!r.blob) return unplayable(r, 'ファイルがありません', 'The file data is missing.');
    if (kind === 'image') return image(r, view);
    if (kind === 'video') return video(r, view);
    if (kind === 'audio') return audio(r, view);
    if (kind === 'pdf') return pdf(r, view);
    if (kind === 'table' && (ext === 'csv' || ext === 'tsv')) return table(r, view);
    if (kind === 'text' || (kind === 'table' && ext === 'json')) return text(r, view);
    unplayable(r, 'プレビューはありません', 'No preview for this kind of file. Download it to open it.');
  }

  function image(r, view) {
    const url = urlFor(view, r.blob);
    const img = el('img', { src: url, alt: r.name, draggable: 'false' });
    const scroller = el('div', { class: 'shelf-scroll' }, img);
    const level = el('span', { class: 'level' });
    let scale = 0; // 0 = fit the frame
    const fitScale = () => Math.min(1, (scroller.clientWidth - 24) / img.naturalWidth || 1, (scroller.clientHeight - 24) / img.naturalHeight || 1);
    const paint = () => {
      if (!img.naturalWidth) return;
      const s = scale || fitScale();
      img.style.width = `${Math.max(1, Math.round(img.naturalWidth * s))}px`;
      level.textContent = `${Math.round(s * 100)}%`;
      const big = scroller.scrollWidth > scroller.clientWidth + 1 || scroller.scrollHeight > scroller.clientHeight + 1;
      scroller.classList.toggle('zoomed', big);
      scroller.classList.toggle('shelf-keys', big); // arrows pan a zoomed picture
      scroller.tabIndex = big ? 0 : -1;
      fit.setAttribute('aria-pressed', String(!scale));
    };
    const zoom = (next) => { scale = next && Math.max(0.05, Math.min(8, next)); paint(); };
    const step = (by) => zoom((scale || fitScale()) * by);
    const fit = button('shelf-chip', { onclick: () => zoom(0) }, '全体 Fit');
    const bar = el('div', { class: 'shelf-tools' },
      button('shelf-chip', { 'aria-label': 'Zoom out', onclick: () => step(1 / 1.35) }, '−'), level,
      button('shelf-chip', { 'aria-label': 'Zoom in', onclick: () => step(1.35) }, '+'), fit,
      button('shelf-chip', { onclick: () => zoom(1) }, '100%'));
    img.onload = () => { fact(view, `${img.naturalWidth} × ${img.naturalHeight}`); paint(); };
    img.onerror = () => { if (shown === view) unplayable(r, 'この画像は表示できません', 'This browser cannot show this image format. The file itself is fine to download.'); };
    scroller.addEventListener('wheel', (e) => { e.preventDefault(); step(e.deltaY < 0 ? 1.12 : 1 / 1.12); }, { passive: false });
    // drag to move around, click to switch between fit and full size
    let drag = null;
    scroller.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      drag = { x: e.clientX, y: e.clientY, left: scroller.scrollLeft, top: scroller.scrollTop, moved: false, onPicture: e.target === img };
      if (e.pointerType === 'mouse') scroller.setPointerCapture(e.pointerId);
    });
    scroller.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) drag.moved = true;
      if (drag.moved && e.pointerType === 'mouse') { scroller.scrollLeft = drag.left - (e.clientX - drag.x); scroller.scrollTop = drag.top - (e.clientY - drag.y); }
    });
    scroller.addEventListener('pointerup', () => {
      const tap = drag && !drag.moved && drag.onPicture;
      drag = null;
      if (tap) zoom(scale ? 0 : fitScale() < 1 ? 1 : 2);
    });
    scroller.addEventListener('pointercancel', () => { drag = null; });
    const watch = new ResizeObserver(() => { if (!scale) paint(); });
    watch.observe(scroller);
    view.cleanup.push(() => watch.disconnect());
    ui.stage.replaceChildren(scroller, bar);
  }

  function video(r, view) {
    const url = urlFor(view, r.blob);
    const poster = r.thumb ? (typeof r.thumb === 'string' ? r.thumb : urlFor(view, r.thumb)) : null;
    // without a poster, start a moment in so the first frame is drawn
    const v = el('video', { src: poster ? url : `${url}#t=0.05`, poster, preload: 'metadata', playsinline: true, 'aria-label': r.name });
    v.volume = volume; v.muted = muted; v.loop = loop; v.defaultPlaybackRate = v.playbackRate = rate;

    const toggle = () => (v.paused ? v.play().catch(() => {}) : v.pause());
    const skip = (s) => { v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + s)); };
    const big = iconButton('play', '再生 Play', toggle, 'shelf-big');
    const play = iconButton('play', '再生 Play', toggle);
    const seek = el('input', { type: 'range', class: 'seek', min: 0, max: 1000, value: 0, 'aria-label': 'Position in the video' });
    const time = el('span', { class: 'time' }, '0:00 / 0:00');
    const mute = iconButton('loud', '消音 Mute', () => { v.muted = !v.muted && v.volume > 0; if (!v.muted && !v.volume) v.volume = 0.5; });
    const vol = el('input', { type: 'range', class: 'vol', min: 0, max: 100, 'aria-label': 'Volume' });
    const speeds = [0.5, 1, 1.25, 1.5, 2];
    const speed = button('shelf-ib text', {
      title: '速さ Speed', 'aria-label': `Speed ${rate}×`, onclick: () => {
        rate = speeds[(speeds.indexOf(v.playbackRate) + 1) % speeds.length];
        v.defaultPlaybackRate = v.playbackRate = rate;
        speed.textContent = `${rate}×`;
        speed.setAttribute('aria-label', `Speed ${rate}×`);
      },
    }, `${rate}×`);
    const again = iconButton('loop', '繰り返し Loop', () => { v.loop = loop = !v.loop; again.setAttribute('aria-pressed', String(loop)); });
    again.setAttribute('aria-pressed', String(loop));
    const pip = document.pictureInPictureEnabled ? iconButton('pip', '小窓 Picture in picture', () => (document.pictureInPictureElement ? document.exitPictureInPicture() : v.requestPictureInPicture())?.catch(() => {})) : null;
    const full = () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
      else v.webkitEnterFullscreen?.(); // iPhone only lets the video itself go full screen
    };
    const controls = el('div', { class: 'shelf-controls' }, seek,
      el('div', { class: 'row' }, play, time, el('span', { class: 'gap' }), mute, vol, speed, again, pip, iconButton('full', '全画面 Full screen', full)));
    const box = el('div', { class: 'shelf-video paused', tabindex: 0, role: 'group', 'aria-label': 'Video player. Space plays, arrows seek.' }, el('div', { class: 'screen' }, v, big), controls);

    const paint = () => {
      const part = v.duration ? v.currentTime / v.duration : 0;
      seek.value = Math.round(part * 1000);
      seek.style.setProperty('--at', `${part * 100}%`);
      time.textContent = `${clock(v.currentTime)} / ${clock(v.duration)}`;
    };
    const state = () => {
      box.classList.toggle('paused', v.paused);
      play.innerHTML = v.paused ? ICON.play : ICON.pause;
      play.setAttribute('aria-label', v.paused ? 'Play' : 'Pause');
    };
    const sound = () => {
      volume = v.volume; muted = v.muted;
      const at = v.muted ? 0 : Math.round(v.volume * 100);
      vol.value = at;
      vol.style.setProperty('--at', `${at}%`);
      mute.innerHTML = at ? ICON.loud : ICON.mute;
      mute.setAttribute('aria-label', at ? 'Mute' : 'Unmute');
    };
    seek.oninput = () => { if (v.duration) v.currentTime = (seek.value / 1000) * v.duration; paint(); };
    vol.oninput = () => { v.volume = vol.value / 100; v.muted = false; };
    v.onclick = toggle;
    v.ondblclick = full;
    for (const e of ['timeupdate', 'durationchange', 'seeked']) v.addEventListener(e, paint);
    for (const e of ['play', 'pause', 'ended']) v.addEventListener(e, state);
    v.addEventListener('volumechange', sound);
    const cannot = () => unplayable(r, 'この形式はここでは再生できません',
      `This browser cannot play this ${extOf(r.name).toUpperCase() || 'video'} file. The file is fine: download it and open it in a player such as VLC.`);
    v.addEventListener('error', () => { if (shown === view) cannot(); });
    v.addEventListener('loadedmetadata', () => {
      if (shown !== view) return;
      paint();
      if (!v.videoWidth) return cannot(); // only the sound can be decoded
      fact(view, [`${v.videoWidth} × ${v.videoHeight}`, Number.isFinite(v.duration) ? clock(v.duration) : ''].filter(Boolean).join(' · '));
    });
    box.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === ' ' && e.target.closest('button')) return; // the button handles its own space
      if (e.target.type === 'range' && key.startsWith('arrow')) return;
      const act = { ' ': toggle, k: toggle, arrowleft: () => skip(-5), arrowright: () => skip(5), j: () => skip(-10), l: () => skip(10), m: () => mute.click(), f: full,
        arrowup: () => { v.muted = false; v.volume = Math.min(1, v.volume + 0.1); }, arrowdown: () => { v.volume = Math.max(0, v.volume - 0.1); } }[key];
      if (act) { e.preventDefault(); act(); }
    });
    view.cleanup.push(() => {
      if (document.fullscreenElement === box) document.exitFullscreen().catch(() => {});
      if (document.pictureInPictureElement === v) document.exitPictureInPicture().catch(() => {});
      v.pause(); v.removeAttribute('src'); v.load();
    });
    sound();
    ui.stage.replaceChildren(box);
  }

  async function audio(r, view) {
    const url = urlFor(view, r.blob);
    const art = el('div', { class: 'shelf-art', html: ICON.note });
    const song = player(url, () => { if (shown === view) unplayable(r, 'この形式はここでは再生できません', 'This browser cannot play this audio format. The file is fine: download it to listen.'); });
    const media = song.querySelector('audio');
    media.addEventListener('loadedmetadata', () => fact(view, Number.isFinite(media.duration) ? clock(media.duration) : ''));
    view.cleanup.push(() => { media.pause(); media.removeAttribute('src'); media.load(); });
    ui.stage.replaceChildren(el('div', { class: 'shelf-audio' }, art, song));
    const pic = (await coverArt(r.blob)) || r.thumb;
    if (!pic || shown !== view) return;
    art.replaceChildren(el('img', { src: typeof pic === 'string' ? pic : urlFor(view, pic), alt: 'Cover art' }));
  }

  function pdf(r, view) {
    // the type is forced: a mislabelled page must never run as HTML on this site
    const url = urlFor(view, new Blob([r.blob], { type: 'application/pdf' }));
    const newTab = el('a', { class: 'shelf-btn', href: url, target: '_blank', rel: 'noopener' }, label('開く', 'Open in a tab'));
    if (navigator.pdfViewerEnabled === false) return unplayable(r, 'ここではPDFを表示できません', 'This browser has no built-in PDF viewer here.', newTab);
    ui.stage.replaceChildren(el('iframe', { class: 'shelf-pdf', src: url, title: r.name }));
  }

  async function text(r, view) {
    let body = await r.blob.slice(0, TEXT_LIMIT).text();
    if (shown !== view) return;
    const cut = r.blob.size > TEXT_LIMIT;
    if (!cut && extOf(r.name) === 'json') { try { body = JSON.stringify(JSON.parse(body), null, 2); } catch { /* show it as it is */ } }
    fact(view, cut ? `first ${fmtSize(TEXT_LIMIT)} shown` : '');
    ui.stage.replaceChildren(el('pre', { class: 'shelf-text shelf-keys', tabindex: 0 }, body || '（空 empty）'));
  }

  async function table(r, view) {
    let body = await r.blob.slice(0, TABLE_LIMIT).text();
    if (shown !== view) return;
    body = body.replace(/^\uFEFF/, '');
    const cut = r.blob.size > TABLE_LIMIT;
    if (cut) body = body.slice(0, body.lastIndexOf('\n') + 1) || body;
    const rows = parseRows(body, extOf(r.name) === 'tsv' ? '\t' : ',', ROWS + 2);
    if (!rows.length) return unplayable(r, '行がありません', 'This table has no rows.');
    const [head, ...rest] = rows;
    const more = cut || rest.length > ROWS;
    const data = rest.slice(0, ROWS);
    const width = Math.min(COLS, Math.max(...[head, ...data].map((x) => x.length)));
    const tr = (cells, tag, n) => el('tr', {}, el('th', { class: 'n', scope: 'row' }, n), Array.from({ length: width }, (_, i) => el(tag, { title: cells[i] ?? '' }, cells[i] ?? '')));
    fact(view, more ? `first ${data.length} rows shown` : `${data.length} rows × ${width}`);
    ui.stage.replaceChildren(el('div', { class: 'shelf-table shelf-keys', tabindex: 0 },
      el('table', {}, el('thead', {}, tr(head, 'th', '')), el('tbody', {}, data.map((x, i) => tr(x, 'td', String(i + 1)))))));
  }

  /* ---------- name, size and what to do with it ---------- */
  function paintInfo(r) {
    if (ui.info.querySelector('.shelf-rename')) return; // someone is typing
    if (ui.info.querySelector('.armed') && ui.info.dataset.id === String(r.id)) return; // waiting for the second press
    const had = ui.info.contains(document.activeElement) ? document.activeElement.dataset.act : null;
    const name = button('shelf-name', { 'data-act': 'rename', title: '名前を変える Rename', onclick: () => rename(r) }, el('b', {}, r.name), el('i', { html: ICON.pen }));
    let armed = 0;
    const remove = button('shelf-btn', {
      'data-act': 'remove', onclick: async () => {
        // two presses: a long conversion should not vanish on a slip
        if (!armed) {
          remove.classList.add('armed');
          remove.replaceChildren(...label('もう一度', 'Press again'));
          armed = setTimeout(() => { armed = 0; remove.classList.remove('armed'); remove.replaceChildren(...idle()); }, 3000);
          return;
        }
        clearTimeout(armed);
        remove.classList.remove('armed');
        try { await shelf.remove(r.id); } catch (e) { console.error(e); ui.status.textContent = '消せません Could not remove it'; }
        refresh();
      },
    });
    const idle = () => [el('i', { html: ICON.trash }), ...label('消す', 'Remove')];
    remove.append(...idle());
    ui.info.dataset.id = String(r.id);
    ui.info.replaceChildren(
      el('div', { class: 'shelf-title' }, name,
        el('p', {}, [r.tool, fmtSize(sizeOf(r)), left(r)].filter(Boolean).join(' · '), ' ', el('span', { class: 'shelf-facts' }, shown?.facts || ''))),
      el('div', { class: 'shelf-acts' }, remove,
        button('shelf-btn main', { 'data-act': 'get', disabled: !r.blob, onclick: () => download(r.blob, r.name) }, el('i', { html: ICON.down }), label('保存', 'Download'))));
    if (had) ui.info.querySelector(`[data-act="${had}"]`)?.focus();
  }

  function rename(r) {
    const ext = r.name.slice(baseName(r.name).length);
    const input = el('input', { type: 'text', value: baseName(r.name), 'aria-label': 'ファイル名 File name', spellcheck: 'false' });
    const form = el('div', { class: 'shelf-rename' }, input, el('small', {}, ext));
    let done = false;
    const finish = async (save, refocus) => {
      if (done) return;
      done = true;
      const base = input.value.trim().replace(/[\\/:*?"<>|]+/g, '_');
      if (save && base && base + ext !== r.name) {
        try { await shelf.rename(r.id, base + ext); } catch (e) { console.error(e); ui.status.textContent = '名前を変えられません Could not rename'; }
      }
      form.remove();
      await refresh();
      if (refocus) ui.info.querySelector('[data-act="rename"]')?.focus();
    };
    input.onkeydown = (e) => {
      // Japanese input uses Enter and Esc to accept or drop a word
      if (e.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return;
      e.preventDefault(); e.stopPropagation();
      finish(e.key === 'Enter', true);
    };
    input.onblur = () => finish(true, false);
    ui.info.querySelector('.shelf-name').replaceWith(form);
    input.focus();
    input.select();
  }

  /* ---------- everything at once ---------- */
  async function takeAll() {
    ui.zip.disabled = true;
    ui.status.textContent = 'まとめています… Zipping…';
    try {
      const zipped = await zipAll(await shelf.list());
      const d = new Date(), two = (n) => String(n).padStart(2, '0');
      download(zipped, `kitbag-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}.zip`);
      ui.status.textContent = '';
    } catch (e) {
      console.error(e);
      ui.status.textContent = `ZIPにできません Could not make the ZIP${e?.message ? `: ${e.message}` : ''}`;
    }
    ui.zip.disabled = !records.length;
  }

  async function clearAll() {
    clearStage();
    try { await shelf.clear(); } catch (e) { console.error(e); ui.status.textContent = '消せません Could not clear the tray'; }
    ui.confirm.hidden = true;
    ui.actions.hidden = false;
    await refresh();
    ui.closeBtn.focus();
  }

  /* ---------- open and close ---------- */
  async function open(id) {
    ui ??= build();
    const fresh = !ui.dialog.open;
    if (!fresh) {
      if (id != null) selected = id;
    } else {
      returnTo = document.activeElement;
      selected = id ?? null;
      records = [];
      ui.confirm.hidden = true;
      ui.actions.hidden = false;
      ui.status.textContent = '';
      ui.main.hidden = ui.empty.hidden = true;
      ui.dialog.showModal();
      unsubscribe = shelf.onChange(() => refresh());
      // time left counts down, and day-old files leave
      ticker = setInterval(() => { if (!dragging) refresh(); }, 30_000);
    }
    await refresh();
    if (!ui.dialog.open) return;
    if (fresh) focusFirst(); // the browser would pick the close button
    else if (id != null && selected === id) select(id, true);
  }

  // runs once per closing, however it was closed
  function tidy() {
    if (!unsubscribe) return;
    unsubscribe();
    unsubscribe = null;
    clearInterval(ticker);
    turn++;
    clearStage();
    ui.list.replaceChildren();
    for (const id of [...thumbs.keys()]) dropThumb(id);
    records = [];
    selected = null;
    dragging = false;
    if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
  }

  function close() {
    if (!ui?.dialog.open) return;
    ui.dialog.close();
    tidy();
  }

  return { open, close, get isOpen() { return !!ui?.dialog.open; } };
}
