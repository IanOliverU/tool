# Kitbag

An all-around, privacy-first toolkit that runs **entirely in your browser** — nothing is uploaded.

| Tool | What it does |
|---|---|
| **BG Remover** | Removes image backgrounds with an on-device AI model (`@imgly/background-removal`, ISNet via onnxruntime-web, WebGPU/WASM). Transparent PNG/WEBP or a solid colour. |
| **Image** | PNG · JPG · JPEG · WEBP · AVIF · BMP · ICO (input also GIF/SVG). Quality, resize, transparency fill. |
| **MP3** | Any audio → MP3 with sample rate (Hz), bitrate and channel control. |
| **FLAC** | FLAC (or any audio) → MP3 · WAV · OGG · M4A · AIFF, with sample-rate control. |
| **Video** | MP4 · MOV · MKV · WEBM · AVI · GIF, or extract MP3 audio. Resolution + quality. |

The home page is a 3D Akihabara electronics shop (Three.js, built from primitives): hover a gadget on the counter and click it to open that tool — copier = BG remover, photo printer = image, cassette deck = MP3, turntable = FLAC, VCR = video. Falls back to a flat page if WebGL isn't available.

## How the 3D shop is made

Same pipeline as pro web-3D sites: model in Blender → export GLB → compress → load in Three.js.

```bash
pip install bpy numpy pillow                       # Blender as a Python module
python3 tools/make_textures.py /tmp/tex             # tileable albedo+normal maps, posters, stickers
TEX=/tmp/tex OUT=/tmp/shop_raw.glb python3 tools/build_shop.py    # models the shop (beveled hard-surface parts)
npx gltf-transform optimize /tmp/shop_raw.glb assets/shop.glb \
  --compress draco --texture-compress webp --texture-size 1024 \
  --join false --flatten false --simplify false --instance false --palette false
```

`js/room.js` loads `assets/shop.glb`, lights it (sun through the modelled blind slats, neon point lights, bloom) and animates named nodes (`mp3_reel_a`, `flac_record`, `bgremove_bar`, …).

## Run it

No build step. Serve the folder with any static server:

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

It also deploys as-is to GitHub Pages / Netlify / Vercel (static).

## Notes

- `vendor/ffmpeg`, `vendor/util` — ffmpeg.wasm 0.12 JS wrappers. The ~30 MB wasm core is fetched on first use from unpkg and cached by the browser (override with `window.KITBAG_FFMPEG_CORE` before loading `js/main.js`).
- `vendor/imgly/index.js` — `@imgly/background-removal` 1.5.8 bundled with esbuild. Model files download from staticimgly.com on first use.
- ffmpeg.wasm runs single-threaded so no special COOP/COEP headers are needed; long videos are slow.
- Fonts (Geist Mono) load from Google Fonts with a system-monospace fallback.
