"""Generates the tileable PBR-ish textures (albedo + normal) and poster decals used by build_shop.py.
Run:  python3 tools/make_textures.py <out_dir>
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

OUT = sys.argv[1] if len(sys.argv) > 1 else 'tex'
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)
N = 512
def first_font(*paths):
    return next((p for p in paths if os.path.exists(p)), paths[0])


JP = first_font('/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf', 'C:/Windows/Fonts/msgothic.ttc',
                '/System/Library/Fonts/Hiragino Sans GB.ttc')
LAT = first_font('/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf', 'C:/Windows/Fonts/consolab.ttf',
                 '/System/Library/Fonts/Menlo.ttc')


def tnoise(size, sigma, seed=None):
    """Tileable gaussian-filtered noise in [0,1]."""
    r = np.random.default_rng(seed) if seed is not None else rng
    a = r.standard_normal((size, size))
    f = np.fft.fft2(a)
    ky = np.fft.fftfreq(size)[:, None]; kx = np.fft.fftfreq(size)[None, :]
    f *= np.exp(-(kx ** 2 + ky ** 2) * (sigma ** 2) * 2 * np.pi ** 2)
    a = np.real(np.fft.ifft2(f))
    a = (a - a.min()) / (a.max() - a.min() + 1e-9)
    return a


def normal_from_height(h, strength=2.0):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-gx, gy, np.ones_like(h)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)


def mute(name, arr):
    """Printed matter goes near-monochrome; wood and record keep their natural colour."""
    if name.startswith(('wood', 'record', 'cardboard', 'floor', 'wall', 'ceiling')) or name.endswith('_n'):
        return arr
    grey = arr[..., :3] @ np.array([0.3, 0.59, 0.11])
    return arr + (grey[..., None] * np.array([1.05, 1.0, 0.92]) - arr) * 0.85


def save(name, arr):
    arr = mute(name, np.asarray(arr, dtype=float))
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(os.path.join(OUT, name + '.png'))


def hexrgb(h):
    return np.array([(h >> 16) & 255, (h >> 8) & 255, h & 255], dtype=float)


def plastic(name, color, grime=0.05):
    base = hexrgb(color)
    m = tnoise(N, 40, 1) - 0.5
    fine = (tnoise(N, 1.2, 2) - 0.5)
    scuff = np.where(tnoise(N, 3, 3) > 0.78, 1.0, 0.0) * (tnoise(N, 2, 4))
    img = base[None, None, :] * (1 + m[..., None] * 0.07 + fine[..., None] * 0.025)
    img = img * (1 - grime * tnoise(N, 12, 5)[..., None]) + scuff[..., None] * 7
    save(name, img)
    save(name + '_n', normal_from_height(fine * 0.6 + tnoise(N, 4, 6) * 0.2, 1.2))


def metal(name, color):
    base = hexrgb(color)
    lines = tnoise(N, 0.8, 8)
    # brushed: blur strongly along x only
    f = np.fft.fft2(lines); kx = np.fft.fftfreq(N)[None, :]
    lines = np.real(np.fft.ifft2(f * np.exp(-(kx ** 2) * 900 * 2 * np.pi ** 2)))
    lines = (lines - lines.min()) / (lines.max() - lines.min())
    img = base[None, None, :] * (0.82 + 0.3 * lines[..., None]) * (1 - 0.08 * tnoise(N, 20, 9)[..., None])
    save(name, img)
    save(name + '_n', normal_from_height(lines, 1.5))


def wood(name, light, dark):
    y = np.linspace(0, 1, N)[:, None] * np.ones((1, N))
    x = np.linspace(0, 1, N)[None, :] * np.ones((N, 1))
    warp = tnoise(N, 60, 10) * 0.35
    rings = np.sin((y * 26 + warp * 2.2 + 0.08 * np.sin(x * 6.28)) * np.pi) * 0.5 + 0.5
    fib = tnoise(N, 0.7, 11)
    t = np.clip(rings * 0.35 + fib * 0.3 + 0.28, 0, 1)
    img = hexrgb(dark)[None, None, :] * (1 - t[..., None]) + hexrgb(light)[None, None, :] * t[..., None]
    img *= (0.92 + 0.12 * tnoise(N, 30, 12)[..., None])
    save(name, img)
    save(name + '_n', normal_from_height(rings * 0.5 + fib * 0.5, 1.6))


def floor_tile(name):
    base = np.array([74, 78, 82], dtype=float)
    img = np.ones((N, N, 3)) * base
    mott = tnoise(N, 30, 13) - 0.5
    spk = tnoise(N, 0.9, 14) - 0.5
    img = img * (1 + mott[..., None] * 0.22 + spk[..., None] * 0.1)
    h = np.zeros((N, N))
    # 2x2 tiles with grout
    g = 6
    for k in (0, N // 2):
        img[k:k + g, :, :] = [24, 24, 26]; img[:, k:k + g, :] = [24, 24, 26]
        h[k:k + g, :] = -1; h[:, k:k + g] = -1
    # per-tile tint variation
    for i in range(2):
        for j in range(2):
            img[i * N // 2:(i + 1) * N // 2, j * N // 2:(j + 1) * N // 2] *= 1 + (rng.random() - 0.5) * 0.12
    # scuffs / dirt near grout
    dirt = tnoise(N, 10, 15)
    img *= (1 - 0.18 * (dirt > 0.62)[..., None] * dirt[..., None])
    save(name, img)
    save(name + '_n', normal_from_height(h * 0.8 + spk * 0.2, 2.5))


def plaster(name, color):
    base = hexrgb(color)
    img = base[None, None, :] * (0.9 + 0.2 * tnoise(N, 40, 16)[..., None])
    stain = tnoise(N, 14, 17)
    img *= (1 - 0.1 * np.clip((stain - 0.6) * 3, 0, 1)[..., None])
    save(name, img)
    save(name + '_n', normal_from_height(tnoise(N, 1.5, 18), 1.2))


def cardboard(name):
    base = hexrgb(0xb48a58)
    fib = tnoise(N, 0.9, 19)
    img = base[None, None, :] * (0.85 + 0.3 * tnoise(N, 25, 20)[..., None]) * (0.94 + 0.12 * fib[..., None])
    save(name, img)
    save(name + '_n', normal_from_height(fib, 1.5))


def pegboard(name):
    S = N
    img = np.ones((S, S, 3)) * hexrgb(0x2f6f68)
    h = np.zeros((S, S))
    for y in range(16, S, 32):
        for x in range(16, S, 32):
            yy, xx = np.ogrid[:S, :S]
            d = (yy - y) ** 2 + (xx - x) ** 2
            hole = d < 49
            ring = (d >= 49) & (d < 100)
            img[hole] = [10, 30, 28]; h[hole] = -1; h[ring] = 0.3
    img *= (0.9 + 0.15 * tnoise(S, 20, 21)[..., None])
    save(name, img)
    save(name + '_n', normal_from_height(h, 2))


def rubber(name):
    n = tnoise(N, 1, 22)
    save(name, np.ones((N, N, 3)) * 26 * (0.85 + 0.3 * n[..., None]))
    save(name + '_n', normal_from_height(n, 2))


def font(path, size):
    return ImageFont.truetype(path, size)


def poster(name, bg, fg, jp, sub, accent, size=(512, 720), motif='dots'):
    im = Image.new('RGB', size, bg)
    d = ImageDraw.Draw(im)
    w, h = size
    if motif == 'dots':
        for y in range(0, h, 22):
            for x in range(0, w, 22):
                r = 1 + (y / h) * 7
                d.ellipse((x - r + (y // 22 % 2) * 11, y - r, x + r + (y // 22 % 2) * 11, y + r), fill=accent)
    elif motif == 'stripes':
        for k in range(-h, w, 40):
            d.polygon([(k, h), (k + 20, h), (k + 20 + h, 0), (k + h, 0)], fill=accent)
    d.rectangle((16, 16, w - 17, h - 17), outline=fg, width=10)
    d.rectangle((40, h // 2 - 150, w - 41, h // 2 + 150), fill=bg)
    big = font(JP, 128 if max(len(x) for x in jp.split('\n')) <= 3 else 100)
    y0 = h // 2 - 120
    lines = jp.split('\n')
    for k, ln in enumerate(lines):
        tw = d.textlength(ln, font=big)
        d.text(((w - tw) / 2, y0 + k * 140), ln, font=big, fill=fg)
    sm = font(LAT, 30)
    tw = d.textlength(sub, font=sm)
    d.text(((w - tw) / 2, h - 110), sub, font=sm, fill=fg)
    # speckle / aged paper
    a = np.asarray(im).astype(float)
    a *= (0.9 + 0.15 * tnoise(max(size), 2, 30)[:h, :w, None])
    a *= (1 - 0.2 * np.clip((tnoise(max(size), 20, 31)[:h, :w] - 0.65) * 4, 0, 1)[..., None])
    save(name, a)


def sticker(name, bg, fg, jp, en, size=(256, 330)):
    im = Image.new('RGB', size, bg)
    d = ImageDraw.Draw(im)
    w, h = size
    d.rectangle((6, 6, w - 7, h - 7), outline=fg, width=8)
    d.polygon([(w / 2, 30), (w / 2 + 70, 140), (w / 2 - 70, 140)], outline=fg, width=8)
    d.text((w / 2 - 6, 70), '!', font=font(LAT, 60), fill=fg)
    f = font(JP, 40)
    tw = d.textlength(jp, font=f)
    d.text(((w - tw) / 2, 160), jp, font=f, fill=fg)
    f2 = font(LAT, 20)
    tw = d.textlength(en, font=f2)
    d.text(((w - tw) / 2, 230), en, font=f2, fill=fg)
    d.line((22, 285, w - 22, 285), fill=fg, width=3)
    save(name, np.asarray(im).astype(float) * (0.92 + 0.12 * tnoise(512, 3, 32)[:h, :w, None]))


def record(name):
    S = 512
    yy, xx = np.mgrid[:S, :S]
    r = np.hypot(xx - S / 2, yy - S / 2) / (S / 2)
    grooves = 0.5 + 0.5 * np.sin(r * 420)
    img = np.ones((S, S, 3)) * 12 * (0.8 + 0.4 * grooves[..., None])
    sheen = np.clip(np.cos(np.arctan2(yy - S / 2, xx - S / 2) * 2) * 0.5 + 0.5, 0, 1)
    img += (sheen * grooves * 16)[..., None]
    lab = r < 0.34
    img[lab] = hexrgb(0x7dffb0)
    ring = (r > 0.3) & (r < 0.34)
    img[ring] = [20, 20, 20]
    img[r < 0.025] = [10, 10, 10]
    save(name, img)
    save(name + '_n', normal_from_height(grooves * (r > 0.38), 2))


plastic('plastic_beige', 0xcfc6ae, 0.08)
plastic('plastic_grey', 0xaeb3b8)
plastic('plastic_black', 0x24252a, 0.06)
plastic('plastic_cream', 0xe6dcc3, 0.07)
plastic('plastic_blue', 0x2d4a8a)
metal('metal_brushed', 0xb9bec4)
metal('metal_dark', 0x4a4e55)
wood('wood_dark', 0x6b4a30, 0x2b1d12)
wood('wood_light', 0xb88a55, 0x7a5430)
floor_tile('floor_tile')
plaster('wall_plaster', 0x9a8670)
plaster('ceiling_plaster', 0x5a4e44)
cardboard('cardboard')
pegboard('pegboard')
rubber('rubber')
record('record')
poster('poster_new', '#f4efe2', '#c8321e', '新入荷', 'NEW ARRIVALS', '#f0b030', motif='dots')
poster('poster_junk', '#1d2a4a', '#ffd23f', 'ジャンク\n特価', 'JUNK SALE', '#2f4a86', motif='stripes')
poster('poster_denki', '#f0b030', '#1a1a1a', '電気街', 'DENKI GAI', '#ffd98a', motif='dots')
poster('poster_kit', '#e8362f', '#fff4e0', '道具袋', 'KITBAG DENKI', '#c42a24', motif='stripes')
sticker('sticker_warn', '#f4efe2', '#c8321e', '警告', 'CAUTION')
sticker('sticker_nopic', '#f4efe2', '#1a1a1a', '撮影禁止', 'NO PHOTOS')
def card(name, w, h, bg, fg, rows, border=True):
    """Small printed label: rows of (text, font size) centred top to bottom."""
    im = Image.new('RGB', (w, h), bg)
    d = ImageDraw.Draw(im)
    if border:
        d.rectangle((3, 3, w - 4, h - 4), outline=fg, width=3)
    fs = [font(JP, s) for _, s in rows]
    gap = (h - sum(s for _, s in rows)) / (len(rows) + 1)
    y = gap
    for (text, s), f in zip(rows, fs):
        d.text(((w - d.textlength(text, font=f)) / 2, y), text, font=f, fill=fg)
        y += s + gap
    save(name, np.asarray(im).astype(float))


INK, PAPER = '#1a1a1a', '#f4efe2'
card('label_tray0', 160, 64, PAPER, INK, [('A4 普通紙', 28)])
card('label_tray1', 160, 64, PAPER, INK, [('B5 写真', 28)])
card('label_copier', 520, 80, '#d9d3c2', '#2d4a8a', [('KITBAG  背景除去機  KB-90', 36)], border=False)
card('label_howto', 340, 100, PAPER, INK, [('① 画像を置く　② 緑を押す', 24), ('PUT PICTURE, PRESS GREEN', 18)])
card('label_printer', 520, 80, '#e6dcc3', '#c8321e', [('写真プリンター  PHOTO-JET', 34)], border=False)
card('label_tape', 460, 66, '#ffd23f', INK, [('A面  お気に入りMIX  46分', 30)])
card('label_deck', 360, 50, '#b9bec4', INK, [('KITBAG HX-88 音声変換', 26)], border=False)
card('label_turntable', 420, 60, '#c9a86a', INK, [('高音質 LOSSLESS  FLAC-1', 28)])
card('label_vhs', 200, 34, '#24252a', '#d8d8d8', [('VHS  HI-FI', 22)], border=False)
card('label_vcr', 340, 50, '#4a4e55', '#f4efe2', [('動画変換 VIDEO DECK', 26)], border=False)
card('label_clock', 320, 70, '#120a02', '#ffa028', [('▶ 12:00  SP', 44)], border=False)
card('label_tapetop', 260, 340, PAPER, INK, [('夏祭り', 62), ('1998', 46), ('T-120', 30)])
for i, (bg, text) in enumerate((('#f4efe2', '旅行 京都 1997'), ('#ffd23f', 'アニメ録画 #12'), ('#ff9fc0', '文化祭'))):
    card(f'spine{i}', 420, 46, bg, INK, [(text, 28)])


def vu(name):
    im = Image.new('RGB', (200, 125), '#f4e6b0')
    d = ImageDraw.Draw(im)
    for k in range(11):
        a = np.radians(-45 + k * 9)
        r0, r1 = 82, 96
        d.line((100 + r0 * np.sin(a), 118 - r0 * np.cos(a), 100 + r1 * np.sin(a), 118 - r1 * np.cos(a)),
               fill='#c8321e' if k > 7 else '#1a1a1a', width=3)
    d.text((86, 70), 'VU', font=font(LAT, 24), fill='#1a1a1a')
    save(name, np.asarray(im).astype(float))


def fuji(name, w=384, h=246):
    """Original flat illustration of a mountain at sunset (the printer's photo)."""
    sky = np.linspace(0, 1, h)[:, None, None]
    img = hexrgb(0x2b3a78) * (1 - sky) + hexrgb(0xff9a6a) * sky
    im = Image.fromarray(np.broadcast_to(img, (h, w, 3)).astype(np.uint8).copy())
    d = ImageDraw.Draw(im)
    d.ellipse((250, 40, 320, 110), fill='#ffd86a')
    d.polygon([(30, 190), (170, 62), (200, 62), (345, 190)], fill='#3a3560')
    d.polygon([(132, 97), (170, 62), (200, 62), (238, 97), (214, 90), (200, 104), (184, 88), (166, 104), (152, 90)], fill='#f4efe2')
    d.rectangle((0, 190, w, h), fill='#1d2244')
    for y in range(198, h, 10):
        d.line((100 + (y % 30), y, 280 - (y % 40), y), fill='#c86a70', width=3)
    save(name, np.asarray(im).astype(float))


def sleeve(name, s=384):
    im = Image.new('RGB', (s, s), '#14333a')
    d = ImageDraw.Draw(im)
    for k, c in enumerate(('#ff4fa0', '#ffd23f', '#7dffb0', '#41e6ff')):
        r = 150 - k * 30
        d.pieslice((s / 2 - r, 190 - r, s / 2 + r, 190 + r), 180, 360, fill=c)
    d.text((40, 220), '夜の街', font=font(JP, 72), fill='#f4efe2')
    d.text((44, 310), 'CITY NIGHTS  33 1/3', font=font(LAT, 24), fill='#f4efe2')
    save(name, np.asarray(im).astype(float))


for i, (title, one, two) in enumerate((('背景除去', '画像を置く', '緑を押す'), ('画像変換', '画像を置く', '形式を選ぶ'),
                                        ('音声変換', '音声を置く', 'Hz を選ぶ'), ('高音質変換', 'FLAC を置く', '形式を選ぶ'),
                                        ('動画変換', '動画を置く', '形式を選ぶ'))):
    card(f'howto{i}', 340, 480, PAPER, INK, [(title, 58), ('つかいかた', 30), ('① ' + one, 36), ('② ' + two, 36), ('③ 保存する', 36), ('HOW TO USE', 26)])
card('plate_keikoku', 500, 340, PAPER, '#c8321e', [('⚠ 警告', 66), ('ファイルは外に出ません', 36), ('YOUR FILES STAY HERE', 30), ('道具袋電器 KITBAG DENKI', 28)])
card('header_card', 820, 200, '#f4efe2', '#1c2f66', [('道具袋電器', 92), ('KITBAG DENKI  AKIHABARA', 36)])
card('label_gacha', 300, 80, '#ffd23f', INK, [('ガチャ 100円', 40)])
vu('label_vu')
fuji('photo_fuji')
sleeve('sleeve_art')
print('textures ->', OUT, len(os.listdir(OUT)))
